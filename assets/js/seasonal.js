(()=>{
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',month:'numeric',day:'numeric'}).formatToParts(new Date());
 const month=Number(parts.find(p=>p.type==='month').value),day=Number(parts.find(p=>p.type==='day').value);
 if(month!==12&&!(month===1&&day<=6))return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),layer=document.createElement('div');layer.className='seasonal-decoration';layer.setAttribute('aria-hidden','true');
 layer.innerHTML='<svg class="seasonal-tree" viewBox="0 0 70 100"><path class="seasonal-star" fill="#f6d77b" d="m35 1 3 8 9 1-7 6 2 9-7-5-8 5 3-9-7-6 9-1Z"/><path fill="#257e6c" d="M35 20 14 48h10L8 70h13L2 91h66L49 70h13L46 48h10Z"/><path fill="none" stroke="#b8dbc5" stroke-width="2" d="m25 43 21 6-26 16 32 9-32 11"/><path fill="#b98b60" d="M31 91h8v8h-8Z"/><g fill="#f8cf76"><circle cx="26" cy="52" r="2"/><circle cx="44" cy="65" r="2"/><circle cx="22" cy="80" r="2"/></g></svg>';
 if(!navigator.connection?.saveData)layer.insertAdjacentHTML('beforeend','<div class="seasonal-snow">'+Array.from({length:8},()=>'<span>·</span>').join('')+'</div>');
 document.body.append(layer);
 const button=document.createElement('button');button.type='button';button.className='seasonal-toggle';document.querySelector('footer')?.append(button);
 let enabled=true;try{enabled=localStorage.getItem('radarplay-seasonal')!=='off';}catch{}
 const update=()=>{layer.hidden=!enabled;layer.classList.toggle('seasonal-still',reduced.matches||document.hidden);button.textContent=enabled?'❄ Pausar decoración':'❄ Activar decoración';button.setAttribute('aria-pressed',String(enabled));};
 button.addEventListener('click',()=>{enabled=!enabled;try{localStorage.setItem('radarplay-seasonal',enabled?'on':'off');}catch{}update();});
 reduced.addEventListener('change',update);document.addEventListener('visibilitychange',update);update();
})();
