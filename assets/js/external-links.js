(()=>{
 const external=link=>{if(!link?.matches?.('a[href]'))return;try{const url=new URL(link.getAttribute('href'),location.href);if(['http:','https:'].includes(url.protocol)&&url.origin!==location.origin){link.target='_blank';link.rel=[...new Set((link.rel+' noopener noreferrer').trim().split(/\s+/))].join(' ');}}catch{}};
 document.querySelectorAll('a[href]').forEach(external);
 const linksObserver=new MutationObserver(records=>{for(const record of records){if(record.type==='attributes')external(record.target);else for(const node of record.addedNodes)if(node.nodeType===1){external(node);node.querySelectorAll?.('a[href]').forEach(external);}}});linksObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href']});
 document.addEventListener('click',event=>external(event.target.closest?.('a[href]')),true);
 document.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');if(!link||event.button||event.ctrlKey||event.metaKey||event.shiftKey||link.target==='_blank')return;
  const url=new URL(link.href,location.href);if(url.origin!==location.origin||url.pathname===location.pathname&&url.search===location.search)return;
  let saved;if(document.getElementById('consoleComparison')?.open&&typeof comparisonSelection!=='undefined'&&comparisonSelection)saved={kind:'console',item:comparisonSelection,data:comparisonData,modalScroll:document.getElementById('consoleComparison').scrollTop};
  else if(!document.getElementById('analyticsModal')?.classList.contains('hidden-el')&&typeof activeModalDealContext!=='undefined'&&activeModalDealContext)saved={kind:'pc',item:activeModalDealContext};
  if(saved){Object.assign(saved,{platform:saved.kind==='console'?document.getElementById('consoleComparison').dataset.platform:'pc',view:document.documentElement.dataset.view,region:currentRegion,query:currentSearchQuery,scroll:scrollY});try{if(JSON.stringify(saved).length<250000)history.replaceState({...history.state,radarReturn:saved},'',location.href);}catch{}}
 },true);
})();
async function restoreCatalogReturn(){
 const saved=history.state?.radarReturn;if(!saved||!['pc','xbox','ps','switch'].includes(saved.platform)||!purchaseRegions[saved.region])return;
 if(document.getElementById('consoleComparison')?.open||!document.getElementById('analyticsModal')?.classList.contains('hidden-el')){const {radarReturn,...rest}=history.state;history.replaceState(rest,'',location.href);return;}
 currentRegion=saved.region;document.getElementById('regionSelect').value=saved.region;if(saved.view==='home')showRadarHome(false);else selectEcosystem(saved.platform,saved.query||'');
 if(saved.kind==='console')await openConsoleComparison(saved.item,saved.platform,saved.region,saved.data);else await openAnalyticalModal(saved.item);
 const {radarReturn,...rest}=history.state;history.replaceState(rest,'',location.href);
 requestAnimationFrame(()=>{scrollTo(0,saved.scroll||0);if(saved.kind==='console')document.getElementById('consoleComparison').scrollTop=saved.modalScroll||0;});
}
window.addEventListener('pageshow',event=>{if(event.persisted)void restoreCatalogReturn();});
