/* Launchable backend client — optional. No backend URL = workspace in this browser.
   Config (URL + session token) in localStorage launchable.backend.v1.
   Provider key is sent per-request in X-Provider-Key only when the user
   enables proxy mode; the server never stores it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LaunchableBackend = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEY = 'launchable.backend.v1';

  function normalizeUrl(raw) {
    var u = String(raw || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    try {
      var p = new URL(u);
      var local = p.hostname === 'localhost' || p.hostname === '127.0.0.1';
      if (p.protocol !== 'https:' && !(local && p.protocol === 'http:')) return '';
      if (p.username || p.password) return '';
      return u;
    } catch (e) { return ''; }
  }
  function load(storage) {
    try {
      var cfg = JSON.parse(storage.getItem(KEY) || 'null');
      if (!cfg || !normalizeUrl(cfg.url)) return null;
      return { url: normalizeUrl(cfg.url), token: cfg.token || '', email: cfg.email || '' };
    } catch (e) { return null; }
  }
  function save(storage, cfg) { storage.setItem(KEY, JSON.stringify(cfg)); }
  function clear(storage) { storage.removeItem(KEY); }

  function makeClient(cfg, fetchImpl) {
    var doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    function call(path, opts) {
      opts = opts || {};
      var headers = { 'Content-Type': 'application/json' };
      if (cfg.token) headers.Authorization = 'Bearer ' + cfg.token;
      if (opts.providerKey) headers['X-Provider-Key'] = opts.providerKey;
      return doFetch(cfg.url + path, {
        method: opts.method || 'GET', headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          if (!res.ok) throw new Error(json.error || ('Backend HTTP ' + res.status));
          return json;
        });
      }, function () { throw new Error('Backend unreachable at ' + cfg.url + ' — your workspace still works.'); });
    }
    return {
      health: function () { return call('/api/health'); },
      signup: function (email, password) { return call('/api/auth/signup', { method: 'POST', body: { email: email, password: password } }); },
      login: function (email, password) { return call('/api/auth/login', { method: 'POST', body: { email: email, password: password } }); },
      me: function () { return call('/api/me'); },
      saveProject: function (idea, biz) { return call('/api/projects', { method: 'POST', body: { idea: idea, biz: biz } }); },
      listProjects: function () { return call('/api/projects'); },
      saveTask: function (task) { return call('/api/tasks', { method: 'POST', body: task }); },
      config: function () { return call('/api/config'); },
      features: function () { return call('/api/features'); },
      analytics: function () { return call('/api/analytics'); },
      list: function (coll) { return call('/api/' + coll); },
      create: function (coll, body) { return call('/api/' + coll, { method: 'POST', body: body }); },
      update: function (coll, id, body) { return call('/api/' + coll + '/' + id, { method: 'PATCH', body: body }); },
      remove: function (coll, id) { return call('/api/' + coll + '/' + id, { method: 'DELETE' }); },
      patchTask: function (id, body) { return call('/api/tasks/' + id, { method: 'PATCH', body: body }); },
      patchProject: function (id, body) { return call('/api/projects/' + id, { method: 'PATCH', body: body }); },
      joinWaitlist: function (email, idea) { return call('/api/waitlist', { method: 'POST', body: { email: email, idea: idea } }); },
      byokChat: function (byokCfg, messages, opts) {
        opts = opts || {};
        return call('/api/byok/chat', { method: 'POST', providerKey: byokCfg.apiKey,
          body: { baseUrl: byokCfg.baseUrl, model: byokCfg.model, messages: messages, maxTokens: opts.maxTokens || 500 } })
          .then(function (r) { return r.text; });
      }
    };
  }
  return { KEY: KEY, normalizeUrl: normalizeUrl, load: load, save: save, clear: clear, makeClient: makeClient };
});
