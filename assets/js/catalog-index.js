const catalogIndexState={supported:null,explicit:false,data:null,controller:null,request:0,poll:null,signature:'',scope:'',url:'',rendering:false,retryAt:0};
function catalogIndexActive(){return catalogPagesActive()&&catalogIndexState.supported!==false;}
function leaveIndexedCatalog(){clearTimeout(catalogIndexState.poll);catalogIndexState.controller?.abort();catalogIndexState.request++;catalogIndexState.data=null;catalogIndexState.signature='';}
function indexedSort(){const pc=activeEcosystem==='pc'&&!pcDirectMode;return pc?({Price:'priceAsc',PriceDesc:'priceDesc',Savings:'discountDesc',SavingsAsc:'discountAsc',Reviews:'rating',Release:'release',Metacritic:'metacritic'}[queryConfig.sortBy]||'relevance'):document.getElementById('consoleOrder').value;}
function indexedParameters(page){
 const pc=activeEcosystem==='pc'&&!pcDirectMode,filter=getDiscountSettings(pc?'drawer':'console');
 const p=new URLSearchParams({platform:activeEcosystem,region:currentRegion,deals:queryConfig.onSale==='1'?'1':'0',page:String(page),size:'100',q:currentSearchQuery?pcTitles.familyTitle(currentSearchQuery):'',sort:indexedSort(),currency:explorerCurrency(),source:pc?'all':document.getElementById('consoleSource').value,store:pc?queryConfig.storeID||'all':'all',type:catalogExplorerState.kind,genre:catalogExplorerState.genre,rating:String(catalogExplorerState.rating)});
 if(catalogExplorerState.min!==null)p.set('min',String(catalogExplorerState.min));if(catalogExplorerState.max!==null)p.set('max',String(catalogExplorerState.max));
 if(filter.mode!=='any'&&filter.valid){p.set('discountMin',String(filter.min));p.set('discountMax',String(filter.max));}
 return p;
}
function indexedPoll(){clearTimeout(catalogIndexState.poll);if(!catalogIndexActive())return;const status=catalogIndexState.data?.status,pending=status?.sources?.map(s=>s.retryAt).filter(t=>t>Date.now())||[],delay=pending.length&&pending.length===status.sources.filter(s=>!s.complete).length?Math.max(5000,Math.min(...pending)-Date.now()):currentSearchQuery?1500:5000;catalogIndexState.poll=setTimeout(()=>{if(document.hidden){indexedPoll();return;}void loadIndexedCatalog(catalogIndexState.data?.page||1,{quiet:true,scroll:false});},Math.max(catalogIndexState.retryAt-Date.now(),!status?.refreshing&&(status?.complete||status?.state==='partial')?60000:delay));}
async function loadIndexedCatalog(page=1,{quiet=false,scroll=false,reset=false}={}){
 if(!catalogIndexActive())return;
 if(reset){cancelCatalogRequest();catalogPageReset();}
 const scope=[activeEcosystem,currentRegion,queryConfig.onSale,currentSearchQuery,explorerCurrency()].join('|');
 if(!quiet){const names={pc:'PC',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'};setHeaderInfo(currentSearchQuery?'Resultados: '+currentSearchQuery:(queryConfig.onSale==='1'?'Ofertas de ':'Catálogo de ')+names[activeEcosystem],'Ofertas guardadas por plataforma y región.',ECOSYSTEM_META[activeEcosystem].icon,'sky');}if(catalogIndexState.scope!==scope){catalogIndexState.scope=scope;catalogIndexState.data=null;catalogIndexState.signature='';}
 clearTimeout(catalogIndexState.poll);catalogIndexState.controller?.abort();const controller=new AbortController(),request=++catalogIndexState.request,generation=catalogGeneration;catalogIndexState.controller=controller;catalogController=controller;
 const parameters=indexedParameters(page),endpoint='/api/catalog-index?'+parameters;
 if(!quiet){catalogIndexState.retryAt=0;catalogPages.busy=true;catalogPages.message='';if(!catalogIndexState.data){clearPCSearchMatches();gamesGrid.replaceChildren();currentDeals=[];consoleResult=null;loadedCountBadge.textContent='…';document.getElementById('catalogMatchCount').textContent='Consultando resultados…';emptyState.classList.add('hidden-el');document.getElementById('catalogLocalEmpty').hidden=true;showLoader();if(currentSearchQuery)loadingText.textContent='Buscando “'+currentSearchQuery+'”…';}renderIndexedPager();}
 try{
  const data=await requestJSON(endpoint,{signal:controller.signal,timeout:15000,ttl:0});
  if(request!==catalogIndexState.request||generation!==catalogGeneration||!catalogPagesActive())return;
  if(!data.indexed||!Array.isArray(data.items)){await indexedFallback(page,scroll);return;}
  catalogIndexState.retryAt=0;catalogIndexState.supported=true;catalogIndexState.data=data;catalogPages.page=data.page;catalogPages.total=data.total;
  if(data.rates)for(const [currency,rate]of Object.entries(data.rates))if(Number.isFinite(rate)&&rate>0)exchangeRates[currency]=rate;
  const signature=JSON.stringify([scope,data.items]);if(signature!==catalogIndexState.signature){catalogIndexState.signature=signature;renderIndexedRows(data);}
  catalogIndexState.url=endpoint;catalogPages.message='';document.getElementById('catalogError').classList.add('hidden-el');if(!data.items.length&&!data.status.complete){showLoader();loadingText.textContent=data.status.state==='partial'?'Una fuente está en pausa. Reintentaremos automáticamente.':currentSearchQuery?'Buscando “'+currentSearchQuery+'” en las tiendas…':'Preparando las primeras ofertas…';}else hideLoader();scheduleCatalogExplorer();
  if(scroll)document.getElementById('catalogExplorer').scrollIntoView({block:'start',behavior:'auto'});
 }catch(error){if(controller.signal.aborted)return;if(error.status===404){await indexedFallback(page,scroll);return;}hideLoader();catalogIndexState.retryAt=Date.now()+Math.max(5000,(error.retryAfter||0)*1000);catalogPages.message='No se pudo consultar la búsqueda. Reintentaremos automáticamente; se conservan los resultados recibidos.';}
 finally{if(request===catalogIndexState.request){catalogPages.busy=false;renderIndexedPager();indexedPoll();}}
}
function renderIndexedRows(data){
 const raw=data.items.filter(q=>q.gameID),native=data.items.filter(q=>!q.gameID).map(q=>{if(activeEcosystem!=='pc'||q.currency===data.currency||!Number.isFinite(q.catalogAmount))return q;const factor=data.rates?.[data.currency]/data.rates?.[q.currency];return Number.isFinite(factor)?{...q,price:q.catalogAmount,regular:q.regular*factor,currency:data.currency,edition:(q.edition||'PC')+' · referencia convertida desde '+q.currency}:q;});catalogIndexState.rendering=true;
 try{
  clearPCSearchMatches();currentDeals=raw;gamesGrid.replaceChildren();emptyState.classList.add('hidden-el');document.getElementById('pcOtherStoresHeading').hidden=true;
  consoleResult={platform:activeEcosystem,region:currentRegion,items:native,sources:[],scope:'Catálogo guardado de RadarPlay.',checkedAt:data.status.updatedAt||Date.now()};consoleNext=null;
  if(native.length)renderConsoleCatalog();if(raw.length)renderStandardGameCards(raw);
  const cards=new Map([...gamesGrid.children].map(c=>[catalogCardData.get(c)?.item?.catalogKey,c]));for(const item of data.items){const card=cards.get(item.catalogKey);if(card)gamesGrid.append(card);}
  loadedCountBadge.textContent=data.status.stored;gamesGrid.classList.remove('hidden-el');
 }finally{catalogIndexState.rendering=false;}
}
function renderIndexedPager(){
 if(!catalogIndexActive())return;
 const nav=document.getElementById('catalogPages'),data=catalogIndexState.data;nav.hidden=false;loadMoreContainer.classList.add('hidden-el');document.getElementById('catalogEndStatus').classList.add('hidden-el');document.getElementById('catalogBatchBar').hidden=true;
 document.getElementById('loadedCountLabel').textContent='Ofertas guardadas:';if(data){loadedCountBadge.textContent=data.status.stored;const pending=data.status.sources?.filter(s=>s.retryAt>Date.now()||s.limited||s.unverified).map(s=>({epic:'Epic Games Store',steam:'Steam',external:'Tiendas externas',official:'Tienda oficial',cheapshark:'Referencias internacionales',partners:'Tiendas adicionales'})[s.name]||s.name)||[];if(pending.length)resultsSummary.textContent='Cobertura parcial: '+[...new Set(pending)].join(', ')+'. Las otras fuentes se actualizan por separado.';else resultsSummary.textContent='Precios y disponibilidad consultados por plataforma y región.';}
 const numbers=document.getElementById('catalogPageNumbers');numbers.replaceChildren();
 if(!data){document.getElementById('catalogPageStatus').textContent=catalogPages.message||(currentSearchQuery?'Buscando “'+currentSearchQuery+'”…':'Preparando el catálogo guardado…');document.getElementById('catalogPageNote').textContent=currentSearchQuery?'Mostraremos las primeras coincidencias en cuanto lleguen.':'La primera sincronización se realiza en el servidor y se comparte entre visitantes.';}
 else{
  const from=data.total?(data.page-1)*100+1:0,to=Math.min(data.page*100,data.total),status=data.status;
  document.getElementById('catalogPageStatus').textContent=catalogPages.message||`${from}–${to} de ${data.total} ofertas · página ${data.page} de ${data.pages}`;
  document.getElementById('catalogPageNote').textContent=data.currencyReady===false?'Esperando el tipo de cambio para comparar en '+data.currency+'. Las ofertas conservan su moneda original.':status.complete?`Filtros sobre todo el catálogo guardado${status.updatedAt?' · actualizado '+new Date(status.updatedAt).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}):''}${status.refreshing?' · actualizando en segundo plano':''}.`:`Sincronización inicial: ${status.stored} ofertas guardadas. ${status.sources?.some(s=>s.limited)?'Una fuente limitó el alcance de su catálogo.':status.state==='partial'?'Una fuente está en pausa; se reanudará automáticamente.':'El catálogo y el número de páginas se completan en segundo plano.'}`;
  if(currentSearchQuery){document.getElementById('catalogPageNote').textContent=status.complete?'Filtros y páginas sobre las coincidencias guardadas de esta búsqueda.'+(status.refreshing?' Actualizando precios en segundo plano.':''):status.state==='partial'?'Búsqueda parcial: una fuente está en pausa. Conservamos las coincidencias disponibles.':'Mostrando las coincidencias recibidas. Seguimos consultando este título; los filtros y páginas se actualizan al llegar más resultados.';if(!data.total&&!status.complete)document.getElementById('catalogPageStatus').textContent=status.state==='partial'?'Consulta pendiente; todavía no podemos confirmar todas las coincidencias.':'Buscando “'+currentSearchQuery+'”…';}
  let prior=0;const pages=new Set([1,data.pages,...Array.from({length:5},(_,i)=>data.page+i-2).filter(n=>n>0&&n<=data.pages)]);
  for(const n of [...pages].sort((a,b)=>a-b)){if(prior&&n-prior>1){const dots=document.createElement('span');dots.textContent='…';numbers.append(dots);}const button=document.createElement('button');button.type='button';button.textContent=n;button.setAttribute('aria-label','Página '+n);button.disabled=catalogPages.busy;if(n===data.page)button.setAttribute('aria-current','page');button.addEventListener('click',()=>void loadIndexedCatalog(n,{scroll:true}));numbers.append(button);prior=n;}
 }
 for(const [id,disabled]of [['catalogPageFirst',!data||data.page===1],['catalogPagePrevious',!data||data.page===1],['catalogPageNext',!data||data.page>=data.pages],['catalogPageLast',!data||data.page>=data.pages]])document.getElementById(id).disabled=disabled||catalogPages.busy;
 document.getElementById('catalogPageLast').title=data?.status.complete?'Última página del catálogo guardado':'Última página guardada hasta ahora';nav.setAttribute('aria-busy',String(catalogPages.busy));
}

async function indexedFallback(page,scroll){
 catalogIndexState.supported=false;catalogPages.busy=false;
 if(!catalogIndexState.explicit){catalogPages.mode='batch';document.getElementById('catalogBrowseMode').value='batch';await executeCatalogFetch(true);}else{catalogRerenderPages();await goCatalogPage(page,{scroll});}
}

currencySelect.addEventListener('change',()=>{if(document.documentElement.dataset.view!=='home'&&catalogIndexActive()&&catalogIndexState.scope.split('|').at(-1)!==explorerCurrency()){resetExplorerInputs();catalogPageReset();void loadIndexedCatalog(1);}});
