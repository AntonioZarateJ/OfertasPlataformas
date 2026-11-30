// Compact persistent representation; public API still returns complete daily points.
function encodeHistory(entry) {
    const {points=[],...meta}=entry;
    const since=points[0]?.date;
    const start=Date.parse(since);
    return JSON.stringify({...meta,v:2,s:since,p:points.map(point=>{
        const row=[Math.round((Date.parse(point.date)-start)/86400000),point.min];
        row.push(point.max===point.min?null:point.max,point.last===point.min?null:point.last,
            point.onSale===true?1:point.onSale===false?0:null,point.regular??null);
        return row;
    })});
}
function decodeHistory(value) {
    const stored=typeof value==='string'?JSON.parse(value):value;
    if(stored?.v!==2)return stored;
    const {v,s,p,...meta}=stored;
    const start=Date.parse(s);
    return {...meta,points:p.map(([offset,min,max,last,sale,regular])=>({
        date:new Date(start+offset*86400000).toISOString().slice(0,10),min,max:max??min,last:last??min,
        onSale:sale===1?true:sale===0?false:null,regular:regular??null
    }))};
}
module.exports={encodeHistory,decodeHistory};
