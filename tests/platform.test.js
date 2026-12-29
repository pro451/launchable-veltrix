'use strict';
const {test,before,after}=require('node:test'); const assert=require('node:assert');
const fs=require('fs'),os=require('os'),path=require('path'); const {spawn}=require('child_process');
const Clerk=require('../clerk.js'); const {sanitizeItem,FEATURE_CATEGORIES}=require('../server.js');
let proc,base;
before(async()=>{ const dataFile=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'launchable-p-')),'db.json');
  const port=19400+Math.floor(Math.random()*400); base='http://127.0.0.1:'+port;
  proc=spawn(process.execPath,[path.join(__dirname,'..','server.js')],{env:{...process.env,PORT:String(port),DATA_FILE:dataFile,AUTH_SECRET:'test-secret-123456',CLERK_PUBLISHABLE_KEY:'pk_test_example123456'},stdio:'ignore'});
  for(let i=0;i<50;i++){ try{const r=await fetch(base+'/api/health'); if(r.ok)return;}catch{} await new Promise(r=>setTimeout(r,100)); }
  throw new Error('no server'); });
after(()=>proc&&proc.kill());
async function call(p,opts={}){ const r=await fetch(base+p,{method:opts.method||'GET',headers:{'Content-Type':'application/json',...(opts.token?{Authorization:'Bearer '+opts.token}:{})},body:opts.body?JSON.stringify(opts.body):undefined});
  return {status:r.status,json:await r.json().catch(()=>({}))}; }

test('13 categories, connect-required honest',()=>{ assert.equal(FEATURE_CATEGORIES.length,13);
  assert.equal(FEATURE_CATEGORIES.find(c=>c.id==='phone').status,'connect-required');
  assert.equal(FEATURE_CATEGORIES.find(c=>c.id==='commerce').status,'connect-required'); });
test('clerk publishable only, secret rejected',()=>{ assert.ok(Clerk.validPublishableKey('pk_test_abc1234567'));
  assert.ok(!Clerk.validPublishableKey('sk_test_abc1234567'));
  const store={m:{},getItem(k){return this.m[k]},setItem(k,v){this.m[k]=v},removeItem(k){delete this.m[k]}};
  assert.throws(()=>Clerk.save(store,'sk_live_secret123'),/SECRET/);
  Clerk.save(store,'pk_live_abc1234567'); assert.equal(Clerk.load(store),'pk_live_abc1234567'); });
test('sanitize checkout https only, integration provider allowlist',()=>{
  assert.equal(sanitizeItem('products',{title:'x',checkoutUrl:'http://evil.example'}).data.checkoutUrl,'');
  assert.equal(sanitizeItem('products',{title:'x',checkoutUrl:'https://buy.stripe.com/abc'}).data.checkoutUrl,'https://buy.stripe.com/abc');
  assert.ok(sanitizeItem('integrations',{provider:'nope'}).error); });
test('platform APIs businesses/products/orders/integrations/analytics/config',async()=>{
  let r=await call('/api/config'); assert.equal(r.json.clerkPublishableKey,'pk_test_example123456');
  assert.ok(!JSON.stringify(r.json).includes('sk_'));
  r=await call('/api/features'); assert.equal(r.json.categories.length,13);
  r=await call('/api/auth/signup',{method:'POST',body:{email:'p@example.com',password:'password123'}});
  const token=r.json.token; assert.ok(token);
  r=await call('/api/businesses',{method:'POST',token,body:{name:'Bananas Studio',idea:'sell bananas'}}); assert.equal(r.status,201);
  r=await call('/api/products',{method:'POST',token,body:{title:'Original',priceCents:1900,discountCode:'LAUNCH10',discountPct:10,checkoutUrl:'https://buy.stripe.com/abc'}});
  assert.equal(r.status,201); const pid=r.json.item.id;
  r=await call('/api/orders',{method:'POST',token,body:{productId:pid,totalCents:1710,status:'pending'}}); assert.equal(r.status,201);
  r=await call('/api/integrations',{method:'POST',token,body:{provider:'gmail',status:'connect-required'}}); assert.equal(r.status,201);
  r=await call('/api/tasks',{method:'POST',token,body:{kind:'social',title:'Weekly post',schedule:'Mon 09:00',recurring:true,status:'queued'}});
  assert.equal(r.status,201); const tid=r.json.task.id;
  r=await call('/api/tasks/'+tid,{method:'PATCH',token,body:{action:'retry'}});
  assert.equal(r.json.task.status,'queued'); assert.equal(r.json.task.attempts,1);
  r=await call('/api/tasks/'+tid,{method:'PATCH',token,body:{status:'paused'}}); assert.equal(r.json.task.status,'paused');
  r=await call('/api/projects',{method:'POST',token,body:{idea:'bananas',biz:{name:'V1'}}}); const proj=r.json.project.id;
  r=await call('/api/projects/'+proj,{method:'PATCH',token,body:{biz:{name:'V2'},published:true,customDomain:'example.com'}});
  assert.equal(r.json.project.versions.length,2); assert.equal(r.json.project.published,true);
  r=await call('/api/projects/'+proj,{method:'PATCH',token,body:{restoreVersion:1}});
  assert.equal(r.json.project.biz.name,'V1');
  r=await call('/api/analytics',{token}); assert.equal(r.json.analytics.products,1);
  assert.equal(r.json.analytics.revenueCents,1710); assert.equal(r.json.analytics.integrationsConnected,0);
  // ownership isolation
  r=await call('/api/auth/signup',{method:'POST',body:{email:'q@example.com',password:'password123'}});
  r=await call('/api/products/'+pid,{token:r.json.token}); assert.equal(r.status,404);
});
test('frontend has matrix, clerk, connect-required, no secret key field',()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  const js=fs.readFileSync(path.join(__dirname,'..','platform.js'),'utf8');
  assert.ok(html.includes('feature-matrix')&&html.includes('clerk-key')&&html.includes('connect-required'));
  assert.ok(js.includes('CATEGORIES')&&js.includes('vault')&&js.includes('logoSvg'));
  assert.ok(!html.includes('CLERK_SECRET'));
});
