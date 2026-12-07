const brands=require('./assets/js/membership-brand.js');
const ids={pc:['gp-pc'],xbox:['gp-essential','gp-premium','gp-ultimate'],ps:['ps-essential','ps-extra','ps-deluxe'],switch:['nso','nso-expansion','nso-family','nso-expansion-family']};
module.exports=Object.fromEntries(Object.entries(ids).map(([p,plans])=>[p,plans.map(id=>({title:brands[id].brand+' '+brands[id].tier,image:brands[id].image}))]));
