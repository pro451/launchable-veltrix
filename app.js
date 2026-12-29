/* Launchable page logic.
   Built-in writing: instant. BYOK mode: the only network call is from this
   browser to the provider base URL the user chose, with their key. */
(function () {
  'use strict';
  var G = window.LaunchableGen, B = window.LaunchableBYOK, BK = window.LaunchableBackend;
  var biz = G.generate('sell bananas to the world');
  var taskSeq = 0, timerId = null, deadline = 0, launched = false;
  var byok = null;
  try { byok = B.loadConfig(window.localStorage); } catch (e) { byok = null; }
  var backendCfg = null, backend = null, currentProjectId = null;
  try { backendCfg = BK ? BK.load(window.localStorage) : null; } catch (e) { backendCfg = null; }
  function refreshBackend() {
    backend = (BK && backendCfg) ? BK.makeClient(backendCfg) : null;
    var el = $('backend-status'); if (!el) return;
    if (backendCfg && backendCfg.token) { el.textContent = 'Backend on · ' + backendCfg.email; el.classList.add('on'); }
    else if (backendCfg) { el.textContent = 'Backend set · log in'; el.classList.remove('on'); }
    else { el.textContent = 'Workspace · this browser'; el.classList.remove('on'); }
  }
  function backendChat(messages, maxTokens) {
    if (byok && B.isLocalConfig(byok)) return B.chat(byok, messages, null, { maxTokens: maxTokens }); // local: browser -> localhost direct, never via cloud backend
    if (backend && backendCfg.token) return backend.byokChat(byok, messages, { maxTokens: maxTokens });
    return B.chat(byok, messages, null, { maxTokens: maxTokens });
  }

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- preview ---------- */
  function renderPreview() {
    $('site-slug').textContent = biz.slug + '.launchable.app · ' + biz.categoryLabel;
    $('preview').innerHTML =
      '<div class="pv-bar"><span>' + esc(biz.name) + '</span><span>Shop · Story · FAQ</span></div>' +
      '<div class="pv-hero"><h3>' + esc(biz.headline) + '</h3><p>' + esc(biz.subhead) + '</p>' +
      '<span class="pv-cta">' + esc(biz.cta) + '</span></div>' +
      '<div class="pv-items">' + biz.items.map(function (i) {
        return '<div class="pv-item"><h4>' + esc(i.title) + '</h4><p>' + esc(i.blurb) + '</p><div class="pv-price">' + esc(i.price) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="pv-faq"><h4>Questions</h4><dl>' + biz.faqs.map(function (f) {
        return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>';
      }).join('') + '</dl></div>' +
      '<div class="pv-foot">Built with Launchable · Veltrix Solutions</div>';
  }

  /* ---------- timer / launch ---------- */
  function hitStep(step) { var li = document.querySelector('[data-step="' + step + '"]'); if (li) li.classList.add('hit'); }
  function resetSteps() { document.querySelectorAll('#pitch-steps li').forEach(function (li) { li.classList.remove('hit'); }); }
  function startTimer() {
    clearInterval(timerId); deadline = Date.now() + 45000; launched = false;
    $('timer').classList.remove('danger');
    timerId = setInterval(function () {
      var left = Math.max(0, deadline - Date.now());
      $('timer').textContent = (left / 1000).toFixed(2);
      $('timer-fill').style.width = (left / 450) + '%';
      if (left < 10000) $('timer').classList.add('danger');
      if (left <= 0) {
        clearInterval(timerId);
        $('timer-note').textContent = launched ? 'Timer dead. Business already open. That is the whole trick.'
          : 'Timer dead. Smash Launch and beat it this time.';
      }
    }, 47);
  }
  function launch(idea) {
    biz = G.generate(idea); renderPreview(); resetSteps(); startTimer(); hitStep('idea');
    currentProjectId = null;
    if (backend && backendCfg.token) {
      backend.saveProject(idea, biz).then(function (r) { currentProjectId = r.project.id; })
        .catch(function (err) { vexSay('Backend save failed (' + err.message + ') — workspace keeps saving here.'); });
    }
    $('timer-note').textContent = 'Clock running. Vex is on it' + (byok ? ' with your model.' : ' instantly.');
    setTimeout(function () { hitStep('site'); }, 500);
    setTimeout(function () { addTask('ad'); }, 1100);
    setTimeout(function () { addTask('social'); }, 1900);
    setTimeout(function () {
      hitStep('done'); launched = true;
      var left = Math.max(0, deadline - Date.now());
      $('timer-note').textContent = 'Open with ' + (left / 1000).toFixed(1) + 's to spare. Approve Vex drafts below.';
      vexSay(biz.name + ' is open. Ad and post drafts are on the board. Want an email or a support reply next?');
    }, 3200);
  }

  /* ---------- Vex tasks: BYOK first, built-in fallback ---------- */
  function colCards(col) { return document.querySelector('[data-col="' + col + '"] .cards'); }
  function finishCard(card, kind, text, source) {
    colCards('done').appendChild(card);
    var meta = G.TASK_KINDS[kind];
    card.innerHTML = '<span class="card-kind">' + esc(meta.channel) + ' · ' + esc(meta.label) + '</span>' +
      '<p>' + esc(text) + '</p><span class="stamp">DRAFT — APPROVE</span>' +
      '<span class="src">' + esc(source) + '</span>';
    if (backend && backendCfg.token) {
      backend.saveTask({ kind: kind, projectId: currentProjectId, status: 'done', output: text, source: source }).catch(function () {});
    }
    if (kind === 'ad') hitStep('ad');
    if (kind === 'social') hitStep('post');
  }
  function addTask(kind) {
    var meta = G.TASK_KINDS[kind]; if (!meta) return;
    taskSeq++;
    var card = document.createElement('div');
    card.className = 'card'; card.id = 'task-' + taskSeq;
    card.innerHTML = '<span class="card-kind">' + esc(meta.channel) + ' · ' + esc(meta.label) + '</span>' +
      '<p>Queued for Vex…</p><div class="bar"><i></i></div>';
    colCards('queued').appendChild(card);
    var bizSnapshot = biz;
    setTimeout(function () {
      colCards('working').appendChild(card);
      card.querySelector('p').textContent = byok ? 'Vex is writing with your model…' : 'Vex is writing…';
      var bar = card.querySelector('.bar i'), pct = 0;
      var iv = setInterval(function () { pct = Math.min(92, pct + 14); bar.style.width = pct + '%'; }, 260);
      function done(text, source) { clearInterval(iv); bar.style.width = '100%'; setTimeout(function () { finishCard(card, kind, text, source); }, 220); }
      if (byok) {
        backendChat(B.taskPrompt(kind, bizSnapshot), 420).then(function (text) {
          done(text, 'Written by your model: ' + byok.model + ' · draft only, not sent');
        }).catch(function (err) {
          done(G.taskOutput(kind, bizSnapshot), 'Built-in writing — your provider call failed: ' + err.message);
          vexSay('Your provider call failed, so I wrote it myself. Reason: ' + err.message);
        });
      } else {
        setTimeout(function () { done(G.taskOutput(kind, bizSnapshot), 'Written by Vex · add a local model or key for your model'); }, 1300);
      }
    }, 420);
  }

  /* ---------- chat ---------- */
  function addMsg(who, text) {
    var div = document.createElement('div');
    div.className = 'msg ' + who;
    div.innerHTML = '<span class="who">' + (who === 'vex' ? 'Vex' : 'You') + '</span>' + esc(text);
    $('chat').appendChild(div); $('chat').scrollTop = $('chat').scrollHeight;
  }
  function vexSay(text) { addMsg('vex', text); }

  /* ---------- BYOK panel ---------- */
  function readForm() {
    return { provider: $('byok-provider').value, baseUrl: $('byok-base').value, model: $('byok-model').value, apiKey: $('byok-key').value };
  }
  function setResult(text, ok) {
    var el = $('byok-result'); el.textContent = text;
    el.className = 'byok-result ' + (ok === true ? 'ok' : ok === false ? 'err' : '');
  }
  function refreshByokUI() {
    var pill = $('key-pill'), status = $('byok-status');
    if (byok) {
      var isLocal = B.isLocalConfig(byok);
      var label = B.providerById(byok.provider).label + ' · ' + byok.model + (isLocal ? ' · local, no key' : ' · key ' + B.maskKey(byok.apiKey));
      pill.textContent = isLocal ? 'Local model · ' + byok.model : 'BYOK on · ' + B.maskKey(byok.apiKey); pill.classList.add('on');
      status.textContent = label; status.classList.add('on');
      $('vex-status').textContent = 'On shift · your model · drafts only';
      $('chat-badge').textContent = byok.model;
      $('vex-mode-note').textContent = (isLocal ? 'Local mode: Vex writes with ' + byok.model + ' on your computer via ' + byok.baseUrl + '. Free, no key, prompts stay local.' : 'BYOK mode: Vex writes with ' + byok.model + ' via ' + byok.baseUrl + '. Calls go browser → your provider only.') + ' Drafts only, nothing sends.';
    } else {
      pill.textContent = 'Vex ready · local or key'; pill.classList.remove('on');
      status.textContent = 'Pick local or key'; status.classList.remove('on');
      $('vex-status').textContent = 'On shift · drafts only';
      $('chat-badge').textContent = 'Vex AI';
      $('vex-mode-note').textContent = 'Vex writes instantly out of the box. Pick a free local model (no key) or add a cloud key above and Vex writes with your model instead.';
    }
  }
  function fillProvider(id, keepValues) {
    var p = B.providerById(id);
    if (!keepValues) { $('byok-base').value = p.baseUrl; $('byok-model').value = p.model; }
    $('byok-hint').textContent = p.hint;
    var keyLabel = $('byok-key-label'); if (keyLabel) keyLabel.style.display = p.local ? 'none' : '';
    if (p.local) $('byok-key').value = '';
    var ml = $('mode-local'), mc = $('mode-cloud');
    if (ml && mc) { ml.className = 'smash ' + (p.local ? 'smash-big' : 'smash-ghost'); mc.className = 'smash ' + (p.local ? 'smash-ghost' : 'smash-big'); }
  }
  (function initByok() {
    var sel = $('byok-provider');
    B.PROVIDERS.forEach(function (p) {
      var o = document.createElement('option'); o.value = p.id; o.textContent = p.label; sel.appendChild(o);
    });
    if (byok) {
      sel.value = byok.provider; $('byok-base').value = byok.baseUrl;
      $('byok-model').value = byok.model; $('byok-key').value = byok.apiKey;
      fillProvider(byok.provider, true);
      setResult(B.isLocalConfig(byok) ? 'Local model loaded: ' + byok.model + ' (no key). Test it or just launch.' : 'Key loaded from this browser (' + B.maskKey(byok.apiKey) + '). Test it or just launch.', true);
    } else { sel.value = 'openrouter'; fillProvider('openrouter', false); }
    sel.addEventListener('change', function () { fillProvider(sel.value, false); });
    $('byok-show').addEventListener('click', function () {
      var input = $('byok-key'), show = input.type === 'password';
      input.type = show ? 'text' : 'password'; this.textContent = show ? 'Hide' : 'Show';
    });
    $('byok-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = B.validateConfig(readForm());
      if (!v.ok) { setResult(v.errors.join(' '), false); return; }
      try { B.saveConfig(window.localStorage, v.config); } catch (err) { setResult('Browser refused local storage: ' + err.message, false); return; }
      byok = v.config; refreshByokUI();
      setResult(B.isLocalConfig(byok) ? 'Saved. Local model ' + byok.model + ' via ' + byok.baseUrl + ' — free, no key. Now test the connection.' : 'Saved in this browser only. Key ' + B.maskKey(byok.apiKey) + ' → ' + byok.baseUrl + ' (' + byok.model + '). Now test the connection.', true);
      vexSay((B.isLocalConfig(byok) ? 'Local model saved. ' : 'Key saved. ') + 'I will write with ' + byok.model + ' now. Drafts only, you approve everything.');
    });
    $('byok-test').addEventListener('click', function () {
      var cfg = readForm(), v = B.validateConfig(cfg);
      if (!v.ok) { setResult(v.errors.join(' '), false); return; }
      var btn = this; btn.disabled = true; setResult('Testing… calling ' + v.config.baseUrl + ' from your browser.', null);
      B.testConnection(v.config).then(function (r) {
        setResult('Connection works. Model replied: “' + r.reply + '” Save the model to use it for Vex.', true);
      }).catch(function (err) { setResult('Test failed: ' + err.message, false); })
        .then(function () { btn.disabled = false; });
    });
    $('byok-clear').addEventListener('click', function () {
      try { B.clearConfig(window.localStorage); } catch (e) {}
      byok = null; $('byok-key').value = ''; refreshByokUI();
      setResult('Model/key cleared from this browser.', true);
      vexSay('Cleared. I keep writing either way.');
    });
    document.querySelectorAll('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { var t = b.getAttribute('data-copy'); if (navigator.clipboard) navigator.clipboard.writeText(t); b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }); });
    if ($('mode-local')) $('mode-local').addEventListener('click', function () { sel.value = 'ollama'; fillProvider('ollama', false); setResult('Local mode: no API key. Tap Detect local models, pick a model, Save.', true); });
    if ($('mode-cloud')) $('mode-cloud').addEventListener('click', function () { sel.value = 'openrouter'; fillProvider('openrouter', false); setResult('Cloud mode: paste your API key, Save. Or go local — free, no key.', true); });
    if ($('byok-detect')) $('byok-detect').addEventListener('click', function () {
      var btn = this; btn.disabled = true;
      setResult('Detecting Ollama :11434, LM Studio :1234, llama.cpp :8080 on this computer…', null);
      B.detectLocal().then(function (results) {
        var found = results.filter(function (r) { return r.ok; });
        var dl = $('byok-models'); if (dl) { dl.innerHTML = ''; }
        var all = [];
        found.forEach(function (r) { r.models.forEach(function (m) { all.push(m); if (dl) { var o = document.createElement('option'); o.value = m; dl.appendChild(o); } }); });
        if (!found.length) {
          setResult('No local model server found. Start Ollama, LM Studio server, or llama.cpp on this computer, then Detect again. On the https website the browser may block http://localhost — use the EXE / localhost app for local models.', false);
          return;
        }
        if (!all.length) { setResult('Local server found (' + found.map(function(r){return r.label;}).join(', ') + ') but no model is downloaded/loaded yet. Ollama: run ollama pull llama3.2:3b. LM Studio: load a model first. Then Detect again.', false); return; }
        var first = found[0];
        sel.value = first.id; fillProvider(first.id, false);
        if (first.models.length) $('byok-model').value = first.models[0];
        setResult('Found ' + found.map(function (r) { return r.label + ' (' + (r.models.length ? r.models.join(', ') : 'no models loaded') + ')'; }).join(' · ') + '. Pick a model, then Save — no key needed.', true);
      }).catch(function (err) { setResult('Detect failed: ' + err.message, false); })
        .then(function () { btn.disabled = false; });
    });
    refreshByokUI();
  })();

  /* ---------- backend panel ---------- */
  (function initBackend() {
    if (!BK || !$('backend-form')) return;
    if (backendCfg) { $('backend-url').value = backendCfg.url; $('backend-email').value = backendCfg.email || ''; }
    function result(t, ok) { var el = $('backend-result'); el.textContent = t; el.className = 'byok-result ' + (ok ? 'ok' : 'err'); }
    function readCfg() {
      var url = BK.normalizeUrl($('backend-url').value);
      if (!url) { result('Backend URL must be https:// (http only for localhost).', false); return null; }
      return { url: url, token: (backendCfg && backendCfg.url === url) ? backendCfg.token : '', email: $('backend-email').value.trim() };
    }
    function auth(mode) {
      var cfg = readCfg(); if (!cfg) return;
      var client = BK.makeClient(cfg);
      client[mode](cfg.email, $('backend-password').value).then(function (r) {
        backendCfg = { url: cfg.url, token: r.token, email: r.user.email };
        BK.save(window.localStorage, backendCfg); refreshBackend();
        $('backend-password').value = '';
        result((mode === 'signup' ? 'Account created. ' : 'Logged in. ') + 'Projects and Vex drafts now save to your backend.', true);
        vexSay('Backend connected as ' + r.user.email + '. Launches and drafts save there now.');
      }).catch(function (err) { result(err.message, false); });
    }
    $('backend-form').addEventListener('submit', function (e) { e.preventDefault(); auth('login'); });
    $('backend-signup').addEventListener('click', function () { auth('signup'); });
    $('backend-waitlist').addEventListener('click', function () {
      var cfg = readCfg(); if (!cfg) return;
      BK.makeClient(cfg).joinWaitlist(cfg.email, $('idea-input').value).then(function (r) {
        result('Waitlist spot #' + r.spot + ' of ' + r.total + '.', true);
      }).catch(function (err) { result(err.message, false); });
    });
    $('backend-clear').addEventListener('click', function () {
      try { BK.clear(window.localStorage); } catch (e) {}
      backendCfg = null; refreshBackend(); result('Disconnected. Workspace stays in this browser.', true);
    });
    refreshBackend();
  })();

  /* ---------- wiring ---------- */
  $('idea-form').addEventListener('submit', function (e) { e.preventDefault(); launch($('idea-input').value); });
  document.querySelectorAll('.chip').forEach(function (chip) {
    chip.addEventListener('click', function () { $('idea-input').value = chip.getAttribute('data-idea'); launch(chip.getAttribute('data-idea')); });
  });
  document.querySelectorAll('[data-task]').forEach(function (btn) {
    btn.addEventListener('click', function () { addTask(btn.getAttribute('data-task')); });
  });
  $('chat-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = $('chat-input').value.trim(); if (!text) return;
    $('chat-input').value = ''; addMsg('you', text);
    var reply = G.vexReply(text, biz);
    if (reply.task) { setTimeout(function () { vexSay(reply.text); addTask(reply.task); }, 350); return; }
    if (byok && !/price|pricing|cost|hello|hi|hey/.test(text.toLowerCase())) {
      backendChat([
        { role: 'system', content: 'You are Vex, AI employee in Launchable for ' + biz.name + '. Answer in under 60 words. Drafts only; never claim anything was sent or published.' },
        { role: 'user', content: text }
      ], 220).then(vexSay).catch(function () { vexSay(reply.text); });
    } else setTimeout(function () { vexSay(reply.text); }, 350);
  });
  $('device-toggle').addEventListener('click', function () {
    var phone = $('preview-wrap').classList.toggle('phone');
    this.textContent = phone ? 'Desktop view' : 'Phone view';
  });
  $('download-btn').addEventListener('click', function () {
    var html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(biz.name) + '</title>' +
      '<style>body{font-family:system-ui,sans-serif;background:#f6f3ec;color:#16130e;margin:0;padding:40px 22px}h1{font-size:52px;line-height:1.02;letter-spacing:-.03em}.price{color:#6c4cf1;font-weight:800}</style></head><body>' +
      '<h1>' + esc(biz.headline) + '</h1><p>' + esc(biz.subhead) + '</p>' +
      biz.items.map(function (i) { return '<h2>' + esc(i.title) + '</h2><p>' + esc(i.blurb) + '</p><p class="price">' + esc(i.price) + '</p>'; }).join('') +
      '<p><em>Built with Launchable by Veltrix Solutions.</em></p></body></html>';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = biz.slug + '.html'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });

  /* ---------- magnetic smash buttons (desktop pointer only) ---------- */
  if (window.matchMedia && window.matchMedia('(pointer:fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('.smash').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        var x = (e.clientX - r.left - r.width / 2) / r.width, y = (e.clientY - r.top - r.height / 2) / r.height;
        btn.style.transform = 'translate(' + (x * 6) + 'px,' + (y * 5 - 2) + 'px) rotate(' + (x * 1.2) + 'deg)';
      });
      btn.addEventListener('pointerleave', function () { btn.style.transform = ''; });
    });
  }

  /* ---------- command palette ---------- */
  var COMMANDS = [
    { label: 'Launch the idea', hint: '45s pitch', run: function () { launch($('idea-input').value); } },
    { label: 'Draft an ad', hint: 'Vex task', run: function () { addTask('ad'); } },
    { label: 'Write a social post', hint: 'Vex task', run: function () { addTask('social'); } },
    { label: 'Draft the email', hint: 'Vex task', run: function () { addTask('email'); } },
    { label: 'Answer support', hint: 'Vex task', run: function () { addTask('support'); } },
    { label: 'Local model / API key', hint: 'MODEL', run: function () { $('byok').scrollIntoView({ behavior: 'smooth' }); $('byok-key').focus(); } },
    { label: 'Test API connection', hint: 'BYOK', run: function () { $('byok-test').click(); } },
    { label: 'Clear API key', hint: 'BYOK', run: function () { $('byok-clear').click(); } },
    { label: 'Toggle phone preview', hint: 'Website', run: function () { $('device-toggle').click(); $('site').scrollIntoView({ behavior: 'smooth' }); } },
    { label: 'Download website HTML', hint: 'Website', run: function () { $('download-btn').click(); } }
  ];
  var palSel = 0, palItems = COMMANDS;
  function renderPalette() {
    var q = $('palette-input').value.toLowerCase();
    palItems = COMMANDS.filter(function (c) { return c.label.toLowerCase().indexOf(q) !== -1; });
    palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
    $('palette-list').innerHTML = palItems.map(function (c, i) {
      return '<li data-i="' + i + '" class="' + (i === palSel ? 'sel' : '') + '">' + esc(c.label) + '<small>' + esc(c.hint) + '</small></li>';
    }).join('') || '<li>No command matches.</li>';
    document.querySelectorAll('#palette-list li[data-i]').forEach(function (li) {
      li.addEventListener('click', function () { runPalette(+li.getAttribute('data-i')); });
    });
  }
  function openPalette() { $('palette').hidden = false; $('palette-input').value = ''; palSel = 0; renderPalette(); $('palette-input').focus(); }
  function closePalette() { $('palette').hidden = true; }
  function runPalette(i) { var c = palItems[i]; closePalette(); if (c) c.run(); }
  $('palette-btn').addEventListener('click', openPalette);
  $('palette-input').addEventListener('input', function () { palSel = 0; renderPalette(); });
  $('palette').addEventListener('click', function (e) { if (e.target === this) closePalette(); });
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('palette').hidden ? openPalette() : closePalette(); return; }
    if ($('palette').hidden) return;
    if (e.key === 'Escape') closePalette();
    else if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); renderPalette(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); renderPalette(); }
    else if (e.key === 'Enter') { e.preventDefault(); runPalette(palSel); }
  });

  window.addEventListener('launchable:backend-auth', function () {
    try { backendCfg = BK ? BK.load(window.localStorage) : null; } catch (e) { backendCfg = null; }
    if (backendCfg) { $('backend-url').value = backendCfg.url; $('backend-email').value = backendCfg.email || ''; }
    refreshBackend();
  });

  renderPreview();
  vexSay(byok
    ? 'Vex here, running on your model ' + byok.model + '. Smash Launch, or tell me: make an ad, write a post, draft email, answer support.'
    : 'Vex here, on shift. Smash Launch, add your API key for your model, or press Ctrl K for commands.');
})();
