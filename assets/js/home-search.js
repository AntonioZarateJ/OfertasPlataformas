let homeSearchState=null;
let homeSearchVersion=0;
function resetHomeSearch(){homeSearchState?.controller.abort();homeSearchState=null;homeSearchVersion++;}
function cancelHomeSearchPreview(keepWork=false){
 if(!homeSearchState)return;
 homeSearchState.preview=false;
 if(!keepWork&&!homeSearchState.submitted)homeSearchState.controller.abort();
}
function homeResultPrice(item){return new Intl.NumberFormat('es-MX',{style:'currency',currency:item.currency}).format(item.price)+' '+item.currency;}
function homeResultReference(item,region){return [item.store,item.productType==='addon'?'DLC / complemento':item.edition,purchaseRegions[region][0]].filter(Boolean).join(' · ');}
function homeResultAction(item,platform,region){cancelSuggestions();void openConsoleComparison(item,platform,region);}
function homeSearchIsCurrent(state){return homeSearchState===state&&!state.controller.signal.aborted&&document.documentElement.dataset.view==='home'&&currentRegion===state.region&&predictiveSearchInput.value.trim()===state.query;}
function homeSearchPending(state){return Object.values(state.groups).some(g=>g.pending);}
function homeSearchPartial(state){return Object.values(state.groups).some(g=>g.error||g.partial);}
function homeSearchGroupLink(platform,query){return '/?'+new URLSearchParams({plataforma:platform,buscar:query});}
function homeResultRow(item,platform,region,card=false){
 const button=document.createElement('button');button.type='button';button.className=(card?'home-result-card ':'suggestion-row ')+'home-'+platform;
 button.dataset.homeResultKey=platform+'|'+item.store+'|'+item.id;
 button.innerHTML=`<img alt="" width="72" height="45"><span class="suggestion-copy"><span class="home-result-platform"><i class="${homeIcons[platform]}" aria-hidden="true"></i> ${escapeHTML(homeNames[platform])}</span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(homeResultReference(item,region))}</small></span><span class="suggestion-price"><b>${escapeHTML(homeResultPrice(item))}</b><small>${item.sourcePrice?.converted?'Referencia convertida':'Precio consultado'}</small></span>`;
 setGameArtwork(button.querySelector('img'),item);
 return button;
}
function renderHomeSuggestions(state){
 if(!state.preview||!homeSearchIsCurrent(state))return;
 const activeKey=searchDropdownContent.querySelector('[aria-selected="true"]')?.dataset.homeResultKey;
 searchDropdownContent.replaceChildren();suggestionActions=[];selectedSuggestion=-1;
 for(const [platform,group]of Object.entries(state.groups))for(const item of group.items.slice(0,2)){
  const row=homeResultRow(item,platform,state.region);
  appendSuggestion(row,()=>homeResultAction(item,platform,state.region));
 }
 if(!suggestionActions.length){const note=document.createElement('p');note.className='suggestion-status';note.setAttribute('role','status');note.textContent=homeSearchPending(state)?'Buscando en PC, Xbox, PlayStation y Nintendo…':homeSearchPartial(state)?'La consulta está incompleta. Abre los resultados para reintentar.':'No encontramos coincidencias en esta consulta.';searchDropdownContent.append(note);}
 const all=document.createElement('button');all.className='suggestion-all';all.textContent='Ver resultados de las 4 plataformas para “'+state.query+'” →';appendSuggestion(all,()=>void submitHomeSearch(state.query));
 if(homeSearchPending(state)&&suggestionActions.length>1){const note=document.createElement('p');note.className='suggestion-status';note.textContent='Seguimos consultando las otras plataformas…';searchDropdownContent.append(note);}
 if(activeKey){const rows=[...searchDropdownContent.querySelectorAll('[role="option"]')],index=rows.findIndex(r=>r.dataset.homeResultKey===activeKey);if(index>=0)selectSuggestion(index);}
 revealSuggestions();
}
function renderHomeSearchResults(state){
 if(!state.submitted||!homeSearchIsCurrent(state))return;
 const root=document.getElementById('homeSearchChoices'),focusKey=document.activeElement?.dataset.homeResultKey;
 root.hidden=false;root.classList.add('home-search-results');root.setAttribute('aria-busy',String(homeSearchPending(state)));root.replaceChildren();
 const heading=document.createElement('div');heading.className='home-search-heading';
 const title=document.createElement('h2');title.tabIndex=-1;title.id='homeSearchTitle';title.textContent='Resultados para “'+state.query+'”';
 const status=document.createElement('p');status.className='home-search-summary';status.setAttribute('role','status');
 const count=Object.values(state.groups).reduce((n,g)=>n+g.items.length,0);status.textContent=(count?count+' ofertas recuperadas · ':'')+purchaseRegions[state.region][0]+(homeSearchPending(state)?' · Consultando plataformas…':homeSearchPartial(state)?' · Consulta parcial':' · Consulta completada');
 heading.append(title,status);root.append(heading);
 const groups=document.createElement('div');groups.className='home-search-groups';
 for(const [platform,group]of Object.entries(state.groups)){
  const section=document.createElement('section');section.className='home-search-group home-'+platform;section.dataset.homeSearchPlatform=platform;
  const header=document.createElement('div');header.className='home-search-group-heading';header.innerHTML=`<h3><i class="${homeIcons[platform]}" aria-hidden="true"></i> ${escapeHTML(homeNames[platform])}</h3>`;
  const link=document.createElement('a');link.href=homeSearchGroupLink(platform,state.query);link.textContent='Ver catálogo y filtros →';header.append(link);section.append(header);
  const list=document.createElement('div');list.className='home-result-list';
  for(const item of group.items.slice(0,6)){const button=homeResultRow(item,platform,state.region,true);button.addEventListener('click',()=>homeResultAction(item,platform,state.region));list.append(button);}
  section.append(list);
  const note=document.createElement('p');note.className='home-search-group-status';
  note.textContent=group.pending?'Buscando juegos y precios…':group.error?'No pudimos consultar esta plataforma. Abre su catálogo para reintentar.':!group.items.length?(group.partial||group.more?'Todavía no podemos confirmar todas las coincidencias.':'No se encontraron coincidencias en esta consulta.'):(group.items.length>6||group.more?'Hay más coincidencias: abre el catálogo para verlas y filtrar.':group.partial?'Una fuente no respondió; conservamos las ofertas recibidas.':'Pulsa una oferta para comparar sus precios y ediciones.');section.append(note);groups.append(section);
 }
 root.append(groups);
 if(focusKey)[...root.querySelectorAll('[data-home-result-key]')].find(b=>b.dataset.homeResultKey===focusKey)?.focus({preventScroll:true});
}
function startHomeSearch(query){
 if(homeSearchState&&homeSearchState.query===query&&homeSearchState.region===currentRegion&&!homeSearchState.controller.signal.aborted&&Date.now()-homeSearchState.started<60000)return homeSearchState;
 resetHomeSearch();
 const state={query,region:currentRegion,controller:new AbortController(),version:homeSearchVersion,preview:false,submitted:false,started:Date.now(),groups:Object.fromEntries(Object.keys(homeNames).map(p=>[p,{items:[],pending:true,error:false,partial:false,more:false}]))};homeSearchState=state;
 state.work=Promise.allSettled(Object.keys(homeNames).map(async platform=>{
  const group=state.groups[platform],params=new URLSearchParams({platform,region:state.region,q:expandGameAlias(query).slice(0,100),source:'all',sort:'relevance',deals:'0',cursor:'{}'});
  try{
   const data=await requestJSON('/api/console-catalog?'+params,{signal:state.controller.signal,timeout:18000,ttl:60000});
   if(!homeSearchIsCurrent(state))return;
   if(data.platform!==platform||data.region!==state.region||!Array.isArray(data.items))throw Error('Respuesta de búsqueda inválida');
   const seen=new Set();group.items=data.items.filter(q=>{const key=q.store+'|'+q.id;if(!q.id||!q.store||typeof q.title!=='string'||!Number.isFinite(q.price)||q.price<0||q.currency!==purchaseRegions[state.region][1]||seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>Number(b.kind==='official')-Number(a.kind==='official'));
   group.partial=!!data.partial||!!data.sources?.some(s=>s.status==='unavailable');group.more=!!data.next;
  }catch(error){if(!state.controller.signal.aborted)group.error=true;}
  finally{group.pending=false;if(homeSearchIsCurrent(state)){renderHomeSuggestions(state);renderHomeSearchResults(state);}}
 }));
 return state;
}
function fetchHomeSuggestions(query){
 if(document.documentElement.dataset.view!=='home'||query.length<2||predictiveSearchInput.value.trim()!==query)return;
 const state=startHomeSearch(query);state.preview=true;renderHomeSuggestions(state);
}
function submitHomeSearch(query,{updateURL=true,scroll=true}={}){
 query=query.trim().slice(0,100);if(!query)return;
 predictiveSearchInput.value=query;clearSearchBtn.classList.remove('hidden-el');cancelSuggestions(true);
 const state=startHomeSearch(query);state.submitted=true;state.preview=false;renderHomeSearchResults(state);
 if(updateURL){const url=new URL(location.href);url.searchParams.delete('plataforma');url.searchParams.delete('ficha');url.searchParams.set('buscar',query);const path=url.pathname+url.search;if(path!==location.pathname+location.search)history.pushState({radarView:'home-search'},'',path);}
 predictiveSearchInput.blur();if(scroll)document.getElementById('homeSearchChoices').scrollIntoView({block:'start',behavior:'auto'});
 return state.work;
}
document.addEventListener('radarplay:context',()=>{
 if(document.documentElement.dataset.view!=='home'){resetHomeSearch();return;}
 if(homeSearchState&&homeSearchState.region!==currentRegion){const query=predictiveSearchInput.value.trim(),submitted=homeSearchState.submitted;resetHomeSearch();if(submitted)void submitHomeSearch(query,{updateURL:false,scroll:false});else if(document.activeElement===predictiveSearchInput)fetchHomeSuggestions(query);}
});
