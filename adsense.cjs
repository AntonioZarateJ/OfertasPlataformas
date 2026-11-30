const {randomBytes}=require('node:crypto');
const adScript='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3694361139232800';
function prepareHTML(html,host=''){
 // Keep local development from generating ad impressions or requests.
 const local=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
 if(local)html=html.replace(/<script\b[^>]*src="https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^\"]*"[^>]*>\s*<\/script>/g,'');
 const nonce=randomBytes(18).toString('base64');
 return {nonce,ads:html.includes(adScript),html:html.replace(/<script\b/g,`<script nonce="${nonce}"`)};
}
module.exports={prepareHTML,adScript};
