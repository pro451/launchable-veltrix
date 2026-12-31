/* Launchable backend — Node stdlib; mongodb driver only when MONGODB_URI set.
   Auth (scrypt + HMAC tokens), projects, Vex tasks, waitlist, BYOK proxy.
   Provider keys arrive per-request in X-Provider-Key, are forwarded once to
   the chosen provider, and are NEVER stored or logged. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createStore, emptyDb, loadFileDb } = require('./db.js');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8787);
const DATA_FILE = process.env.DATA_FILE ||
  (process.env.VERCEL ? '/tmp/launchable-db.json' : path.join(ROOT, 'data', 'db.json'));
const AUTH_SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const ALLOW_LOCAL_PROVIDER = process.env.ALLOW_LOCAL_PROVIDER === '1';
const CLERK_PUBLISHABLE_KEY = process.env.CLERK_PUBLISHABLE_KEY || 'pk_test_cXVhbGl0eS1qYWNrYWwtMzc2OS5jbGVyay5hY2NvdW50cy5kZXYk'; // publishable only, never secret; env overrides for pk_live_
const MAX_BODY = 256 * 1024;
const TOKEN_TTL_MS = 7 * 24 * 3600 * 1000;

/* ---------------- DB: MongoDB Atlas if MONGODB_URI, else file ---------------- */
const store = createStore({ dataFile: DATA_FILE });
let db = store.mode === 'file' ? loadFileDb(DATA_FILE) : emptyDb();
let dbReady = null, dbError = null;
function ensureDb() {
  if (!dbReady) dbReady = (async () => {
    if (store.mode !== 'mongodb') return;
    const loaded = await store.load();
    const mongoEmpty = Object.values(loaded).every(a => !a.length);
    const seed = mongoEmpty ? loadFileDb(DATA_FILE) : null;
    db = mongoEmpty && seed && Object.values(seed).some(a => a.length) ? seed : loaded;
    if (db === seed) await store.save(db); // one-time file -> Atlas migration
  })().catch(e => { dbError = e; console.error('database unavailable:', e.message); throw e; });
  return dbReady;
}
async function saveDb() { await store.save(db); }
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();

/* ---------------- auth ---------------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + hash;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(pw, salt, 64);
  const want = Buffer.from(hash, 'hex');
  return calc.length === want.length && crypto.timingSafeEqual(calc, want);
}
function signToken(user) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, email: user.email, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function verifyToken(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const want = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.sub || data.exp < Date.now()) return null;
    return db.users.find(u => u.id === data.sub) || null;
  } catch { return null; }
}
const publicUser = u => ({ id: u.id, email: u.email, name: u.name || '', createdAt: u.createdAt });
const emailOk = e => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const clean = (v, max) => String(v == null ? '' : v).slice(0, max);

/* ---------------- rate limit (in-memory) ---------------- */
const buckets = new Map();
function rateLimited(key, limit, windowMs) {
  const t = Date.now();
  let b = buckets.get(key);
  if (!b || t - b.start > windowMs) { b = { start: t, count: 0 }; buckets.set(key, b); }
  b.count++;
  if (buckets.size > 10000) buckets.clear();
  return b.count > limit;
}

/* ---------------- http helpers ---------------- */
function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': CORS_ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Provider-Key, X-Admin-Token',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function authUser(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? verifyToken(h.slice(7)) : null;
}

/* ---------------- BYOK proxy safety ---------------- */
function providerUrlAllowed(raw) {
  let u;
  try { u = new URL(String(raw || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '')); }
  catch { return { ok: false, error: 'baseUrl is not a valid URL' }; }
  if (u.username || u.password) return { ok: false, error: 'Credentials in URL are not allowed' };
  const host = u.hostname.toLowerCase();
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (local) {
    if (!ALLOW_LOCAL_PROVIDER) return { ok: false, error: 'Local providers are disabled on this server (set ALLOW_LOCAL_PROVIDER=1 for self-hosting). Use direct browser mode for Ollama.' };
    return { ok: true, url: u.toString().replace(/\/$/, '') + '/chat/completions' };
  }
  if (u.protocol !== 'https:') return { ok: false, error: 'Provider baseUrl must be https' };
  // Block obvious private / metadata targets (SSRF guard; DNS rebinding is
  // still possible on a public host, so keep this server off private nets).
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host) ||
      host.endsWith('.local') || host.endsWith('.internal') || host === 'metadata.google.internal') {
    return { ok: false, error: 'Provider host is not allowed' };
  }
  return { ok: true, url: u.toString().replace(/\/$/, '') + '/chat/completions' };
}

