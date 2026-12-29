'use strict';
const test = require('node:test');
const assert = require('node:assert');
const B = require('../byok.js');
const G = require('../generator.js');

const cfg = { provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1/', model: 'openai/gpt-4o-mini', apiKey: 'sk-test-1234567890' };

test('providers include any-key options incl custom + local ollama', () => {
  const ids = B.PROVIDERS.map(p => p.id);
  for (const id of ['openai', 'openrouter', 'groq', 'together', 'mistral', 'ollama', 'custom']) assert.ok(ids.includes(id), id);
});

test('validate: https ok, http remote rejected, localhost http ok, creds in URL rejected', () => {
  assert.strictEqual(B.validateConfig(cfg).ok, true);
  assert.strictEqual(B.validateConfig({ ...cfg, baseUrl: 'http://api.example.com/v1' }).ok, false);
  assert.strictEqual(B.validateConfig({ ...cfg, baseUrl: 'http://localhost:11434/v1', apiKey: 'ollama' }).ok, true);
  assert.strictEqual(B.validateConfig({ ...cfg, baseUrl: 'https://user:pass@api.example.com/v1' }).ok, false);
  assert.strictEqual(B.validateConfig({ ...cfg, apiKey: '' }).ok, false);
  assert.strictEqual(B.validateConfig({ ...cfg, model: ' ' }).ok, false);
});

test('normalize strips trailing slash and /chat/completions', () => {
  assert.strictEqual(B.normalizeBaseUrl('https://x.test/v1///'), 'https://x.test/v1');
  assert.strictEqual(B.normalizeBaseUrl('https://x.test/v1/chat/completions'), 'https://x.test/v1');
});

test('request goes only to chosen base URL with bearer key', () => {
  const req = B.buildChatRequest(cfg, [{ role: 'user', content: 'hi' }]);
  assert.strictEqual(req.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.strictEqual(req.options.headers.Authorization, 'Bearer sk-test-1234567890');
  const body = JSON.parse(req.options.body);
  assert.strictEqual(body.model, 'openai/gpt-4o-mini');
  assert.ok(!JSON.stringify(body).includes('sk-test'), 'key must not be in body');
});

test('maskKey never reveals full key', () => {
  assert.ok(!B.maskKey(cfg.apiKey).includes('test-1234'));
  assert.match(B.maskKey(cfg.apiKey), /7890$/);
  assert.strictEqual(B.maskKey(''), 'no key');
});

test('parseChatResponse handles string, parts, junk', () => {
  assert.strictEqual(B.parseChatResponse({ choices: [{ message: { content: ' hello ' } }] }), 'hello');
  assert.strictEqual(B.parseChatResponse({ choices: [{ message: { content: [{ text: 'a' }, { text: 'b' }] } }] }), 'ab');
  assert.strictEqual(B.parseChatResponse({}), null);
  assert.strictEqual(B.parseChatResponse(null), null);
});

test('chat uses injected fetch, surfaces auth + CORS errors honestly', async () => {
  const okFetch = async (url, opts) => {
    assert.strictEqual(url, 'https://openrouter.ai/api/v1/chat/completions');
    return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'OK' } }] }) };
  };
  assert.strictEqual(await B.chat(cfg, [{ role: 'user', content: 'x' }], okFetch), 'OK');
  assert.deepStrictEqual(await B.testConnection(cfg, okFetch), { ok: true, reply: 'OK' });
  const authFetch = async () => ({ ok: false, status: 401, text: async () => '{}' });
  await assert.rejects(() => B.chat(cfg, [], authFetch), /rejected the key/);
  const corsFetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(() => B.chat(cfg, [], corsFetch), /CORS/);
});

test('storage roundtrip + clear, invalid stored config ignored', () => {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  assert.strictEqual(B.loadConfig(storage), null);
  assert.strictEqual(B.saveConfig(storage, cfg).ok, true);
  assert.strictEqual(B.loadConfig(storage).model, cfg.model);
  B.clearConfig(storage);
  assert.strictEqual(B.loadConfig(storage), null);
  mem.set(B.STORAGE_KEY, '{"baseUrl":"http://evil.test","model":"m","apiKey":"k"}');
  assert.strictEqual(B.loadConfig(storage), null);
});

test('taskPrompt is draft-only and business-specific', () => {
  const biz = G.generate('sell bananas to the world');
  for (const kind of ['ad', 'social', 'email', 'support']) {
    const msgs = B.taskPrompt(kind, biz);
    assert.match(msgs[0].content, /Never claim anything was sent/);
    assert.ok(msgs[1].content.includes(biz.name), kind);
  }
});
