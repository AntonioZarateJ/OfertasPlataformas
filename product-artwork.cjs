// Resolve artwork from the selected product only, including normalized store references.
function resolveMedia(value,state={},depth=0) {
    if(depth>4||!value)return value;
    if(Array.isArray(value))return value.slice(0,30).map(item=>resolveMedia(item,state,depth+1));
    if(typeof value!=='object')return value;
    if(value.__ref)return resolveMedia(state[value.__ref],state,depth+1);
    return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,resolveMedia(item,state,depth+1)]));
}
function nintendoArtwork(product,state={}) {
    const values=Object.entries(product||{}).filter(([key])=>/^productImage(?:Square)?(?:\(|$)|^image(?:s)?$/.test(key));
    const images=values.flatMap(([,value])=>{
        const asset=resolveMedia(value,state);
        return Array.isArray(asset)?asset:[asset];
    }).flatMap(asset=>{
        if(typeof asset==='string')return [asset];
        if(asset?.url)return [asset.url];
        const id=asset?.publicId;
        if(typeof id!=='string'||id.length>500||id.includes('..')||!/^[a-zA-Z0-9_./-]+$/.test(id))return [];
        return ['https://assets.nintendo.com/image/upload/q_auto/f_auto/'+id];
    });
    return [...new Set(images.filter(value=>{
        try {const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&['assets.nintendo.com','atum-img-lp1.cdn.nintendo.net'].includes(url.hostname);}catch{return false;}
    }))];
}
module.exports={resolveMedia,nintendoArtwork};
