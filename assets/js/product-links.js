(function(root){
 const stores={'Steam':'steam','Epic Games Store':'epic','Epic Games':'epic','Xbox Store':'xbox','PlayStation Store':'playstation','Nintendo eShop':'nintendo','Eneba':'eneba'};
 const slug=title=>String(title||'juego').normalize('NFD').replace(/[\u0300-\u036f™®]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,140)||'juego';
 function productPagePath(q,platform='pc',region='MX'){
  if(!['pc','xbox','ps','switch'].includes(platform)||!['MX','US','ES','GB','BR','JP'].includes(region))return '';
  const store=platform==='pc'&&q.gameID?'cheapshark-'+String(q.storeID||'1'):stores[q.store]||('partner-'+slug(q.store));
  const id=platform==='pc'&&q.gameID?q.gameID:q.id;
  if(!id||String(id).length>240)return '';
  return '/juego/'+[platform,region.toLowerCase(),store,encodeURIComponent(String(id)),slug(q.title)].join('/');
 }
 const api={productPagePath,slug,stores};if(typeof module==='object'&&module.exports)module.exports=api;else Object.assign(root,api);
})(typeof globalThis!=='undefined'?globalThis:this);
