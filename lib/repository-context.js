/* Evidence from two pinned source files, never from executing either file. */
import {parseSource} from './source-parser.js';
import {posix} from 'node:path';

function parseModule(source,path) {return parseSource(source,{path,moduleOnly:true});}
const identifier=n=>n?.type==='Identifier'&&/^[\w$]{1,80}$/.test(n.name)?n.name:null;
const loc=(path,n)=>({path,line:n.loc.start.line});
const fileRef=p=>typeof p==='string'&&p.length<=150&&/^[A-Za-z0-9_./@-]+$/.test(p)&&!p.split('/').some(s=>s==='..'||s==='.'||!s);
function exportsOf(ast) {
  const names=new Set(); let complete=true, explicit=false;
  for(const n of ast.body){
    if(n.type==='ExportDefaultDeclaration'){explicit=true;names.add('default');}
    if(n.type==='ExportAllDeclaration'){explicit=true;const name=identifier(n.exported);if(name)names.add(name);else complete=false;}
    if(n.type!=='ExportNamedDeclaration')continue;
    explicit=true;
    for(const s of n.specifiers||[]){const name=identifier(s.exported);if(name)names.add(name);else complete=false;}
    if(n.declaration){
      const d=n.declaration;
      if(d.type==='VariableDeclaration'){for(const v of d.declarations){const name=identifier(v.id);if(name)names.add(name);else complete=false;}}
      else {const name=identifier(d.id);if(name)names.add(name);else complete=false;}
    }
  }
  return {names,complete,explicit};
}
function fact(id,title,evidence,assessment,action,locations,extra={}){
  return {id:'gh-context-'+id,title:'GitHub / '+title,evidence,assessment,severity:assessment==='risk'?'warning':assessment==='issue'?'error':'info',action,locations,...extra};
}
// Check explicit ESM imports only, with both modules parsed. Star exports, missing
// source, CommonJS interop and transforms are not assumed to be defects.
export function inspectModuleContracts(reviewed){
  const modules=new Map(reviewed.filter(f=>/\.(?:m?js|jsx)$/.test(f.path)).map(f=>[f.path,parseModule(f.source,f.path)]).filter(([,ast])=>ast));
  const results=[];let checked=0,matched=0,unknown=0;
  for(const [path,ast] of modules){
    for(const n of ast.body){
      if(n.type!=='ImportDeclaration'||typeof n.source.value!=='string'||!/^\.{1,2}\/[\w./-]+\.(?:m?js|jsx)$/.test(n.source.value))continue;
      const target=posix.normalize(posix.join(posix.dirname(path),n.source.value));
      if(!fileRef(target))continue;
      const targetAST=modules.get(target);
      if(!targetAST){unknown++;continue;}
      const ex=exportsOf(targetAST);
      if(!ex.explicit||!ex.complete){unknown++;continue;}
      const imports=n.specifiers.flatMap(s=>s.type==='ImportDefaultSpecifier'?['default']:s.type==='ImportSpecifier'&&identifier(s.imported)?[identifier(s.imported)]:[]);
      if(!imports.length)continue;
      checked++;
      const missing=imports.filter(x=>!ex.names.has(x));
      if(!missing.length){matched++;continue;}
      results.push(fact('module-'+results.length,'Static module contract mismatch',
        `${path}:${n.loc.start.line} requests ${missing.length} named/default export(s) not declared by the sampled ESM target ${target}. Both modules were parsed; no wildcard export was present. A custom transform/resolver may change linking behavior.`,
        'risk','Review the linked import and target exports. If native ESM resolution is intended, align the import with an actual export and run the build or module-link test.',[loc(path,n),{path:target,line:1}],
        {check:'module-contract',impact:'If loaded using native ESM without a transform that supplies the export, module linking can fail before application code runs.',verification:'Confirm the actual resolver and run a module-link or build test in your own project.'}));
      if(results.length>=8)break;
    }
    if(results.length>=8)break;
  }
  return {results,checked,matched,unknown,limited:results.length>=8};
}

