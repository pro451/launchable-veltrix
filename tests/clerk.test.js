const test=require('node:test'); const assert=require('node:assert');
const fs=require('node:fs'); const path=require('node:path');
const Clerk=require('../clerk.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');

test('frontendApi decodes publishable key domain',()=>{
  assert.equal(Clerk.frontendApi(Clerk.DEFAULT_PUBLISHABLE_KEY),'quality-jackal-3769.clerk.accounts.dev');
  assert.equal(Clerk.scriptUrl(Clerk.DEFAULT_PUBLISHABLE_KEY),
    'https://quality-jackal-3769.clerk.accounts.dev/npm/@clerk/clerk-js@6/dist/clerk.browser.js');
  assert.equal(Clerk.frontendApi('pk_test_notbase64!!'),'');
  assert.equal(Clerk.frontendApi('sk_test_whatever123'),'');
});

test('loader uses data attribute + instance, never constructor or generic CDN',()=>{
  const src=read('clerk.js');
  assert.match(src,/data-clerk-publishable-key/);
  assert.match(src,/crossOrigin='anonymous'/);
  assert.ok(!src.includes('new window.Clerk'),'window.Clerk is an instance, not a constructor');
  assert.ok(!src.includes('cdn.jsdelivr.net'),'must load from Frontend API domain');
  assert.match(src,/launchable:clerk-error/);
});

test('flow fallback only on real error, with retry, no 6s timer',()=>{
  const flow=read('flow.js');
  assert.match(flow,/launchable:clerk-error/);
  assert.match(flow,/flow-clerk-retry/);
  assert.match(flow,/Loading Clerk sign-in/);
  assert.ok(!flow.includes('}, 6000)'),'short timer replaced still-loading sign-in');
});

test('index cache-busts clerk scripts',()=>{
  const html=read('index.html');
  assert.match(html,/clerk\.js\?v=/); assert.match(html,/flow\.js\?v=/);
});

test('core3 v6 + width overflow guard',()=>{const src=read('clerk.js');assert.match(src,/clerk-js@6/);assert.ok(!src.includes('clerk-js@5'));assert.match(src,/maxWidth:'440px'/);const css=read('styles.css');assert.match(css,/\.cl-rootBox/);assert.match(css,/overflow-wrap:anywhere/);});
