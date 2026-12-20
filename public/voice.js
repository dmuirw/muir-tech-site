/* Talk instead of type (David 12-20-2026): a "Speak" button under every message box. Uses the phone's own speech-to-text. */
(function(){
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  var st=document.createElement('style');
  st.textContent='.vbtn{display:inline-flex;align-items:center;gap:10px;margin:10px 0 4px;cursor:pointer}.vbtn svg{width:20px;height:20px;flex:none}.vbtn.on{animation:vpulse 1.1s ease-in-out infinite}@keyframes vpulse{50%{box-shadow:0 0 0 6px rgba(220,60,60,.35)}}.vnote{font-size:14px;opacity:.8;margin:2px 0 0}';
  document.head.appendChild(st);
  var mic='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  function add(ta){
    if(ta.dataset.voice||ta.closest('[data-novoice]'))return; ta.dataset.voice=1;
    var b=document.createElement('button');b.type='button';b.className='key k2 vbtn';b.innerHTML=mic+'<span>Speak instead of typing</span>';
    b.setAttribute('aria-label','Speak your message instead of typing it');
    var n=document.createElement('p');n.className='vnote';n.hidden=true;
    ta.insertAdjacentElement('afterend',n);ta.insertAdjacentElement('afterend',b);
    if(!SR){b.onclick=function(){n.hidden=false;n.textContent='Tap the message box, then tap the microphone on your keyboard to talk.';ta.focus()};return}
    var r=null,on=false,base='';
    function stop(){on=false;b.classList.remove('on');b.querySelector('span').textContent='Speak instead of typing';n.hidden=true;try{r&&r.stop()}catch(e){}}
    b.onclick=function(){
      if(on)return stop();
      r=new SR();r.lang=(document.documentElement.lang||'en-US');r.interimResults=true;r.continuous=true;
      base=ta.value?ta.value.replace(/\s*$/,' '):'';
      r.onresult=function(e){var t='';for(var i=0;i<e.results.length;i++)t+=e.results[i][0].transcript;ta.value=base+t.charAt(0).toUpperCase()+t.slice(1);ta.dispatchEvent(new Event('input',{bubbles:true}))};
      r.onerror=function(e){stop();n.hidden=false;n.textContent=e.error==='not-allowed'?'Please allow the microphone, or tap the microphone on your keyboard.':'Could not hear you. Please try again.'};
      r.onend=function(){if(on)stop()};
      try{r.start();on=true;b.classList.add('on');b.querySelector('span').textContent='Listening… tap to stop';n.hidden=false;n.textContent='Talk now. Tap the button again when you are done.'}catch(e){stop()}
    };
  }
  function scan(){document.querySelectorAll('textarea').forEach(add)}
  if(document.readyState!=='loading')scan();else document.addEventListener('DOMContentLoaded',scan);
  new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});
})();
