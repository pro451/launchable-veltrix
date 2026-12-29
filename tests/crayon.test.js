const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const css=fs.readFileSync(__dirname+'/../styles.css','utf8');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
test('default minimal UI v5 restored, polish only, no crayon',()=>{
  assert.match(css,/UI v5 — minimal/); assert.match(css,/UI v5 polish/);
  assert.doesNotMatch(css,/crayon on paper|--crayon-|--wobble/);
  assert.match(html,/styles\.css\?v=minimal6/);
});
test('Clerk buttons instant visible in HTML',()=>{
  for(const p of ['github','google','email']) assert.match(html,new RegExp('data-clerk-provider="'+p+'"'));
  assert.doesNotMatch(html,/Loading Clerk/);
});