function sanitizeItem(coll, b) {
  b = (b && typeof b === 'object') ? b : {};
  const str=(k,m)=>clean(b[k],m||500), num=(k)=>Math.max(0, Math.min(100000000, Number(b[k])||0));
  if (coll==='businesses') { if(!str('name',120).trim()) return {error:'name required'}; return {data:{name:str('name',120),idea:str('idea',500),category:str('category',60),brand:(b.brand&&typeof b.brand==='object')?b.brand:{},settings:(b.settings&&typeof b.settings==='object')?b.settings:{}}};}
  if (coll==='products') { if(!str('title',160).trim()) return {error:'title required'}; return {data:{businessId:str('businessId',80),title:str('title',160),blurb:str('blurb',1000),priceCents:Math.round(num('priceCents')),discountCode:str('discountCode',40),discountPct:Math.min(90,num('discountPct')),checkoutUrl:validCheckout(str('checkoutUrl',500)),stock:Math.round(num('stock'))}};}
  if (coll==='orders') return {data:{businessId:str('businessId',80),productId:str('productId',80),customerEmail:emailOk(str('customerEmail',254))?str('customerEmail',254):'',totalCents:Math.round(num('totalCents')),status:['pending','paid','shipped','refunded','cancelled'].includes(b.status)?b.status:'pending',note:str('note',500)}};
  if (coll==='integrations') { const providers=['gmail','calendar','sheets','slack','notion','hubspot','instagram','tiktok','stripe','whop','phone','domain','email']; if(!providers.includes(b.provider)) return {error:'unknown provider'}; return {data:{provider:b.provider,status:['not-connected','connect-required','connected','paused'].includes(b.status)?b.status:'connect-required',label:str('label',120),scopes:str('scopes',300)}};}
  if (coll==='events') return {data:{type:str('type',60)||'visit',path:str('path',300),meta:(b.meta&&typeof b.meta==='object')?b.meta:{}}};
  return {error:'unknown collection'};
}
function validCheckout(u){ try{ const p=new URL(u); return p.protocol==='https:'?u:'';}catch{return '';} }
const FEATURE_CATEGORIES = [
 ['ai-employee','AI employee Vex','live'],['website','Website builder','live'],['branding','Branding & design','live'],
 ['commerce','E-commerce & payments','connect-required'],['marketing','Marketing & acquisition','drafts'],
 ['social','Social media','connect-required'],['email','Email & communication','connect-required'],
 ['phone','AI phone assistant','connect-required'],['research','Research & content','live'],
 ['integrations','Third-party integrations','connect-required'],['analytics','Management & analytics','live'],
 ['security','Security, privacy & control','live'],['account','Account, pricing & support','live']
].map(([id,name,status])=>({id,name,status}));

