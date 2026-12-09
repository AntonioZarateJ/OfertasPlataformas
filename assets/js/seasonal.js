(()=>{
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',month:'numeric',day:'numeric'}).formatToParts(new Date());
 const month=Number(parts.find(p=>p.type==='month').value),day=Number(parts.find(p=>p.type==='day').value);
 if(month!==12&&!(month===1&&day<=6))return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),layer=document.createElement('div');layer.className='seasonal-decoration';layer.setAttribute('aria-hidden','true');
 if(!navigator.connection?.saveData)layer.innerHTML='<div class="seasonal-snow">'+Array.from({length:48},(_,i)=>{const size=3+(i*7)%4;return '<span style="left:'+((i*37)%101)+'%;width:'+size+'px;height:'+size+'px;animation-delay:-'+((i*13)%21)+'s;animation-duration:'+(10+(i*3)%9)+'s"></span>';}).join('')+'</div>';
 document.body.append(layer);
 const roof=document.createElement('div');roof.className='seasonal-roof';roof.setAttribute('aria-hidden','true');roof.innerHTML='<svg viewBox="0 0 1440 18" preserveAspectRatio="none"><path fill="#ecf6ff" d="M0 0h1440v4q-30 4-60 0t-60 0q-35 11-70 2t-60 0q-30 5-60 0t-65 0q-35 14-70 3t-65-1q-40 6-80-1t-70 1q-35 8-70 0t-60-1q-35 7-70 0t-70 0q-35 15-70 3t-70 0q-40 9-80 0t-70 0q-40 6-80-1t-60 0q-30 11-60 0t-40 0Z"/></svg>';document.body.append(roof);
 for(const brand of document.querySelectorAll('.radar-brand-mark,header .brand')){brand.classList.add('seasonal-brand');const hat=document.createElement('img');hat.className='seasonal-hat';hat.src='/assets/brand/santa-hat.svg';hat.alt='';hat.setAttribute('aria-hidden','true');hat.width=62;hat.height=40;brand.append(hat);}
 const button=document.createElement('button');button.type='button';button.className='seasonal-toggle';document.querySelector('footer')?.append(button);
 let enabled=true;try{enabled=localStorage.getItem('radarplay-seasonal')!=='off';}catch{}
 const update=()=>{layer.hidden=!enabled;layer.classList.toggle('seasonal-still',reduced.matches||document.hidden||navigator.connection?.saveData===true);button.textContent=enabled?'❄ Pausar nieve':'❄ Activar nieve';button.setAttribute('aria-pressed',String(enabled));};
 button.addEventListener('click',()=>{enabled=!enabled;try{localStorage.setItem('radarplay-seasonal',enabled?'on':'off');}catch{}update();});
 reduced.addEventListener('change',update);document.addEventListener('visibilitychange',update);update();
})();
