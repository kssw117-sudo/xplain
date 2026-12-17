/* Static error paths, not evidence of runtime failure. No arbitrary literals, source
 * snippets, exception messages, credentials, or request bodies are retained. */
import {parseSource,supportedSource} from './source-parser.js';
const children=n=>Object.entries(n).filter(([k])=>k!=='loc').flatMap(([,v])=>Array.isArray(v)?v.filter(x=>x?.type):v?.type?[v]:[]);
function walk(n,fn){if(!n)return;const stack=[n];while(stack.length){const a=stack.pop();fn(a);stack.push(...children(a).reverse());}}
const member=n=>n?.type==='MemberExpression'?(n.computed?n.property?.value:n.property?.name):null;
const responseStatus=n=>n?.type==='CallExpression'&&['status','writeHead'].includes(member(n.callee))&&['res','response'].includes(n.callee.object?.name)&&Number.isInteger(n.arguments[0]?.value)&&n.arguments[0].value>=400&&n.arguments[0].value<=599?n.arguments[0].value:null;
export function inspectErrorPaths(path,source){
 if(!supportedSource(path))return [];
 const ast=parseSource(source,{path});if(!ast)return [];
 const parent=new WeakMap(),out=[]; const server=/(?:^|\/)(?:api|routes|server|backend|functions)(?:\/|\.)/i.test(path);
 walk(ast,n=>children(n).forEach(x=>parent.set(x,n)));
 const add=(n,kind,details={})=>{const line=n.loc.start.line;out.push({id:'gh-error-path-'+path.replace(/[^\w-]/g,'-')+'-'+line+'-'+out.length,title:'GitHub / '+({http:'HTTP rejection or failure branch',catch:'Exception handler',throw:'Explicit exception'}[kind]),assessment:'context',severity:'info',check:'error-path-'+kind,locations:[{path,line}],evidence:path+':'+line+'. '+({http:'An explicit HTTP error-status response is present.',catch:'A catch clause handles exceptions from a try block.',throw:'A throw statement raises an exception if reached.'}[kind]),diagnostic:{kind,...details}});};
 function ancestors(n){const a=[];for(let p=parent.get(n);p;p=parent.get(p)){if(/Function/.test(p.type))break;a.push(p);}return a;}
 function operations(root){const a=new Set();walk(root,n=>{
  if(n.type==='AwaitExpression')a.add('await');
  if(n.type==='NewExpression'&&n.callee.name==='URL')a.add('url');
  if(n.type==='CallExpression'){
   if(n.callee.name==='fetch'||member(n.callee)==='fetch')a.add('fetch');
   if(n.callee.object?.name==='JSON'&&member(n.callee)==='parse'||member(n.callee)==='json')a.add('json');
   if(['localStorage','sessionStorage'].includes(n.callee.object?.name)&&['getItem','setItem','removeItem'].includes(member(n.callee)))a.add('storage');
  }
 });return [...a];}
 walk(ast,n=>{
  const status=server?responseStatus(n):null;
  if(status){const a=ancestors(n);const condition=a.find(x=>x.type==='IfStatement'||x.type==='ConditionalExpression');const inCatch=a.some(x=>x.type==='CatchClause');add(n,'http',{status,conditional:Boolean(condition),inCatch});}
  if(n.type==='TryStatement'&&n.handler){const h=n.handler;const codes=[];let rethrows=false,returns=false,notice=false;
   walk(h.body,x=>{const code=server?responseStatus(x):null;if(code&&!codes.includes(code))codes.push(code);if(x.type==='ThrowStatement')rethrows=true;if(x.type==='ReturnStatement')returns=true;if(x.type==='AssignmentExpression'&&['textContent','innerText'].includes(member(x.left)))notice=true;});
   add(h,'catch',{operations:operations(n.block),empty:h.body.body.length===0,codes,rethrows,returns,notice});
  }
  if(n.type==='ThrowStatement'){const a=ancestors(n);add(n,'throw',{conditional:a.some(x=>x.type==='IfStatement'||x.type==='ConditionalExpression'),inCatch:a.some(x=>x.type==='CatchClause')});}
 });
 return out;
}
