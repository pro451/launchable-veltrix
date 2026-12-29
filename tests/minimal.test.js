const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const css=fs.readFileSync(__dirname+'/../styles.css','utf8');
const pkg=JSON.parse(fs.readFileSync(__dirname+'/../package.json','utf8'));
test('minimal UI v5: white/black/one accent, decoration off',()=>{
  assert.match(css,/UI v5 — minimal/);
  assert.match(css,/--bg:#ffffff/); assert.match(css,/--accent:#2563eb/);
  assert.match(css,/\.grain,\.aurora,\.marquee\{display:none/);
  assert.match(css,/\.smash\{[^}]*box-shadow:none/);
});
test('npm package: bin, files, not private, 1.0.0',()=>{
  assert.strictEqual(pkg.version,'1.0.0'); assert.ok(!pkg.private);
  assert.strictEqual(pkg.bin.launchable,'bin/launchable.js');
  assert.ok(pkg.files.includes('bin')&&pkg.files.includes('server.js'));
  assert.ok(fs.existsSync(__dirname+'/../bin/launchable.js'));
});
