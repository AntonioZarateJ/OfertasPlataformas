(function(root){
 const xbox='https://cms-assets.xboxservices.com/assets/';
 const brands={
  'gp-pc':{brand:'PC GAME PASS',tier:'PC',theme:'pc',icon:'fa-brands fa-xbox',image:xbox+'75/65/7565d93e-cc92-4e15-affd-030362ba4d65.jpg?n=RE2TFwa.jpg'},
  'gp-essential':{brand:'XBOX GAME PASS',tier:'ESSENTIAL',theme:'essential',icon:'fa-brands fa-xbox',image:xbox+'7b/6a/7b6a63a0-af72-4a57-bbd8-8be9b3d8319e.jpg?n=Essential-Poster-720x1080.jpg'},
  'gp-premium':{brand:'XBOX GAME PASS',tier:'PREMIUM',theme:'premium',icon:'fa-brands fa-xbox',image:xbox+'c3/86/c38692d1-5337-4861-98d0-6bd955b832d1.jpg?n=Premium-Poster-720x1080.jpg'},
  'gp-ultimate':{brand:'XBOX GAME PASS',tier:'ULTIMATE',theme:'ultimate',icon:'fa-brands fa-xbox',image:xbox+'9b/45/9b4542b3-5163-4d00-8e41-6d3a5bcf3073.jpg?n=Ultimate-Poster-720x1080.jpg'},
  'ps-essential':{brand:'PlayStation Plus',tier:'ESSENTIAL',theme:'ps-essential',icon:'fa-brands fa-playstation',badge:'https://image.api.playstation.com/vulcan/ap/rnd/202204/0810/803Pm8uJoZ2Cl9fJPvTaXHqG.png'},
  'ps-extra':{brand:'PlayStation Plus',tier:'EXTRA',theme:'ps-extra',icon:'fa-brands fa-playstation',badge:'https://gmedia.playstation.com/is/image/SIEPDC/ps-plus-extra-plan-badge-01-03nov22$es'},
  'ps-deluxe':{brand:'PlayStation Plus',tier:'DELUXE',theme:'ps-deluxe',icon:'fa-brands fa-playstation'},
  'nso':{brand:'Nintendo Switch Online',tier:'INDIVIDUAL',theme:'nso',icon:'fa-solid fa-gamepad'},
  'nso-expansion':{brand:'Nintendo Switch Online',tier:'+ EXPANSIÓN',theme:'nso-expansion',icon:'fa-solid fa-gamepad'},
  'nso-family':{brand:'Nintendo Switch Online',tier:'FAMILIAR · HASTA 8',theme:'nso-family',icon:'fa-solid fa-people-group'},
  'nso-expansion-family':{brand:'Nintendo Switch Online',tier:'FAMILIAR + EXPANSIÓN',theme:'nso-expansion-family',icon:'fa-solid fa-people-group'}
 };
 for(const [id,brand] of Object.entries(brands))if(id.startsWith('ps-')||id.startsWith('nso'))brand.image='/assets/brand/passes/'+id+'.svg';
 if(typeof module==='object'&&module.exports)module.exports=brands;else root.membershipBrands=brands;
})(globalThis);
