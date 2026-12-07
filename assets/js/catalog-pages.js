const catalogPages={mode:'pages',page:1,size:100,total:0,busy:false,token:0,message:''};
function catalogPagesActive(){return catalogPages.mode==='pages'&&!['free','wishlist'].includes(activeChip);}
function catalogPageKey(item){return item.gameID?'pc:'+String(item.gameID||item.dealID):[item.store,item.id].join('|');}
function catalogPageReset(){catalogPages.page=1;catalogPages.token++;catalogPages.busy=false;catalogPages.message='';}
function catalogRawPrice(item){
 if(!item.gameID)return item.currency===explorerCurrency()?Number(item.price):NaN;
 const regional=regionalPrices.get(currentRegion+item.steamAppID);
 return String(item.storeID)==='1'&&regional?.currency===currentCurrency?regional.amount:Number(item.salePrice)*(exchangeRates[currentCurrency]||1);
}
function catalogRawMatch(item){return CatalogExplorerModel.matches(explorerItem(item),catalogRawPrice(item),catalogExplorerState);}
function catalogPageSlice(items){
 if(!catalogPagesActive())return items;
 const matches=items.filter(catalogRawMatch);catalogPages.total=matches.length;
 const pages=Math.max(1,Math.ceil(matches.length/catalogPages.size));catalogPages.page=Math.min(catalogPages.page,pages);
 return matches.slice((catalogPages.page-1)*catalogPages.size,catalogPages.page*catalogPages.size);
}
function catalogHasMore(){return activeEcosystem==='pc'&&!pcDirectMode?pcSourceHasMore||pendingPCDeals.length>0:!!consoleNext||!catalogPagesActive()&&filteredConsoleItems().length>consoleVisible;}
function catalogRerenderPages(){
 if(typeof catalogIndexActive==='function'&&catalogIndexActive()&&!catalogIndexState.rendering){void loadIndexedCatalog(1);return;}
 if(activeEcosystem==='pc'&&!pcDirectMode)renderSortedPCCatalog();else if(consoleResult)renderConsoleCatalog();
 scheduleCatalogExplorer();
}
function catalogPageCandidates(){return activeEcosystem==='pc'&&!pcDirectMode?[...pcSearchQuotes,...currentDeals]:filteredConsoleItems();}
function renderCatalogPages(){
 if(typeof catalogIndexActive==='function'&&catalogIndexActive()){renderIndexedPager();return;}
 const nav=document.getElementById('catalogPages');if(!nav)return;
 const active=catalogPagesActive();nav.hidden=!active;document.getElementById('catalogBrowseField').hidden=['free','wishlist'].includes(activeChip);
 document.getElementById('loadedCountLabel').textContent=active?'Consultados:':'Juegos listados:';
 if(!active){if(!['free','wishlist'].includes(activeChip)&&gamesGrid.children.length){const more=catalogHasMore();loadMoreContainer.classList.toggle('hidden-el',!more);if(activeEcosystem==='pc'&&!pcDirectMode)paginationInfo.textContent=`Mostrando ${currentDeals.length} juegos${more?' · puedes cargar otros 60':''}`;updateCatalogEndStatus(more,gamesGrid.children.length);}return;}
 loadMoreContainer.classList.add('hidden-el');document.getElementById('catalogEndStatus').classList.add('hidden-el');document.getElementById('catalogBatchBar').hidden=true;
 const uncertain=!(activeEcosystem==='pc'&&!pcDirectMode)&&Boolean(consoleResult?.partial||consoleResult?.sources?.some(s=>s.status==='unavailable'));
 const count=catalogPageCandidates().filter(catalogRawMatch).length,more=catalogHasMore(),pages=Math.max(1,Math.ceil(count/catalogPages.size));
 catalogPages.total=count;catalogPages.page=Math.min(catalogPages.page,pages);
 const from=count?(catalogPages.page-1)*catalogPages.size+1:0,to=Math.min(catalogPages.page*catalogPages.size,count);
 document.getElementById('catalogPageStatus').textContent=catalogPages.busy?'Consultando la siguiente página…':catalogPages.message||`${from}–${to} de ${count} coincidencias consultadas${more?' · quedan páginas por consultar':''}`;
 const numbers=document.getElementById('catalogPageNumbers');numbers.replaceChildren();
 const selected=new Set([1,pages,...Array.from({length:5},(_,i)=>catalogPages.page+i-2).filter(n=>n>0&&n<=pages)]);let previous=0;
 for(const n of [...selected].sort((a,b)=>a-b)){if(previous&&n>previous+1){const dots=document.createElement('span');dots.textContent='…';numbers.append(dots);}const b=document.createElement('button');b.type='button';b.textContent=n;b.setAttribute('aria-label','Página '+n);if(n===catalogPages.page)b.setAttribute('aria-current','page');b.disabled=catalogPages.busy;b.addEventListener('click',()=>void goCatalogPage(n));numbers.append(b);previous=n;}
 for(const [id,disabled]of [['catalogPageFirst',catalogPages.page===1],['catalogPagePrevious',catalogPages.page===1],['catalogPageNext',!more&&catalogPages.page===pages],['catalogPageLast',more||uncertain||catalogPages.page===pages]])document.getElementById(id).disabled=disabled||catalogPages.busy;
 document.getElementById('catalogPageLast').title=more?'El final se habilita cuando la tienda termina de entregar sus páginas':'Ir a la última página';
 document.getElementById('catalogPageNote').textContent=uncertain?'Consulta incompleta: una fuente no pudo entregar todos sus resultados. Usa Reintentar para volver a comprobarla.':more?'100 juegos por página. Los números corresponden a páginas consultadas; las siguientes se cargan al avanzar.':'100 juegos por página. Se llegó al final de las fuentes disponibles para esta búsqueda.';
 nav.setAttribute('aria-busy',String(catalogPages.busy));
}
async function goCatalogPage(target,{scroll=true}={}){
 if(typeof catalogIndexActive==='function'&&catalogIndexActive()){await loadIndexedCatalog(target,{scroll});return;}
 if(!catalogPagesActive()||catalogPages.busy||!Number.isInteger(target)||target<1)return;
 const token=++catalogPages.token,generation=catalogGeneration;catalogPages.busy=true;catalogPages.message='';renderCatalogPages();
 const deadline=Date.now()+30000;
 try{
  let rounds=0;
  while(catalogPageCandidates().filter(catalogRawMatch).length<target*catalogPages.size&&catalogHasMore()&&rounds++<4&&Date.now()<deadline){
   const before=catalogPageCandidates().length;await executeCatalogFetch(false,{deadline});
   if(token!==catalogPages.token||generation!==catalogGeneration||!catalogPagesActive())return;
   if(catalogPageCandidates().length===before)break;
  }
  const count=catalogPageCandidates().filter(catalogRawMatch).length;
  catalogPages.page=Math.min(target,Math.max(1,Math.ceil(count/catalogPages.size)));
  if(count<target*catalogPages.size&&catalogHasMore())catalogPages.message='La consulta quedó parcial. Puedes continuar con Siguiente; se conservan los juegos recibidos.';
  catalogRerenderPages();
  if(scroll)document.getElementById('catalogExplorer').scrollIntoView({block:'start',behavior:'auto'});
 }catch{if(token===catalogPages.token)catalogPages.message='No se pudo completar la página. Reintenta con Siguiente.';}
 finally{if(token===catalogPages.token){catalogPages.busy=false;renderCatalogPages();}}
}
(()=>{
 document.getElementById('catalogBrowseMode').addEventListener('change',async e=>{catalogPageReset();catalogPages.mode=e.target.value;if(typeof catalogIndexState!=='undefined')catalogIndexState.explicit=true;clearCatalogBatch();if(typeof catalogIndexActive==='function'&&catalogIndexActive()){await loadIndexedCatalog(1);return;}if(typeof leaveIndexedCatalog==='function')leaveIndexedCatalog();catalogRerenderPages();if(catalogPagesActive())await goCatalogPage(1,{scroll:false});});
 for(const [id,target]of [['catalogPageFirst',()=>1],['catalogPagePrevious',()=>catalogPages.page-1],['catalogPageNext',()=>catalogPages.page+1],['catalogPageLast',()=>Math.max(1,Math.ceil(catalogPages.total/catalogPages.size))]])document.getElementById(id).addEventListener('click',()=>void goCatalogPage(target()));
})();
