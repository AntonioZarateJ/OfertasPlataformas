let freeCategory='all',freeVisible=24,freeFetchedAt=0,freeSourceFailures=[],freeFetchedScope='',freeLoading=false,freePlan='all',freePlanScope='',freePlanLabels={};
const freeCategoryOrder=['all','keep','trial','f2p','subscription'];
const freeLabels={all:{label:'Todos',icon:'✨'},...freeGamesModel.categories};
function freeDateLabel(item){
 if(item.access==='catalog')return 'Acceso con plan activo · catálogo rotativo';
 if(item.access==='monthly')return 'Juego mensual · consulta el plazo para añadirlo';
 if(!item.deadline)return item.category==='f2p'?'Acceso free-to-play':'Sin fecha de cierre confirmada';
 const date=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(item.deadline.day));
 return 'Hasta '+date+(item.deadline.at===null?' · hora no informada':' · '+new Intl.DateTimeFormat('es-MX',{hour:'2-digit',minute:'2-digit',timeZone:'America/Mexico_City'}).format(item.deadline.at)+' CDMX');
}
function ensureFreeShelf(){
 let panel=document.getElementById('freeShelf');if(panel)return panel;
 panel=document.createElement('section');panel.id='freeShelf';panel.className='free-shelf';
 panel.innerHTML='<div class="free-shelf-heading"><div><span>ELIGE CÓMO JUGAR</span><h2>Gratis, con las condiciones claras</h2></div><button type="button" id="freeRefresh">↻ Actualizar</button></div><div id="freeCategories" class="free-categories" role="group" aria-label="Modalidad de acceso"></div><label id="freePlanField" class="free-plan-field" hidden>Mi suscripción <select id="freePlan"><option value="all">Todos los planes</option></select></label><p id="freeCategoryNote" class="free-category-note"></p><p id="freeSourceStatus" class="free-source-status" role="status"></p>';
 document.getElementById('pcOtherStoresHeading').before(panel);
 const more=document.createElement('button');more.type='button';more.id='freeShowMore';more.className='free-show-more';more.textContent='Ver más juegos';more.hidden=true;gamesGrid.after(more);more.onclick=()=>{freeVisible+=24;renderFreeShelf();};
 const directory=document.createElement('aside');directory.id='freeDirectories';directory.className='free-directories';more.after(directory);
 panel.querySelector('#freePlan').onchange=event=>{freePlan=event.target.value;freeCategory='subscription';freeVisible=24;try{localStorage.setItem('radarplay.free-plan.'+activeEcosystem,freePlan);}catch{}renderFreeShelf();};
 panel.querySelector('#freeRefresh').onclick=()=>{freeFetchedAt=0;void loadFreeGamesMode();};
 return panel;
}
function toggleFreeShelf(){const visible=activeChip==='free';for(const id of ['freeShelf','freeDirectories','freeShowMore']){const el=document.getElementById(id);if(el)el.hidden=!visible||(id==='freeShowMore'&&freeVisible>=freeGamesModel.select(allFreeGamesCache,{platform:activeEcosystem,region:currentRegion,store:activeFreePlatform,category:freeCategory,plan:freePlan}).length);}gamesGrid.classList.toggle('free-games-grid',visible);}
async function loadFreeGamesMode(){
 document.getElementById('freeGamesSubBar').classList.toggle('hidden-el',activeEcosystem!=='pc');
 cancelCatalogRequest();const generation=catalogGeneration,controller=new AbortController(),scope=activeEcosystem+'|'+currentRegion;catalogController=controller;
 document.getElementById('catalogError').classList.add('hidden-el');document.getElementById('catalogEndStatus').classList.add('hidden-el');emptyState.classList.add('hidden-el');loadMoreContainer.classList.add('hidden-el');
 setHeaderInfo('🎁 Juegos gratis y acceso incluido','Regalos, pruebas, free-to-play y suscripciones. Cada tarjeta indica su modalidad.','fa-gift','emerald');ensureFreeShelf();toggleFreeShelf();
 if(freeFetchedAt&&freeFetchedScope===scope&&Date.now()-freeFetchedAt<300000){freeLoading=false;hideLoader();document.getElementById('freeRefresh').disabled=false;renderFreeShelf();return;}
 const previous=allFreeGamesCache,partial=new Map();freeLoading=true;
 if(previous.length){hideLoader();renderFreeShelf();}else{gamesGrid.replaceChildren();showLoader('Consultando juegos y condiciones…');}
 document.getElementById('freeRefresh').disabled=true;document.getElementById('freeSourceStatus').textContent='Consultando fuentes…';
 const sources=[{name:'GamerPower',path:GAMERPOWER_API,normalize:data=>freeGamesModel.gamerPower(data)},{name:'CheapShark',path:DEALS_API+'?upperPrice=0&onSale=1&pageSize=40',normalize:data=>freeGamesModel.cheapshark(data,storesMap)},{name:'FreeToGame',path:'/api/free-to-play',normalize:data=>freeGamesModel.freeToGame(data)},{name:'Catálogos oficiales',path:'/api/access-catalog?'+new URLSearchParams({platform:activeEcosystem,region:currentRegion}),normalize:data=>freeGamesModel.official(data)}];
 const current=()=>generation===catalogGeneration&&!controller.signal.aborted&&activeChip==='free';
 const results=await Promise.allSettled(sources.map(async source=>{
  let data=await requestJSON(source.path,{signal:controller.signal,timeout:source.name==='Catálogos oficiales'?35000:6500,ttl:60000});
  if(source.name==='GamerPower'&&data?.status===0&&/no active|no giveaways/i.test(data.status_message||''))data=[];
  if(source.name==='Catálogos oficiales'){if(!Array.isArray(data?.items)||data.platform!==activeEcosystem||data.region!==currentRegion)throw Error('Catálogo no disponible');source.info=data;}else if(!Array.isArray(data))throw Error('Fuente sin catálogo');
  const items=source.normalize(data);if(current()){
   partial.set(source.name,items);allFreeGamesCache=freeGamesModel.merge([...partial.values()].flat().concat(previous.filter(q=>!partial.has(q.origin==='official'?'Catálogos oficiales':q.source))));hideLoader();renderFreeShelf();
  }return items;
 }));
 if(!current())return;
 const items=[];freeSourceFailures=[];
 results.forEach((result,index)=>{const source=sources[index];if(result.status==='fulfilled'){items.push(...result.value);if(source.info){freePlanLabels=source.info.plans||{};for(const state of source.info.sources||[])if(state.status!=='ok')freeSourceFailures.push(state.name);if(source.info.stale)freeSourceFailures.push('Catálogo guardado · consulta anterior');}}else{freeSourceFailures.push(source.name);items.push(...previous.filter(q=>(source.name==='Catálogos oficiales'?q.origin==='official':q.source===source.name)&&Date.now()-q.checkedAt<15*60000));}});
 allFreeGamesCache=freeGamesModel.merge(items);freeFetchedAt=Date.now();freeFetchedScope=scope;freeLoading=false;hideLoader();document.getElementById('freeRefresh').disabled=false;renderFreeShelf();
}
function filterFreeGamesByPlatform(key){activeFreePlatform=['all','epic','steam','gog'].includes(key)?key:'all';freeVisible=24;renderFreeShelf();}
function renderFreeDirectories(){
 const links=activeEcosystem==='pc'?[['Epic · regalos','https://store.epicgames.com/es-MX/free-games'],['Steam · free-to-play','https://store.steampowered.com/genre/Free%20to%20Play/'],['GOG · juegos gratuitos','https://www.gog.com/en/partner/free_games']]:activeEcosystem==='xbox'?[['Xbox · free-to-play','https://www.xbox.com/es-MX/games/free-to-play']]:activeEcosystem==='ps'?[['PlayStation · escaparate gratuito','https://store.playstation.com/es-mx/category/a95aa6a4-45a9-4ce6-9610-6f6a5969911c/1']]:[['Nintendo · juegos de descarga gratuita','https://www.nintendo.com/es-mx/whatsnew/incrementa-tu-coleccion-con-estos-fantasticos-juegos-que-no-cuestan-nada/']];
 document.getElementById('freeDirectories').innerHTML='<strong>Explorar catálogos oficiales</strong><p>Estos enlaces abren catálogos; no cuentan como juegos disponibles en esta lista.</p><div>'+links.map(([name,url])=>'<a href="'+escapeHTML(url)+'" target="_blank" rel="noopener noreferrer">'+escapeHTML(name)+' ↗</a>').join('')+'<a href="https://luna.amazon.com/claims/home?filter=Game" target="_blank" rel="noopener noreferrer">Amazon Prime · reclamar juegos de PC ↗</a><a href="/suscripciones">Comparar suscripciones →</a></div><small>Fuentes: <a href="https://www.gamerpower.com/" target="_blank" rel="noopener noreferrer">GamerPower</a> · <a href="https://www.freetogame.com/" target="_blank" rel="noopener noreferrer">FreeToGame</a> · <a href="https://www.cheapshark.com/" target="_blank" rel="noopener noreferrer">CheapShark</a></small>';
}
function renderFreeShelf(){
 if(activeChip!=='free')return;ensureFreeShelf();toggleFreeShelf();
 if(freePlanScope!==activeEcosystem){freePlanScope=activeEcosystem;try{freePlan=localStorage.getItem('radarplay.free-plan.'+activeEcosystem)||'all';}catch{freePlan='all';}}
 if(!freeLoading&&freePlan!=='all'&&!allFreeGamesCache.some(q=>q.platforms.includes(activeEcosystem)&&q.planIds?.includes(freePlan)))freePlan='all';
 const base=freeGamesModel.select(allFreeGamesCache,{platform:activeEcosystem,region:currentRegion,store:activeFreePlatform,plan:freePlan}),items=freeGamesModel.select(base,{platform:activeEcosystem,region:currentRegion,store:activeFreePlatform,category:freeCategory,plan:freePlan});
 const tabs=document.getElementById('freeCategories');tabs.replaceChildren();
 for(const key of freeCategoryOrder){const button=document.createElement('button');button.type='button';button.dataset.freeCategory=key;button.setAttribute('aria-pressed',String(key===freeCategory));const meta=freeLabels[key],count=key==='all'?base.length:base.filter(q=>q.category===key).length;button.innerHTML='<span aria-hidden="true">'+meta.icon+'</span><span>'+meta.label+'</span><b>'+count+'</b>';button.onclick=()=>{freeCategory=key;freeVisible=24;renderFreeShelf();};tabs.append(button);}
 document.getElementById('freeCategoryNote').textContent=freeCategory==='all'?'Comprueba la modalidad, los requisitos y la fecha antes de reclamar.':freeLabels[freeCategory].note;
 const planSelect=document.getElementById('freePlan'),available=new Set(allFreeGamesCache.filter(q=>q.platforms.includes(activeEcosystem)).flatMap(q=>q.planIds||[]));planSelect.replaceChildren(new Option('Todos los planes','all'));for(const id of available)planSelect.add(new Option(freePlanLabels[id]||id,id));planSelect.value=available.has(freePlan)?freePlan:'all';document.getElementById('freePlanField').hidden=freeCategory!=='subscription'||!available.size;
 document.getElementById('freeSourceStatus').textContent=freeLoading?'Consultando fuentes y catálogos oficiales…':freeSourceFailures.length?'Consulta parcial: '+freeSourceFailures.join(', ')+'. Se conservan los resultados recientes disponibles.':freeFetchedAt?'Consulta: '+new Date(freeFetchedAt).toLocaleTimeString('es-MX',{timeZone:'America/Mexico_City',hour:'2-digit',minute:'2-digit'})+' CDMX.':'';
 document.querySelectorAll('.free-plat-btn').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.freePlat===activeFreePlatform));button.hidden=activeEcosystem!=='pc'&&button.dataset.freePlat!=='all';});
 gamesGrid.replaceChildren();loadedCountBadge.textContent=items.length;emptyState.classList.add('hidden-el');
 if(!items.length){const box=document.createElement('div');box.className='free-empty';box.innerHTML='<strong>No hay juegos confirmados en esta modalidad para '+escapeHTML(purchaseDetails.names[activeEcosystem])+'.</strong><p>Prueba otra modalidad o explora los catálogos oficiales de abajo.</p>';gamesGrid.append(box);}
 for(const item of items.slice(0,freeVisible)){
  const meta=freeLabels[item.category],card=document.createElement('article');card.className='free-card free-kind-'+item.category;card.dataset.freeKind=item.category;
  card.innerHTML='<div class="free-art"><img alt="'+escapeHTML(item.title)+'" loading="lazy" decoding="async"><span class="free-kind-badge">'+meta.icon+' '+meta.label+'</span></div><div class="free-card-copy"><small class="free-store">'+escapeHTML(item.store)+'</small><h3>'+escapeHTML(item.title)+'</h3><p class="free-deadline">📅 '+escapeHTML(freeDateLabel(item))+'</p><p class="free-access">'+escapeHTML(item.category==='subscription'?(item.access==='claim'?'Para reclamar con ':item.access==='monthly'?'Añadir a biblioteca con ':item.access==='trial'?'Prueba temporal · requiere ':'Acceso con ')+item.plan+' · plan de pago':item.category==='f2p'?'Sin compra inicial · puede incluir compras opcionales':item.category==='keep'?'Licencia para conservar según la promoción':item.category==='trial'?'Acceso limitado · no es una licencia permanente':'Acceso a $0 · modalidad por confirmar')+'</p>'+(item.hardware?'<p class="free-hardware">🎮 '+escapeHTML(item.hardware)+'</p>':'')+(item.availability==='announced'?'<p class="free-availability">Anuncio internacional · confirma plazo y país al reclamar</p>':'')+(item.productType==='addon'?'<p class="free-requirement">DLC / complemento · requiere el juego base</p>':'')+'<details class="free-conditions"><summary>Condiciones y fuente</summary><p>'+escapeHTML(meta.note)+'</p>'+(item.retention?'<p>'+escapeHTML(item.retention)+'</p>':'')+(item.availability==='announced'?'<p>Anunciado por Amazon. Confirma que el canje siga activo y esté disponible para tu país.</p>':'')+(item.instructions?'<p>'+escapeHTML(item.instructions)+'</p>':'')+'<p>Disponibilidad y región: confirma los requisitos de tu cuenta en el destino.</p><a href="'+escapeHTML(item.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Fuente: '+escapeHTML(item.source)+' ↗</a><small>Consultado: '+escapeHTML(new Date(item.checkedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+'</small></details><a class="free-claim" href="'+escapeHTML(item.claimUrl)+'" target="_blank" rel="noopener noreferrer">'+(item.access==='claim'?'Reclamar con Prime':item.access==='monthly'?'Añadir con PS Plus':meta.action)+' ↗</a></div>';
  setGameArtwork(card.querySelector('img'),{image:item.image,imageAlternatives:item.imageAlternatives,title:item.title});gamesGrid.append(card);
 }
 document.getElementById('freeShowMore').hidden=items.length<=freeVisible;renderFreeDirectories();document.dispatchEvent(new Event('radarplay:catalog-rendered'));
}
new MutationObserver(toggleFreeShelf).observe(document.querySelector('[data-chip="free"]'),{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&activeChip==='free')void loadFreeGamesMode();});
