(()=>{
 for(const img of document.querySelectorAll('.merchant-logo img')){const fallback=()=>{img.hidden=true;img.nextElementSibling.hidden=false;};img.addEventListener('error',fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback();}
 const form=document.getElementById('merchantFilters');if(!form)return;
 const search=document.getElementById('merchantSearch'),type=document.getElementById('merchantType'),platform=document.getElementById('merchantPlatform'),coverage=document.getElementById('merchantCoverage'),cards=[...document.querySelectorAll('[data-merchant-card]')];
 const clean=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
 function filter(){let count=0;const query=clean(search.value);for(const card of cards){const show=(!query||clean(card.dataset.name).includes(query))&&(!type.value||card.dataset.type===type.value)&&(!platform.value||card.dataset.platforms.split(' ').includes(platform.value))&&(!coverage.value||card.dataset.coverage===coverage.value);card.hidden=!show;if(show)count++;}document.getElementById('merchantCount').textContent=count+(count===1?' tienda':' tiendas');document.getElementById('merchantEmpty').hidden=count>0;}
 form.addEventListener('submit',event=>event.preventDefault());form.addEventListener('input',filter);form.addEventListener('change',filter);form.addEventListener('reset',()=>setTimeout(filter,0));
})();
