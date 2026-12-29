/* Launchable BYOK — bring your own key, any OpenAI-compatible provider.
   Key lives only in this browser (localStorage) and is sent only as an
   Authorization header to the base URL the user chose. No Launchable server
   exists in this demo, so nothing else can receive it.
   Pure helpers are exported for Node tests; network code takes fetchImpl. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LaunchableBYOK = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'launchable.byok.v1';

  var PROVIDERS = [
    { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', hint: 'platform.openai.com keys. Browser calls may be blocked by CORS on some plans.' },
    { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', hint: 'One key, many models. Browser-friendly CORS.' },
    { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', hint: 'Very fast open models.' },
    { id: 'together', label: 'Together', baseUrl: 'https://api.together.xyz/v1', model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', hint: 'Open models, OpenAI-compatible.' },
    { id: 'mistral', label: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', hint: 'Mistral La Plateforme keys.' },
    { id: 'ollama', label: 'Ollama (local)', baseUrl: 'http://localhost:11434/v1', model: 'llama3.1', hint: 'Runs on your machine. Key can be any text, e.g. ollama. Start Ollama with OLLAMA_ORIGINS set if the browser is blocked.' },
    { id: 'custom', label: 'Custom endpoint', baseUrl: '', model: '', hint: 'Any OpenAI-compatible /chat/completions endpoint.' }
  ];

  function providerById(id) {
    for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].id === id) return PROVIDERS[i];
    return PROVIDERS[PROVIDERS.length - 1];
  }

  function normalizeBaseUrl(raw) {
    var url = String(raw || '').trim().replace(/\/+$/, '');
    if (!url) return '';
    url = url.replace(/\/chat\/completions$/, '');
    return url;
  }

  function validateConfig(cfg) {
    cfg = cfg || {};
    var baseUrl = normalizeBaseUrl(cfg.baseUrl);
    var model = String(cfg.model || '').trim();
    var apiKey = String(cfg.apiKey || '').trim();
    var errors = [];
    if (!baseUrl) errors.push('Base URL is empty.');
    else {
      var parsed = null;
      try { parsed = new URL(baseUrl); } catch (e) { errors.push('Base URL is not a valid URL.'); }
      if (parsed) {
        var local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
        if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) {
          errors.push('Use https:// so your key is encrypted in transit (http is only allowed for localhost).');
        }
        if (parsed.username || parsed.password) errors.push('Do not put credentials inside the URL.');
      }
    }
    if (!model) errors.push('Model name is empty.');
    if (!apiKey) errors.push('API key is empty.');
    return { ok: errors.length === 0, errors: errors, config: { provider: cfg.provider || 'custom', baseUrl: baseUrl, model: model, apiKey: apiKey } };
  }

  function maskKey(key) {
    var k = String(key || '');
    if (!k) return 'no key';
    if (k.length <= 8) return '••••';
    return k.slice(0, 3) + '••••' + k.slice(-4);
  }

  function buildChatRequest(cfg, messages, opts) {
    opts = opts || {};
    return {
      url: normalizeBaseUrl(cfg.baseUrl) + '/chat/completions',
      options: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + String(cfg.apiKey || '').trim() },
        body: JSON.stringify({
          model: String(cfg.model || '').trim(),
          messages: messages,
          temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.7,
          max_tokens: opts.maxTokens || 500
        })
      }
    };
  }

  function parseChatResponse(json) {
    if (!json || typeof json !== 'object') return null;
    var choice = json.choices && json.choices[0];
    var content = choice && choice.message && choice.message.content;
    if (typeof content === 'string' && content.trim()) return content.trim();
    if (Array.isArray(content)) {
      var text = content.map(function (p) { return (p && (p.text || p.content)) || ''; }).join('').trim();
      if (text) return text;
    }
    return null;
  }

  function friendlyError(err, status) {
    if (status === 401 || status === 403) return 'Provider rejected the key (HTTP ' + status + '). Check the key and model access.';
    if (status === 404) return 'Endpoint or model not found (HTTP 404). Check base URL ends with /v1 and the model name exists.';
    if (status === 429) return 'Rate limited or out of credit (HTTP 429).';
    if (status) return 'Provider error HTTP ' + status + '.';
    return 'Could not reach the provider from the browser. This is often CORS: the provider must allow browser calls, or use OpenRouter / a local Ollama. Demo fallback still works.';
  }

  function chat(cfg, messages, fetchImpl, opts) {
    var v = validateConfig(cfg);
    if (!v.ok) return Promise.reject(new Error(v.errors.join(' ')));
    var req = buildChatRequest(v.config, messages, opts);
    var doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    if (!doFetch) return Promise.reject(new Error('No fetch available.'));
    return doFetch(req.url, req.options).then(function (res) {
      return res.text().then(function (text) {
        var json = null;
        try { json = JSON.parse(text); } catch (e) { /* non-JSON */ }
        if (!res.ok) throw new Error(friendlyError(null, res.status));
        var out = parseChatResponse(json);
        if (!out) throw new Error('Provider replied but with no message text.');
        return out;
      });
    }, function (err) { throw new Error(friendlyError(err, 0)); });
  }

  function testConnection(cfg, fetchImpl) {
    return chat(cfg, [{ role: 'user', content: 'Reply with exactly: OK' }], fetchImpl, { maxTokens: 8, temperature: 0 })
      .then(function (text) { return { ok: true, reply: text.slice(0, 80) }; });
  }

  function taskPrompt(kind, biz) {
    var item = biz.items[0];
    var asks = {
      ad: 'Write one short ad (max 45 words) for ' + item.title + ' at ' + item.price + '. Include audience and a call to action.',
      social: 'Write one launch social post (max 60 words) with 2 hashtags.',
      email: 'Write a launch email: subject line plus body under 90 words.',
      support: 'Write a friendly support reply (max 50 words) to a customer asking if ' + item.title + ' is available and what it costs.'
    };
    return [
      { role: 'system', content: 'You are Vex, the AI employee inside Launchable. You draft marketing copy for approval. Never claim anything was sent, posted, published or charged. Label output as a draft. Be sharp, specific, no hype filler.' },
      { role: 'user', content: 'Business: ' + biz.name + ' (' + biz.categoryLabel + '). Headline: ' + biz.headline + ' Offer: ' + item.title + ' — ' + item.blurb + ' ' + item.price + '. Task: ' + (asks[kind] || asks.ad) }
    ];
  }

  function saveConfig(storage, cfg) {
    var v = validateConfig(cfg);
    if (!v.ok) return v;
    storage.setItem(STORAGE_KEY, JSON.stringify(v.config));
    return v;
  }
  function loadConfig(storage) {
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var cfg = JSON.parse(raw);
      return validateConfig(cfg).ok ? validateConfig(cfg).config : null;
    } catch (e) { return null; }
  }
  function clearConfig(storage) { storage.removeItem(STORAGE_KEY); }

  return {
    STORAGE_KEY: STORAGE_KEY, PROVIDERS: PROVIDERS, providerById: providerById,
    normalizeBaseUrl: normalizeBaseUrl, validateConfig: validateConfig, maskKey: maskKey,
    buildChatRequest: buildChatRequest, parseChatResponse: parseChatResponse,
    friendlyError: friendlyError, chat: chat, testConnection: testConnection,
    taskPrompt: taskPrompt, saveConfig: saveConfig, loadConfig: loadConfig, clearConfig: clearConfig
  };
});
