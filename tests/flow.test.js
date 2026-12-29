'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Flow = require('../flow.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('stepper order: 1 Account 2 Tell Vex 3 API key 4 Launch', () => {
  assert.deepEqual(Flow.STEPS.map((s) => s.label), ['Account', 'Tell Vex', 'API key', 'Launch']);
  const html = read('index.html');
  const labels = [...html.matchAll(/data-flow-nav="(\d)"><span class="step-num">\d<\/span> ([^<]+)</g)]
    .map((m) => [m[1], m[2]]);
  assert.deepEqual(labels, [['1', 'Account'], ['2', 'Tell Vex'], ['3', 'API key'], ['4', 'Launch']]);
  for (const id of ['flow-clerk-signin', 'flow-local-form', 'flow-task', 'flow-byok-slot', 'flow-launch', 'new-launch-btn'])
    assert.ok(html.includes(id), id);
  assert.ok(html.indexOf('id="flow"') < html.indexOf('id="overview"'), 'flow is first page, dashboard after');
  assert.ok(html.includes('flow.js'));
});

test('gate: cannot advance past account/task/key without passing each step', () => {
  const s = Flow.defaultState();
  assert.equal(Flow.canAdvance(s, {}), false);
  s.auth = { method: 'clerk', label: 'Clerk account', email: 'a@b.c' };
  assert.equal(Flow.canAdvance(s, {}), true);
  s.step = 2;
  assert.equal(Flow.canAdvance(s, {}), false);
  s.task = 'sell bananas to the world';
  assert.equal(Flow.canAdvance(s, {}), true);
  s.step = 3;
  assert.equal(Flow.canAdvance(s, { hasKey: false }), false);
  assert.equal(Flow.canAdvance(s, { hasKey: true }), true);
  s.keySkipped = true;
  assert.equal(Flow.canAdvance(s, { hasKey: false }), true);
  s.step = 4;
  assert.equal(Flow.canAdvance(s, {}), true);
});

test('normalize clamps to unlocked step and never stores secrets', () => {
  assert.equal(Flow.normalize({ step: 4 }).step, 1);
  assert.equal(Flow.normalize({ step: 4, auth: { method: 'local' } }).step, 2);
  assert.equal(Flow.normalize({ step: 3, auth: { method: 'clerk' }, task: 'bakery' }).step, 3);
  const storage = mem();
  Flow.save(storage, { step: 4, auth: { method: 'clerk', email: 'a@b.c', password: 'nope' },
    task: 'bakery', apiKey: 'sk-secret', completed: true });
  const raw = storage.getItem(Flow.KEY);
  assert.doesNotMatch(raw, /nope|sk-secret/);
  assert.equal(Flow.load(storage).completed, true);
});

test('local auth fallback backend url by host', () => {
  assert.equal(Flow.defaultBackendUrl({ hostname: 'launchable-veltrix.vercel.app', origin: 'https://launchable-veltrix.vercel.app' }),
    'https://launchable-veltrix.vercel.app');
  assert.equal(Flow.defaultBackendUrl({ hostname: 'localhost', origin: 'http://localhost:8787' }), 'http://localhost:8787');
  assert.equal(Flow.defaultBackendUrl({ hostname: 'pro451.github.io', origin: 'https://pro451.github.io' }),
    'https://launchable-veltrix.vercel.app');
});

test('clerk announces sign-in to flow, dashboard hidden until flow done', () => {
  assert.match(read('clerk.js'), /launchable:clerk/);
  assert.match(read('platform.js'), /flow-clerk-signin/);
  const css = read('styles.css');
  assert.match(css, /body\.flow-gate main>\*:not\(\.flow\)\{display:none\}/);
  assert.match(css, /body\.flow-done \.flow\{display:none\}/);
  assert.doesNotMatch(read('flow.js'), /\bdemo\b|\bmock\b|\bfake\b/i);
});
