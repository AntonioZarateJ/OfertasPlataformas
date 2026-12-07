const {readCoupons}=require('./coupons.cjs');
const {currencies}=require('./commerce-rules.cjs');
const {resolve}=require('./assets/js/merchant-data.js');
const {publicCoupons}=require('./coupon-publications.cjs');
function createCouponCatalog({env=process.env,fanatical,partners,now=Date.now}={}){
 return {async get(region='MX',platform='all'){
  const time=now(),manual=readCoupons(env,time).map((c,i)=>({...c,id:'configured-'+i,eligibility:'confirmed',title:'Productos indicados por la tienda'}));
  const general=publicCoupons(time,region,platform);
  let native=[];try{native=await fanatical?.coupons(region)||[];}catch{}
  const seen=new Set(),items=[...native,...manual.filter(c=>c.region===region),...general].filter(c=>(platform==='all'||c.platform===platform||c.platforms?.includes(platform))&&!seen.has([c.code,c.store,c.productIds.join('|')].join(':'))&&seen.add([c.code,c.store,c.productIds.join('|')].join(':'))).map(c=>({...c,storeSlug:resolve(c.store)?.slug||null}));
  return {region,currency:currencies[region],items:items.slice(0,300),sources:[{id:'published',name:'Publicados por tiendas',status:general.some(c=>c.verification==='merchant-published')?'reviewed':'pending-review',count:general.filter(c=>c.verification==='merchant-published').length,checkedAt:general[0]?.checkedAt||null},{id:'community',name:'Sitios de cupones y comunidad',status:general.some(c=>c.verification==='community-reported')?'reviewed':'pending-review',count:general.filter(c=>c.verification==='community-reported').length,checkedAt:general[0]?.checkedAt||null},...(fanatical?[fanatical.status()]:[]),...(partners?.configured?[{id:'partners',name:'Feeds de socios configurados',status:'configured',count:partners.configured}]:[])],checkedAt:time};
 }};
}
module.exports={createCouponCatalog};
