/* Launchable platform — 13-category feature matrix, free/BYOK real where possible.
   Local-first (localStorage), syncs to optional backend when logged in.
   Connect buttons open the provider; approval stays with you. */
(function () {
  'use strict';
  var KEY = 'launchable.platform.v1';
  var CATEGORIES = [
    ['ai-employee','1 · AI employee Vex','live','Tasks, schedule, approval, pause, retry, chat. Voice = browser speech if available.'],
    ['website','2 · Website builder','live','Generate, versions, restore, publish, download HTML, connect your domain.'],
    ['branding','3 · Branding & design','live','Name, SVG logo, colors, fonts, brand kit download.'],
    ['commerce','4 · E-commerce & payments','connect-required','Products, discounts, orders work. Add your Stripe/Whop checkout link to get paid.'],
    ['marketing','5 · Marketing & acquisition','drafts','Ads, SEO, outreach, competitor notes as approval drafts. Approval-first outreach.'],
    ['social','6 · Social media','connect-required','Drafts + approval queue. Connect Instagram/TikTok to publish.'],
    ['email','7 · Email & communication','connect-required','Drafts + approval. Connect Gmail or domain email to send.'],
    ['phone','8 · AI phone assistant','connect-required','Connect a phone provider and Vex answers calls.'],
    ['research','9 · Research & content','live','Docs, reports, spreadsheet CSV, presentation outline downloads. BYOK improves writing.'],
    ['integrations','10 · Integrations','connect-required','Connect Gmail, Calendar, Sheets, Slack, Notion, HubSpot.'],
    ['analytics','11 · Management & analytics','live','Live counts from your workspace and backend.'],
    ['security','12 · Security & control','live','Approval mode, permissions, pause-all, encrypted local vault note.'],
    ['account','13 · Account & pricing','live','Free forever here. BYOK token costs are yours. Clerk sign-in on by default.']
  ];
  var state = load();
  function load(){ try{ return Object.assign({businesses:[],products:[],orders:[],tasks:[],integrations:{},brand:{color:'#c8f542',accent:'#7c5cff',font:'Georgia'},versions:[],permissions:{approval:true,autonomous:false,paused:false},vault:null}, JSON.parse(localStorage.getItem(KEY)||'{}')); }catch(e){ return {businesses:[],products:[],orders:[],tasks:[],integrations:{},brand:{color:'#c8f542',accent:'#7c5cff',font:'Georgia'},versions:[],permissions:{approval:true,autonomous:false,paused:false},vault:null}; } }
  function save(){ localStorage.setItem(KEY, JSON.stringify(state)); renderAnalytics(); }
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function bizName(){ var el=document.querySelector('.pv-bar span'); return el?el.textContent.trim():'My Business'; }
  function download(name, text, type){ var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type:type||'text/plain'})); a.download=name; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},1500); }
  function backend(){ try{ var cfg=window.LaunchableBackend.load(localStorage); return (cfg&&cfg.token)?window.LaunchableBackend.makeClient(cfg):null; }catch(e){ return null; } }
  function sync(coll, body){ var b=backend(); if(b) b.create(coll,body).catch(function(){}); }
  function msg(id,t){ var el=$(id); if(el) el.textContent=t; }

  var LABELS={live:'Live',drafts:'Approval drafts','connect-required':'Connect account'};
  function renderMatrix(){
    $('feature-matrix').innerHTML = CATEGORIES.map(function(c){
      var connect=c[2]==='connect-required'?'<a class="smash smash-small" href="#integration-list">Connect</a>':'';
      return '<article class="feat"><h3>'+esc(c[1])+'</h3><span class="status-chip '+(c[2]==='live'?'ok-chip':'warn-chip')+'">'+esc(LABELS[c[2]]||c[2])+'</span><p>'+esc(c[3])+'</p>'+connect+'</article>';
    }).join('');
  }
  function logoSvg(name,color,accent){
    var initials=name.split(/\s+/).map(function(w){return w[0];}).join('').slice(0,2).toUpperCase()||'L';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="'+color+'"/><circle cx="178" cy="62" r="42" fill="'+accent+'"/><text x="34" y="158" font-family="Georgia,serif" font-size="104" font-weight="700" fill="#111">'+esc(initials)+'</text></svg>';
  }
  function renderBrand(){
    var b=state.brand, name=bizName();
    $('brand-logo').innerHTML=logoSvg(name,b.color,b.accent);
    $('brand-name').textContent=name;
    document.documentElement.style.setProperty('--brand',b.color);
    document.documentElement.style.setProperty('--brand-accent',b.accent);
    var pv=$('preview'); if(pv) pv.style.fontFamily=b.font+',serif';
  }
  function renderProducts(){
    $('product-list').innerHTML = state.products.length ? state.products.map(function(p,i){
      var price=(p.priceCents/100).toFixed(2), disc=p.discountPct?(' · '+p.discountCode+' -'+p.discountPct+'%'):'';
      var buy=p.checkoutUrl?'<a class="smash smash-small" href="'+esc(p.checkoutUrl)+'" target="_blank" rel="noopener">Checkout</a>':'<span class="status-chip warn-chip">connect checkout</span>';
      return '<li class="product-card"><strong>'+esc(p.title)+'</strong><span class="pv-price">$'+price+'</span>'+disc+' '+buy+' <button class="smash smash-small smash-ghost" data-order="'+i+'">Record order</button></li>';
    }).join('') : '<li>No products yet. Add one below.</li>';
    document.querySelectorAll('[data-order]').forEach(function(btn){ btn.addEventListener('click',function(){
      var p=state.products[+btn.getAttribute('data-order')];
      var total=Math.round(p.priceCents*(1-(p.discountPct||0)/100));
      var order={productId:p.title,totalCents:total,status:'pending',customerEmail:''};
      state.orders.push(order); save(); sync('orders',order); renderOrders(); msg('commerce-result','Order recorded as pending. Paid only when your payment provider confirms.');
    });});
  }
  function renderOrders(){
    $('order-list').innerHTML = state.orders.length ? state.orders.slice().reverse().map(function(o){
      return '<li>'+esc(o.productId||'Order')+' — $'+(o.totalCents/100).toFixed(2)+' · '+esc(o.status)+'</li>';
    }).join('') : '<li>No orders recorded.</li>';
  }
  function renderTasks(){
    $('platform-tasks').innerHTML = state.tasks.length ? state.tasks.slice().reverse().map(function(t){
      var i=state.tasks.indexOf(t);
      return '<li><strong>'+esc(t.title)+'</strong> · '+esc(t.kind)+' · '+esc(t.status)+(t.schedule?' · '+esc(t.schedule):'')+(t.recurring?' · recurring':'')+
      ' <button class="smash smash-small" data-tact="approve" data-i="'+i+'">Approve</button>'+
      ' <button class="smash smash-small smash-ghost" data-tact="pause" data-i="'+i+'">Pause</button>'+
      ' <button class="smash smash-small smash-ghost" data-tact="retry" data-i="'+i+'">Retry</button></li>';
    }).join('') : '<li>No scheduled tasks yet.</li>';
    document.querySelectorAll('[data-tact]').forEach(function(btn){ btn.addEventListener('click',function(){
      var t=state.tasks[+btn.getAttribute('data-i')], act=btn.getAttribute('data-tact');
      if(act==='approve') t.status='approved'; if(act==='pause') t.status='paused';
      if(act==='retry'){ t.status='queued'; t.attempts=(t.attempts||0)+1; }
      save(); renderTasks();
    });});
  }
  function renderIntegrations(){
    var providers=['gmail','calendar','sheets','slack','notion','hubspot','instagram','tiktok','stripe','whop','phone','domain','email'];
    var urls={gmail:'https://mail.google.com',calendar:'https://calendar.google.com',sheets:'https://sheets.google.com',slack:'https://slack.com',notion:'https://notion.so',hubspot:'https://hubspot.com',instagram:'https://instagram.com',tiktok:'https://tiktok.com',stripe:'https://dashboard.stripe.com',whop:'https://whop.com',phone:'https://twilio.com',domain:'https://dash.cloudflare.com',email:'https://workspace.google.com'};
    $('integration-list').innerHTML=providers.map(function(p){
      var st=state.integrations[p]==='connected'?'Connected':'Not connected';
      return '<li class="int-row"><strong>'+p+'</strong> <span class="status-chip '+(st==='Connected'?'ok-chip':'warn-chip')+'">'+st+'</span> <a class="smash smash-small" href="'+urls[p]+'" target="_blank" rel="noopener" data-int="'+p+'">Connect '+p+'</a></li>';
    }).join('');
    document.querySelectorAll('[data-int]').forEach(function(btn){ btn.addEventListener('click',function(){
      var p=btn.getAttribute('data-int'); state.integrations[p]='connect-required'; save(); sync('integrations',{provider:p,status:'connect-required'});
      msg('integration-result','Opening '+p+' — sign in there, then paste its checkout/OAuth details back here. Launchable never asks for your password.');
    });});
  }
  function renderAnalytics(){
    var el=$('analytics-grid'); if(!el) return;
    var revenue=state.orders.filter(function(o){return o.status!=='refunded';}).reduce(function(a,o){return a+o.totalCents;},0);
    var cards=[['Businesses',state.businesses.length||1],['Products',state.products.length],['Orders',state.orders.length],
      ['Recorded revenue','$'+(revenue/100).toFixed(2)],['Vex tasks',state.tasks.length],
      ['Approved',state.tasks.filter(function(t){return t.status==='approved';}).length],
      ['Versions',state.versions.length],['Integrations connected',Object.values(state.integrations).filter(function(v){return v==='connected';}).length]];
    var kpi=function(id,v){var e=$(id);if(e)e.textContent=v;}; kpi('kpi-tasks',state.tasks.length); kpi('kpi-products',state.products.length); kpi('kpi-orders',state.orders.length);
    el.innerHTML=cards.map(function(c){return '<div class="metric"><strong>'+esc(c[1])+'</strong><span>'+esc(c[0])+'</span></div>';}).join('');
    var b=backend(); if(b) b.analytics().then(function(r){ msg('analytics-note','Backend: '+JSON.stringify(r.analytics)); }).catch(function(){});
  }
  function draft(kind){
    var name=bizName(), templates={
      marketing:'MARKETING PLAN — '+name+'\nAudience: people with the exact problem in the idea.\nHook: one sentence promise.\nChannels: 1 ad draft, 3 social posts, 1 email — all approval-first.\nSEO: title, description, FAQ from real questions.\nReal people, no spam.',
      social:'SOCIAL DRAFT — Day one at '+name+'. Built in public, approved by a human before posting. #buildinpublic\nStatus: draft, connect Instagram/TikTok to publish.',
      email:'EMAIL DRAFT — Subject: '+name+' is open\nBody: Thanks for joining early. Reply and a human reads it.\nStatus: draft, connect Gmail/domain email to send.',
      research:'RESEARCH — '+name+'\nMarket: validate with 10 real conversations.\nCompetitors: list 3, note price + weakness.\nSources: add links you verified; Vex does not invent citations.',
      seo:'SEO PAGE — '+name+'\nTitle: '+name+' | what it does, for who\nDescription: one honest sentence.\nFAQ: price, delivery, refunds, contact.'
    };
    return templates[kind]||templates.marketing;
  }
  // Vault: AES-GCM + PBKDF2, note never leaves browser
  function b64(buf){ return btoa(String.fromCharCode.apply(null,new Uint8Array(buf))); }
  function unb64(s){ return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0);}); }
  async function vaultKey(pass,salt){
    var km=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:120000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function vaultSave(pass,note){
    var salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
    var key=await vaultKey(pass,salt);
    var ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,new TextEncoder().encode(note));
    state.vault={salt:b64(salt),iv:b64(iv),ct:b64(ct)}; save();
  }
  async function vaultRead(pass){
    if(!state.vault) throw new Error('Vault empty');
    var key=await vaultKey(pass,unb64(state.vault.salt));
    var pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(state.vault.iv)},key,unb64(state.vault.ct));
    return new TextDecoder().decode(pt);
  }

  function init(){
    if(!$('feature-matrix')) return;
    window.addEventListener('launchable:platform-updated',function(){ state=load(); renderProducts(); renderOrders(); renderTasks(); renderAnalytics(); });
  renderMatrix(); renderBrand(); renderProducts(); renderOrders(); renderTasks(); renderIntegrations(); renderAnalytics();
    $('brand-form').addEventListener('submit',function(e){ e.preventDefault();
      state.brand={color:$('brand-color').value,accent:$('brand-accent').value,font:$('brand-font').value}; save(); renderBrand(); msg('brand-result','Brand applied to preview.'); });
    $('logo-download').addEventListener('click',function(){ download('logo.svg',logoSvg(bizName(),state.brand.color,state.brand.accent),'image/svg+xml'); });
    $('brand-download').addEventListener('click',function(){ download('brand-kit.md','# '+bizName()+' brand kit\nColor '+state.brand.color+'\nAccent '+state.brand.accent+'\nFont '+state.brand.font+'\nLogo: logo.svg\n'); });
    $('product-form').addEventListener('submit',function(e){ e.preventDefault();
      var url=$('product-checkout').value.trim();
      if(url && !/^https:\/\//.test(url)){ msg('commerce-result','Checkout URL must be https (your Stripe/Whop payment link).'); return; }
      var p={title:$('product-title').value.trim(),priceCents:Math.round(parseFloat($('product-price').value||'0')*100),
        discountCode:$('product-discount-code').value.trim(),discountPct:Number($('product-discount-pct').value||0),checkoutUrl:url};
      if(!p.title) return; state.products.push(p); save(); sync('products',p); renderProducts(); msg('commerce-result','Product saved.'+(url?' Checkout links to your provider.':' Add a Stripe/Whop link to take real payment.')); });
    $('task-form').addEventListener('submit',function(e){ e.preventDefault();
      if(state.permissions.paused){ msg('task-result','Vex is paused in Security. Unpause first.'); return; }
      var t={title:$('task-title').value.trim(),kind:$('task-kind').value,schedule:$('task-schedule').value,recurring:$('task-recurring').checked,
        status:state.permissions.approval?'queued':'done',approvalRequired:state.permissions.approval,attempts:0};
      if(!t.title) return; state.tasks.push(t); save(); renderTasks();
      var b=backend(); if(b) b.saveTask({kind:['ad','social','email','support','chat','research','marketing','content','plan','seo'].includes(t.kind)?t.kind:'chat',title:t.title,status:t.status,schedule:t.schedule,recurring:t.recurring,output:''}).catch(function(){});
      msg('task-result','Task queued'+(t.approvalRequired?' for approval.':'.')); });
    document.querySelectorAll('[data-draft]').forEach(function(btn){ btn.addEventListener('click',function(){
      $('draft-output').value=draft(btn.getAttribute('data-draft')); }); });
    $('draft-download').addEventListener('click',function(){ download('vex-draft.md',$('draft-output').value||draft('marketing')); });
    $('sheet-download').addEventListener('click',function(){
      var rows=[['product','price_cents','discount_code','discount_pct']].concat(state.products.map(function(p){return[p.title,p.priceCents,p.discountCode,p.discountPct];}));
      download('products.csv',rows.map(function(r){return r.join(',');}).join('\n'),'text/csv'); });
    $('deck-download').addEventListener('click',function(){ download('pitch-outline.md','# '+bizName()+'\n1 Problem\n2 Product\n3 Product\n4 Price\n5 Ask\n'); });
    $('version-save').addEventListener('click',function(){
      state.versions.push({v:state.versions.length+1,at:new Date().toISOString(),html:$('preview').innerHTML}); save(); renderAnalytics();
      msg('website-result','Version '+state.versions.length+' saved locally.'); });
    $('version-restore').addEventListener('click',function(){
      var v=state.versions[state.versions.length-1]; if(!v){msg('website-result','No version saved yet.');return;}
      $('preview').innerHTML=v.html; msg('website-result','Restored version '+v.v+'.'); });
    $('publish-preview').addEventListener('click',function(){
      msg('website-result','Publish ready: Download HTML, host free on GitHub Pages/Render, then point your domain DNS (A/CNAME records from host) — connect your domain at your registrar.'); });
    $('perm-approval').checked=state.permissions.approval; $('perm-autonomous').checked=state.permissions.autonomous; $('perm-paused').checked=state.permissions.paused;
    ['approval','autonomous','paused'].forEach(function(k){ $('perm-'+k).addEventListener('change',function(){
      state.permissions[k]=$('perm-'+k).checked; save(); msg('security-result','Permissions saved. Approval '+(state.permissions.approval?'on':'off')+', paused '+(state.permissions.paused?'yes':'no')+'.'); }); });
    $('vault-save').addEventListener('click',function(){ vaultSave($('vault-pass').value,$('vault-note').value)
      .then(function(){ msg('security-result','Vault note encrypted in this browser (AES-GCM).'); })
      .catch(function(e){ msg('security-result','Vault failed: '+e.message); }); });
    $('vault-read').addEventListener('click',function(){ vaultRead($('vault-pass').value)
      .then(function(t){ $('vault-note').value=t; msg('security-result','Vault unlocked locally.'); })
      .catch(function(){ msg('security-result','Wrong passphrase or empty vault.'); }); });
    $('business-save').addEventListener('click',function(){
      var biz={name:bizName(),idea:$('idea-input').value,brand:state.brand};
      state.businesses.push(biz); save(); sync('businesses',biz); msg('analytics-note','Business saved locally'+(backend()?' + backend.':'. Connect backend to sync.')); });
    // Clerk
    var clerkSaved=window.LaunchableClerk.load(localStorage);
    var clerkKey=window.LaunchableClerk.resolve(localStorage);
    $('clerk-key').value=clerkKey;
    msg('clerk-result',clerkSaved?'Clerk on (your saved publishable key).':'Clerk on by default (Launchable app, GitHub/Google/email).');
    var b=backend(); if(b && !clerkSaved) b.config().then(function(c){ if(c.clerkPublishableKey && c.clerkPublishableKey!==clerkKey){ clerkKey=c.clerkPublishableKey; $('clerk-key').value=clerkKey; window.LaunchableClerk.mount(clerkKey,{signIn:$('flow-clerk-signin')||$('clerk-signin'),userButton:$('flow-clerk-user')||$('clerk-user')}).catch(function(e){ msg('clerk-result',e.message); }); } }).catch(function(){});
    $('clerk-save').addEventListener('click',function(){
      try{ var k=window.LaunchableClerk.save(localStorage,$('clerk-key').value); msg('clerk-result','Publishable key saved in browser.');
        window.LaunchableClerk.mount(k,{signIn:$('flow-clerk-signin')||$('clerk-signin'),userButton:$('flow-clerk-user')||$('clerk-user')})
          .then(function(){ msg('clerk-result','Clerk ready. Use the GitHub/Google/email buttons, or local auth below.'); })
          .catch(function(e){ msg('clerk-result',e.message); });
      }catch(e){ msg('clerk-result',e.message); } });
    $('clerk-clear').addEventListener('click',function(){ window.LaunchableClerk.clear(localStorage); clerkKey=window.LaunchableClerk.DEFAULT_PUBLISHABLE_KEY; $('clerk-key').value=clerkKey; msg('clerk-result','Override cleared — back to default Launchable Clerk app. Local auth also works.'); window.LaunchableClerk.mount(clerkKey,{signIn:$('flow-clerk-signin')||$('clerk-signin'),userButton:$('flow-clerk-user')||$('clerk-user')}).catch(function(e){ msg('clerk-result',e.message); }); });
    window.LaunchableClerk.mount(clerkKey,{signIn:$('flow-clerk-signin')||$('clerk-signin'),userButton:$('flow-clerk-user')||$('clerk-user')})
      .then(function(){ msg('clerk-result','Clerk ready. Use the GitHub/Google/email buttons, or local auth below.'); })
      .catch(function(e){ msg('clerk-result',e.message); });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
  window.LaunchablePlatform={CATEGORIES:CATEGORIES,logoSvg:logoSvg,draft:draft,_state:function(){return state;}};
})();