// Only explicitly configured no-build static deployments are checked. The parser
// recognizes quoted literal script and stylesheet references, ignores comments
// and raw inline content, and skips paths with templates, encodings or schemes.
function tags(source){
  const text=source.replace(/<!--[\s\S]*?-->|<(style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,m=>m.replace(/[^\n]/g,' '));
  const out=[];
  const re=/<(script|link)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let m;while((m=re.exec(text))){
    const kind=m[1].toLowerCase(),attrs={};
    for(const a of m[2].matchAll(/(?:^|\s)([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)){const k=a[1].toLowerCase();if(Object.hasOwn(attrs,k))attrs[k]=null;else attrs[k]=a[2]??a[3];}
    if(kind==='script'){
      if(!attrs.type||['module','text/javascript','application/javascript'].includes(attrs.type.toLowerCase()))out.push({ref:attrs.src,line:text.slice(0,m.index).split('\n').length});
      const end=/<\/script\s*>/ig;end.lastIndex=re.lastIndex;const match=end.exec(text);if(match)re.lastIndex=end.lastIndex;else break;
    }else if(attrs.rel?.toLowerCase()==='stylesheet')out.push({ref:attrs.href,line:text.slice(0,m.index).split('\n').length});
  }
  return out;
}
export function inspectStaticAssets(reviewed,paths,{treeComplete=false}={}){
  if(!treeComplete)return [];
  const config=reviewed.find(f=>f.path==='vercel.json');
  let v;try{v=JSON.parse(config?.source||'');}catch{return [];}
  const root=v?.outputDirectory;
  if(v?.buildCommand!==null||!fileRef(root)||v.routes||v.rewrites||v.redirects||v.cleanUrls||v.framework||v.installCommand)return [];
  const entry=reviewed.find(f=>f.path===root+'/index.html');
  if(!entry||/<base\b|<template\b/i.test(entry.source))return [];
  const known=new Set(paths),seen=new Set(),results=[];let matched=0,checked=0,missing=0;
  for(const {ref,line} of tags(entry.source)){
    if(typeof ref!=='string'||!/^\/?(?:\.\/)?[\w./-]+\.(?:[cm]?js|css)(?:[?#][^\s]*)?$/i.test(ref)||ref.startsWith('//')||ref.includes('..'))continue;
    const relative=ref.split(/[?#]/)[0].replace(/^\/?(?:\.\/)?/,'');
    const target=posix.join(root,relative);if(!fileRef(target)||!target.startsWith(root+'/')||seen.has(target))continue;
    seen.add(target);checked++;
    if(known.has(target)){matched++;continue;}
    missing++;if(results.length>=5)continue;
    results.push(fact('asset-'+results.length,'Static entry asset not found',
      `${entry.path}:${line} contains a literal script/stylesheet reference to ${target}. The path is absent in the complete returned tree; deployment configuration declares a static output directory and a null build command.`,
      'risk','Verify the deployed asset URL and configuration before changing anything. If the file is not generated or served elsewhere, add the missing asset or correct the reference.',[{path:entry.path,line},{path:'vercel.json',line:1}],
      {check:'static-asset',impact:'If the deployment serves only the declared static output without generating or routing the asset, the browser may fail to load the script or stylesheet.',verification:'Open the corresponding deployed asset URL and inspect the HTTP response or browser network panel.'}));
  }
  if(checked)results.push(fact('asset-scope','Static entry references',`${entry.path}: ${matched} of ${checked} inspected literal script/stylesheet paths were present in the pinned tree. ${missing} absent; at most five absent paths detailed. This does not verify HTTP availability or script execution.`,'context','Verify actual deployment behavior separately.',[{path:entry.path,line:1}],{check:'static-asset-scope'}));
  return results;
}
