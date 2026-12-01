/* MUIR Tech Pay button + Pay window (card via Stripe, or Zelle) 12-01-2026 */
(function(){
"use strict";
var STRIPE='https://buy.stripe.com/eVq3cu2DP23Q4v532L2go00';
var ZELLE='(617) 719-5544', ZELLE_NAME='David Muir Williamson';
var css='.mtpay-btn{margin-left:0}'+
'#mtpay{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.6)}'+
'#mtpay[hidden]{display:none}'+
'#mtpay .box{width:min(440px,100%);max-height:calc(100vh - 32px);overflow:auto;background:rgba(6,22,29,.98);color:var(--ink,#EEF3F5);border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.6)}'+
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
'#mtpay .key{font-size:14px;padding:12px 18px;min-height:48px}'+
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
 var o1=el('div','opt');o1.appendChild(el('h3',null,'Card, Apple Pay or Cash App'));
 o1.appendChild(el('p',null,amount>0?('Type '+money(amount)+' as the amount on the next page.'):'Type the amount from your bill on the next page.'));
 var a=el('a','key k1','Pay by card');a.href=STRIPE+(job?('?client_reference_id='+encodeURIComponent(job)):'');a.target='_blank';a.rel='noopener';o1.appendChild(a);b.appendChild(o1);
 var o2=el('div','opt');o2.appendChild(el('h3',null,'Zelle'));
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