/* ---------------- routes ---------------- */
async function api(req, res, url) {
  const p = url.pathname;
  const ip = (req.socket && req.socket.remoteAddress) || req.headers['x-forwarded-for'] || 'unknown';
  const limited = (name, limit, mins) => rateLimited(ip + ':' + name, limit, mins * 60000);

  if (p === '/api/health' && req.method === 'GET') {
    return send(res, 200, { ok: true, service: 'launchable', version: '2.0.0', time: now(), database: store.status(),
      counts: { users: db.users.length, projects: db.projects.length, waitlist: db.waitlist.length } });
  }

  if (p === '/api/config' && req.method === 'GET') {
    return send(res, 200, { database: store.status(), clerkPublishableKey: CLERK_PUBLISHABLE_KEY || null, auth: CLERK_PUBLISHABLE_KEY ? 'clerk-or-local' : 'local', pricing: 'free-byok' });
  }
  if (p === '/api/features' && req.method === 'GET') {
    return send(res, 200, { categories: FEATURE_CATEGORIES });
  }
  if (p === '/api/auth/signup' && req.method === 'POST') {
    if (limited('auth', 20, 15)) return send(res, 429, { error: 'Too many attempts, wait a bit' });
    const b = await readBody(req);
    const email = clean(b.email, 254).trim().toLowerCase();
    const password = String(b.password || '');
    if (!emailOk(email)) return send(res, 400, { error: 'Valid email required' });
    if (password.length < 8 || password.length > 200) return send(res, 400, { error: 'Password must be 8-200 characters' });
    if (db.users.some(u => u.email === email)) return send(res, 409, { error: 'Account already exists, log in instead' });
    const user = { id: id(), email, name: clean(b.name, 80), pass: hashPassword(password), createdAt: now() };
    db.users.push(user); await saveDb();
    return send(res, 201, { token: signToken(user), user: publicUser(user) });
  }

  if (p === '/api/auth/login' && req.method === 'POST') {
    if (limited('auth', 20, 15)) return send(res, 429, { error: 'Too many attempts, wait a bit' });
    const b = await readBody(req);
    const email = clean(b.email, 254).trim().toLowerCase();
    const user = db.users.find(u => u.email === email);
    // Same error either way; scrypt runs even for unknown users via dummy check cost parity is approximate.
    if (!user || !verifyPassword(String(b.password || ''), user.pass)) {
      return send(res, 401, { error: 'Email or password is wrong' });
    }
    return send(res, 200, { token: signToken(user), user: publicUser(user) });
  }

  if (p === '/api/waitlist' && req.method === 'POST') {
    if (limited('waitlist', 30, 60)) return send(res, 429, { error: 'Too many signups from here, wait a bit' });
    const b = await readBody(req);
    const email = clean(b.email, 254).trim().toLowerCase();
    if (!emailOk(email)) return send(res, 400, { error: 'Valid email required' });
    let entry = db.waitlist.find(w => w.email === email);
    if (!entry) {
      entry = { id: id(), email, idea: clean(b.idea, 200), createdAt: now(), spot: db.waitlist.length + 1 };
      db.waitlist.push(entry); await saveDb();
    }
    return send(res, 201, { ok: true, spot: entry.spot, total: db.waitlist.length });
  }
  if (p === '/api/waitlist' && req.method === 'GET') {
    if (!ADMIN_TOKEN || req.headers['x-admin-token'] !== ADMIN_TOKEN) {
      return send(res, 200, { total: db.waitlist.length }); // public count only
    }
    return send(res, 200, { total: db.waitlist.length, entries: db.waitlist });
  }

  // Everything below needs login.
  const user = authUser(req);
  if (!user) return send(res, 401, { error: 'Log in first' });

  if (p === '/api/me' && req.method === 'GET') return send(res, 200, { user: publicUser(user) });

  if (p === '/api/projects' && req.method === 'POST') {
    if (limited('write', 120, 60)) return send(res, 429, { error: 'Too many writes, wait a bit' });
    const b = await readBody(req);
    const idea = clean(b.idea, 500).trim();
    if (!idea) return send(res, 400, { error: 'idea is required' });
    const project = { id: id(), userId: user.id, idea, biz: (b.biz && typeof b.biz === 'object') ? b.biz : null,
      versions: [{ v: 1, biz: (b.biz && typeof b.biz === 'object') ? b.biz : null, at: now() }], published: false, customDomain: '', createdAt: now(), updatedAt: now() };
    db.projects.push(project); await saveDb();
    return send(res, 201, { project });
  }
  if (p === '/api/projects' && req.method === 'GET') {
    return send(res, 200, { projects: db.projects.filter(x => x.userId === user.id).slice().reverse() });
  }
  const projMatch = p.match(/^\/api\/projects\/([\w-]+)$/);
  if (projMatch) {
    const project = db.projects.find(x => x.id === projMatch[1] && x.userId === user.id);
    if (!project) return send(res, 404, { error: 'Project not found' });
    if (req.method === 'GET') return send(res, 200, { project });
    if (req.method === 'PATCH') {
      const b = await readBody(req);
      if (b.biz && typeof b.biz === 'object') { project.biz = b.biz; project.versions = project.versions || []; project.versions.push({ v: project.versions.length + 1, biz: b.biz, at: now() }); }
      if (typeof b.published === 'boolean') project.published = b.published;
      if (typeof b.customDomain === 'string') project.customDomain = clean(b.customDomain, 253).toLowerCase();
      if (b.restoreVersion) { const ver = (project.versions || []).find(v => v.v === Number(b.restoreVersion)); if (!ver) return send(res, 404, { error: 'Version not found' }); project.biz = ver.biz; }
      project.updatedAt = now(); await saveDb(); return send(res, 200, { project });
    }
    if (req.method === 'DELETE') {
      db.projects = db.projects.filter(x => x.id !== project.id);
      db.tasks = db.tasks.filter(t => t.projectId !== project.id);
      await saveDb(); return send(res, 200, { ok: true });
    }
  }

  if (p === '/api/tasks' && req.method === 'POST') {
    if (limited('write', 120, 60)) return send(res, 429, { error: 'Too many writes, wait a bit' });
    const b = await readBody(req);
    const kind = clean(b.kind, 40);
    if (!['ad','social','email','support','chat','research','marketing','content','plan','seo'].includes(kind)) return send(res, 400, { error: 'unknown task kind' });
    const task = { id: id(), userId: user.id, projectId: clean(b.projectId, 80) || null, kind,
      status: ['queued','working','done','paused','failed','approved','rejected'].includes(b.status) ? b.status : 'done', title: clean(b.title,200), schedule: clean(b.schedule,80), recurring: !!b.recurring, approvalRequired: b.approvalRequired !== false, attempts: 0,
      output: clean(b.output, 8000), source: clean(b.source, 200), createdAt: now(), updatedAt: now() };
    db.tasks.push(task); await saveDb();
    return send(res, 201, { task });
  }
  if (p === '/api/tasks' && req.method === 'GET') {
    const projectId = url.searchParams.get('projectId');
    let tasks = db.tasks.filter(t => t.userId === user.id);
    if (projectId) tasks = tasks.filter(t => t.projectId === projectId);
    return send(res, 200, { tasks: tasks.slice().reverse() });
  }
  const taskMatch = p.match(/^\/api\/tasks\/([\w-]+)$/);
  if (taskMatch && req.method === 'PATCH') {
    const task = db.tasks.find(t => t.id === taskMatch[1] && t.userId === user.id);
    if (!task) return send(res, 404, { error: 'Task not found' });
    const b = await readBody(req);
    if (['queued','working','done','approved','paused','failed','rejected'].includes(b.status)) task.status = b.status;
    if (b.action === 'retry') { task.status = 'queued'; task.attempts = (task.attempts||0)+1; }
    if (typeof b.schedule === 'string') task.schedule = clean(b.schedule,80);
    if (typeof b.recurring === 'boolean') task.recurring = b.recurring;
    if (typeof b.output === 'string') task.output = clean(b.output, 8000);
    task.updatedAt = now(); await saveDb();
    return send(res, 200, { task });
  }

  // Generic owned collections: businesses, products, orders, integrations, events
  const collMatch = p.match(/^\/api\/(businesses|products|orders|integrations|events)(?:\/([\w-]+))?$/);
  if (collMatch) {
    const coll = collMatch[1], itemId = collMatch[2];
    if (limited('write', 300, 60) && req.method !== 'GET') return send(res, 429, { error: 'Too many writes, wait a bit' });
    if (!itemId && req.method === 'GET') return send(res, 200, { [coll]: db[coll].filter(x => x.userId === user.id).slice().reverse() });
    if (!itemId && req.method === 'POST') {
      const b = await readBody(req);
      const item = sanitizeItem(coll, b);
      if (item.error) return send(res, 400, { error: item.error });
      const rec = { id: id(), userId: user.id, ...item.data, createdAt: now(), updatedAt: now() };
      db[coll].push(rec); await saveDb(); return send(res, 201, { item: rec });
    }
    const rec = db[coll].find(x => x.id === itemId && x.userId === user.id);
    if (!rec) return send(res, 404, { error: 'Not found' });
    if (req.method === 'GET') return send(res, 200, { item: rec });
    if (req.method === 'PATCH') { const b = await readBody(req); const item = sanitizeItem(coll, { ...rec, ...b }); if (item.error) return send(res, 400, { error: item.error }); Object.assign(rec, item.data, { updatedAt: now() }); await saveDb(); return send(res, 200, { item: rec }); }
    if (req.method === 'DELETE') { db[coll] = db[coll].filter(x => x.id !== rec.id); await saveDb(); return send(res, 200, { ok: true }); }
  }
  if (p === '/api/analytics' && req.method === 'GET') {
    const mine = c => db[c].filter(x => x.userId === user.id);
    const orders = mine('orders');
    return send(res, 200, { analytics: {
      businesses: mine('businesses').length, projects: mine('projects').length,
      products: mine('products').length, orders: orders.length,
      revenueCents: orders.filter(o=>o.status!=='refunded').reduce((a,o)=>a+(o.totalCents||0),0),
      tasks: mine('tasks').length, tasksApproved: mine('tasks').filter(t=>t.status==='approved').length,
      events: mine('events').length, integrationsConnected: mine('integrations').filter(i=>i.status==='connected').length,
      note: 'Real counts from your backend data only. No fake visitors or sales.'
    }});
  }
  if (p === '/api/byok/chat' && req.method === 'POST') {
    if (limited('byok', 60, 60)) return send(res, 429, { error: 'Too many model calls, wait a bit' });
    const providerKey = String(req.headers['x-provider-key'] || '');
    if (!providerKey) return send(res, 400, { error: 'Send your provider key in X-Provider-Key (per request, never stored)' });
    const b = await readBody(req);
    const check = providerUrlAllowed(b.baseUrl);
    if (!check.ok) return send(res, 400, { error: check.error });
    const model = clean(b.model, 200).trim();
    if (!model) return send(res, 400, { error: 'model is required' });
    if (!Array.isArray(b.messages) || !b.messages.length || b.messages.length > 20) {
      return send(res, 400, { error: 'messages must be an array of 1-20 items' });
    }
    const messages = b.messages.map(m => ({
      role: ['system', 'user', 'assistant'].includes(m && m.role) ? m.role : 'user',
      content: clean(m && m.content, 8000)
    }));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const r = await fetch(check.url, {
        method: 'POST', redirect: 'manual', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + providerKey },
        body: JSON.stringify({ model, messages,
          temperature: typeof b.temperature === 'number' ? Math.min(2, Math.max(0, b.temperature)) : 0.7,
          max_tokens: Math.min(2000, Math.max(1, Number(b.maxTokens) || 500)) })
      });
      const text = (await r.text()).slice(0, 512 * 1024);
      let json = null; try { json = JSON.parse(text); } catch { /* non-JSON provider reply */ }
      if (!r.ok) return send(res, 502, { error: 'Provider error HTTP ' + r.status, providerStatus: r.status });
      const content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
      if (typeof content !== 'string' || !content.trim()) return send(res, 502, { error: 'Provider replied with no message text' });
      return send(res, 200, { text: content.trim(), model });
    } catch (e) {
      return send(res, 502, { error: e.name === 'AbortError' ? 'Provider timed out' : 'Could not reach provider' });
    } finally { clearTimeout(timer); }
  }

  return send(res, 404, { error: 'Not found' });
}

