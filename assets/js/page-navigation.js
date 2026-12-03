(()=>{
 const button=document.createElement('button');button.type='button';button.className='back-to-top';button.hidden=true;button.setAttribute('aria-label','Volver al inicio de la página');button.title='Volver arriba';
 button.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 7-7 7 7M12 5v15"/></svg>';
 document.body.append(button);
 let scheduled=false;
 const update=()=>{scheduled=false;button.hidden=window.scrollY<Math.min(600,innerHeight*.8);};
 window.addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update);}},{passive:true});window.addEventListener('resize',update);
 button.addEventListener('click',()=>{window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});document.querySelector('.radar-brand-link,header a.brand')?.focus({preventScroll:true});});
 update();
})();
