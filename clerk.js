/* Clerk auth, on by default. Publishable key only — never put a Clerk secret
   key in frontend code. DEFAULT_PUBLISHABLE_KEY is the Launchable Clerk app
   (Development instance, Email/Google/GitHub sign-in, created via GitHub
   Student Pack account). Users may override with their own pk_... in the
   panel; clearing the override falls back to this default. Local auth also
   remains available. For production, swap in a pk_live_ key. */
(function(root,factory){ if(typeof module==='object'&&module.exports) module.exports=factory(); else root.LaunchableClerk=factory(); })
(typeof self!=='undefined'?self:this,function(){ 'use strict';
  var KEY='launchable.clerk.v1';
  var DEFAULT_PUBLISHABLE_KEY='pk_test_cXVhbGl0eS1qYWNrYWwtMzc2OS5jbGVyay5hY2NvdW50cy5kZXYk';
  function validPublishableKey(k){ return /^pk_(test|live)_[A-Za-z0-9_-]{10,}$/.test(String(k||'').trim()); }
  function isSecretKey(k){ return /^sk_(test|live)_/.test(String(k||'').trim()); }
  function load(storage){ try{ var k=storage.getItem(KEY)||''; return validPublishableKey(k)?k:''; }catch(e){ return ''; } }
  // Saved override wins, then backend config, then built-in default.
  function resolve(storage,backendKey){ var saved=load(storage); if(saved) return saved;
    if(validPublishableKey(backendKey)) return String(backendKey).trim(); return DEFAULT_PUBLISHABLE_KEY; }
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
          function announce(){ try{ window.dispatchEvent(new CustomEvent('launchable:clerk',{detail:{user:clerk.user||null}})); }catch(e){} }
          if(els.userButton && clerk.user) clerk.mountUserButton(els.userButton);
          if(els.signIn && !clerk.user) clerk.mountSignIn(els.signIn,{routing:'virtual'});
          if(clerk.addListener) clerk.addListener(function(){ announce(); });
          announce();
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
  return {KEY:KEY,DEFAULT_PUBLISHABLE_KEY:DEFAULT_PUBLISHABLE_KEY,validPublishableKey:validPublishableKey,isSecretKey:isSecretKey,load:load,resolve:resolve,save:save,clear:clear,mount:mount};
});
