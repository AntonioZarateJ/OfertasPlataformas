const {readCoupons}=require('../coupons.cjs');
const {createPartnerFeeds}=require('../partner-feeds.cjs');
const {createPriceAlerts}=require('../price-alerts.cjs');
const configured=createPartnerFeeds(),alerts=createPriceAlerts({resolveQuote:async()=>null});
console.log(JSON.stringify({fuentesConfiguradas:configured.configured,cuponesVigentes:readCoupons().length,avisosHabilitados:alerts.ready,requiereConfiguracion:!alerts.ready},null,2));
