/* MUIR Tech job timer (12-01-2026). The customer or MUIR Tech can start and stop it.
   Every start and stop is saved on the server with its time and who pressed it, so both sides have the same record. */
(function(){
"use strict";
var css='.mtt h2,.mtt h3{margin:0 0 6px}'+
'.mtt .clk{font:700 46px/1.1 ui-monospace,Menlo,monospace;letter-spacing:.02em;margin:6px 0 4px}'+
'.mtt .over{color:#FF8A6A;font-weight:700}'+
'.mtt .sub{margin:0 0 10px;opacity:.9}'+
'.mtt .plan{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px;border:0;padding:0}'+
'.mtt .plan legend{font-size:15px;margin:0 0 6px;padding:0}'+
'.mtt .plan label{display:flex;align-items:center;gap:6px;border:3px solid var(--gold,#C3AF75);border-radius:10px;padding:6px 12px;cursor:pointer;min-height:40px}'+
'.mtt .plan input{width:20px;height:20px;accent-color:var(--gold,#C3AF75);margin:0}'+
'.mtt .log{list-style:none;margin:12px 0 0;padding:0;font-size:15px}'+
'.mtt .log li{padding:8px 0;border-top:1px solid rgba(255,255,255,.14)}'+
'.mtt .tot{margin:10px 0 0;font-weight:700}'+
'.mtt .err{color:#FF8A6A;margin:8px 0 0}';
function addCss(){if(document.getElementById('mttcss'))return;var s=document.createElement('style');s.id='mttcss';s.textContent=css;document.head.appendChild(s)}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function two(n){return(n<10?'0':'')+n}
function dur(ms){ms=Math.max(0,ms);var s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60);s=s%60;return(h?h+':'+two(m):m)+':'+two(s)}
function words(ms){var m=Math.round(Math.max(0,ms)/60000);if(m<60)return m+' min';var h=Math.floor(m/60);return h+' hr'+(m%60?' '+m%60+' min':'')}
function tm(ms){return new Date(ms).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',second:'2-digit'})}
function day(ms){return new Date(ms).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}
function who(by,mode){if(mode==='admin')return by==='muir'?'you':'the customer';return by==='muir'?'MUIR Tech':'you'}
function planName(m){return m===15?'15 min':m===30?'30 min':m===60?'1 hour':''}
function post(url,body){return fetch(url,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().catch(function(){return{ok:false,error:'Something went wrong. Please try again.'}})})}

window.mtTimer=function(box,o){
  addCss();
  if(box._mttTick){clearInterval(box._mttTick);box._mttTick=null}
  var skew=o.now?(o.now-Date.now()):0;
  var list=(o.timers||[]).filter(function(t){return t.project_id===o.pid}).sort(function(a,b){return a.id-b.id});
  var run=list.filter(function(t){return !t.stopped})[0];
  box.innerHTML='';box.classList.add('mtt');
  box.appendChild(el(o.mode==='admin'?'h3':'h2','','Job timer'));
  if(o.mode!=='admin')box.appendChild(el('p','sub','Start the timer when we start talking: a call, texts or a screen share. Keep it running until we both agree you are all set, then stop it. MUIR Tech keeps the same record of every start and stop.'));
  if(run){
    var clk=el('p','clk');clk.setAttribute('role','timer');clk.setAttribute('aria-live','off');box.appendChild(clk);
    box.appendChild(el('p','sub','Started '+tm(run.started)+' by '+who(run.start_by,o.mode)+(run.plan_min?' · paid time: '+planName(run.plan_min):'')));
    var ov=el('p','over');ov.hidden=true;box.appendChild(ov);
    var tick=function(){var e=Date.now()+skew-run.started;clk.textContent=dur(e);if(run.plan_min){var x=e-run.plan_min*60000;ov.hidden=x<=0;if(x>0)ov.textContent='Over the paid time by '+dur(x)}};
    tick();box._mttTick=setInterval(function(){if(!document.body.contains(box)){clearInterval(box._mttTick);return}tick()},1000);
    var sb=el('button','key k1','Stop timer');sb.type='button';sb.onclick=function(){act('stop',0,sb)};box.appendChild(sb);
  }else{
    var fs=el('fieldset','plan');fs.appendChild(el('legend','','Time paid for:'));
    [[15,'15 min'],[30,'30 min'],[60,'1 hour'],[0,'Not set']].forEach(function(x,i){var l=el('label');var r=el('input');r.type='radio';r.name='mttplan'+o.pid;r.value=x[0];if(i===0)r.checked=true;l.appendChild(r);l.appendChild(document.createTextNode(x[1]));fs.appendChild(l)});
    box.appendChild(fs);
    var st=el('button','key k1','Start timer');st.type='button';st.onclick=function(){var c=fs.querySelector('input:checked');act('start',c?+c.value:0,st)};box.appendChild(st);
  }
  var err=el('p','err');err.hidden=true;err.setAttribute('role','alert');box.appendChild(err);
  var done=list.filter(function(t){return t.stopped});
  if(done.length){
    var ul=el('ul','log');var total=0;
    done.slice().reverse().forEach(function(t){var d=t.stopped-t.started;total+=d;ul.appendChild(el('li','',day(t.started)+': '+tm(t.started)+' to '+tm(t.stopped)+' = '+words(d)+(t.plan_min?' (paid '+planName(t.plan_min)+')':'')+'. Started by '+who(t.start_by,o.mode)+', stopped by '+who(t.stop_by,o.mode)+'.'))});
    box.appendChild(el('p','tot','Total time on this job: '+words(total)));
    box.appendChild(ul);
  }
  function act(a,plan,btn){btn.disabled=true;err.hidden=true;
    post(o.url,{projectId:o.pid,action:a,plan:plan}).then(function(r){
      btn.disabled=false;
      if(!r||!r.ok){err.textContent=(r&&r.error)||'Something went wrong. Please try again.';err.hidden=false;return}
      if(o.done)o.done(r);
      var all=(o.timers||[]).filter(function(t){return t.project_id!==o.pid}).concat(r.timers||[]);
      window.mtTimer(box,{pid:o.pid,timers:all,now:r.now,mode:o.mode,url:o.url,done:o.done});
    }).catch(function(){btn.disabled=false;err.textContent='No connection. Please try again.';err.hidden=false})}
};
})();
