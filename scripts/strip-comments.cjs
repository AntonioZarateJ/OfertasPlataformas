const fs=require('node:fs'),path=require('node:path'),{parse}=require('acorn');
const root=path.resolve(__dirname,'..');
function stripJavaScript(source){
 const comments=[];const options={ecmaVersion:'latest',sourceType:'script',allowHashBang:true};
 const before=parse(source,{...options,onComment:comments});
 let result=source;
 for(const comment of comments.reverse()){
  let start=comment.start;while(start>0&&/[\t ]/.test(source[start-1]))start--;
  let gap=comment.type==='Block'?(source.slice(comment.start,comment.end).match(/\r\n|\n|\r/g)||[]).join('')||' ':'';
  if(gap===' '&&/^[\t ]*(?:\r?\n|$)/.test(source.slice(comment.end)))gap='';
  result=result.slice(0,start)+gap+result.slice(comment.end);
 }
 const semantic=node=>JSON.stringify(node,(key,value)=>['start','end','loc','range'].includes(key)?undefined:value);
 if(semantic(before)!==semantic(parse(result,options)))throw Error('La limpieza alteró la estructura del programa');
 return result;
}
function cleanProject(){
 let changed=0;
 const notices=new Set();
 function visit(folder){for(const entry of fs.readdirSync(folder,{withFileTypes:true})){
  if(['node_modules','.git','.data','test-results','playwright-report','docs-local'].includes(entry.name))continue;
  const file=path.join(folder,entry.name);if(entry.isDirectory()){visit(file);continue;}
  const extension=path.extname(file);if(!['.js','.cjs','.css','.html','.svg'].includes(extension))continue;
  const source=fs.readFileSync(file,'utf8');let output=source;
  if(['.html','.svg'].includes(extension))output=output.replace(/<!--[^]*?-->/g,'');
  if(['.js','.cjs'].includes(extension))output=stripJavaScript(output);
  if(extension==='.css')output=output.replace(/\/\*[^]*?\*\//g,text=>{if(/@license|license|copyright/i.test(text))notices.add(text.slice(2,-2).replace(/^!/,'').trim());return '';});
  if(['.css','.html','.svg'].includes(extension))output=output.replace(/^[ \t]+$/gm,'');
  if(output!==source){fs.writeFileSync(file,output);changed++;}
 }}visit(root);
 if(notices.size){const file=path.join(root,'THIRD_PARTY_NOTICES.txt'),prior=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';fs.writeFileSync(file,[...new Set([prior.trim(),...notices].filter(Boolean))].join('\n\n')+'\n');}
 return changed;
}
if(require.main===module)console.log('Archivos limpiados: '+cleanProject());
module.exports={stripJavaScript,cleanProject};
