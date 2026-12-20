/* Remote help: explain what happens before joining (David 12-20-2026). Any link to join.zoho.com opens this first. */
(function(){
  var st=document.createElement('style');
  st.textContent='.jhw{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:16px}.jhw[hidden]{display:none}.jhb{background:#11151A;color:#E8EAED;border:3px solid #8E96A0;border-radius:18px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:24px 22px;font:17px/1.55 Inter,system-ui,sans-serif}.jhb h2{font-family:"MUIR Tech Display",Syne,sans-serif;text-transform:uppercase;letter-spacing:.04em;font-size:22px;margin:0 0 12px;color:#fff}.jhb ol{padding-left:22px;margin:0 0 14px}.jhb li{margin:0 0 10px}.jhb b{color:#D9C68C}.jhb .jhn{font-size:15px;opacity:.85;margin:0 0 16px}.jhbtns{display:flex;flex-wrap:wrap;gap:12px}.jhbtns .key{flex:1 1 180px;justify-content:center;text-align:center}';
  document.head.appendChild(st);
  var w=document.createElement('div');w.className='jhw';w.hidden=true;w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-labelledby','jhT');
  w.innerHTML='<div class="jhb"><h2 id="jhT">Joining remote help</h2><ol>'
   +'<li><b>Get your session ID.</b> We send it to you by text or email when we are ready to start.</li>'
   +'<li><b>Tap Join now</b> below and type in your session ID.</li>'
   +'<li><b>On a computer:</b> a small Zoho Assist file downloads. Open it.<br><b>On a phone or tablet:</b> install the free <b>Zoho Assist – Customer</b> app when asked, open it, and type in the session ID there.</li>'
   +'<li><b>You stay in control.</b> Nothing happens until you tap Allow, and you can end the session any time.</li></ol>'
   +'<p class="jhn">Zoho Assist is the secure remote support service we use. Stuck? Text us and we will walk you through it.</p>'
   +'<div class="jhbtns"><a class="key k1" id="jhGo" href="https://join.zoho.com" target="_blank" rel="noopener">Join now</a><button type="button" class="key k2" id="jhX">Not yet</button></div></div>';
  function put(){document.body.appendChild(w)}
  if(document.body)put();else document.addEventListener('DOMContentLoaded',put);
  var back=null;
  function close(){w.hidden=true;if(back)try{back.focus()}catch(e){}}
  w.addEventListener('click',function(e){if(e.target===w||e.target.id==='jhX')close();if(e.target.id==='jhGo')setTimeout(close,300)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!w.hidden)close()});
  document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href*="join.zoho.com"]');if(!a||a.id==='jhGo')return;e.preventDefault();back=a;w.hidden=false;w.querySelector('#jhGo').focus()},true);
})();
