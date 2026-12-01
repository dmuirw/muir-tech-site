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
'#mtpay .ck .sq{flex:none;width:30px;height:30px;border:2px solid var(--gold,#C3AF75);border-radius:6px;display:flex;align-items:center;justify-content:center}'+
'#mtpay .ck input:checked+.sq{background:var(--gold,#C3AF75)}'+
'#mtpay .ck input:checked+.sq::after{content:"";width:8px;height:15px;border:solid #030608;border-width:0 3px 3px 0;transform:rotate(45deg) translate(-1px,-2px)}'+
'#mtpay .ck input:focus-visible+.sq{outline:3px solid #fff;outline-offset:2px}'+
'#mtpay .note{font-size:15px;opacity:.85;margin:0 0 8px 42px}'+
'#mtpay .tot{font:700 18px/1.35 "MUIR Tech Display","Syne",sans-serif;margin:0 0 12px;min-height:1px}'+
'header a.key.k1[href^="tel:"],header .mtpay-btn,#mtpay .key{display:inline-flex!important;background:none!important;border-style:solid!important;border-width:0 20px!important;border-color:transparent!important;border-image:url(/assets/keycap-gold.webp) 0 96 fill / 0 20px stretch!important;border-radius:0!important;height:64px!important;min-height:0!important;padding:11px 12px 0!important;align-items:flex-start!important;justify-content:center!important;color:#2A1F06!important;font-size:14px!important;letter-spacing:.07em!important;text-decoration:none!important;text-shadow:0 1px 0 rgba(255,244,207,.55)!important;box-shadow:none!important;box-sizing:border-box!important;filter:drop-shadow(0 4px 10px rgba(195,175,117,.25));transition:transform .14s cubic-bezier(.3,.7,.4,1),filter .2s!important}'+
'header a.key.k1[href^="tel:"]::before,header .mtpay-btn::before,#mtpay .key::before{display:none!important}'+
'header a.key.k1[href^="tel:"]:hover,header .mtpay-btn:hover,#mtpay .key:hover{transform:translateY(4px) scaleY(.96)!important;filter:brightness(1.08) drop-shadow(0 0 12px rgba(230,205,130,.55))!important;background:none!important}'+
'header a.key.k1[href^="tel:"]:active,header .mtpay-btn:active,#mtpay .key:active{transform:translateY(7px) scaleY(.92)!important}'+
'header .mtpay-btn{min-width:110px}'+
'#mtpay .qpl{font-size:15px;margin:0 0 6px!important}'+
'#mtpay .qp{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}'+
'#mtpay .qpb{font:inherit;font-size:15px;color:inherit;background:transparent;border:1px solid var(--gold,#C3AF75);border-radius:999px;padding:8px 14px;min-height:44px;cursor:pointer}'+
'#mtpay .qpb[aria-pressed="true"]{background:var(--gold,#C3AF75);color:#030608}'+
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
 if(!(amount>0)){var lb=el('label','lab','Amount on your bill');lb.setAttribute('for','mtpay-amt');o1.appendChild(lb);amtIn=el('input');amtIn.id='mtpay-amt';amtIn.type='text';amtIn.inputMode='decimal';amtIn.placeholder='$0.00';amtIn.autocomplete='off';o1.appendChild(amtIn);var qp=el('div','qp');qp.setAttribute('role','group');qp.setAttribute('aria-label','Tech support time');[['15 min',29],['30 min',49],['1 hour',79]].forEach(function(x){var q=el('button','qpb',x[0]+' \u00b7 
 var ck=el('label','ck');var cb=el('input');cb.type='checkbox';cb.id='mtpay-cc';var box=el('span','sq');box.setAttribute('aria-hidden','true');var ct=el('span',null,'I’m paying with a credit card (adds the card company’s standard 2.9% + 30¢ fee)');ck.appendChild(cb);ck.appendChild(box);ck.appendChild(ct);o1.appendChild(ck);
 o1.appendChild(el('p','note','No fee for debit cards or Zelle.'));
 var tot=el('p','tot');tot.setAttribute('aria-live','polite');o1.appendChild(tot);
 function base(){if(amount>0)return amount;var v=parseFloat(String(amtIn.value).replace(/[^0-9.]/g,''));return isFinite(v)&&v>0?v:0}
 function upd(){var b=base();if(!b){tot.textContent='';return}var f=cb.checked?Math.round((b*0.029+0.30)*100)/100:0;tot.textContent=(f?('Bill '+money(b)+' + card fee '+money(f)+' = '):'')+'Type '+money(b+f)+' on the next page.'}
 cb.addEventListener('change',upd);if(amtIn)amtIn.addEventListener('input',upd);upd();
 var a=el('a','key k1','Pay by card');a.href=STRIPE+(job?('?client_reference_id='+encodeURIComponent(job)):'');a.target='_blank';a.rel='noopener';o1.appendChild(a);b.appendChild(o1);
 var o2=el('div','opt');o2.appendChild(el('h3',null,'Zelle (no fee)'));
 o2.appendChild(el('p',null,'In your bank app, send with Zelle to '+ZELLE_NAME+' at:'));
 var r=el('div','row');r.appendChild(el('span','num',ZELLE));var c=el('button','key k1','Copy number');c.type='button';var ok=el('p','ok','Copied.');ok.hidden=true;c.onclick=function(){copy('6177195544',ok)};r.appendChild(c);o2.appendChild(r);o2.appendChild(ok);
 o2.appendChild(el('p',null,job?('Put '+job+' in the memo so we know which job it is for.'):'Put your name, or your job number if you have one, in the memo.'));
 b.appendChild(o2);
 b.appendChild(el('p','sub','Questions? Call or text (603) 600-2843.'));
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
})();
+x[1]);q.type='button';q.onclick=function(){amtIn.value=x[1];[].forEach.call(qp.children,function(c){c.setAttribute('aria-pressed',c===q?'true':'false')});upd()};qp.appendChild(q)});o1.insertBefore(el('p','qpl','Tech support time:'),lb);o1.insertBefore(qp,lb)}
 var ck=el('label','ck');var cb=el('input');cb.type='checkbox';cb.id='mtpay-cc';var box=el('span','sq');box.setAttribute('aria-hidden','true');var ct=el('span',null,'I’m paying with a credit card (adds the card company’s standard 2.9% + 30¢ fee)');ck.appendChild(cb);ck.appendChild(box);ck.appendChild(ct);o1.appendChild(ck);
 o1.appendChild(el('p','note','No fee for debit cards or Zelle.'));
 var tot=el('p','tot');tot.setAttribute('aria-live','polite');o1.appendChild(tot);
 function base(){if(amount>0)return amount;var v=parseFloat(String(amtIn.value).replace(/[^0-9.]/g,''));return isFinite(v)&&v>0?v:0}
 function upd(){var b=base();if(!b){tot.textContent='';return}var f=cb.checked?Math.round((b*0.029+0.30)*100)/100:0;tot.textContent=(f?('Bill '+money(b)+' + card fee '+money(f)+' = '):'')+'Type '+money(b+f)+' on the next page.'}
 cb.addEventListener('change',upd);if(amtIn)amtIn.addEventListener('input',upd);upd();
 var a=el('a','key k1','Pay by card');a.href=STRIPE+(job?('?client_reference_id='+encodeURIComponent(job)):'');a.target='_blank';a.rel='noopener';o1.appendChild(a);b.appendChild(o1);
 var o2=el('div','opt');o2.appendChild(el('h3',null,'Zelle (no fee)'));
 o2.appendChild(el('p',null,'In your bank app, send with Zelle to '+ZELLE_NAME+' at:'));
 var r=el('div','row');r.appendChild(el('span','num',ZELLE));var c=el('button','key k1','Copy number');c.type='button';var ok=el('p','ok','Copied.');ok.hidden=true;c.onclick=function(){copy('6177195544',ok)};r.appendChild(c);o2.appendChild(r);o2.appendChild(ok);
 o2.appendChild(el('p',null,job?('Put '+job+' in the memo so we know which job it is for.'):'Put your name, or your job number if you have one, in the memo.'));
 b.appendChild(o2);
 b.appendChild(el('p','sub','Questions? Call or text (603) 600-2843.'));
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
})();
