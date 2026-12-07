const {readCoupons}=require('./coupons.cjs');
const {currencies}=require('./commerce-rules.cjs');
const {resolve}=require('./assets/js/merchant-data.js');
const reviewedAt='2026-12-07';
const published={id:'fanatical-full-price-15',code:'FANATICAL15',store:'Fanatical',platform:'pc',region:null,percent:15,title:'Juegos seleccionados a precio completo',eligibility:'conditional',conditions:'No aplica a productos rebajados, bundles, Star Deals ni Pick & Mix. Algunos juegos también están excluidos. Confirma la elegibilidad en el carrito; no se combina con otros códigos.',source:'https://www.fanatical.com/en/coupons-vouchers-codes',checkedAt:reviewedAt,expiresOn:'2027-03-24',verification:'merchant-published',productIds:[]};
function createCouponCatalog({env=process.env,fanatical,partners,now=Date.now}={}){
 return {async get(region='MX',platform='all'){
  const time=now(),today=new Date(time).toISOString().slice(0,10),manual=readCoupons(env,time).map((c,i)=>({...c,id:'configured-'+i,eligibility:'confirmed',title:'Productos indicados por la tienda'}));
  const general=time>=Date.parse(reviewedAt)&&time-Date.parse(reviewedAt)<=7*86400000&&today<=published.expiresOn?[{...published}]:[];
  let native=[];try{native=await fanatical?.coupons(region)||[];}catch{}
  const seen=new Set(),items=[...native,...manual.filter(c=>c.region===region),...general].filter(c=>(platform==='all'||c.platform===platform)&&!seen.has([c.code,c.store,c.productIds.join('|')].join(':'))&&seen.add([c.code,c.store,c.productIds.join('|')].join(':'))).map(c=>({...c,storeSlug:resolve(c.store)?.slug||null}));
  return {region,currency:currencies[region],items:items.slice(0,300),sources:[{id:'published',name:'Cupones publicados por tiendas',status:general.length?'reviewed':'pending-review',checkedAt:general.length?reviewedAt:null},...(fanatical?[fanatical.status()]:[]),...(partners?.configured?[{id:'partners',name:'Feeds de socios configurados',status:'configured',count:partners.configured}]:[])],checkedAt:time};
 }};
}
module.exports={createCouponCatalog};
