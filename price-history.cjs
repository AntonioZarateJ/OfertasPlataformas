const fs = require('node:fs/promises');
const path = require('node:path');
const {createFirestoreHistory,mergeHistory}=require('./history-firestore.cjs');
const {historyCutoff,trimHistory}=require('./history-window.cjs');

const dayMs = 86_400_000;
const onRender = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID);
const localPort = process.env.PORT;
const alternatePort = !onRender && /^\d{4,5}$/.test(localPort || '') && localPort !== '3000';
const defaultPath = path.join(__dirname, '.data', alternatePort ? `price-history-${localPort}.json` : 'price-history.json');
const mexicoDay = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Mexico_City', year:'numeric', month:'2-digit', day:'2-digit'});

function recentDrop(entry, now) {
    const drop = entry?.drop;
    return drop && drop.at <= now && now - drop.previousAt < dayMs ? drop : null;
}

function createHistory(file = process.env.PRICE_HISTORY_PATH || defaultPath, {
    durable = !onRender || Boolean(process.env.PRICE_HISTORY_PATH), remote = null
} = {}) {
    let data;
    let queue = Promise.resolve();
    let saved = true;
    let lastWriteAt = 0;
    const loaded=new Set(),remoteSaved=new Set();

    function run(operation) {
        const work = queue.then(async () => {
            if (!data) {
                try {
                    const stored = JSON.parse(await fs.readFile(file, 'utf8'));
                    data = new Map();
                    for(const [key,value] of Object.entries(stored)) {
                        try {
                            const [scope,store,id,currency]=JSON.parse(key);
                            const canonical=JSON.stringify([scope.split('|').slice(0,2).join('|'),store,id,currency]);
                            const entry=Array.isArray(value)?{points:value}:value;
                            if(entry?.offer)entry.offer={...entry.offer,id:String(id)};
                            data.set(canonical,mergeHistory(data.get(canonical),entry));
                        } catch { /* Skip malformed legacy series. */ }
                    }
                } catch {
                    data = new Map();
                }
            }
            return operation();
        });
        queue = work.catch(() => {});
        return work;
    }

    async function record(scope, quotes, now = Date.now(),{background=false}={}) {
        if (!quotes.length) return quotes;
        return run(async () => {
            const date = mexicoDay.format(now);
            const [platform, region] = scope.split('|');
            scope=[platform,region].join('|');
            let changed = false;
            const cutoff=historyCutoff(now);
            for(const [key,entry]of data) {
                if(entry.checkedAt && mexicoDay.format(entry.accessedAt||entry.checkedAt)<cutoff) {
                    data.delete(key);loaded.delete(key);remoteSaved.delete(key);changed=true;
                } else {
                    const trimmed=trimHistory(entry,now);
                    if(trimmed.points.length!==entry.points?.length){data.set(key,trimmed);changed=true;}
                }
            }
            const changedKeys=new Set();
            const validQuotes=quotes.filter(quote=>Number.isFinite(quote.price)&&quote.price>=0&&quote.id&&quote.store&&quote.currency);
            if(remote) {
                const keys=[...new Set(validQuotes.map(quote=>JSON.stringify([scope,quote.store,quote.id,quote.currency])))].filter(key=>!loaded.has(key));
                try {
                    const entries=await remote.readMany(keys);
                    for(const [id,entry]of entries) {
                        if(entry) {
                            data.set(id,mergeHistory(data.get(id),entry));
                            remoteSaved.add(id);
                        }
                        loaded.add(id);
                    }
                }
                catch { /* Preserve local observations and retry on the next request. */ }
            }
            const recorded = quotes.map(quote => {
                if (!Number.isFinite(quote.price) || quote.price < 0 || !quote.id || !quote.store || !quote.currency) return {quote};
                const id = JSON.stringify([scope, quote.store, quote.id, quote.currency]);
                const old = data.get(id);
                const entry = trimHistory(Array.isArray(old) ? {points:old} : Array.isArray(old?.points) ? old : {points:[]},now);
                if (entry.checkedAt > now) return {quote, entry};
                let point = entry.points.find(day => day.date === date);
                if (!point) {
                    point = {date, min:quote.price, max:quote.price, last:quote.price};
                    entry.points.push(point);
                    entry.points = entry.points.sort((a, b) => a.date.localeCompare(b.date)).slice(-90);
                    changed = true;
                    changedKeys.add(id);
                } else if (point.last !== quote.price) {
                    point.min = Math.min(point.min, quote.price);
                    point.max = Math.max(point.max, quote.price);
                    point.last = quote.price;
                    changed = true;
                    changedKeys.add(id);
                }
                const hasRegular=Number.isFinite(quote.regular)&&quote.regular>=quote.price;
                const onSale=point.onSale===true || hasRegular&&quote.regular>quote.price ? true : hasRegular?false:point.onSale??null;
                if(point.onSale!==onSale || point.regular!==(hasRegular?quote.regular:null)) {
                    Object.assign(point,{onSale,regular:hasRegular?quote.regular:null});
                    changed=true;changedKeys.add(id);
                }
                if (Number.isFinite(entry.price) && quote.price !== entry.price) {
                    entry.drop = quote.price < entry.price && now - entry.checkedAt < dayMs ?
                        {from:entry.price, previousAt:entry.checkedAt, at:now} : null;
                    changed = true;
                }
                const priorAccess=entry.accessedAt||entry.checkedAt;
                if(!background&&priorAccess&&mexicoDay.format(priorAccess)!==date){changed=true;changedKeys.add(id);}
                entry.accessedAt=background?entry.accessedAt||entry.checkedAt||now:now;
                Object.assign(entry, {price:quote.price, checkedAt:now});
                if (quote.kind === 'official') {
                    entry.offer = {platform, region, title:String(quote.title || '').slice(0,240), edition:String(quote.edition || '').slice(0,240),
                        id:String(quote.id),store:quote.store, currency:quote.currency, url:String(quote.url || '').slice(0,800)};
                }
                data.delete(id);
                data.set(id, entry);
                return {quote, entry};
            });
            while (data.size > 3000) {
                const key=data.keys().next().value;
                data.delete(key);loaded.delete(key);remoteSaved.delete(key);
            }
            if(remote) {
                const unsavedKeys=recorded.filter(({entry})=>entry)
                    .map(({quote})=>JSON.stringify([scope,quote.store,quote.id,quote.currency]))
                    .filter(key=>!remoteSaved.has(key));
                const keys=[...new Set([...changedKeys,...unsavedKeys])];
                if(keys.length)try {
                    const entries=new Map(keys.map(key=>[key,data.get(key)]));
                    const savedEntries=await remote.writeMany(entries);
                    for(const [key,entry]of savedEntries) {
                        data.set(key,entry);
                        remoteSaved.add(key);
                    }
                } catch {keys.forEach(key=>remoteSaved.delete(key));}
            }
            if (changed || !saved || now - lastWriteAt >= 60 * 60 * 1000) {
                try {
                    await fs.mkdir(path.dirname(file), {recursive:true});
                    await fs.writeFile(file + '.tmp', JSON.stringify(Object.fromEntries(data)));
                    await fs.rename(file + '.tmp', file);
                    saved = true;
                    lastWriteAt = now;
                } catch {
                    saved = false;
                }
            }
            return recorded.map(({quote, entry}) => {
                if (!entry?.points.length) return quote;
                const key=JSON.stringify([scope,quote.store,quote.id,quote.currency]);
                entry=data.get(key)||entry;
                const points = entry.points;
                return {...quote, history:{min:Math.min(...points.map(point => point.min)), max:Math.max(...points.map(point => point.max)),
                    days:points.length, since:points[0].date, points, drop:recentDrop(entry, now), persistent:remoteSaved.has(key)||durable && saved}};
            });
        });
    }

    record.recentDrops = (platform, region, now = Date.now()) => run(() => [...data.values()]
        .filter(entry => entry?.offer?.platform === platform && entry.offer.region === region &&
            recentDrop(entry, now) && entry.offer.title && entry.offer.url)
        .sort((a, b) => b.drop.at - a.drop.at)
        .slice(0, 12)
        .map(entry => ({...entry.offer, price:entry.price, previous:entry.drop.from, checkedAt:entry.checkedAt})));
    record.tracked=()=>run(async()=>{
        const entries=remote?await remote.tracked():[...data.values()].sort((a,b)=>(a.checkedAt||0)-(b.checkedAt||0)).slice(0,36);
        return entries.filter(entry=>entry.offer && Number.isFinite(entry.checkedAt) && mexicoDay.format(entry.accessedAt||entry.checkedAt)>=historyCutoff() && mexicoDay.format(entry.checkedAt)<mexicoDay.format(Date.now())).map(entry=>entry.offer);
    });

    return record;
}

const recordHistory = createHistory(undefined,{remote:createFirestoreHistory()});
module.exports = {createHistory, recordHistory};
