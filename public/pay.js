/* MUIR Tech Pay button + Pay window (card via Stripe, or Zelle) 12-01-2026 */
(function(){
"use strict";
var STRIPE='https://buy.stripe.com/eVq3cu2DP23Q4v532L2go00';
var ZELLE='(617) 719-5544', ZELLE_NAME='David Muir Williamson';
var css='.mtpay-btn{margin-left:0}'+
'#mtpay{position:fixed;inset:0;z-index:100;display:flex;align-items:flex-start;justify-content:center;padding:calc(12px + env(safe-area-inset-top)) 12px calc(24px + env(safe-area-inset-bottom));background:rgba(0,0,0,.6);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}'+
'#mtpay[hidden]{display:none}'+
'#mtpay .box{width:min(440px,100%);margin:auto 0;background:rgba(6,22,29,.98);color:var(--ink,#EEF3F5);border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.6)}'+
'html:has(#theme option[value="light"]:checked) #mtpay .box{background:#EFEBE3;border-color:rgba(0,0,0,.2)}'+
'#mtpay h2{margin:0 0 4px;font-family:"MUIR Tech Display","Syne",sans-serif;font-size:24px;letter-spacing:.03em;text-transform:uppercase}'+
'#mtpay .sub{margin:0 0 16px;font-size:16px;opacity:.85}'+
'#mtpay .amt{font:700 28px/1.1 "MUIR Tech Display","Syne",sans-serif;margin:0 0 14px}'+
'#mtpay .opt{border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:14px;margin:0 0 12px}'+
'html:has(#theme option[value="light"]:checked) #mtpay .opt{border-color:rgba(0,0,0,.2)}'+
'#mtpay .opt h3{margin:0 0 6px;font-size:18px}'+
'#mtpay .opt p{margin:0 0 10px;font-size:16px;line-height:1.45}'+
'#mtpay .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}'+
'#mtpay .num{font:700 20px/1.2 ui-monospace,Menlo,monospace}'+
'#mtpay .x{float:right;background:none;border:0;color:inherit;font-size:30px;line-height:1;cursor:pointer;padding:0 4px;min-width:44px;min-height:44px}'+
'#mtpay .lab{display:block;font-size:15px;margin:0 0 4px}'+
'#mtpay #mtpay-amt{font:inherit;font-size:18px;width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.35);background:rgba(4,22,30,.8);color:inherit;min-height:46px;margin:0 0 12px}'+
'html:has(#theme option[value="light"]:checked) #mtpay #mtpay-amt{background:#fff;border-color:rgba(0,0,0,.35)}'+
'#mtpay .ck{display:flex;align-items:flex-start;gap:12px;cursor:pointer;font-size:16px;line-height:1.4;margin:0 0 6px;position:relative}'+
'#mtpay .ck input{position:absolute;opacity:0;width:30px;height:30px;margin:0;cursor:pointer}'+
'#mtpay .ck .sq{flex:none;width:30px;height:30px;border:2px solid var(--gold,#C4CAD0);border-radius:6px;display:flex;align-items:center;justify-content:center}'+
'#mtpay .ck input:checked+.sq{background:var(--gold,#C4CAD0)}'+
'#mtpay .ck input:checked+.sq::after{content:"";width:8px;height:15px;border:solid #030608;border-width:0 3px 3px 0;transform:rotate(45deg) translate(-1px,-2px)}'+
'#mtpay .ck input:focus-visible+.sq{outline:3px solid #fff;outline-offset:2px}'+
'#mtpay .row:has(.brands)>.key,#mtpay .row:has(.zmark)>.key{width:214px!important;justify-content:center;white-space:nowrap}#mtpay .brands{display:grid;grid-template-columns:repeat(2,48px);gap:6px;align-self:center;margin-left:16px}@media (max-width:700px){#mtpay .brands{display:flex;justify-content:center;gap:10px;width:100%;margin:16px 0 18px}#mtpay .row:has(.brands),#mtpay .row:has(.zmark){justify-content:center}}#mtpay .brands svg,#mtpay .zmark svg{display:block;border-radius:4px;box-shadow:0 0 0 1px rgba(0,0,0,.25)}#mtpay .zmark{align-self:center;margin-left:16px;width:102px;display:flex;justify-content:center}#mtpay .nofee{opacity:1!important;display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center;font-size:16px;color:inherit}#mtpay .nfi{display:inline-flex;align-items:center;gap:8px}#mtpay .nfi b{font-weight:700}#mtpay .pz{flex:none;display:block}#mtpay .zh{display:flex;align-items:center;gap:10px}#mtpay .note{font-size:15px;opacity:.85;margin:0 0 8px 42px}'+
'#mtpay .tot{font:700 18px/1.35 "MUIR Tech Display","Syne",sans-serif;margin:0 0 12px;min-height:1px}'+
'header a.key.k1[href^="tel:"],header .mtpay-btn,#mtpay .key{display:inline-flex!important;background:none!important;border-style:solid!important;border-width:0 20px!important;border-color:transparent!important;border-image:url(/assets/keycap-silver2.webp) 0 96 fill / 0 20px stretch!important;border-radius:0!important;height:64px!important;min-height:0!important;padding:11px 12px 0!important;align-items:flex-start!important;justify-content:center!important;color:#FFFFFF!important;font-size:14px!important;letter-spacing:.07em!important;text-decoration:none!important;font-weight:700!important;text-shadow:0 0 2px #000,0 1px 3px rgba(0,0,0,.95),0 0 6px rgba(0,0,0,.6)!important;box-shadow:none!important;box-sizing:border-box!important;filter:drop-shadow(0 3px 6px rgba(0,0,0,.35));transition:transform .14s cubic-bezier(.3,.7,.4,1),filter .2s!important}'+
'#mtpay .box,#mtpay .opt,#mtpay #mtpay-amt{border-width:3px!important;border-style:solid!important;border-color:var(--gold,#C4CAD0)!important}'+'#mtpay .ck .sq{border-width:3px!important}'+'#mtpay .qp{gap:4px 6px!important}#mtpay .qpb[aria-pressed="true"]{transform:translateY(5px) scaleY(.94)!important;filter:brightness(.82)!important}'+'.cq button,.asst .cb{background:none!important;border-style:solid!important;border-width:0 20px!important;border-color:transparent!important;border-image:url(/assets/keycap-btn.webp?v=2) 0 162 fill / 0 20px stretch!important;border-radius:0!important;padding:9px 6px 20px!important;min-height:60px!important;color:var(--gold,#C4CAD0)!important;font-size:14px!important;line-height:1.25!important;box-shadow:none!important;transition:transform .14s!important}'+'.cq button:active,.asst .cb:active{transform:translateY(4px) scaleY(.95)!important}'+'.k1,.sug button{--gold:#C4CAD0;--gold2:#8A939B}.k1:hover{background:#DDE2E6!important;box-shadow:0 0 16px rgba(196,202,208,.3)!important}.sug button{background:#C4CAD0!important}'+'header a.key.k1[href^="tel:"]::before,header .mtpay-btn::before,#mtpay .key::before{display:none!important}'+
'header a.key.k1[href^="tel:"]:hover,header .mtpay-btn:hover,#mtpay .key:hover{transform:translateY(4px) scaleY(.96)!important;filter:brightness(1.04) drop-shadow(0 2px 6px rgba(0,0,0,.35))!important;background:none!important}'+
'header a.key.k1[href^="tel:"]:active,header .mtpay-btn:active,#mtpay .key:active{transform:translateY(7px) scaleY(.92)!important}'+
'header .mtpay-btn{min-width:110px}'+
'#mtpay .qpl{font-size:15px;margin:0 0 6px!important}'+
'#mtpay .qp{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}'+
'#mtpay .qpb{font:inherit;font-size:15px;color:inherit;background:transparent;border:1px solid var(--gold,#C4CAD0);border-radius:999px;padding:8px 14px;min-height:44px;cursor:pointer}'+
'#mtpay .qpb[aria-pressed="true"]{background:var(--gold,#C4CAD0);color:#030608}'+
'#mtpay .ok{font-size:15px;margin:6px 0 0}';
var s=document.createElement('style');s.id='mtpaycss';s.textContent=css;document.head.appendChild(s);

var job='',amount=0,last=null;
function money(n){return '$'+Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function copy(txt,okEl){function done(){okEl.hidden=false;setTimeout(function(){okEl.hidden=true},2500)}
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(done,done);else{var t=document.createElement('textarea');t.value=txt;document.body.appendChild(t);t.select();try{document.execCommand('copy')}catch(e){}t.remove();done()}}
var M;
function build(){
 M=el('div');M.id='mtpay';M.hidden=true;M.setAttribute('role','dialog');M.setAttribute('aria-modal','true');M.setAttribute('aria-labelledby','mtpay-h');
 M.innerHTML='';var b=el('div','box');M.appendChild(b);
 M.addEventListener('click',function(e){if(e.target===M)close()});
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!M.hidden)close()});
 document.body.appendChild(M);
}
function render(){
 var b=M.firstChild;b.innerHTML='';
 var x=el('button','x','×');x.type='button';x.setAttribute('aria-label','Close');x.onclick=close;b.appendChild(x);
 var h=el('h2',null,'Pay MUIR Tech');h.id='mtpay-h';b.appendChild(h);
 b.appendChild(el('p','sub',job?('Job '+job):'Pay for a visit, remote help or a job.'));
 if(amount>0)b.appendChild(el('p','amt',money(amount)));
 var o1=el('div','opt');o1.appendChild(el('h3',null,'Debit or credit card, Apple Pay or Cash App'));
 var amtIn=null;
 if(!(amount>0)){var lb=el('label','lab','Amount on your bill');lb.setAttribute('for','mtpay-amt');o1.appendChild(lb);amtIn=el('input');amtIn.id='mtpay-amt';amtIn.type='text';amtIn.inputMode='decimal';amtIn.placeholder='$0.00';amtIn.autocomplete='off';o1.appendChild(amtIn);var qbs=[];[['Online help:','Online help time',[['15 min',30],['30 min',50],['1 hour',80]]],['House call:','House call time',[['15 min',45],['30 min',70],['1 hour',105]]]].forEach(function(g){var qp=el('div','qp');qp.setAttribute('role','group');qp.setAttribute('aria-label',g[1]);g[2].forEach(function(x){var q=el('button','qpb key k1',x[0]+' \u00b7 $'+x[1]);q.type='button';qbs.push(q);q.onclick=function(){amtIn.value=x[1];qbs.forEach(function(c){c.setAttribute('aria-pressed',c===q?'true':'false')});upd()};qp.appendChild(q)});o1.insertBefore(el('p','qpl',g[0]),lb);o1.insertBefore(qp,lb)});o1.insertBefore(el('p','qpl','After the first hour, time starts over in the same blocks.'),lb)}
 var ck=el('label','ck');var cb=el('input');cb.type='checkbox';cb.id='mtpay-cc';var box=el('span','sq');box.setAttribute('aria-hidden','true');var ct=el('span',null,'I’m paying with a credit card (adds the card company’s standard 2.9% + 30¢ fee)');ck.appendChild(cb);ck.appendChild(box);ck.appendChild(ct);o1.appendChild(ck);
 var nf=el('p','note nofee');nf.innerHTML='<span class="nfi"><svg class="pz" viewBox="0 0 40 28" width="36" height="26" aria-hidden="true"><rect x="1" y="1" width="38" height="26" rx="4" fill="#1F4E8C" stroke="#fff" stroke-width="1.5"/><rect x="1" y="6" width="38" height="5" fill="#0B1F3A"/><rect x="5" y="15" width="8" height="6" rx="1.2" fill="#E8C35A"/><text x="35" y="23.5" font-family="Arial,sans-serif" font-weight="700" font-size="7" fill="#fff" text-anchor="end">DEBIT</text></svg><b>Debit card</b> no fee</span><span class="nfi"><svg class="pz" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#6D1ED4"/><path d="M9.5 9.5h13v3.2l-8.6 9.6h8.6v3.2h-13v-3.2l8.6-9.6H9.5z" fill="#fff"/><rect x="14.6" y="5.6" width="2.8" height="4.6" fill="#fff"/><rect x="14.6" y="21.8" width="2.8" height="4.6" fill="#fff"/></svg><b>Zelle</b> no fee</span>';o1.appendChild(nf);
 var tot=el('p','tot');tot.setAttribute('aria-live','polite');o1.appendChild(tot);
 function base(){if(amount>0)return amount;var v=parseFloat(String(amtIn.value).replace(/[^0-9.]/g,''));return isFinite(v)&&v>0?v:0}
 function upd(){var b=base();if(!b){tot.textContent='';return}var f=cb.checked?Math.round((b*0.029+0.30)*100)/100:0;tot.textContent=(f?('Bill '+money(b)+' + card fee '+money(f)+' = '):'')+'Type '+money(b+f)+' on the next page.'}
 cb.addEventListener('change',upd);if(amtIn)amtIn.addEventListener('input',upd);upd();
 var a=el('a','key k1','Pay by card');a.href=STRIPE+(job?('?client_reference_id='+encodeURIComponent(job)):'');a.target='_blank';a.rel='noopener';var pr=el('div','row');pr.appendChild(a);var bm=el('span','brands');bm.setAttribute('aria-label','Visa, Mastercard, American Express, Discover');bm.innerHTML='<svg viewBox="0 0 48 30" width="48" height="30" role="img"><title>Visa</title><rect width="48" height="30" rx="4" fill="#fff"/><text x="24" y="20.5" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-style="italic" font-size="13" fill="#1A1F71" text-anchor="middle">VISA</text></svg><svg viewBox="0 0 48 30" width="48" height="30" role="img"><title>Mastercard</title><rect width="48" height="30" rx="4" fill="#fff"/><circle cx="19.5" cy="15" r="9" fill="#EB001B"/><circle cx="28.5" cy="15" r="9" fill="#F79E1B"/><path d="M24 7.2a9 9 0 0 1 0 15.6a9 9 0 0 1 0-15.6z" fill="#FF5F00"/></svg><svg viewBox="0 0 48 30" width="48" height="30" role="img"><title>American Express</title><rect width="48" height="30" rx="4" fill="#1F72CD"/><text x="24" y="19.5" font-family="Arial,sans-serif" font-weight="700" font-size="10" fill="#fff" text-anchor="middle" letter-spacing=".5">AMEX</text></svg><svg viewBox="0 0 48 30" width="48" height="30" role="img"><title>Discover</title><rect width="48" height="30" rx="4" fill="#fff"/><text x="4" y="18.5" font-family="Arial,sans-serif" font-weight="700" font-size="7.4" fill="#231F20">DISC</text><circle cx="27.2" cy="15.8" r="3.6" fill="#F48120"/><text x="31.2" y="18.5" font-family="Arial,sans-serif" font-weight="700" font-size="7.4" fill="#231F20">VER</text></svg>';pr.appendChild(bm);var pr2=el('div','row');var zb=el('button','key k1','Pay with Zelle');zb.type='button';zb.onclick=function(){var z=M.querySelectorAll('.opt');z[z.length-1].scrollIntoView({behavior:'smooth',block:'start'})};pr2.appendChild(zb);var zm=el('span','zmark');zm.innerHTML='<svg viewBox="0 0 92 32" width="92" height="32" role="img"><title>Zelle</title><rect width="92" height="32" rx="7" fill="#6D1ED4"/><path d="M8 8.5h13v3l-8.4 9.5h8.4v3H8v-3l8.4-9.5H8z" fill="#fff"/><rect x="13.1" y="5" width="2.8" height="4" fill="#fff"/><rect x="13.1" y="23.5" width="2.8" height="4" fill="#fff"/><text x="57" y="22" font-family="Arial,sans-serif" font-weight="700" font-size="17" fill="#fff" text-anchor="middle">Zelle</text></svg>';pr2.appendChild(zm);o1.appendChild(pr);o1.appendChild(pr2);b.appendChild(o1);
 var o2=el('div','opt');var zh=el('h3','zh');zh.innerHTML='<svg class="pz" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#6D1ED4"/><path d="M9.5 9.5h13v3.2l-8.6 9.6h8.6v3.2h-13v-3.2l8.6-9.6H9.5z" fill="#fff"/><rect x="14.6" y="5.6" width="2.8" height="4.6" fill="#fff"/><rect x="14.6" y="21.8" width="2.8" height="4.6" fill="#fff"/></svg><span>Zelle (no fee)</span>';o2.appendChild(zh);
 o2.appendChild(el('p',null,'Tap the button below to copy our Zelle number. Then open Zelle in your bank app and paste it. You will see it there, with the name '+ZELLE_NAME+'.'));
 var r=el('div','row');var c=el('button','key k1','Copy Zelle number');c.type='button';var ok=el('p','ok','Copied. Now paste it into Zelle.');ok.hidden=true;c.onclick=function(){copy('6177195544',ok)};r.appendChild(c);o2.appendChild(r);o2.appendChild(ok);
 o2.appendChild(el('p',null,job?('Put '+job+' in the memo so we know which job it is for.'):'Put your name, or your job number if you have one, in the memo.'));
 b.appendChild(o2);
 var qq=el('p','sub','Questions? Text ');var qa=el('a',null,'(603) 600-2843');qa.href='sms:+16036002843';qq.appendChild(qa);qq.appendChild(document.createTextNode('.'));b.appendChild(qq);
}
function open(o){o=o||{};job=o.job||'';amount=+o.amount||0;last=document.activeElement;if(!M)build();render();M.hidden=false;document.body.style.overflow='hidden';M.querySelector('.x').focus()}
function close(){M.hidden=true;document.body.style.overflow='';if(last&&last.focus)last.focus()}
window.mtPay=open;

