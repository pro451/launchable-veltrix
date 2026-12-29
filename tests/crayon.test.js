const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const css=fs.readFileSync(__dirname+'/../styles.css','utf8');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
test('crayon UI v7 paper wobbly stickers clean',()=>{
  assert.match(css,/crayon on paper/); assert.match(css,/UI v7 — crayon polish/);
  assert.match(css,/--crayon-red/); assert.match(css,/--wobble/);
  assert.match(html,/styles\.css\?v=crayon7/);
});
test('Clerk buttons instant visible in HTML',()=>{
  for(const p of ['github','google','email']) assert.match(html,new RegExp('data-clerk-provider="'+p+'"'));
  assert.doesNotMatch(html,/Loading Clerk/);
});
