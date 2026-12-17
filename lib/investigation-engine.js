/* XPlain v0.20. Bounded static evidence verification; no repository code execution.
 * The result is deliberately conservative: observed source facts are not runtime exploits.
 * No literal values or arbitrary source fragments leave the collector. */
import {parseSource} from './source-parser.js';
import {posix} from 'node:path';
const child=n=>Object.entries(n).filter(([k])=>k!=='loc').flatMap(([,v])=>Array.isArray(v)?v.filter(x=>x?.type):v?.type?[v]:[]);
function walk(n,fn){const q=[n];while(q.length){const a=q.pop();fn(a);q.push(...child(a).reverse());}}
const name=n=>n?.type==='Identifier'?n.name:'';
const property=n=>n?.type==='MemberExpression'?(n.computed?n.property?.type==='Literal'?n.property.value:null:name(n.property)):null;
const isMember=(n,p)=>property(n)===p;
const line=n=>n.loc.start.line;
const parsed=(s,path)=>parseSource(s,{path});
const at=(path,line)=>({path,line});
const record=(id,title,evidence,assessment,action,locations=[],extra={})=>({id:'gh-engine-'+id,title:'GitHub / '+title,evidence,assessment,severity:assessment==='issue'?'error':assessment==='risk'?'warning':assessment==='inconclusive'?'unknown':'info',action,locations,...extra});
const sensitive=/\b(?:sk-ant-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
const testPath=p=>/(?:^|\/)(?:test|tests|__tests__|fixtures)\/|\.(?:test|spec)\./i.test(p);
export function inspectVerified(path,source,{paths=[],treeComplete=false}={}){
 const ast=parsed(source,path);if(!ast)return {facts:[],signatures:[],parsed:false};
 const parents=new WeakMap(),bindings=new Map(),written=new Set(),facts=[],signatures=[];
 const add=(n,b)=>{if(!n)return;const a=bindings.get(n)||[];a.push(b);bindings.set(n,a);};
 function bound(n){if(!n)return;if(n.type==='Identifier')add(n.name,null);else if(n.type==='RestElement')bound(n.argument);else if(n.type==='AssignmentPattern')bound(n.left);else if(n.type==='ArrayPattern')n.elements.forEach(bound);else if(n.type==='ObjectPattern')n.properties.forEach(p=>bound(p.type==='RestElement'?p.argument:p.value));}
 walk(ast,n=>{for(const x of child(n))parents.set(x,n);if(n.type==='VariableDeclarator'){if(n.id.type==='Identifier')add(n.id.name,parents.get(n)?.kind==='const'?n:null);else bound(n.id);}if(n.type==='FunctionDeclaration')add(name(n.id),n);if(['ClassDeclaration','ClassExpression','FunctionExpression'].includes(n.type))bound(n.id);if(/Function/.test(n.type))for(const p of n.params||[])bound(p);if(/^Import.*Specifier$/.test(n.type))bound(n.local);if(n.type==='CatchClause')bound(n.param);if(n.type==='AssignmentExpression'&&n.left.type==='Identifier')written.add(n.left.name);if(n.type==='UpdateExpression'&&n.argument.type==='Identifier')written.add(n.argument.name);});
 const isGlobal=s=>!bindings.has(s)&&!written.has(s);
 const scope=n=>{for(let p=parents.get(n);p;p=parents.get(p))if(p.type==='Program'||p.type==='BlockStatement'||/Function/.test(p.type))return p;return ast;};
 const inside=(n,owner)=>{for(let p=n;p;p=parents.get(p))if(p===owner)return true;return false;};
 function trace(n,depth=0,seen=new Set(),env=new Map()){
  if(!n||depth>8)return null;
  if(n.type==='Identifier'){if(env.has(n.name)){const e=env.get(n.name);return trace(e.arg,depth+1,seen,e.env);}const a=bindings.get(n.name),d=a?.length===1?a[0]:null;if(!d||written.has(n.name)||!d.init||d.start>=n.start||seen.has(d)||!inside(n,scope(d)))return null;const t=trace(d.init,depth+1,new Set([...seen,d]),env);return t?{...t,lines:[...t.lines,line(d)]}:null;}
  if(n.type==='MemberExpression'&&['hash','search','href'].includes(property(n))){const o=n.object;if(name(o)==='location'&&isGlobal('location')||isMember(o,'location')&&['window','document','globalThis'].includes(name(o.object))&&isGlobal(name(o.object)))return {origin:'browser URL '+property(n),lines:[line(n)]};}
  if(n.type==='MemberExpression'&&isMember(n,'value')){const o=n.object;if(o?.type==='CallExpression'&&['getElementById','querySelector'].includes(property(o.callee))&&name(o.callee.object)==='document'&&isGlobal('document'))return {origin:'DOM input value',lines:[line(n)]};}
  if(n.type==='TemplateLiteral'){for(const x of n.expressions){const t=trace(x,depth+1,seen,env);if(t)return t;}}
  if(n.type==='BinaryExpression'&&n.operator==='+')return trace(n.left,depth+1,seen,env)||trace(n.right,depth+1,seen,env);
  // Follow only uniquely bound, synchronous simple return wrappers. Do not treat arbitrary calls as transparent.
  if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&!env.has(n.callee.name)&&!written.has(n.callee.name)){const defs=bindings.get(n.callee.name),d=defs?.length===1?defs[0]:null;if(d&&!seen.has(d)&&inside(n,scope(d))&&(d.type==='FunctionDeclaration'||d.start<n.start)){const fn=d.type==='FunctionDeclaration'?d:d.init;if(fn&&['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(fn.type)&&!fn.async&&!fn.generator&&fn.params.every(p=>p.type==='Identifier')&&fn.params.length===n.arguments.length){const body=fn.body.type==='BlockStatement'&&fn.body.body.length===1&&fn.body.body[0].type==='ReturnStatement'?fn.body.body[0].argument:fn.body.type!=='BlockStatement'?fn.body:null;if(body){const args=new Map(fn.params.map((p,i)=>[p.name,{arg:n.arguments[i],env}]));const t=trace(body,depth+1,new Set([...seen,d]),args);if(t)return {...t,lines:[...t.lines,line(d)]};}}}}
  return null; // No assumptions about arbitrary calls, sanitizers, aliases or property values.
 }
 // An arbitrary object property named innerHTML is not a browser sink.
 // Resolve only explicit document selectors/createElement and unique local aliases.
 function domReceiver(n,depth=0,seen=new Set()){
  if(!n||depth>6)return false;
  if(n.type==='Identifier'){const defs=bindings.get(n.name),d=defs?.length===1?defs[0]:null;return Boolean(d?.init&&d.start<n.start&&!written.has(n.name)&&inside(n,scope(d))&&!seen.has(d)&&domReceiver(d.init,depth+1,new Set([...seen,d])));}
  if(n.type==='CallExpression'&&['getElementById','querySelector','createElement'].includes(property(n.callee))&&name(n.callee.object)==='document'&&isGlobal('document'))return true;
  if(n.type==='CallExpression'&&n.callee.type==='Identifier'){
   const defs=bindings.get(n.callee.name),d=defs?.length===1?defs[0]:null;
   if(d&&!written.has(n.callee.name)&&!seen.has(d)&&inside(n,scope(d))&&(d.type==='FunctionDeclaration'||d.start<n.start)){
    const fn=d.type==='FunctionDeclaration'?d:d.init;
    const ret=fn?.body?.type==='BlockStatement'&&fn.body.body.length===1&&fn.body.body[0].type==='ReturnStatement'?fn.body.body[0].argument:fn?.body?.type!=='BlockStatement'?fn?.body:null;
    if(fn&&!fn.async&&!fn.generator&&ret&&domReceiver(ret,depth+1,new Set([...seen,d])))return true;
   }
  }
  return false;
 }
 function activeBranch(n){
  // Only skip branches whose non-execution follows directly from literal syntax.
  // Do not infer truthiness from arbitrary expressions, calls or variable names.
  const literal=x=>x?.type==='Literal'&&!x.regex&&!x.bigint;
  for(let c=n,p=parents.get(c);p;c=p,p=parents.get(c)){
   if((p.type==='IfStatement'||p.type==='ConditionalExpression')&&literal(p.test)&&((!p.test.value&&c===p.consequent)||(p.test.value&&c===p.alternate)))return false;
   if((p.type==='WhileStatement'||p.type==='ForStatement')&&literal(p.test)&&!p.test.value&&c===p.body)return false;
   if(p.type==='LogicalExpression'&&c===p.right&&literal(p.left)&&((p.operator==='&&'&&!p.left.value)||(p.operator==='||'&&p.left.value)||(p.operator==='??'&&p.left.value!==null)))return false;
  }
  return true;
 }
 const consequences={
  'html-flow':['If this traced browser value is attacker-controlled and executed in the identified DOM context, injected markup may alter the rendered page. Script execution is not established.','Test the exact source-to-sink path using a harmless markup fixture in a controlled local browser.'],
  'dynamic-flow':['If the traced input is attacker-controlled and the call executes, the input may be interpreted as code.','In a controlled test, verify that untrusted input is treated only as data.'],
  'credential-literal':['If the matched literal is a real active credential, access may be exposed. Its value and validity are not established.','Inspect the credential privately; verify whether it is active without including its value in the report.'],
  'missing-import':['If native module resolution is used and the file is not generated, the import may fail at build or module-link time.','Check the actual build/resolver and run a module-link test.']
 };
 function emit(kind,title,evidence,assessment,action,n,extraLines=[]){const locs=[...new Set([line(n),...extraLines])].map(l=>at(path,l));const sig=kind+'|'+assessment;signatures.push(sig);facts.push(record(kind+'-'+facts.length,title,`${path}:${line(n)}. ${evidence}`,assessment,action,locs,{check:kind,...(assessment==='risk'&&consequences[kind]?{impact:consequences[kind][0],verification:consequences[kind][1]}:{})}));}
 walk(ast,n=>{
  if(!testPath(path)&&activeBranch(n)&&n.type==='AssignmentExpression'&&n.operator==='='&&['innerHTML','outerHTML'].includes(property(n.left))){
   const t=trace(n.right);if(t){const dom=domReceiver(n.left.object);emit('html-flow',dom?'Direct unescaped HTML data path':'HTML-like receiver unresolved',`A ${t.origin} expression reaches ${property(n.left)} through a bounded local expression/constant chain. ${dom?'Receiver is derived from an explicit document selector or creation call.':'DOM receiver identity is not established.'} No sanitizer call appears on this traced branch. Runtime exploitability was not tested.`,dom?'risk':'inconclusive',dom?'If plain text is intended, use textContent or DOM text nodes; otherwise use a context-appropriate HTML sanitizer. Verify the affected browser path.':'Verify that the receiver is a browser DOM element before proposing a repair.',n,t.lines);}}
  if(!testPath(path)&&activeBranch(n)&&n.type==='CallExpression'){
   const sink=property(n.callee),args=sink==='insertAdjacentHTML'?[n.arguments[1]]:sink==='write'&&name(n.callee.object)==='document'&&isGlobal('document')?n.arguments:[];
   const t=args.map(a=>trace(a)).find(Boolean);if(t){const dom=sink==='write'||domReceiver(n.callee.object);emit('html-flow',dom?'Direct unescaped HTML data path':'HTML-like receiver unresolved',`A ${t.origin} expression reaches ${sink} through a bounded local expression or simple return chain. ${dom?'Explicit document/DOM receiver established.':'DOM receiver identity is not established.'} Runtime exploitability was not tested. No sanitizer call appears on this traced branch.`,dom?'risk':'inconclusive',dom?'Use DOM text nodes for plain text; if markup is required, verify context-appropriate sanitization.':'Verify the receiver and actual execution context before recommending changes.',n,t.lines);}
  }
  if(!testPath(path)&&activeBranch(n)&&n.type==='JSXAttribute'&&n.name?.name==='dangerouslySetInnerHTML'){
   const tag=parents.get(n)?.name, expr=n.value?.type==='JSXExpressionContainer'?n.value.expression:null;
   const html=expr?.type==='ObjectExpression'&&expr.properties.length===1&&expr.properties[0].type==='Property'&&!expr.properties[0].computed&&(name(expr.properties[0].key)==='__html'||expr.properties[0].key.value==='__html')?expr.properties[0].value:null;
   const t=trace(html);if(t){const native=tag?.type==='JSXIdentifier'&&/^[a-z][a-z0-9]*$/.test(tag.name);emit('html-flow',native?'React raw HTML data path':'React raw HTML receiver unresolved',`A ${t.origin} expression reaches the __html value of a dangerouslySetInnerHTML prop. ${native?'Native JSX element tag observed.':'Custom component or receiver semantics not established.'} Runtime execution and exploitability were not tested.`,native?'risk':'inconclusive',native?'Prefer normal JSX text interpolation if markup is not required; otherwise validate context-appropriate sanitization and test the rendered component.':'Inspect how the custom component handles this prop before proposing changes.',n,t.lines);}
  }
  if(!testPath(path)&&n.type==='CallExpression'&&name(n.callee)==='fetch' &&isGlobal('fetch')){
   const opts=n.arguments[1];const signal=opts?.type==='ObjectExpression'?opts.properties.find(p=>p.type==='Property'&&!p.computed&&(name(p.key)||p.key.value)==='signal')?.value:null;
   if(signal?.type==='CallExpression'&&property(signal.callee)==='timeout'&&name(signal.callee.object)==='AbortSignal'&&isGlobal('AbortSignal')&&Number.isSafeInteger(signal.arguments[0]?.value)&&signal.arguments[0].value>0)emit('request-timeout','Explicit request timeout','The fetch options contain an AbortSignal.timeout call with a positive integer timeout. Actual timeout handling and cancellation behavior were not executed.','protected','Preserve the cancellation option; test timeout/error response behavior.',n);
  }
  if(!testPath(path)&&/(?:^|\/)(?:api|routes|server|backend|functions)(?:\/|\.)/.test(path)&&n.type==='IfStatement'){
   const ret=n.consequent.type==='ReturnStatement'?n.consequent:n.consequent.type==='BlockStatement'&&n.consequent.body.length===1&&n.consequent.body[0].type==='ReturnStatement'?n.consequent.body[0]:null;let statusCode=null;
   if(ret?.argument)walk(ret.argument,x=>{if(x.type==='CallExpression'&&property(x.callee)==='status'&&['res','response'].includes(name(x.callee.object))&&[401,403,429].includes(x.arguments[0]?.value))statusCode=x.arguments[0].value;});
   if(statusCode)emit('http-guard','Explicit rejection branch',`A conditional branch returns a response-status call with code ${statusCode} instead of continuing along its normal path. Correctness of the condition and complete endpoint coverage are not established.`, 'protected','Test whether the rejection condition protects the intended operation; the status code alone does not prove authorization.',n);
  }
  if(!testPath(path)&&activeBranch(n)&&['CallExpression','NewExpression'].includes(n.type)&&['eval','Function'].includes(name(n.callee))&&isGlobal(name(n.callee))){const t=n.arguments.map(a=>trace(a)).find(Boolean);if(t)emit('dynamic-flow','Untrusted input reaches dynamic evaluation',`A ${t.origin} expression is passed to the ${name(n.callee)} constructor/function through a bounded local chain. No execution was attempted.`,'risk','Replace dynamic evaluation of input with an explicit parser or allowlisted operations; add a test that input is treated as data.',n,t.lines);}
  if(!testPath(path)&&n.type==='Literal'&&typeof n.value==='string'&&!n.regex&&sensitive.test(n.value))emit('credential-literal','Credential-shaped literal', 'A string literal matches a known credential format. Validity was not tested; the value is excluded from evidence.','risk','Determine privately whether this is a real credential. If real, revoke or rotate it and remove it from source/history. Do not copy the value into a report.',n);
  if(n.type==='CallExpression'&&name(n.callee)==='fetch'&&isGlobal('fetch')){let arg=n.arguments[0];while(arg?.type==='BinaryExpression'&&arg.operator==='+')arg=arg.left;const literal=arg?.type==='Literal'?arg.value:arg?.type==='TemplateLiteral'?arg.quasis[0]?.value.cooked:null;if(typeof literal==='string'){let service=null;try{const u=new URL(literal);if(u.protocol==='https:'&&['api.anthropic.com','api.openai.com'].includes(u.hostname))service='LLM provider';else if(u.protocol==='https:'&&['api.stripe.com','api.lava.top','gate.lava.top'].includes(u.hostname))service='Payment provider';}catch{}if(service)emit('provider-call',service+' request', 'A fetch call has a literal HTTPS prefix matching a recognized provider. Authentication, billing and runtime behavior are not inferred.','context','No change is indicated by the provider call alone.',n);}}
  if(treeComplete&&n.type==='ImportDeclaration'&&typeof n.source.value==='string'&&/^\.{1,2}\/[A-Za-z0-9_./-]+\.[cm]?js$/.test(n.source.value)){const p=posix.normalize(posix.join(posix.dirname(path),n.source.value));const variants=[p,p.replace(/\.js$/,'.ts'),p.replace(/\.js$/,'.tsx'),p.replace(/\.js$/,'.jsx')];if(!variants.some(x=>paths.includes(x)))emit('missing-import','Relative import not found in repository tree','An explicit relative JavaScript import has no matching path in the returned tree (including common TS/JSX variants). A build-generated module or alternate resolver could explain this.','risk','Check the import target and build-generated files. Correct the path only if the expected module is absent at build/runtime.',n);}
  if(n.type==='TryStatement'&&n.handler?.body.body.length===0){
   const parent=parents.get(n),next=Array.isArray(parent?.body)?parent.body[parent.body.indexOf(n)+1]:null;let protectedFlag=null;
   // Narrow pattern: false-initialized status, assigned in try, immediately tested after catch, and visible status update on failure.
   if(next?.type==='IfStatement'&&next.test.type==='UnaryExpression'&&next.test.operator==='!'&&next.test.argument.type==='Identifier'){
    const flag=next.test.argument.name,prev=parent.body[parent.body.indexOf(n)-1];let assigned=false,notice=false;
    walk(n.block,x=>{if(x.type==='AssignmentExpression'&&x.operator==='='&&name(x.left)===flag)assigned=true;});
    walk(next.consequent,x=>{if(x.type==='AssignmentExpression'&&isMember(x.left,'textContent')&&x.right?.type==='Literal'&&typeof x.right.value==='string')notice=true;});
    if(prev?.type==='VariableDeclaration'&&prev.declarations.some(d=>name(d.id)===flag&&d.init?.type==='Literal'&&d.init.value===false)&&assigned&&notice)protectedFlag=flag;
   }
   if(protectedFlag)emit('fallback-status','Failure status handled after catch','A false-initialized success flag is assigned inside try and checked immediately after catch. The failure branch contains a textContent status message. Runtime delivery of the notice was not tested.','protected','Preserve the fallback and test the failure branch rather than replacing it with an unconditional exception.',n,[line(next)]);
  }
 });
 return {facts,signatures,parsed:true};
}
export function assessLegacy(f){
 // All low-level markers remain inspectable, but are never promoted to verified defects.
 if(f.assessment)return f;
 if(/Optional URL fallback/i.test(f.title))return {...f,assessment:'expected',severity:'info',action:'Preserve the optional fallback; no repair is established.'};
 if(/Empty catch context|HTML rendering investigation|HTML assignment context|HTML injection surface|Empty error handler|Dynamic code evaluation|Wildcard CORS|Possible embedded credential/i.test(f.title))return {...f,assessment:'inconclusive',severity:'info',action:'Retained as technical evidence. No specific defect established by this marker alone.'};
 if(/Unsupported or unparsed|Coverage and limitations|Dependency inventory/i.test(f.title))return {...f,assessment:'context',severity:f.severity==='warning'||f.severity==='error'?'info':f.severity};
 return {...f,assessment:'context',severity:f.severity==='warning'||f.severity==='error'?'info':f.severity};
}
const npmName=/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i;
const exact=/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
export function npmInventory(manifest,lock){
 const entries=[],seen=new Set();let declared=0,unresolved=0,lockVersion=null;
 const add=(n,v,source)=>{if(typeof n!=='string'||n.length>120||!npmName.test(n)||sensitive.test(n)||typeof v!=='string'||v.length>80||!exact.test(v)){unresolved++;return;}const k=n+'@'+v;if(!seen.has(k)){seen.add(k);entries.push({name:n,version:v,source});}};
 for(const field of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){const d=manifest?.[field];if(d&&typeof d==='object'&&!Array.isArray(d))declared+=Object.keys(d).length;}
 if(lock&&[2,3].includes(lock.lockfileVersion)&&lock.packages&&typeof lock.packages==='object'&&!Array.isArray(lock.packages)){
  lockVersion=lock.lockfileVersion;
  for(const [p,v] of Object.entries(lock.packages)){if(!p)continue;if(v?.link||!p.includes('node_modules/')){unresolved++;continue;}const n=typeof v?.name==='string'?v.name:p.split('node_modules/').pop();add(n,v?.version,'lockfile');}
 }else if(lock?.lockfileVersion===1&&lock.dependencies&&typeof lock.dependencies==='object'){
  lockVersion=1;const q=[lock.dependencies];let steps=0;while(q.length&&steps++<4000){for(const [n,v] of Object.entries(q.pop())){add(n,v?.version,'lockfile');if(v?.dependencies&&typeof v.dependencies==='object')q.push(v.dependencies);}}if(q.length)unresolved++;
 }
 if(lockVersion===null)for(const field of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){const d=manifest?.[field];if(d&&typeof d==='object'&&!Array.isArray(d))for(const [n,v] of Object.entries(d))add(n,v,'manifest');}
 return {entries,declared,unresolved,lockVersion};
}
export async function inspectDependencies(manifest,lock,{fetcher=fetch,vendored=false,max=40}={}){
 const v=npmInventory(manifest,lock),sample=v.entries.slice(0,max),facts=[];
 const scope=`${v.declared} declared dependency entries; ${v.entries.length} distinct exact npm name/version pairs available; ${v.unresolved} unresolved entries. ${v.lockVersion!==null?'Root npm lockfile parsed.':'No supported root npm lockfile; exact manifest versions only, not verified installed versions.'}${vendored?' Vendored source detected; not covered by npm metadata.':''}`;
 if(!sample.length){facts.push(record('dependency-scope','Dependency advisory scope',scope+' No exact versions submitted to OSV.', 'context','Version ranges, vendored code and other ecosystems are not certified.'));return facts;}
 try{
  const r=await fetcher('https://api.osv.dev/v1/querybatch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({queries:sample.map(x=>({package:{ecosystem:'npm',name:x.name},version:x.version}))}),signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!r.ok)throw Error();const raw=await r.text();if(Buffer.byteLength(raw)>700000)throw Error();const data=JSON.parse(raw);if(!Array.isArray(data.results)||data.results.length!==sample.length||data.results.some(x=>!x||typeof x!=='object'||Array.isArray(x)||x.error!==undefined||x.vulns!==undefined&&(!Array.isArray(x.vulns)||x.vulns.some(v=>!v||typeof v.id!=='string'||!/^[A-Za-z0-9_-]{1,90}$/.test(v.id)))))throw Error();
  let count=0,paginated=false,omitted=0;
  data.results.forEach((result,i)=>{if(result.next_page_token)paginated=true;const ids=(result.vulns||[]).map(x=>x?.id).filter(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(x));if(!ids.length)return;count++;if(facts.length>=8){omitted++;return;}const item=sample[i];facts.push(record('advisory-'+i,'Known dependency advisory',`${item.name}@${item.version} (${item.source}): OSV returned ${ids.length} advisory identifier(s): ${ids.slice(0,5).join(', ')}. Deployment, reachability and withdrawn status not independently checked.`, 'risk','Review the linked advisory for affected and fixed versions, update the dependency and regenerate the lockfile where applicable, then test the project.',[],{advisories:ids.slice(0,5)}));});
  facts.unshift(record('dependency-scope','Dependency advisory results',`${scope} OSV returned results for ${sample.length}/${v.entries.length} exact pairs; ${count} pairs returned advisory IDs. ${paginated?'Pagination not exhausted. ':''}${omitted?`${omitted} additional advisory-bearing pairs omitted from detail. `:''}A zero result is not proof of security.`, 'context','Only queried versions are covered; transitive dependencies require a supported lockfile.'));
 }catch{facts.push(record('dependency-scope','Dependency advisory lookup unavailable',scope+' The OSV lookup failed or could not be validated. No clean result is inferred.','inconclusive','Retry when advisory service is available.'));}
 return facts;
}
export function compareSignals(current,previous){const old=new Map();for(const x of previous)old.set(x,(old.get(x)||0)+1);const newly=[];for(const x of current){const n=old.get(x)||0;if(n)old.set(x,n-1);else newly.push(x);}return newly;}
