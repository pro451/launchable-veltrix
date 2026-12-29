const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const css=fs.readFileSync(__dirname+'/../styles.css','utf8');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
test('crayon UI v6: paper, wobbly borders, crayon colors, stickers',()=>{
  assert.match(css,/UI v6 — crayon on paper/);
  assert.match(css,/--bg:#fdf6e3/); assert.match(css,/--wobble:/);
  assert.match(css,/--crayon-red:#e4572e/); assert.match(css,/repeating-linear-gradient/);
  assert.match(css,/\.sec-tag\{[^}]*rotate\(-3deg\)/);
  assert.match(html,/styles\.css\?v=crayon6/);
});
test('Clerk buttons instant visible in HTML',()=>{
  for(const p of ['github','google','email']) assert.match(html,new RegExp('data-clerk-provider="'+p+'"'));
  assert.match(css,/\.auth-btn\{/);
  assert.doesNotMatch(html,/Loading Clerk/);
});