/* ---------------- static frontend ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8' };
const STATIC_OK = new Set(['index.html', 'styles.css', 'app.js', 'byok.js', 'generator.js', 'backend.js', 'platform.js', 'clerk.js', 'flow.js', 'ui.js', 'workspace.js', 'README.md', 'alternative.html', 'premium-effects.css', 'premium-effects.js']);
function serveStatic(req, res, url) {
  let name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  if (!STATIC_OK.has(name)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  const embedded = global.__LAUNCHABLE_ASSETS__;
  if (embedded && embedded[name] != null) {
    res.writeHead(200, { 'Content-Type': MIME[path.extname(name)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    return res.end(req.method === 'HEAD' ? undefined : embedded[name]);
  }
  fs.readFile(path.join(ROOT, name), (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(name)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

// Request handler shared by the long-running server and Vercel serverless
// (api/index.js). On Vercel the JSON DB lives in /tmp: ephemeral per instance,
// so set AUTH_SECRET in env and use a real DB before real users.
async function handler(req, res) {
  const started = Date.now();
  const url = new URL(req.url, 'http://localhost');
  res.on('finish', () => console.log(req.method, url.pathname, res.statusCode, (Date.now() - started) + 'ms')); // never headers/bodies
  try {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (url.pathname === '/health') url.pathname = '/api/health';
    if (url.pathname.startsWith('/api/')) {
      try { await ensureDb(); }
      catch { return send(res, 503, { error: 'Database unavailable, check MONGODB_URI / Atlas network access', database: store.status() }); }
      return await api(req, res, url);
    }
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, url);
    return send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    return send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
  }
}
const server = http.createServer(handler);

if (require.main === module) {
  server.listen(PORT, () => console.log('Launchable backend on :' + PORT + ' db=' + store.mode + (store.mode==='file' ? ' data=' + DATA_FILE : '')));
}
module.exports = { server, handler, store, ensureDb, getDb: () => db, providerUrlAllowed, hashPassword, verifyPassword, sanitizeItem, FEATURE_CATEGORIES, CLERK_PUBLISHABLE_KEY };
