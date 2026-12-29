/* Clerk auth (optional). Publishable key only — never put a Clerk secret key
   in frontend code. Redeem Clerk Pro via GitHub Student Developer Pack, create
   a Clerk app, paste its publishable key (pk_test_/pk_live_) in the panel or
   set CLERK_PUBLISHABLE_KEY on the backend (/api/config). No key = local auth. */
(function(root,factory){ if(typeof module==='object'&&module.exports) module.exports=factory(); else root.LaunchableClerk=factory(); })
(typeof self!=='undefined'?self:this,function(){ 'use strict';
  var KEY='launchable.clerk.v1';
  function validPublishableKey(k){ return /^pk_(test|live)_[A-Za-z0-9_-]{10,}$/.test(String(k||'').trim()); }
  function isSecretKey(k){ return /^sk_(test|live)_/.test(String(k||'').trim()); }
  function load(storage){ try{ var k=storage.getItem(KEY)||''; return validPublishableKey(k)?k:''; }catch(e){ return ''; } }
  function save(storage,k){ if(isSecretKey(k)) throw new Error('That is a SECRET key — never paste it in a browser. Use the publishable key (pk_...).');
    if(!validPublishableKey(k)) throw new Error('Publishable key must start pk_test_ or pk_live_');
    storage.setItem(KEY,String(k).trim()); return String(k).trim(); }
  function clear(storage){ storage.removeItem(KEY); }
  function mount(publishableKey, els){
    if(!validPublishableKey(publishableKey)) return Promise.reject(new Error('No valid Clerk publishable key'));
    return new Promise(function(resolve,reject){
      function boot(){
        var clerk=new window.Clerk(publishableKey);
        clerk.load().then(function(){
          if(els.userButton && clerk.user) clerk.mountUserButton(els.userButton);
          if(els.signIn && !clerk.user) clerk.mountSignIn(els.signIn);
          resolve(clerk);
        }).catch(reject);
      }
      if(window.Clerk) return boot();
      var s=document.createElement('script');
      s.src='https://cdn.jsdelivr.net/npm/@clerk/clerk-js@5/dist/clerk.browser.js';
      s.async=true; s.onload=boot; s.onerror=function(){reject(new Error('Clerk JS failed to load (offline/CSP) — local auth still works'));};
      document.head.appendChild(s);
    });
  }
  return {KEY:KEY,validPublishableKey:validPublishableKey,isSecretKey:isSecretKey,load:load,save:save,clear:clear,mount:mount};
});
