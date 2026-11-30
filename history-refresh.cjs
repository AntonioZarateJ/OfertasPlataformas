const {recordHistory}=require('./price-history.cjs');
const {publicFetch}=require('./public-fetch.cjs');
const {consoleCatalog}=require('./console-sources.cjs');
const {createGooglePlay}=require('./google-play.cjs');

function startHistoryRefresh({record=recordHistory,fetchImpl=publicFetch,catalog=consoleCatalog}={}) {
    const play=createGooglePlay(fetchImpl,{record:(scope,quotes)=>record(scope,quotes,Date.now(),{background:true})});
    let stopped=false,running=false;
    const attempts=new Map();
    async function refresh() {
        if(running||stopped)return;
        running=true;
        try {
            const key=offer=>[offer.platform,offer.region,offer.store,offer.id].join('|');
            const offers=(await record.tracked()).filter(offer=>offer.id && ['pc','xbox','ps','switch','android'].includes(offer.platform) &&
                (offer.platform!=='pc'||/^\d{1,10}$/.test(offer.id)) && (attempts.get(key(offer))||0)<Date.now()).slice(0,12);
            for(const offer of offers) {
                if(stopped)break;
                if(!['MX','US','ES','GB','BR','JP'].includes(offer.region))continue;
                attempts.set(key(offer),Date.now()+12*60*60*1000);
                if(attempts.size>3000)attempts.delete(attempts.keys().next().value);
                try {
                    let quote;
                    if(offer.platform==='pc'&&/^\d{1,10}$/.test(offer.id)) {
                        const response=await fetchImpl('https://store.steampowered.com/api/appdetails?'+new URLSearchParams({
                            appids:offer.id,cc:offer.region.toLowerCase(),filters:'price_overview'}),{signal:AbortSignal.timeout(5000)});
                        if(!response.ok)continue;
                        const data=(await response.json())[offer.id];
                        const price=data?.success&&data.data?.price_overview;
                        if(price?.currency===offer.currency)quote={...offer,price:price.final/100,regular:price.initial/100,kind:'official'};
                    } else if(offer.platform==='android') {
                        quote=(await play.compare(offer.region,offer.id)).offers[0];
                    } else if(['xbox','ps','switch'].includes(offer.platform)) {
                        const result=await catalog(offer.platform,offer.region,offer.title,{source:'official',onlyDeals:false});
                        quote=result.items.find(item=>String(item.id)===offer.id&&item.store===offer.store&&item.currency===offer.currency);
                    }
                    if(quote&&Number.isFinite(quote.price)&&quote.price>=0)await record(offer.platform+'|'+offer.region,[quote],Date.now(),{background:true});
                } catch { /* Retry on a later scheduled refresh, respecting provider limits. */ }
                await new Promise(resolve=>{const timer=setTimeout(resolve,1200);timer.unref?.();});
            }
        } catch { /* Persistence may still need server credentials. */ }
        finally {running=false;}
    }
    const initial=setTimeout(()=>void refresh(),60000);
    const timer=setInterval(()=>void refresh(),6*60*60*1000);
    initial.unref();timer.unref();
    return ()=>{stopped=true;clearTimeout(initial);clearInterval(timer);};
}

module.exports={startHistoryRefresh};
