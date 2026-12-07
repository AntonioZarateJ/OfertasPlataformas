(()=>{
 const external=link=>{if(!link?.matches?.('a[href]'))return;try{const url=new URL(link.getAttribute('href'),location.href);if(['http:','https:'].includes(url.protocol)&&url.origin!==location.origin){link.target='_blank';link.rel=[...new Set((link.rel+' noopener noreferrer').trim().split(/\s+/))].join(' ');}}catch{}};
 document.querySelectorAll('a[href]').forEach(external);
 const linksObserver=new MutationObserver(records=>{for(const record of records){if(record.type==='attributes')external(record.target);else for(const node of record.addedNodes)if(node.nodeType===1){external(node);node.querySelectorAll?.('a[href]').forEach(external);}}});linksObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href']});
 document.addEventListener('click',event=>external(event.target.closest?.('a[href]')),true);
})();
