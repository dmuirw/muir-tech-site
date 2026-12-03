// "Get the app" button: Android/desktop Chrome installs directly; iPhone shows Add to Home Screen steps.
(function(){
// Inside the MUIR Tech iPhone/Android app: bottom tabs + phone alerts.
var C=window.Capacitor;if(C&&C.isNativePlatform&&C.isNativePlatform()){
 document.documentElement.classList.add('in-app');
 var P=(C.Plugins||{}),plat=C.getPlatform?C.getPlatform():'';
 function tabs(){if(document.getElementById('mtTabs'))return;var here=location.pathname.replace(/\/$/,'')||'/';
  var T=[['/','Home','M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],['/book','Book','M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z'],['/book?type=remote','Remote','M3 5h18v11H3zM8 20h8M12 16v4'],['/account','Messages','M4 5h16v11H8l-4 4z'],['tel:+16036002843','Call','M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z']];
  var n=document.createElement('nav');n.id='mtTabs';n.setAttribute('aria-label','App');
  n.innerHTML=T.map(function(t){var on=(t[0]===here&&!(here==='/book'&&/type=remote/.test(location.search)))||(t[0]==='/book?type=remote'&&here==='/book'&&/type=remote/.test(location.search))||(t[0]==='/book'&&here==='/book'&&!/type=remote/.test(location.search));
   return '<a href="'+t[0]+'"'+(on?' aria-current="page"':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+t[2]+'"/></svg><span>'+t[1]+'</span></a>'}).join('');
  document.body.appendChild(n)}
 var st=document.createElement('style');st.textContent='.in-app body{padding-bottom:calc(76px + env(safe-area-inset-bottom))}.in-app .mtapp,.in-app .mtapptip,.in-app .mtabs,.in-app .wtop,.in-app .prov.g{display:none!important}#mtTabs{position:fixed;left:0;right:0;bottom:0;z-index:9500;display:grid;grid-template-columns:repeat(5,1fr);padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:rgba(14,17,21,.94);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-top:1px solid rgba(216,180,90,.35)}#mtTabs a{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 2px;color:#c9ced6;text-decoration:none;font:600 12px/1.1 Inter,system-ui,sans-serif;border-radius:10px}#mtTabs svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#mtTabs a[aria-current=page]{color:#d8b45a}#mtTabs a:focus-visible{outline:2px solid #d8b45a}';
 document.head.appendChild(st);
 if(document.body)tabs();else document.addEventListener('DOMContentLoaded',tabs);
 var FCM_READY=false;var PN=P.PushNotifications;if(PN&&(plat==='ios'||FCM_READY)){
  PN.addListener('registration',function(t){fetch('/api/push/register',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({token:t.value,platform:plat})}).catch(function(){})});
  PN.addListener('pushNotificationActionPerformed',function(a){var u=a&&a.notification&&(a.notification.data||{}).url;if(u&&u.charAt(0)==='/')location.href=u});
  try{if(!sessionStorage.getItem('mtPush')){sessionStorage.setItem('mtPush','1');PN.checkPermissions().then(function(p){if(p.receive==='granted')return PN.register();if(p.receive==='prompt'||p.receive==='prompt-with-rationale')return PN.requestPermissions().then(function(r){if(r.receive==='granted')PN.register()})})}}catch(e){}
 }
 return;
}
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(function(){});
var standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;if(standalone)return;
var ios=/iphone|ipad|ipod/i.test(navigator.userAgent),deferred=null;
var b=document.createElement('button');b.type='button';b.className='mtapp';b.setAttribute('aria-label','Get the MUIR Tech app');b.innerHTML='<img src="/app/icon-192.png" alt="">';b.hidden=true;
var tip=document.createElement('div');tip.className='mtapptip';tip.hidden=true;tip.setAttribute('role','dialog');tip.setAttribute('aria-label','Install the app');
tip.innerHTML='<b>Add MUIR Tech to your home screen</b><ol><li>Tap the <b>Share</b> button <span aria-hidden="true">(square with an arrow)</span> at the bottom of Safari.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b> at the top right.</li></ol><button type="button" class="mtappx">Got it</button>';
function show(){if(sessionStorage.getItem('mtappHide'))return;b.hidden=false}
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferred=e;show()});
if(ios)setTimeout(show,1500);
b.onclick=function(){if(deferred){deferred.prompt();deferred.userChoice.then(function(){deferred=null;b.hidden=true})}else tip.hidden=!tip.hidden};
tip.querySelector('.mtappx').onclick=function(){tip.hidden=true;b.hidden=true;try{sessionStorage.setItem('mtappHide','1')}catch(e){}};
window.addEventListener('appinstalled',function(){b.hidden=true});
var s=document.createElement('style');s.textContent='.mtapp{position:fixed;left:12px;bottom:calc(var(--mtbar,0px) + 12px + env(safe-area-inset-bottom));transition:bottom .2s;z-index:9000;display:flex;flex-direction:column;align-items:center;gap:3px;padding:0;border:0;background:none;color:#f1f3f5;font:600 11px/1.1 Inter,system-ui,sans-serif;cursor:pointer;text-shadow:0 1px 3px rgba(0,0,0,.8)}.mtapp img{width:46px;height:46px;border-radius:12px;border:1px solid rgba(216,180,90,.6);box-shadow:0 6px 20px rgba(0,0,0,.5)}.mtapp:focus-visible{outline:3px solid #d8b45a;outline-offset:3px}.mtapptip{position:fixed;left:16px;right:16px;bottom:calc(var(--mtbar,0px) + 84px);z-index:9001;max-width:380px;padding:16px 18px;border-radius:16px;background:rgba(14,17,21,.97);border:1px solid rgba(216,180,90,.6);color:#f1f3f5;font:15px/1.5 Inter,system-ui,sans-serif}.mtapptip ol{margin:8px 0 12px;padding-left:20px}.mtappx{font:inherit;font-weight:600;padding:8px 16px;border-radius:10px;border:0;background:#d8b45a;color:#111418;cursor:pointer}@media print{.mtapp,.mtapptip{display:none}}';
function lift(){var bar=document.querySelector('.bar');if(!bar||!('IntersectionObserver'in window))return;new IntersectionObserver(function(es){var e=es[0],h=0;if(e.isIntersecting&&getComputedStyle(bar).display!=='none'){var r=bar.getBoundingClientRect();h=Math.max(0,innerHeight-r.top)}document.documentElement.style.setProperty('--mtbar',h+'px')},{threshold:[0,.25,.5,.75,1]}).observe(bar)}
document.head.appendChild(s);document.addEventListener('DOMContentLoaded',function(){document.body.appendChild(b);document.body.appendChild(tip);lift()});if(document.readyState!=='loading'){document.body.appendChild(b);document.body.appendChild(tip);lift()}})();
