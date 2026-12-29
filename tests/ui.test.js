'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('UI v3 dashboard shell: sidebar, overview, gallery, chart, palette', () => {
  const html = read('index.html');
  for (const id of ['sidebar', 'overview', 'kpi-tasks', 'momentum-bars', 'gallery', 'palette', 'clerk-signin'])
    assert.ok(html.includes(id), id);
  assert.ok(html.includes('ui.js'));
});

test('no demo/mock/fake wording in user-facing frontend', () => {
  for (const f of ['index.html', 'app.js', 'generator.js', 'platform.js', 'byok.js', 'backend.js', 'ui.js', 'flow.js']) {
    assert.doesNotMatch(read(f), /\bdemo\b|\bmock\b|\bfake\b/i, f);
  }
});

test('connect buttons for external accounts, clerk default wired', () => {
  const platform = read('platform.js');
  assert.ok(platform.includes('Connect ') && platform.includes('urls'));
  assert.match(read('clerk.js'), /DEFAULT_PUBLISHABLE_KEY='pk_test_/);
  assert.ok(read('index.html').includes('Connect to go further'));
});
