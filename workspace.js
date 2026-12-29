/* Launchable Workspace — actual app, not a chat.
   Views: Dashboard · Projects · Website · Products · Tasks · Branding ·
   Marketing · Analytics · Integrations · Settings (model).
   Vex executes actions: creates pages, products, tasks, calendar entries,
   files — powered by the local model (no key) or cloud BYOK when saved,
   built-in writing otherwise. Chat is a small optional drawer in Tasks.
   Pure store helpers exported for Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LaunchableWorkspace = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VIEWS = ['dashboard','projects','website','products','tasks','branding','marketing','analytics','integrations','settings'];
  var PKEY = 'launchable.projects.v1', CKEY = 'launchable.calendar.v1', AKEY = 'launchable.activity.v1';
  function uid(){ return 'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
  function makeProject(name, idea){ return { id: uid(), name: String(name||'Untitled business'), idea: String(idea||''), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), pages: [], files: [] }; }
  function weekPlan(name){
    var days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    var acts=['Launch post: what '+name+' does, for who','Product spotlight + price','Behind the scenes / build in public','Customer question answered (FAQ)','Offer post with checkout link','Social proof / first feedback ask','Week recap + next week teaser'];
    return days.map(function(d,i){ return { id: uid()+i, day: d, title: acts[i], status: 'draft' }; });
  }
  function actionPrompt(action, bizName, idea){
    var asks={
      page:'Write website copy for a new page: headline, 3 sections, FAQ (3), call to action. Plain text.',
      product:'Invent one sellable product: name, price USD, one-line pitch, discount code idea. Format: Name | $price | pitch',
      campaign:'Write a 7-day marketing campaign: one line per day, channel + hook. Approval drafts only.',
      tasks:'List 7 concrete launch tasks for this week, one per line, each starting with a verb.',
      brand:'Write a brand kit: voice (3 words), tagline, colors with hex, font pairing, logo idea.'
    };
    return [{role:'system',content:'You are Vex, the AI employee in Launchable. You execute work and create artifacts for approval. Never claim anything was sent, posted, published or charged.'},
      {role:'user',content:'Business: '+bizName+'. Idea: '+idea+'. Task: '+(asks[action]||asks.page)}];
  }
  var api = { VIEWS:VIEWS, makeProject:makeProject, weekPlan:weekPlan, actionPrompt:actionPrompt };
  if (typeof document === 'undefined') return api;

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function load(key, dflt){ try{ return JSON.parse(localStorage.getItem(key)||'null') || dflt; }catch(e){ return dflt; } }
  function store(key, v){ try{ localStorage.setItem(key, JSON.stringify(v)); }catch(e){} }
  function bizName(){ var el=document.querySelector('.pv-bar span'); return el?el.textContent.trim():'My Business'; }
  function idea(){ var el=$('idea-input'); return el?el.value:''; }
  function download(name, text, type){ var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type:type||'text/plain'})); a.download=name; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},1500); }
  function logActivity(text){
    var list=load(AKEY,[]); list.unshift({at:new Date().toISOString(),text:text}); store(AKEY,list.slice(0,50)); renderActivity();
  }
  function modelCfg(){ try{ return window.LaunchableBYOK && window.LaunchableBYOK.loadConfig(localStorage); }catch(e){ return null; } }
  function vexRun(action){
    var cfg=modelCfg(), name=bizName();
    var status=$('ws-action-result');
    function done(text, source){ applyAction(action, text, source); }
    if (cfg && window.LaunchableBYOK) {
      if(status) status.textContent='Vex is executing with '+(window.LaunchableBYOK.isLocalConfig(cfg)?'your local model ':'')+cfg.model+'…';
      window.LaunchableBYOK.chat(cfg, actionPrompt(action,name,idea()), null, {maxTokens:600})
        .then(function(t){ done(t, cfg.model); })
        .catch(function(err){ done(builtIn(action,name), 'built-in (model failed: '+err.message+')'); });
    } else done(builtIn(action,name), 'built-in writing — connect a free local model in Settings for Vex AI');
  }
  function builtIn(action,name){
    var m={ page:name+'\nHeadline: '+name+', done right.\nSections: What it is · Why it wins · Price + order\nFAQ: How fast? Fast. Refunds? Fair. Contact? Reply to any email.\nCTA: Order now',
      product:'The Original | $19 | The flagship offer from '+name+', ready to ship.',
      campaign:weekPlan(name).map(function(d){return d.day+': '+d.title;}).join('\n'),
      tasks:'Publish website\nAdd checkout link\nPost launch announcement\nEmail first 10 people personally\nAnswer every reply same day\nCollect first feedback\nReview analytics Friday',
      brand:name+' brand kit\nVoice: bold, plain, human\nTagline: '+name+'. No fluff.\nColors: ink #111111, paper #ffffff, accent #2563eb\nFont: Georgia headlines, system body' };
    return m[action]||m.page;
  }
  function platformState(){ return load('launchable.platform.v1', {products:[],tasks:[],orders:[],businesses:[],versions:[],integrations:{},brand:{}}); }
  function savePlatform(s){ store('launchable.platform.v1', s); }
  function applyAction(action, text, source){
    var name=bizName(), status=$('ws-action-result'), s=platformState();
    if(action==='product'){
      var parts=text.split('|').map(function(x){return x.trim();});
      var price=parseFloat((parts[1]||'19').replace(/[^0-9.]/g,''))||19;
      s.products=s.products||[]; s.products.push({title:parts[0]||'The Original',priceCents:Math.round(price*100),discountCode:'LAUNCH10',discountPct:10,checkoutUrl:''});
      savePlatform(s); logActivity('Vex created product "'+(parts[0]||'The Original')+'" ('+source+') — add checkout link in Products.');
      if(status) status.textContent='Product created. Open Products to add your Stripe/Whop checkout link.';
    } else if(action==='tasks'){
      s.tasks=s.tasks||[]; text.split('\n').filter(Boolean).slice(0,10).forEach(function(t){ s.tasks.push({title:t.replace(/^[-*\d.\s]+/,''),kind:'plan',schedule:'',recurring:false,status:'queued',approvalRequired:true,attempts:0}); });
      savePlatform(s); logActivity('Vex created '+Math.min(10,text.split('\n').filter(Boolean).length)+' tasks ('+source+'). Approve them in Tasks.');
      if(status) status.textContent='Tasks created on the board. Open Tasks to approve.';
    } else if(action==='campaign'){
      var cal=load(CKEY,[]); weekPlan(name).forEach(function(d){ cal.push(d); }); store(CKEY,cal); renderCalendar();
      download(name.replace(/\W+/g,'-').toLowerCase()+'-campaign.md', '# '+name+' campaign\n\n'+text+'\n');
      logActivity('Vex built a 7-day marketing calendar + campaign file ('+source+').');
      if(status) status.textContent='Marketing calendar filled + campaign file downloaded.';
    } else if(action==='page'){
      var projects=load(PKEY,[]); var proj=projects[0]||makeProject(name,idea());
      proj.pages=proj.pages||[]; proj.pages.push({title:'Page '+(proj.pages.length+1), body:text, at:new Date().toISOString()});
      proj.updatedAt=new Date().toISOString(); if(!projects[0]) projects.unshift(proj); store(PKEY,projects); renderProjects();
      download(name.replace(/\W+/g,'-').toLowerCase()+'-page.html','<!doctype html><html><head><meta charset="utf-8"><title>'+esc(name)+'</title></head><body><pre style="font-family:system-ui;white-space:pre-wrap;max-width:760px;margin:40px auto;padding:0 20px">'+esc(text)+'</pre></body></html>','text/html');
      logActivity('Vex created a website page + downloadable HTML ('+source+').');
      if(status) status.textContent='Page created, saved to project, HTML downloaded. Edit/publish in Website.';
    } else if(action==='brand'){
      download(name.replace(/\W+/g,'-').toLowerCase()+'-brand-kit.md','# '+name+'\n\n'+text+'\n');
      logActivity('Vex created brand kit file ('+source+').');
      if(status) status.textContent='Brand kit downloaded. Colors/logo in Branding.';
    }
    try{ window.dispatchEvent(new Event('launchable:platform-updated')); }catch(e){}
    renderActivity();
  }
  function renderProjects(){
    var el=$('ws-projects'); if(!el) return;
    var projects=load(PKEY,[]);
    el.innerHTML=projects.length?projects.map(function(p,i){
      return '<article class="ws-card"><strong>'+esc(p.name)+'</strong><span>'+esc(p.idea||'')+'</span><small>'+(p.pages?p.pages.length:0)+' pages · updated '+esc(String(p.updatedAt||'').slice(0,10))+'</small>'+
      '<div class="byok-actions"><button type="button" class="smash smash-small" data-proj-open="'+i+'">Open</button>'+
      '<button type="button" class="smash smash-small smash-ghost" data-proj-export="'+i+'">Export JSON</button>'+
      '<button type="button" class="smash smash-small smash-danger" data-proj-del="'+i+'">Delete</button></div></article>';
    }).join(''):'<p>No projects yet. Launch an idea or save the current business as a project.</p>';
    el.querySelectorAll('[data-proj-open]').forEach(function(b){b.addEventListener('click',function(){var p=load(PKEY,[])[+b.getAttribute('data-proj-open')];if(p&&$('idea-input')){$('idea-input').value=p.idea||p.name;var f=$('idea-form');if(f)f.dispatchEvent(new Event('submit',{cancelable:true}));show('website');}});});
    el.querySelectorAll('[data-proj-export]').forEach(function(b){b.addEventListener('click',function(){var p=load(PKEY,[])[+b.getAttribute('data-proj-export')];if(p)download(p.name.replace(/\W+/g,'-').toLowerCase()+'.json',JSON.stringify(p,null,2),'application/json');});});
    el.querySelectorAll('[data-proj-del]').forEach(function(b){b.addEventListener('click',function(){var ps=load(PKEY,[]);ps.splice(+b.getAttribute('data-proj-del'),1);store(PKEY,ps);renderProjects();});});
  }
  function renderCalendar(){
    var el=$('ws-calendar'); if(!el) return;
    var cal=load(CKEY,[]);
    el.innerHTML=cal.length?cal.map(function(d,i){return '<li><strong>'+esc(d.day)+'</strong> '+esc(d.title)+' <span class="status-chip">'+esc(d.status)+'</span> <button type="button" class="smash smash-small" data-cal="'+i+'">Approve</button></li>';}).join(''):'<li>No calendar yet. Vex → Build campaign.</li>';
    el.querySelectorAll('[data-cal]').forEach(function(b){b.addEventListener('click',function(){var c=load(CKEY,[]);c[+b.getAttribute('data-cal')].status='approved';store(CKEY,c);renderCalendar();});});
  }
  function renderActivity(){
    var el=$('ws-activity'); if(!el) return;
    var list=load(AKEY,[]);
    el.innerHTML=list.length?list.slice(0,12).map(function(a){return '<li>'+esc(a.text)+'</li>';}).join(''):'<li>Vex actions will appear here — pages, products, tasks, files created.</li>';
  }
  var current='dashboard';
  function show(view){
    if(VIEWS.indexOf(view)===-1) view='dashboard'; current=view;
    document.querySelectorAll('[data-ws-view]').forEach(function(sec){ sec.hidden = sec.getAttribute('data-ws-view')!==view; });
    document.querySelectorAll('[data-ws-nav]').forEach(function(a){ a.classList.toggle('current', a.getAttribute('data-ws-nav')===view); });
    try{ history.replaceState(null,'','#/'+view); }catch(e){}
    window.scrollTo({top:0,behavior:'smooth'});
  }
  api.show=show; api.vexRun=vexRun;
  function wrap(el, view){
    if(!el) return null;
    var sec=document.createElement('div'); sec.setAttribute('data-ws-view',view); sec.className='ws-view';
    el.parentNode.insertBefore(sec, el); sec.appendChild(el); return sec;
  }
  function panel(view, title, inner){
    var sec=document.createElement('section'); sec.className='panel ws-view'; sec.setAttribute('data-ws-view',view);
    sec.innerHTML='<div class="panel-head"><h2>'+title+'</h2></div>'+inner;
    var main=document.querySelector('main'); main.appendChild(sec); return sec;
  }
  function init(){
    if(document.body.classList.contains('ws-ready')) return; document.body.classList.add('ws-ready');
    var main=document.querySelector('main'); if(!main) return;
    // Extract platform sub-modules by heading
    var grid=document.querySelector('.platform-grid');
    var mods={};
    if(grid) Array.prototype.slice.call(grid.children).forEach(function(div){
      var h=div.querySelector('h3'); if(h) mods[h.textContent.trim()]=div;
    });
    // Views from existing sections
    wrap($('overview'),'dashboard');
    var hero=document.querySelector('.hero'); wrap(hero,'dashboard');
    wrap($('site'),'website');
    wrap($('vex'),'tasks');
    wrap($('backend'),'integrations');
    // New panels
    panel('projects','Projects','<p class="panel-lede">Your businesses, saved. Open one to keep building; export anytime.</p><div class="byok-actions"><button type="button" class="smash" id="ws-proj-save">Save current business as project</button></div><div id="ws-projects" class="ws-grid"></div>');
    panel('marketing','Marketing calendar','<p class="panel-lede">7-day plan, approval-first. Vex drafts; you approve; connect accounts to publish.</p><ul id="ws-calendar" class="plain-list"></ul>');
    // Move platform modules into views (wrapped in panels)
    function moveMod(title, view, heading){
      var div=mods[title]; if(!div) return;
      var sec=panel(view, heading||title, ''); sec.appendChild(div);
    }
    moveMod('Website versions & domain','website','Publish & versions');
    moveMod('Branding','branding','Branding');
    moveMod('Commerce','products','Products & orders');
    moveMod('Vex scheduled tasks','tasks','Scheduled tasks');
    moveMod('Marketing · social · email · research','marketing','Campaigns, social, email, research');
    moveMod('Analytics','analytics','Analytics');
    moveMod('Integrations','integrations','Integrations');
    moveMod('Security & vault','settings','Security & vault');
    moveMod('Pricing','settings','Pricing');
    // Settings: model panel (may be inside flow slot; flow moves it back on complete)
    var byok=$('byok');
    if(byok && !document.body.classList.contains('flow-gate')) wrap(byok,'settings');
    // Dashboard: Vex actions + activity + feature matrix
    var dash=document.querySelector('[data-ws-view="dashboard"]');
    var actions=document.createElement('section'); actions.className='panel';
    actions.innerHTML='<div class="panel-head"><h2>Vex executes — pick an action</h2><span class="status-chip">local model · free · no key</span></div>'+
      '<p class="panel-lede">Not a chat. Vex <strong>creates things</strong>: pages, products, tasks, campaigns, files — powered by your local model when connected (Settings), built-in otherwise. Everything approval-first.</p>'+
      '<div class="byok-actions">'+
      '<button type="button" class="smash smash-big" data-vex-action="page">Create website page</button>'+
      '<button type="button" class="smash" data-vex-action="product">Create product</button>'+
      '<button type="button" class="smash smash-alt" data-vex-action="campaign">Build 7-day campaign</button>'+
      '<button type="button" class="smash smash-alt2" data-vex-action="tasks">Create launch tasks</button>'+
      '<button type="button" class="smash smash-ghost" data-vex-action="brand">Make brand kit</button></div>'+
      '<p class="byok-result" id="ws-action-result" role="status" aria-live="polite"></p>'+
      '<h3>Activity</h3><ul id="ws-activity" class="plain-list"></ul>';
    if(dash) dash.parentNode.insertBefore(actions, dash.nextSibling), actions.setAttribute('data-ws-view','dashboard'), actions.classList.add('ws-view');
    var matrix=$('feature-matrix');
    if(matrix){ var mp=panel('dashboard','Everything in your workspace',''); mp.appendChild(matrix); }
    // Hide leftover platform/limits shells
    var plat=$('platform'); if(plat) plat.style.display='none';
    document.querySelectorAll('.limits').forEach(function(el){ el.style.display='none'; });
    // Chat: demote into collapsed drawer inside Tasks
    var chatWrap=document.querySelector('.chat-wrap');
    if(chatWrap){ var det=document.createElement('details'); det.className='chat-drawer';
      det.innerHTML='<summary>Ask Vex (optional)</summary>'; chatWrap.parentNode.insertBefore(det,chatWrap); det.appendChild(chatWrap); }
    // Nav rebuild
    var labels={dashboard:'Dashboard',projects:'Projects',website:'Website',products:'Products & orders',tasks:'Tasks',branding:'Branding',marketing:'Marketing',analytics:'Analytics',integrations:'Integrations',settings:'Settings · Model'};
    document.querySelectorAll('.side-nav, .topnav').forEach(function(nav){
      nav.innerHTML=VIEWS.map(function(v){return '<a href="#/'+v+'" data-ws-nav="'+v+'">'+labels[v]+'</a>';}).join('');
    });
    document.querySelectorAll('[data-ws-nav]').forEach(function(a){ a.addEventListener('click',function(e){ e.preventDefault(); show(a.getAttribute('data-ws-nav')); }); });
    document.querySelectorAll('[data-vex-action]').forEach(function(b){ b.addEventListener('click',function(){ vexRun(b.getAttribute('data-vex-action')); }); });
    var saveBtn=$('ws-proj-save');
    if(saveBtn) saveBtn.addEventListener('click',function(){
      var projects=load(PKEY,[]); projects.unshift(makeProject(bizName(),idea())); store(PKEY,projects); renderProjects();
      logActivity('Project saved: '+bizName());
    });
    renderProjects(); renderCalendar(); renderActivity();
    var start=(location.hash||'').replace('#/','');
    show(VIEWS.indexOf(start)>-1?start:'dashboard');
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
  return api;
});