function addBtn(){
 var call=document.querySelector('header a.key.k1[href^="tel:"]');if(!call||document.querySelector('.mtpay-btn'))return;
 var p=el('a','key k1 mtpay-btn');p.href='#pay';p.setAttribute('role','button');var sp=el('span',null,'Pay');p.appendChild(sp);
 if(call.getAttribute('style'))p.setAttribute('style',call.getAttribute('style'));
 p.addEventListener('click',function(e){e.preventDefault();open()});
 call.parentNode.insertBefore(p,call.nextSibling);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addBtn);else addBtn();
/* 12-01-2026: menu buttons take you straight to the page content */
function jumpMain(){var h=document.querySelector('header.nav')||document.querySelector('header');if(!h)return;var r=h.getBoundingClientRect();if(r.height<innerHeight*0.35)return;var y=r.bottom+window.pageYOffset-6;var rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;window.scrollTo({top:y,behavior:rm?'auto':'smooth'})}
function hookJump(){[].forEach.call(document.querySelectorAll('header [role=tab]'),function(t){t.addEventListener('click',function(){setTimeout(jumpMain,150)})});var same=false;try{same=!!document.referrer&&new URL(document.referrer).host===location.host}catch(e){}if(same&&(location.pathname!=='/'||location.hash)){var tries=0;var go=function(){if(window.pageYOffset<20)jumpMain()};[350,900,1600].forEach(function(ms){setTimeout(go,ms)});window.addEventListener('load',function(){setTimeout(go,150)})}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hookJump);else hookJump();

})();
