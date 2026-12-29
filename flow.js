/* Launchable flow v4 — first page is account, then Tell Vex, then BYOK key,
   then launch into the dashboard.
   Stepper: 1 Account · 2 Tell Vex · 3 API key · 4 Launch.
   Clerk is the primary gate (mounted by platform.js into #flow-clerk-signin).
   Local backend auth and a browser workspace account are fallbacks so the
   gate never traps anyone when Clerk/backend are unreachable.
   State (never passwords, never API keys) persists in localStorage so a
   returning user who finished the flow lands straight on the dashboard. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LaunchableFlow = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEY = 'launchable.flow.v1';
  var STEPS = [
    { n: 1, id: 'account', label: 'Account' },
    { n: 2, id: 'tell-vex', label: 'Tell Vex' },
    { n: 3, id: 'api-key', label: 'API key' },
    { n: 4, id: 'launch', label: 'Launch' }
  ];

  function defaultState() {
    return { step: 1, auth: null, task: '', firstTask: 'launch-pack', keySkipped: false, completed: false };
  }
  function normalize(raw) {
    var s = defaultState();
    if (!raw || typeof raw !== 'object') return s;
    if ([1, 2, 3, 4].indexOf(raw.step) !== -1) s.step = raw.step;
    if (raw.auth && typeof raw.auth === 'object' && raw.auth.method)
      s.auth = { method: String(raw.auth.method), label: String(raw.auth.label || raw.auth.method), email: String(raw.auth.email || '') };
    s.task = String(raw.task || '').slice(0, 500);
    s.firstTask = String(raw.firstTask || 'launch-pack').slice(0, 40);
    s.keySkipped = !!raw.keySkipped;
    s.completed = !!raw.completed;
    // Never sit on a step whose gate is not passed.
    if (!s.auth && s.step > 1 && !s.completed) s.step = 1;
    if (s.auth && !s.task.trim() && s.step > 2 && !s.completed) s.step = 2;
    return s;
  }
  function load(storage) {
    try { return normalize(JSON.parse(storage.getItem(KEY) || 'null')); } catch (e) { return defaultState(); }
  }
  function save(storage, state) {
    var s = normalize(state);
    storage.setItem(KEY, JSON.stringify(s));
    return s;
  }
  // ctx: { hasKey: boolean } — key itself never enters flow state.
  function canAdvance(state, ctx) {
    var s = normalize(state); ctx = ctx || {};
    if (s.step === 1) return !!s.auth;
    if (s.step === 2) return s.task.trim().length >= 3;
    if (s.step === 3) return !!ctx.hasKey || s.keySkipped;
    return s.step === 4 && !!s.auth && s.task.trim().length >= 3;
  }
  function defaultBackendUrl(loc) {
    loc = loc || {};
    var host = String(loc.hostname || '');
    if (host === 'localhost' || host === '127.0.0.1' || /\.vercel\.app$/.test(host))
      return String(loc.origin || '');
    return 'https://launchable-veltrix.vercel.app';
  }

  var api = { KEY: KEY, STEPS: STEPS, defaultState: defaultState, normalize: normalize,
    load: load, save: save, canAdvance: canAdvance, defaultBackendUrl: defaultBackendUrl };

  /* ---------------- browser wiring ---------------- */
  if (typeof document === 'undefined' || typeof window === 'undefined') return api;

  function $(id) { return document.getElementById(id); }
  var state = load(window.localStorage);

  function persist() { state = save(window.localStorage, state); }
  function hasKey() {
    try { return !!(window.LaunchableBYOK && window.LaunchableBYOK.loadConfig(window.localStorage)); }
    catch (e) { return false; }
  }
  function keyLabel() {
    try {
      var cfg = window.LaunchableBYOK && window.LaunchableBYOK.loadConfig(window.localStorage);
      if (cfg) return window.LaunchableBYOK.providerById(cfg.provider).label + ' · ' + cfg.model +
        ' · key ' + window.LaunchableBYOK.maskKey(cfg.apiKey);
    } catch (e) {}
    return 'Built-in writing (add a key any time in the dashboard)';
  }
  function result(id, text, ok) {
    var el = $(id); if (!el) return;
    el.textContent = text;
    el.className = 'byok-result ' + (ok === true ? 'ok' : ok === false ? 'err' : '');
  }

  function moveByokIntoFlow() {
    var slot = $('flow-byok-slot'), panel = $('byok');
    if (slot && panel && panel.parentNode !== slot) slot.appendChild(panel);
  }
  function moveByokBack() {
    var panel = $('byok'), site = $('site');
    if (panel && site && panel.parentNode !== site.parentNode) site.parentNode.insertBefore(panel, site);
  }

  function render() {
    document.querySelectorAll('[data-flow-step]').forEach(function (el) {
      el.hidden = +el.getAttribute('data-flow-step') !== state.step;
    });
    document.querySelectorAll('[data-flow-nav]').forEach(function (btn) {
      var n = +btn.getAttribute('data-flow-nav');
      btn.classList.toggle('current', n === state.step);
      btn.classList.toggle('done', n < state.step || (n === 1 && !!state.auth) ||
        (n === 2 && state.task.trim().length >= 3) || (n === 3 && (hasKey() || state.keySkipped)));
      btn.setAttribute('aria-current', n === state.step ? 'step' : 'false');
    });
    var bar = $('flow-progress-fill');
    if (bar) bar.style.width = (state.step * 25) + '%';
    if ($('flow-task') && document.activeElement !== $('flow-task')) $('flow-task').value = state.task;
    if ($('flow-first-task')) $('flow-first-task').value = state.firstTask;
    if (state.auth) result('flow-auth-result', 'Signed in · ' + state.auth.label +
      (state.auth.email ? ' · ' + state.auth.email : ''), true);
    // Step 4 summary
    if ($('flow-sum-account')) $('flow-sum-account').textContent = state.auth ? state.auth.label : '—';
    if ($('flow-sum-task')) $('flow-sum-task').textContent = state.task || '—';
    if ($('flow-sum-key')) $('flow-sum-key').textContent = keyLabel();
    var cont3 = $('flow-key-continue');
    if (cont3) cont3.textContent = hasKey() ? 'Key saved — continue →' : 'Save key above, then continue →';
  }

  function go(step) {
    state.step = Math.max(1, Math.min(4, step));
    persist(); render();
    var flow = $('flow');
    if (flow) flow.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function setAuth(auth, advance) {
    state.auth = auth; persist(); render();
    if (advance && state.step === 1) go(2);
  }

  function completeFlow() {
    state.completed = true; state.step = 4; persist();
    moveByokBack();
    var cu = $('flow-clerk-user'), top = $('top-clerk-user');
    if (cu && top && cu.parentNode !== top) top.appendChild(cu);
    document.body.classList.remove('flow-gate');
    document.body.classList.add('flow-done');
    var idea = $('idea-input');
    if (idea) idea.value = state.task.slice(0, 90);
    var form = $('idea-form');
    if (form) { if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true })); }
    var overview = $('overview');
    if (overview) overview.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function reopenFlow() {
    state.completed = false; state.step = state.auth ? 2 : 1; persist();
    document.body.classList.add('flow-gate');
    document.body.classList.remove('flow-done');
    moveByokIntoFlow();
    var cu = $('flow-clerk-user'), card = document.querySelector('[data-flow-step="1"]');
    if (cu && card && !card.contains(cu)) card.insertBefore(cu, card.querySelector('.flow-divider'));
    render();
    var flow = $('flow');
    if (flow) flow.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function init() {
    if (!$('flow')) return;
    // Existing local backend session counts as signed in.
    try {
      var cfg = window.LaunchableBackend && window.LaunchableBackend.load(window.localStorage);
      if (!state.auth && cfg && cfg.token)
        state.auth = { method: 'local', label: 'Launchable account', email: cfg.email || '' };
    } catch (e) {}
    if (state.auth && state.step === 1 && !state.completed) state.step = 2;
    persist();

    if (state.completed) {
      document.body.classList.remove('flow-gate');
      document.body.classList.add('flow-done');
      var cu0 = $('flow-clerk-user'), top0 = $('top-clerk-user');
      if (cu0 && top0) top0.appendChild(cu0);
    } else {
      document.body.classList.add('flow-gate');
      document.body.classList.remove('flow-done');
      moveByokIntoFlow();
    }
    render();

    // Clerk loading state, then fallback ONLY on a real load error (with a
    // retry button) or a long 25s silence — never on a short timer, which
    // used to replace a still-loading sign-in with the error message.
    var clerkSlot = $('flow-clerk-signin');
    if (clerkSlot && !state.completed && !state.auth && !clerkSlot.innerHTML.trim())
      clerkSlot.innerHTML = '<p class="fineprint" id="flow-clerk-loading">Loading Clerk sign-in…</p>';
    function clerkFailed(message) {
      var slot = $('flow-clerk-signin');
      if (state.completed || state.auth || !slot) return;
      if (slot.querySelector('.cl-rootBox, .cl-signIn-root')) return; // rendered fine
      slot.innerHTML = '<p class="fineprint">Clerk sign-in could not load in this browser'
        + (message ? ' (' + message + ')' : '') + ' — retry, or use your Launchable account below.</p>'
        + '<button type="button" class="smash" id="flow-clerk-retry">Retry Clerk sign-in</button>';
      var b = $('flow-browser-account'); if (b) b.hidden = false;
      var retry = $('flow-clerk-retry');
      if (retry) retry.addEventListener('click', function () {
        slot.innerHTML = '<p class="fineprint" id="flow-clerk-loading">Loading Clerk sign-in…</p>';
        var C = window.LaunchableClerk;
        if (C) C.mount(C.resolve(window.localStorage),
          { signIn: slot, userButton: $('flow-clerk-user') }).catch(function () {});
      });
    }
    window.addEventListener('launchable:clerk-error', function (e) {
      clerkFailed(e.detail && e.detail.message);
    });
    setTimeout(function () {
      var slot = $('flow-clerk-signin');
      if (!state.completed && slot && !state.auth
        && slot.querySelector('#flow-clerk-loading')) clerkFailed('timed out');
    }, 25000);

    // Clerk (mounted by platform.js) announces sign-in/out.
    window.addEventListener('launchable:clerk', function (e) {
      var user = e.detail && e.detail.user;
      if (user) {
        var email = '';
        try { email = (user.primaryEmailAddress && user.primaryEmailAddress.emailAddress) || ''; } catch (err) {}
        setAuth({ method: 'clerk', label: 'Clerk account', email: email }, true);
      } else if (state.auth && state.auth.method === 'clerk' && !state.completed) {
        state.auth = null; state.step = 1; persist(); render();
      }
    });

    // Local backend auth fallback.
    function localAuth(mode) {
      var BK = window.LaunchableBackend;
      var email = $('flow-email').value.trim(), password = $('flow-password').value;
      if (!email || password.length < 8) {
        result('flow-auth-result', 'Enter your email and a password of 8+ characters.', false); return;
      }
      var url = defaultBackendUrl(window.location);
      result('flow-auth-result', mode === 'signup' ? 'Creating your account…' : 'Logging in…', null);
      BK.makeClient({ url: url, token: '', email: email })[mode](email, password).then(function (r) {
        BK.save(window.localStorage, { url: url, token: r.token, email: r.user.email });
        $('flow-password').value = '';
        window.dispatchEvent(new CustomEvent('launchable:backend-auth'));
        setAuth({ method: 'local', label: 'Launchable account', email: r.user.email }, true);
      }).catch(function (err) {
        result('flow-auth-result', err.message + ' You can still continue in this browser below.', false);
        var b = $('flow-browser-account'); if (b) b.hidden = false;
      });
    }
    var localForm = $('flow-local-form');
    if (localForm) localForm.addEventListener('submit', function (e) { e.preventDefault(); localAuth('login'); });
    if ($('flow-signup')) $('flow-signup').addEventListener('click', function () { localAuth('signup'); });
    if ($('flow-browser-account')) $('flow-browser-account').addEventListener('click', function () {
      setAuth({ method: 'browser', label: 'Browser workspace account', email: $('flow-email').value.trim() }, true);
    });

    // Step 2 — Tell Vex.
    document.querySelectorAll('[data-flow-idea]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        $('flow-task').value = chip.getAttribute('data-flow-idea');
        state.task = $('flow-task').value; persist(); render();
      });
    });
    if ($('flow-task-form')) $('flow-task-form').addEventListener('submit', function (e) {
      e.preventDefault();
      state.task = $('flow-task').value.trim();
      state.firstTask = $('flow-first-task').value;
      persist();
      if (!canAdvance(state, { hasKey: hasKey() })) {
        result('flow-task-result', 'Tell Vex your business or task in one sentence first.', false); return;
      }
      go(3);
    });

    // Step 3 — API key (the real BYOK panel lives in the slot).
    if ($('flow-key-continue')) $('flow-key-continue').addEventListener('click', function () {
      if (hasKey()) { state.keySkipped = false; persist(); go(4); return; }
      var keyInput = $('byok-key');
      if (keyInput && keyInput.value.trim()) {
        result('flow-key-result', 'Tap “Save key in browser” in the panel above, then continue.', false);
        var saveBtn = $('byok-save'); if (saveBtn) saveBtn.focus();
        return;
      }
      result('flow-key-result', 'Add and save your API key above, or continue with built-in writing.', false);
    });
    if ($('flow-key-skip')) $('flow-key-skip').addEventListener('click', function () {
      state.keySkipped = true; persist(); go(4);
    });
    // Saving/clearing the key refreshes stepper + summary live.
    ['byok-save', 'byok-clear'].forEach(function (id) {
      var btn = $(id);
      if (btn) btn.addEventListener('click', function () { setTimeout(render, 60); });
    });

    // Stepper back-navigation (only to steps already unlocked).
    document.querySelectorAll('[data-flow-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var n = +btn.getAttribute('data-flow-nav');
        if (n === 1 || (n === 2 && state.auth) || (n === 3 && state.auth && state.task.trim().length >= 3) ||
            (n === 4 && canAdvance(Object.assign({}, state, { step: 3 }), { hasKey: hasKey() }))) go(n);
      });
    });
    document.querySelectorAll('[data-flow-back]').forEach(function (btn) {
      btn.addEventListener('click', function () { go(state.step - 1); });
    });

    if ($('flow-launch')) $('flow-launch').addEventListener('click', function () {
      if (!canAdvance(state, { hasKey: hasKey() })) { go(state.auth ? 2 : 1); return; }
      completeFlow();
    });
    ['new-launch-btn', 'side-new-launch'].forEach(function (id) {
      var btn = $(id);
      if (btn) btn.addEventListener('click', reopenFlow);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  api._state = function () { return state; };
  return api;
});
