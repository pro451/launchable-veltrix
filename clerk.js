/* Clerk auth, on by default. Publishable key only — never put a Clerk secret
   key in frontend code. DEFAULT_PUBLISHABLE_KEY is the Launchable Clerk app
   (Development instance, Email/Google/GitHub sign-in, created via GitHub
   Student Pack account). Users may override with their own pk_... in the
   panel; clearing the override falls back to this default. Local auth also
   remains available. For production, swap in a pk_live_ key.

   Loading (Clerk JS v6 / Core 3, script-tag route): the browser bundle must be loaded
   from the instance's Frontend API domain with the publishable key in a
   data-clerk-publishable-key attribute. The bundle then creates the instance
   itself as window.Clerk (it is NOT a constructor). Loading it from a generic
   CDN without the attribute leaves window.Clerk keyed with "" and sign-in
   never renders — that was the "Clerk sign-in could not load" bug. */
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
  // pk_test_<base64(frontend-api-domain + '$')> -> frontend-api-domain
  function frontendApi(k){
    if(!validPublishableKey(k)) return '';
    var part=String(k).trim().split('_')[2]||'';
    try{
      var b64=part.replace(/-/g,'+').replace(/_/g,'/');
      while(b64.length%4) b64+='=';
      var decoded=(typeof atob==='function')?atob(b64):Buffer.from(b64,'base64').toString('utf8');
      var domain=decoded.replace(/\$$/,'');
      return /^[a-z0-9.-]+$/i.test(domain)?domain:'';
    }catch(e){ return ''; }
  }
  function scriptUrl(k){ var d=frontendApi(k); return d?('https://'+d+'/npm/@clerk/clerk-js@6/dist/clerk.browser.js'):''; }

  var loadPromise=null, loadedKey='', listenerOn=false, mountedSignIn=[], mountedUser=[];
  function announce(clerk){ try{ window.dispatchEvent(new CustomEvent('launchable:clerk',{detail:{user:clerk.user||null}})); }catch(e){} }
  function announceError(err){ try{ window.dispatchEvent(new CustomEvent('launchable:clerk-error',{detail:{message:String(err&&err.message||err)}})); }catch(e){} }

  function loadClerk(publishableKey){
    if(loadPromise && loadedKey===publishableKey) return loadPromise;
    if(typeof window!=='undefined' && window.Clerk && loadedKey && loadedKey!==publishableKey)
      return Promise.reject(new Error('Clerk key changed — reload the page to load that Clerk app.'));
    loadedKey=publishableKey;
    loadPromise=new Promise(function(resolve,reject){
      var settled=false;
      var timer=setTimeout(function(){ fail(new Error('Clerk sign-in timed out loading — check your connection, then retry.')); },20000);
      function fail(err){ if(settled) return; settled=true; clearTimeout(timer);
        loadPromise=null; loadedKey=''; announceError(err); reject(err); }
      function boot(){
        var clerk=window.Clerk;
        if(!clerk||typeof clerk.load!=='function')
          return fail(new Error('Clerk JS loaded without an instance — retry, or use your Launchable account below.'));
        clerk.load().then(function(){
          if(settled) return; settled=true; clearTimeout(timer);
          if(clerk.addListener&&!listenerOn){ listenerOn=true;
            clerk.addListener(function(){ announce(clerk); }); }
          resolve(clerk);
        }).catch(fail);
      }
      if(window.Clerk) return boot();
      var s=document.createElement('script');
      s.src=scriptUrl(publishableKey);
      s.async=true; s.crossOrigin='anonymous';
      s.setAttribute('data-clerk-publishable-key',publishableKey);
      s.onload=boot;
      s.onerror=function(){ if(s.parentNode) s.parentNode.removeChild(s);
        fail(new Error('Clerk JS failed to load (offline/CSP) — retry, or use your Launchable account below.')); };
      document.head.appendChild(s);
    });
    return loadPromise;
  }

  // Clerk hosted account portal (works even if Clerk JS never loads).
  function hostedSignInUrl(publishableKey, redirectUrl){
    var d=frontendApi(publishableKey); if(!d) return '';
    var u='https://'+d+'/sign-in';
    if(redirectUrl) u+='?redirect_url='+encodeURIComponent(redirectUrl);
    return u;
  }
  var STRATEGIES={github:'oauth_github',google:'oauth_google'};
  // Instant own buttons: try authenticateWithRedirect, but NEVER hang —
  // after 4s (or any error) fall back to the hosted sign-in page redirect.
  function signInWith(publishableKey, provider, btn){
    var here=(typeof window!=='undefined'&&window.location)?window.location.href:'';
    var hosted=hostedSignInUrl(publishableKey, here);
    function goHosted(){ if(hosted&&typeof window!=='undefined') window.location.href=hosted; }
    if(btn){ btn.disabled=true; btn.dataset.label=btn.textContent; btn.textContent='Opening…'; }
    if(provider==='email'||!STRATEGIES[provider]){ goHosted(); return Promise.resolve('hosted'); }
    var raced=false;
    var timer=setTimeout(function(){ raced=true; goHosted(); },4000);
    return loadClerk(publishableKey).then(function(clerk){
      if(raced) return 'hosted';
      clearTimeout(timer);
      if(clerk.user){ announce(clerk); return 'signed-in'; }
      return clerk.client.signIn.authenticateWithRedirect({
        strategy:STRATEGIES[provider], redirectUrl:here, redirectUrlComplete:here
      }).then(function(){ return 'redirect'; });
    }).catch(function(){ clearTimeout(timer); if(!raced) goHosted(); return 'hosted'; });
  }

  function mount(publishableKey, els){
    els=els||{};
    if(!validPublishableKey(publishableKey)) return Promise.reject(new Error('No valid Clerk publishable key'));
    if(!scriptUrl(publishableKey)) return Promise.reject(new Error('Clerk publishable key does not decode to a Frontend API domain'));
    return loadClerk(publishableKey).then(function(clerk){
      // No embedded widget: instant own GitHub/Google/email buttons (signInWith).
      if(els.userButton&&clerk.user&&mountedUser.indexOf(els.userButton)<0){
        mountedUser.push(els.userButton);
        clerk.mountUserButton(els.userButton);
      }
      announce(clerk);
      return clerk;
    });
  }
  return {KEY:KEY,DEFAULT_PUBLISHABLE_KEY:DEFAULT_PUBLISHABLE_KEY,validPublishableKey:validPublishableKey,isSecretKey:isSecretKey,load:load,resolve:resolve,save:save,clear:clear,frontendApi:frontendApi,scriptUrl:scriptUrl,mount:mount,hostedSignInUrl:hostedSignInUrl,signInWith:signInWith,loadClerk:loadClerk};
});
