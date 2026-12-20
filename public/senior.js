/* Senior discount (David 12-20-2026): a "senior citizen, 10% off" checkbox above every request/booking send button,
   sent along with the request so the discount is on the quote and the bill. */
(function(){
  var st=document.createElement('style');
  st.textContent='.srbox{display:flex;align-items:flex-start;gap:12px;margin:14px 0 16px;padding:12px 14px;border:2px solid rgba(195,175,117,.55);border-radius:12px;background:rgba(195,175,117,.08);font-size:18px;line-height:1.4;cursor:pointer}.srbox input{width:24px;height:24px;flex:none;margin-top:1px;accent-color:#C3AF75}.srbox b{color:#D9C68C}';
  document.head.appendChild(st);
  var sel='#bsend,#wsend,#cusend,#sendmsg';
  function add(){document.querySelectorAll(sel).forEach(function(b){
    if(b.dataset.sr)return;b.dataset.sr=1;
    var l=document.createElement('label');l.className='srbox';
    l.innerHTML='<input type="checkbox" class="srchk"> <span><b>I\u2019m a senior citizen.</b> Seniors get 10% off any service.</span>';
    var at=b.closest('.send')||b;at.parentNode.insertBefore(l,at);
  })}
  function on(){var c=document.querySelector('.srchk:checked');return !!c}
  var f0=window.fetch;
  window.fetch=function(u,o){
    try{var url=typeof u==='string'?u:(u&&u.url)||'';
      if(o&&o.method==='POST'&&/\/api\/(quote|contact)\b/.test(url)&&typeof o.body==='string'&&on()){var d=JSON.parse(o.body);d.senior=true;o=Object.assign({},o,{body:JSON.stringify(d)})}
    }catch(e){}
    return f0.apply(this,[u,o]);
  };
  if(document.readyState!=='loading')add();else document.addEventListener('DOMContentLoaded',add);
  setTimeout(add,1500);
})();
