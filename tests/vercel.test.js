'use strict';
const test=require('node:test'); const assert=require('node:assert');
const http=require('http'); const fs=require('fs'); const os=require('os'); const path=require('path');
process.env.DATA_FILE=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'launchable-vercel-')),'db.json');
process.env.AUTH_SECRET='test-secret-vercel-123456';
delete process.env.CLERK_PUBLISHABLE_KEY; // prove built-in default
const handler=require('../api/index.js');
const Clerk=require('../clerk.js');
let server,base;
test.before(async()=>{ server=http.createServer(handler); await new Promise(r=>server.listen(0,r)); base='http://127.0.0.1:'+server.address().port; });
test.after(()=>server.close());
async function call(p,opts={}){ const r=await fetch(base+p,{headers:{'Content-Type':'application/json',...(opts.headers||{})},...opts}); return {status:r.status,json:await r.json().catch(()=>({}))}; }

test('clerk default publishable key wired, resolve precedence',()=>{
  assert.ok(Clerk.validPublishableKey(Clerk.DEFAULT_PUBLISHABLE_KEY));
  assert.ok(Clerk.DEFAULT_PUBLISHABLE_KEY.startsWith('pk_test_'));
  const empty={getItem:()=>null};
  assert.equal(Clerk.resolve(empty),Clerk.DEFAULT_PUBLISHABLE_KEY);
  assert.equal(Clerk.resolve(empty,'pk_live_backend123456'),'pk_live_backend123456');
  const saved={getItem:()=>'pk_live_saved1234567'};
  assert.equal(Clerk.resolve(saved,'pk_live_backend123456'),'pk_live_saved1234567');
  assert.equal(Clerk.resolve(empty,'sk_live_nope123456'),Clerk.DEFAULT_PUBLISHABLE_KEY);
});
test('vercel handler serves health + config with default clerk key',async()=>{
  let r=await call('/api/health'); assert.equal(r.status,200); assert.equal(r.json.ok,true);
  r=await call('/api/config'); assert.equal(r.status,200);
  assert.equal(r.json.clerkPublishableKey,Clerk.DEFAULT_PUBLISHABLE_KEY);
  assert.equal(r.json.auth,'clerk-or-local');
});
test('vercel handler signup + authed project roundtrip',async()=>{
  let r=await call('/api/auth/signup',{method:'POST',body:JSON.stringify({email:'vex@example.com',password:'password123'})});
  assert.equal(r.status,201); assert.ok(r.json.token);
  r=await call('/api/projects',{method:'POST',headers:{Authorization:'Bearer '+r.json.token},body:JSON.stringify({idea:'banana shop'})});
  assert.equal(r.status,201); assert.equal(r.json.project.idea,'banana shop');
});
test('vercel.json rewrites api to function, bodyParser off',()=>{
  const v=JSON.parse(fs.readFileSync(path.join(__dirname,'..','vercel.json'),'utf8'));
  assert.ok(v.rewrites.some(r=>r.source==='/api/(.*)'&&r.destination==='/api/index.js'));
  assert.equal(handler.config.api.bodyParser,false);
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  assert.ok(html.includes('Clerk auth (on by default)'));
});
