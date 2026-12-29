'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const BK = require('../backend.js');
const { providerUrlAllowed, hashPassword, verifyPassword } = require('../server.js');

let proc, base, dataFile, provider, providerBase, providerSeenKey;
const SECRET_KEY = 'sk-test-secret-never-store-me-1234';

before(async () => {
  provider = http.createServer((req, res) => {
    providerSeenKey = req.headers.authorization;
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'Vex draft via proxy' } }] }));
    });
  });
  await new Promise(r => provider.listen(0, '127.0.0.1', r));
  providerBase = 'http://127.0.0.1:' + provider.address().port + '/v1';

  dataFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'launchable-')), 'db.json');
  const port = 18900 + Math.floor(Math.random() * 500);
  base = 'http://127.0.0.1:' + port;
  proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), DATA_FILE: dataFile,
      AUTH_SECRET: 'test-secret', ALLOW_LOCAL_PROVIDER: '1', ADMIN_TOKEN: 'admintest' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base + '/api/health'); if (r.ok) return; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});
after(() => { if (proc) proc.kill(); if (provider) provider.close(); });

async function call(pathname, opts = {}) {
  const r = await fetch(base + pathname, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: 'Bearer ' + opts.token } : {}), ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  return { status: r.status, json: await r.json().catch(() => ({})), headers: r.headers };
}

test('health + CORS', async () => {
  const r = await call('/api/health');
  assert.equal(r.status, 200); assert.equal(r.json.ok, true);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
});

test('password hashing', () => {
  const h = hashPassword('correct horse');
  assert.ok(!h.includes('correct'));
  assert.ok(verifyPassword('correct horse', h));
  assert.ok(!verifyPassword('wrong', h));
});

test('auth, projects, tasks, waitlist flow', async () => {
  let r = await call('/api/projects');
  assert.equal(r.status, 401);
  r = await call('/api/auth/signup', { method: 'POST', body: { email: 'a@example.com', password: 'short' } });
  assert.equal(r.status, 400);
  r = await call('/api/auth/signup', { method: 'POST', body: { email: 'A@Example.com', password: 'password123' } });
  assert.equal(r.status, 201);
  const token = r.json.token;
  assert.ok(token && r.json.user.email === 'a@example.com');
  r = await call('/api/auth/signup', { method: 'POST', body: { email: 'a@example.com', password: 'password123' } });
  assert.equal(r.status, 409);
  r = await call('/api/auth/login', { method: 'POST', body: { email: 'a@example.com', password: 'wrongpass' } });
  assert.equal(r.status, 401);
  r = await call('/api/auth/login', { method: 'POST', body: { email: 'a@example.com', password: 'password123' } });
  assert.equal(r.status, 200);

  r = await call('/api/projects', { method: 'POST', token, body: { idea: 'sell bananas', biz: { name: 'Bananas Studio' } } });
  assert.equal(r.status, 201);
  const projectId = r.json.project.id;
  r = await call('/api/projects', { token });
  assert.equal(r.json.projects.length, 1);
  r = await call('/api/tasks', { method: 'POST', token, body: { kind: 'ad', projectId, output: 'draft ad', source: 'demo' } });
  assert.equal(r.status, 201);
  const taskId = r.json.task.id;
  r = await call('/api/tasks/' + taskId, { method: 'PATCH', token, body: { status: 'approved' } });
  assert.equal(r.json.task.status, 'approved');
  r = await call('/api/tasks?projectId=' + projectId, { token });
  assert.equal(r.json.tasks.length, 1);

  // other user cannot see project
  r = await call('/api/auth/signup', { method: 'POST', body: { email: 'b@example.com', password: 'password123' } });
  const token2 = r.json.token;
  r = await call('/api/projects/' + projectId, { token: token2 });
  assert.equal(r.status, 404);

  r = await call('/api/waitlist', { method: 'POST', body: { email: 'w@example.com', idea: 'bananas' } });
  assert.equal(r.status, 201); assert.equal(r.json.spot, 1);
  r = await call('/api/waitlist', { method: 'POST', body: { email: 'w@example.com' } });
  assert.equal(r.json.spot, 1); assert.equal(r.json.total, 1);
  r = await call('/api/waitlist');
  assert.deepEqual(r.json, { total: 1 }); // no emails leaked publicly
});

test('BYOK proxy forwards key per-request and never stores it', async () => {
  let r = await call('/api/auth/login', { method: 'POST', body: { email: 'a@example.com', password: 'password123' } });
  const token = r.json.token;
  r = await call('/api/byok/chat', { method: 'POST', token,
    headers: { 'X-Provider-Key': SECRET_KEY },
    body: { baseUrl: providerBase, model: 'test-model', messages: [{ role: 'user', content: 'hi' }] } });
  assert.equal(r.status, 200);
  assert.equal(r.json.text, 'Vex draft via proxy');
  assert.equal(providerSeenKey, 'Bearer ' + SECRET_KEY);
  const dbText = fs.readFileSync(dataFile, 'utf8');
  assert.ok(!dbText.includes(SECRET_KEY), 'provider key must not be in DB');
  assert.ok(!dbText.includes('password123'), 'plaintext password must not be in DB');
  // missing key + SSRF guards
  r = await call('/api/byok/chat', { method: 'POST', token, body: { baseUrl: providerBase, model: 'm', messages: [{ role: 'user', content: 'x' }] } });
  assert.equal(r.status, 400);
  assert.equal(providerUrlAllowed('https://169.254.169.254/latest').ok, false);
  assert.equal(providerUrlAllowed('http://api.openai.com/v1').ok, false);
  assert.equal(providerUrlAllowed('https://api.openai.com/v1').ok, true);
});

test('frontend backend client config', () => {
  assert.equal(BK.normalizeUrl('https://x.onrender.com/'), 'https://x.onrender.com');
  assert.equal(BK.normalizeUrl('http://evil.example.com'), '');
  assert.equal(BK.normalizeUrl('http://localhost:8787'), 'http://localhost:8787');
  const store = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; }, removeItem() { this.v = null; } };
  BK.save(store, { url: 'https://x.onrender.com', token: 't', email: 'a@example.com' });
  assert.equal(BK.load(store).email, 'a@example.com');
  BK.clear(store); assert.equal(BK.load(store), null);
});

test('static frontend served, server files not exposed', async () => {
  let r = await fetch(base + '/');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Backend account/);
  r = await fetch(base + '/server.js');
  assert.equal(r.status, 404);
  r = await fetch(base + '/../server.js');
  assert.equal(r.status, 404);
});
