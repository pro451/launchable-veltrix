'use strict';
const test = require('node:test');
const assert = require('node:assert');
const G = require('../generator.js');

test('banana idea -> shop template, named business', () => {
  const b = G.generate('sell bananas to the world');
  assert.strictEqual(b.category, 'shop');
  assert.match(b.name, /Bananas/);
  assert.strictEqual(b.items.length, 3);
  assert.ok(b.slug.length > 0);
});

test('category detection across templates', () => {
  assert.strictEqual(G.detectCategory('a coffee bakery for early risers'), 'food');
  assert.strictEqual(G.detectCategory('dog training coach in my city'), 'service');
  assert.strictEqual(G.detectCategory('an ai agent security tool'), 'software');
  assert.strictEqual(G.detectCategory('teach a music course online'), 'creator');
  assert.strictEqual(G.detectCategory('something entirely new'), 'general');
});

test('empty idea falls back, never crashes', () => {
  const b = G.generate('');
  assert.ok(b.name && b.headline && b.faqs.length === 3);
});

test('generated copy reads like a real business, no demo wording', () => {
  const b = G.generate('sell shoes');
  const copy = JSON.stringify(b);
  assert.doesNotMatch(copy, /\bdemo\b|simulated|placeholder/i);
  assert.match(b.faqs[0][1], /Launchable/);
});

test('task outputs are drafts, never sent/posted claims', () => {
  const b = G.generate('sell bananas to the world');
  for (const kind of ['ad', 'social', 'email', 'support']) {
    const out = G.taskOutput(kind, b);
    assert.match(out, /draft|not launched|not posted|not sent/i, kind);
    assert.ok(out.includes(b.name) || kind === 'support', kind);
  }
});

test('vex chat routes commands to tasks deterministically', () => {
  const b = G.generate('sell bananas to the world');
  assert.strictEqual(G.vexReply('make an ad', b).task, 'ad');
  assert.strictEqual(G.vexReply('write a post please', b).task, 'social');
  assert.strictEqual(G.vexReply('draft the email', b).task, 'email');
  assert.strictEqual(G.vexReply('answer that customer', b).task, 'support');
  assert.strictEqual(G.vexReply('what is the price', b).task, null);
  assert.strictEqual(G.vexReply('make an ad', b).text, G.vexReply('make an ad', b).text);
});
