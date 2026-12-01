function editionGrid(editions,pc=false){
 return '<div class="edition-grid">'+editions.map(q=>{
  const art=safeURL(q.image);
  const discount=Number.isFinite(q.regular)&&q.regular>q.price?Math.round((1-q.price/q.regular)*100):0;
  return `<article class="edition-card ${q.selected?'edition-selected':''}" data-price="${escapeHTML(q.price)}" data-edition-key="${escapeHTML([q.store,q.id].join('|'))}">${art?`<img class="edition-cover" src="${escapeHTML(art)}" data-image-alternatives="${escapeHTML(JSON.stringify(q.imageAlternatives||[]))}" alt="${escapeHTML(q.title)}" loading="lazy" decoding="async">`:'<div class="edition-cover-placeholder"><i class="fa-solid fa-gamepad" aria-hidden="true"></i><span>Portada no disponible</span></div>'}
   <div class="edition-card-label"><span>${pc?pcProductBadge(q):q.productType==='addon'?'Complemento · requiere el juego':q.variantType==='base'?'Juego base':q.variantType==='bundle'?'Paquete':'Edición / colección'}</span>${q.selected?'<b>Seleccionada</b>':''}</div>
   <h4>${escapeHTML(q.title)}</h4><p>${escapeHTML(q.edition||'')}</p><div class="edition-price">${discount?`<del>${escapeHTML(nativeMoney(q.regular,q.currency))}</del><span>−${discount}%</span>`:''}<strong>${escapeHTML(nativeMoney(q.price,q.currency))}</strong></div>
   <small>${escapeHTML(q.store)}</small><a href="${escapeHTML(safeURL(q.url))}" target="_blank" rel="noopener noreferrer">Ver en la tienda ↗</a></article>`;
 }).join('')+'</div>';
}
function storeRatings(rating,store) {
 if(!rating||!Number.isFinite(rating.average)||rating.average<0||rating.average>5||!Number.isSafeInteger(rating.count)||rating.count<1)return '';
 const distribution=(rating.distribution||[]).filter(row=>Number.isInteger(row.stars)&&row.stars>=1&&row.stars<=5&&Number.isFinite(row.percent)&&row.percent>=0&&row.percent<=100);
 return `<section class="store-ratings"><div><h3>Calificaciones en ${escapeHTML(store)}</h3><strong>${rating.average.toFixed(2)} <span aria-hidden="true">★</span> <small>/ 5</small></strong><p>${rating.count.toLocaleString('es-MX')} calificaciones</p></div><div class="rating-distribution">${distribution.map(row=>`<label><span>${row.stars} ★</span><meter min="0" max="100" value="${row.percent}" aria-label="${row.stars} estrellas">${row.percent}%</meter><span>${row.percent}%</span></label>`).join('')}</div></section>`;
}
function addOnSection(items) {
 return items?.length?'<section class="game-addons"><h3>Complementos</h3><p class="comparison-note">Estos contenidos requieren el juego indicado en la tienda.</p>'+editionGrid(items)+'</section>':'';
}
function selectedProductCard(item,quote,platform,region) {
 const q={...item,...quote};
 if(!Number.isFinite(q.price)||!q.currency)return '';
 const discount=Number.isFinite(q.regular)&&q.regular>q.price?Math.round((1-q.price/q.regular)*100):0;
 return `<section class="selected-product"><img src="${escapeHTML(safeURL(q.image||item.image||item.thumb)||'/assets/brand/radarplay.svg')}" alt="" loading="lazy" decoding="async"><div class="selected-product-copy"><span class="selected-product-label"><i class="${ECOSYSTEM_META[platform].icon}" aria-hidden="true"></i> ${escapeHTML(ECOSYSTEM_META[platform].name)} · ${escapeHTML(purchaseRegions[region][0])}</span><h3>${escapeHTML(q.title)}</h3><p>${escapeHTML(q.edition||'Edición seleccionada')} · ${escapeHTML(q.store)}</p><div class="selected-product-price">${discount?`<del>${escapeHTML(nativeMoney(q.regular,q.currency))}</del><span>−${discount}%</span>`:''}<strong>${escapeHTML(nativeMoney(q.price,q.currency))}</strong></div><small>${quote?'Precio consultado en esta ficha':'Último precio consultado; confirma la disponibilidad en la tienda'}</small><a href="${escapeHTML(safeURL(q.url))}" target="_blank" rel="noopener noreferrer">Ver en la tienda ↗</a></div></section>`;
}
let comparisonController;
let comparisonSelection;
function closeConsoleComparison(){comparisonController?.abort();document.getElementById('consoleComparison').close();document.documentElement.classList.remove('console-modal-open');}
async function openConsoleComparison(item,platform=activeEcosystem,region=currentRegion){
 comparisonController?.abort();
 comparisonSelection=item;
 const controller=new AbortController();comparisonController=controller;
 const modal=document.getElementById('consoleComparison');
 const content=document.getElementById('consoleComparisonBody');
 modal.dataset.platform=platform;
 document.querySelector('.comparison-heading>div>p').innerHTML=`<i class="${ECOSYSTEM_META[platform].icon}"></i> ${escapeHTML(ECOSYSTEM_META[platform].name)} · COMPARAR PRECIOS`;
 document.getElementById('consoleComparisonTitle').textContent=item.title;
 document.querySelector('.comparison-poster')?.remove();
 document.querySelector('.edition-jump')?.remove();
 {const poster=document.createElement('img');poster.className='comparison-poster';poster.alt='';setGameArtwork(poster,item);document.querySelector('.comparison-heading').prepend(poster);}
 if(!modal.open)modal.showModal();
 document.documentElement.classList.add('console-modal-open');
 content.innerHTML='<p class="comparison-state" role="status">Consultando opciones para esta edición y región…</p>';
 modal.scrollTop=0;
 try{
  const params=new URLSearchParams({platform,region,title:item.title,id:item.id,store:item.store});
  const data=await requestJSON('/api/console-comparison?'+params,{signal:controller.signal,timeout:18000});
  if(controller.signal.aborted)return;
  const format=q=>new Intl.NumberFormat('es-MX',{style:'currency',currency:q.currency}).format(q.price)+' '+q.currency;
  const row=q=>{
   const report = priceReportPath({title:q.title, platform:ECOSYSTEM_META[data.platform].name, edition:q.edition, store:q.store,
    region:purchaseRegions[data.region][0], currency:q.currency, price:format(q), link:safeURL(q.url)});
   const activation = q.kind !== 'external' ? '' : Array.isArray(q.activation?.regions) && q.activation.regions.length
    ? `<small>Activación declarada por ${escapeHTML(q.store)} · ${escapeHTML(q.activation.service)} · ${escapeHTML(q.activation.regions.join(', '))}. Confirma tu país en la tienda.</small>`
    : '<small>Región de activación por confirmar en la tienda.</small>';
   return `<article class="comparison-row ${q.kind==='official'?'comparison-official':''}"><div><strong><i class="fa-solid ${q.kind==='official'?'fa-store':'fa-key'}"></i> ${escapeHTML(q.store)}</strong><span>${q.kind==='official'?'Tienda oficial':'Mercado externo · revisar cargos finales'}</span><p>${escapeHTML(q.title)}</p><small>${escapeHTML(q.edition||'')}</small>${activation}<a class="price-report-link" href="${escapeHTML(report)}">Reportar precio</a></div><div class="comparison-cost"><strong>${escapeHTML(format(q))}</strong><a href="${escapeHTML(safeURL(q.url))}" target="_blank" rel="noopener noreferrer">Ir a la tienda ↗</a></div></article>`;
  };
  if (platform === 'android') {
   const quote = data.offers.find(q=>String(q.id)===String(item.id)&&q.store==='Google Play'&&q.currency===purchaseRegions[region][1]);
   const scope = escapeHTML(purchaseRegions[region][0]);
   content.innerHTML = `<p class="comparison-context">Google Play · ${scope}</p><p class="comparison-note">${escapeHTML(data.coverage)}</p>` +
    (quote ? selectedProductCard(item,quote,platform,region) + storeRatings({average:quote.rating,count:quote.ratingCount},'Google Play') + observedPriceHistory(quote,purchaseRegions[region][0]) :
      '<p class="comparison-state">Google Play no confirmó el precio para esta región.</p>');
   if (quote) {setGameArtwork(content.querySelector('.selected-product img'),{...item,...quote});addConsoleSaveControls(content,{...item,...quote,checkedAt:data.checkedAt},platform,region);}
   return;
  }
  const official=data.offers.filter(q=>q.kind==='official');
  const external=data.offers.filter(q=>q.kind==='external');
  let html=`<p class="comparison-context">${escapeHTML(ECOSYSTEM_META[data.platform].name)} · Región ${escapeHTML(purchaseRegions[data.region][0])} · Consulta ${escapeHTML(new Date(data.checkedAt).toLocaleTimeString('es-MX'))}</p>`;
  const bestOfficial=[...official].sort((a,b)=>a.price-b.price)[0];
  const comparableOfficial = item.kind === 'official'
   ? official.find(quote => String(quote.id) === String(item.id) && quote.store === item.store && quote.currency === item.currency)
   : bestOfficial;
  const selectedQuote=data.offers.find(q=>String(q.id)===String(item.id)&&q.store===item.store&&q.currency===item.currency);
  html+=selectedProductCard(item,selectedQuote,platform,region);

  html+='<h3><i class="fa-solid fa-scale-balanced"></i> Opciones para esta edición</h3>';
  html+=official.length?official.map(row).join(''):'<p class="comparison-state">No pudimos confirmar una oferta oficial de esta edición en esta consulta.</p>';
  html+=external.length?external.map(row).join(''):'<p class="comparison-state">No encontramos otras ofertas verificadas de esta edición en las fuentes consultadas. Esto no significa que no exista en otras tiendas.</p>';
  const editions=data.editions||[];
  if(editions.length){
   html+='<section class="game-editions" id="gameEditions"><h3><i class="fa-solid fa-layer-group"></i> Versiones y ediciones</h3><p class="comparison-note">Elige entre el juego base y sus colecciones. Cada versión conserva su consola, precio y enlace propios.</p>';
   html+=editionGrid(editions);
   html+='</section>';
  }
  if(data.editionsStatus==='unavailable')html+='<p class="comparison-note">La ficha oficial no permitió confirmar todas las variantes en esta consulta. Puedes verlas en la tienda; no estimamos sus precios.</p>';
  const rating=data.rating||(comparableOfficial?{average:comparableOfficial.rating,count:comparableOfficial.ratingCount}:null);
  html+=addOnSection(data.addOns)+storeRatings(rating,comparableOfficial?.store||'la tienda oficial');
  html+='<h3>Registro de precios de esta web</h3><div class="comparison-history">';
  for(const q of data.offers){
   const h=q.history;
   html+=observedPriceHistory(q, purchaseRegions[region][0]) || `<div><strong>${escapeHTML(q.store)}</strong><p>${h?.days>1?'Mínimo observado: '+escapeHTML(format({...q,price:h.min}))+' · Máximo observado: '+escapeHTML(format({...q,price:h.max})):'Historial insuficiente: apenas iniciamos el registro de este producto.'}</p></div>`;
  }
  html+='</div><p class="comparison-note">El registro depende de nuestras consultas; no representa el mínimo o máximo histórico absoluto del mercado.</p>';
  if(data.otherEditions.some(q=>q.kind!=='official'))html+=`<details><summary>Otras ediciones y variantes · no se mezclan en la comparación</summary>${data.otherEditions.filter(q=>q.kind!=='official').map(row).join('')}</details>`;
  html+='<details><summary>Consultar más tiendas</summary><p class="comparison-note">Enlaces de búsqueda sin precio verificado. Comprueba que sea un juego completo, una clave y la región correcta; evita cuentas y claves aleatorias.</p><div class="comparison-links">'+data.searchLinks.map(link=>`<a href="${escapeHTML(safeURL(link.url))}" target="_blank" rel="noopener noreferrer">${escapeHTML(link.name)} ↗</a>`).join('')+'</div></details>';
  html+='<p class="comparison-note">'+escapeHTML(data.coverage)+'</p><div class="comparison-sources">'+data.sources.map(s=>`<span>${escapeHTML(s.name)}: ${s.status==='ok'?'consulta completada':s.status==='skipped'?'no consultada':'no se pudo consultar'}</span>`).join('')+'</div>';
  content.innerHTML=html;
  const heroImage=content.querySelector('.selected-product img');
  if(heroImage)setGameArtwork(heroImage,{...item,...selectedQuote});
  content.querySelectorAll('.edition-cover').forEach(img=>setGameArtwork(img,{image:img.src,imageAlternatives:JSON.parse(img.dataset.imageAlternatives),title:img.closest('article').querySelector('h4').textContent}));
  if(editions.length>1){
   const jump=document.createElement('button');jump.type='button';jump.className='edition-jump';jump.textContent=`Ver ${editions.length} versiones y precios ↓`;
   jump.onclick=()=>content.querySelector('.game-editions').scrollIntoView({block:'start'});
   document.querySelector('.comparison-heading>div').appendChild(jump);
  }
  const fresh=data.offers.find(q=>String(q.id)===String(item.id)&&q.store===item.store&&q.currency===item.currency);
  addConsoleSaveControls(content,{...item,...fresh,checkedAt:fresh?data.checkedAt:item.checkedAt},platform,region);
 }catch(error){if(!controller.signal.aborted){content.innerHTML='<p class="comparison-state">No se pudo completar la comparación.</p><button class="console-compare" type="button" id="retryComparison">Reintentar</button>';document.getElementById('retryComparison').onclick=()=>openConsoleComparison(item,platform,region);}}
}
document.getElementById('consoleComparison').addEventListener('cancel',()=>comparisonController?.abort());
{
 const modal=document.getElementById('consoleComparison');
 let pressedOutside=false;
 const outside=event=>{
  const box=modal.getBoundingClientRect();
  return event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom;
 };
 modal.addEventListener('pointerdown',event=>{pressedOutside=event.target===modal&&outside(event);});
 modal.addEventListener('click',event=>{
  if(pressedOutside&&event.target===modal&&outside(event))closeConsoleComparison();
  pressedOutside=false;
 });
 modal.addEventListener('close',()=>{
  comparisonController?.abort();pressedOutside=false;
  document.documentElement.classList.remove('console-modal-open');
 });
}
