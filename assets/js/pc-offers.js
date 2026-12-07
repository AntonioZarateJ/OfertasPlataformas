let pcSearchController=null,pcSearchEpoch=0;
let pcVerifiedTypes=new Map();
let pcSearchQuotes=[];
function clearPCSearchMatches(){pcSearchController?.abort();pcSearchEpoch++;pcVerifiedTypes.clear();pcSearchQuotes=[];document.getElementById('pcSearchMatches')?.remove();updatePCSearchHeading();}
async function loadPCSearchMatches(){
 clearPCSearchMatches();
 if(activeEcosystem!=='pc'||activeChip!=='search'||!currentSearchQuery||(!pcDirectMode&&!['all','1',undefined].includes(queryConfig.storeID)))return;
 const epoch=pcSearchEpoch,region=currentRegion,query=currentSearchQuery,controller=new AbortController();pcSearchController=controller;
 const section=document.createElement('section');section.id='pcSearchMatches';section.className='pc-search-matches';section.innerHTML='<h2>Steam · juegos y paquetes</h2><p class="comparison-note">Consultando ediciones y precios regionales…</p>';document.getElementById('pcOtherStoresHeading').before(section);
 try{const data=await requestJSON('/api/pc-search?'+new URLSearchParams({q:query,region}),{signal:controller.signal,timeout:18000,ttl:300000});
  if(epoch!==pcSearchEpoch||region!==currentRegion||activeEcosystem!=='pc')return;
  if(!Array.isArray(data.items)||!data.items.length){section.remove();return;}
  pcSearchQuotes=data.items;
  pcVerifiedTypes=new Map(data.items.filter(q=>q.variantType||q.productType==='addon').map(q=>[pcTitles.titleKey(q.title),q.productType==='addon'?'addon':q.variantType]));
  gamesGrid.querySelectorAll('.pc-game-card').forEach(card=>{const title=card.querySelector('h3')?.textContent,badge=card.querySelector('.pc-type-badge');if(title&&badge)badge.outerHTML=pcProductBadge({title});});
  section.innerHTML='<h2>Steam · '+escapeHTML(purchaseRegions[region][0])+'</h2>'+pcEditionGroups(data.items.map(q=>({...q,selected:false})))+'<p class="comparison-note">'+escapeHTML(data.coverage||'Precios públicos regionales; confirma el importe final en Steam.')+'</p>';
  section.querySelectorAll('.edition-cover').forEach(img=>setGameArtwork(img,{image:img.src,imageAlternatives:JSON.parse(img.dataset.imageAlternatives)}));
  addPCEditionOrder(section);updatePCSearchHeading();
  if(typeof registerCatalogCard==='function'){const byKey=new Map(data.items.map(q=>[[q.store,q.id].join('|'),q]));for(const card of section.querySelectorAll('.edition-card')){const item=byKey.get(card.dataset.editionKey);if(item)registerCatalogCard(card,item,'pc',region);}if(catalogPagesActive())catalogRerenderPages();else scheduleCatalogExplorer();}
 }catch(error){if(!controller.signal.aborted)section.innerHTML='<p class="comparison-note">No se pudo completar la búsqueda de paquetes en Steam. Las demás tiendas se muestran abajo.</p>';}
}
function pcProductType(q){return q.productType==='addon'||q.variantType==='addon'?'addon':q.variantType||pcVerifiedTypes.get(pcTitles.titleKey(q.title))||pcTitles.titleType(q.title);}
const pcTypeLabels={base:'Juego base',edition:'Edición',bundle:'Paquete',addon:'DLC / complemento',unknown:'Tipo sin confirmar'};
function pcProductBadge(q){const type=pcProductType(q);return '<span class="pc-type-badge pc-type-'+escapeHTML(type)+'">'+escapeHTML(pcTypeLabels[type]||pcTypeLabels.unknown)+'</span>';}
function pcEditionGroups(items){
 return ['base','edition','bundle','addon','unknown'].map(type=>{const group=items.filter(q=>pcProductType(q)===type);return group.length?'<section class="pc-type-group" data-type="'+type+'"><h4 class="pc-group-heading">'+pcProductBadge({variantType:type})+'<small>'+group.length+'</small></h4>'+(type==='addon'?'<p class="comparison-note">Comprueba qué juego base requiere cada complemento.</p>':'')+editionGrid(group,true)+'</section>':'';}).join('');
}
function updatePCSearchHeading(){const heading=document.getElementById('pcOtherStoresHeading');if(heading)heading.hidden=activeEcosystem!=='pc'||pcDirectMode||!document.querySelector('#pcSearchMatches .edition-card')||!gamesGrid.querySelector('.pc-game-card');}
function orderPCModalSections(){
 const nodes=['pcSelectedQuote','pcPriceGoal','pcEditions','officialStoresPanel'].map(id=>document.getElementById(id));
 const history=modalDataContent.querySelector('.pc-history-reference');
 modalDataContent.append(...nodes.filter(Boolean),...(history?[history]:[]));
}
function addPCEditionOrder(panel){
 const grids=[...panel.querySelectorAll('.edition-grid')];if(grids.reduce((count,grid)=>count+grid.children.length,0)<2)return;
 const label=document.createElement('label');label.className='pc-edition-order';label.append('Precio dentro de cada tipo ');
 const select=document.createElement('select');select.setAttribute('aria-label','Ordenar versiones por precio');select.add(new Option('Menor precio','asc'));select.add(new Option('Mayor precio','desc'));
 const sort=()=>grids.forEach(grid=>grid.append(...[...grid.children].sort((a,b)=>(Number(a.dataset.price)-Number(b.dataset.price))*(select.value==='desc'?-1:1))));
 select.onchange=sort;label.append(select);panel.querySelector('.pc-type-group,.edition-grid').before(label);sort();
}
function pcOfferQuote(deal,context){
 const q=String(deal.storeID)==='1'&&context.steamAppID?regionalPrices.get(currentRegion+context.steamAppID):null;
 const regional=q?.currency===currentCurrency;
 return {amount:regional?q.amount:Number(deal.price)*(exchangeRates[currentCurrency]||1),label:regional?'Precio de Steam '+purchaseRegions[currentRegion][0]:'Referencia USD convertida',regional};
}
function renderPCOffers(data,context){
 const list=document.getElementById('multiStoreList'),order=document.getElementById('pcOfferOrder'),min=document.getElementById('pcOfferMin'),max=document.getElementById('pcOfferMax');
 if(min.dataset.currency!==currentCurrency){min.value='';max.value='';min.dataset.currency=currentCurrency;}
 const low=min.value===''?0:Number(min.value),high=max.value===''?Infinity:Number(max.value);
 const rows=(data.deals||[]).filter(d=>Number.isFinite(Number(d.price))&&Number(d.price)>=0).map(d=>({deal:d,...pcOfferQuote(d,context)}));
 for(const q of data.partnerOffers||[]){const direct=q.currency===currentCurrency,ratio=(exchangeRates[currentCurrency]||1)/(exchangeRates[q.currency]||1);rows.push({deal:{storeID:'partner:'+q.store,savings:q.discount},quote:q,amount:q.price*ratio,label:direct?'Precio publicado · '+purchaseRegions[currentRegion][0]:'Referencia convertida desde '+q.currency,regional:direct});}
 const chosen=rows.find(r=>r.deal.dealID===context.dealID)||rows.find(r=>String(r.deal.storeID)===String(context.storeID));
 let hero=document.getElementById('pcSelectedQuote');if(!hero){hero=document.createElement('section');hero.id='pcSelectedQuote';hero.className='pc-selected-quote';modalDataContent.prepend(hero);}
 orderPCModalSections();
 if(chosen){const st=chosen.quote?.store||storesMap[chosen.deal.storeID]?.name||'Tienda consultada';hero.innerHTML='<small>Oferta seleccionada · '+escapeHTML(st)+'</small><strong>'+escapeHTML(formatPCOffer(chosen.amount))+'</strong><p>'+escapeHTML(chosen.label)+'</p>';hero.insertAdjacentHTML('beforeend',purchaseDetails.factsHTML({...context,store:st},'pc',currentRegion,{reference:!chosen.regional}));addProductPageLink(hero,{...context,store:st},'pc',currentRegion);hero.hidden=false;}else hero.hidden=true;
 list.replaceChildren();
 if(!Number.isFinite(low)||low<0||high<low){list.textContent='Revisa el rango de precios: el mínimo debe ser menor o igual que el máximo.';return;}
 const filtered=rows.filter(r=>r.amount>=low&&r.amount<=high).sort((a,b)=>(a.amount-b.amount)*(order.value==='desc'?-1:1));
 modalStoresCount.textContent=filtered.length+'/'+rows.length;
 for(const row of filtered){const d=row.deal,store=row.quote?{name:row.quote.store}:storesMap[d.storeID]||{name:'Tienda #'+d.storeID},card=document.createElement('article');card.className='pc-offer-row';
  const link=row.quote?safeURL(row.quote.url):row.regional?STEAM_APP_URL+context.steamAppID+'/?cc='+currentRegion.toLowerCase():dealRedirectURL(d.dealID);
  const report=priceReportPath({title:context.title,platform:'PC',store:store.name,region:row.regional?purchaseRegions[currentRegion][0]:'Referencia USD convertida',currency:currentCurrency,price:formatPCOffer(row.amount),link});
  card.innerHTML='<div class="pc-offer-store">'+pcStoreLogo(store)+'<div><strong>'+escapeHTML(store.name)+'</strong><small>'+escapeHTML(row.label)+'</small><a class="price-report-link" href="'+escapeHTML(report)+'">Reportar precio</a></div></div><div class="pc-offer-cost">'+(Number(d.savings)>0?'<span class="pc-offer-discount">−'+Math.round(Number(d.savings))+'%</span>':'')+'<strong>'+escapeHTML(formatPCOffer(row.amount))+'</strong><a href="'+escapeHTML(link)+'" target="_blank" rel="noopener noreferrer">Ir a tienda ↗</a></div>';
  card.querySelector('.pc-offer-store>div').insertAdjacentHTML('beforeend',merchantData.profileLink(store.name));
  card.querySelector('img')?.addEventListener('error',event=>{const fallback=document.createElement('span');fallback.className='pc-store-monogram';fallback.textContent=store.name.slice(0,2).toUpperCase();event.target.replaceWith(fallback);},{once:true});
  card.querySelector('.pc-offer-store>div').insertAdjacentHTML('beforeend','<span class="purchase-activation">'+escapeHTML(row.quote?.activation?.service|| (String(d.storeID)==='1'?'Activación: Steam':'Activación: confirmar en tienda'))+'</span>');
  if(row.quote?.coupon)card.insertAdjacentHTML('beforeend',couponHTML(row.quote));
  list.append(card);
 }
 if(!filtered.length)list.textContent='No hay ofertas consultadas dentro de este rango.';
}
function formatPCOffer(amount){return new Intl.NumberFormat('es-MX',{style:'currency',currency:currentCurrency,currencyDisplay:'narrowSymbol'}).format(amount)+' '+currentCurrency;}
for(const id of ['pcOfferOrder','pcOfferMin','pcOfferMax'])document.getElementById(id).addEventListener(id==='pcOfferOrder'?'change':'input',()=>{if(activeModalGameData&&activeModalDealContext)renderPCOffers(activeModalGameData,activeModalDealContext);});

function pcStoreLogo(store){const src=safeURL(store.icon);return src?'<img class="pc-store-logo" src="'+escapeHTML(src)+'" alt="" loading="lazy" width="28" height="28">':'<span class="pc-store-monogram" aria-hidden="true">'+escapeHTML(store.name.slice(0,2).toUpperCase())+'</span>';}
