import {inspectErrorPaths} from './error-paths.js';
import {supportedSource,sourceParseFailure} from './source-parser.js';
import {inspectModuleContracts,inspectStaticAssets} from './repository-context.js';
import {inspectVerified,assessLegacy,inspectDependencies,compareSignals} from './investigation-engine.js';
import {inspectContext,contextTargets,earlierEncoderDeclarations} from './deep-context.js';
/* Bounded, read-only static review of a pinned public repository. Never execute code. */
import {inspectJavaScript} from './js-syntax.js';
import {describeContext} from './context-evidence.js';
import {parseRepository, summarize, FILES} from './github-evidence.js';
export const DEEP_LIMITS=Object.freeze({tree:1500000,files:12,contextFiles:6,bytes:80000,enhancedBytes:180000,commits:5});
const fact=(id,title,evidence,severity='ok',action='Use this observation as context; no repair is indicated by this record alone.')=>({id:'gh-deep-'+id,title:'GitHub / '+title,evidence,severity,action});
const safePath=p=>typeof p==='string'&&p.length<=150&&/^[a-zA-Z0-9_./@-]+$/.test(p)&&!p.split('/').some(s=>!s||s==='..'||s==='.'||/^\./.test(s)&&s!=='.github'||/^(?:node_modules|vendor|dist|build|coverage|secrets?|credentials?|private|keys?)$/i.test(s))&&!/(?:\.env|\.pem$|\.key$|\.p12$|credential|secret|token)/i.test(p);
const sourcePath=p=>safePath(p)&&/\.(?:[cm]?js|jsx|ts|tsx|py)$/i.test(p)&&!/(?:\.min\.|\.bundle\.|\.test\.|\.spec\.|(?:^|\/)(?:tests?|__tests__)\/)/i.test(p);
const apiPath=p=>/(?:^|\/)(?:api|routes|server|functions|backend)(?:\/|\.)/i.test(p);
const rules=[
 ['dynamic-evaluation','Dynamic code evaluation',/\b(?:eval|new\s+Function)\s*\(/,'Verify that untrusted inputs cannot reach dynamic execution.'],
 ['html-injection','HTML injection surface',/\b(?:innerHTML\s*=|dangerouslySetInnerHTML)\b|\.innerHTML\s*=/,'Check escaping and sanitization at this sink.'],
 ['wildcard-cors','Wildcard CORS header',/access-control-allow-origin["'`]?\s*[,=:]\s*["'`]\*/i,'Check whether cross-origin access is intentionally public.'],
 ['credential-pattern','Possible embedded credential',/\b(?:sk-ant-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/,'Review privately; if real, rotate the credential and remove it from history. No value is retained.'],
 ['empty-catch','Empty error handler',/\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/,'Check whether silently ignoring this error is intentional.'],
 ['environment','Environment access',/\bprocess\.env\b|\bimport\.meta\.env\b|\bos\.environ\b/,'Review server/client secret boundaries.'],
 ['network','External request surface',/\bfetch\s*\(|\baxios\.|\brequests\.(?:get|post)\s*\(/,'Verify timeouts, response handling and destination restrictions.'],
 ['ai','LLM integration signal',/api\.anthropic\.com|api\.openai\.com|\b(?:Anthropic|OpenAI)\s*\(/,'Check model limits, cost controls and output validation.'],
 ['payment','Payment integration signal',/\b(?:webhook|stripe|lava\.top|idempotency)\b/i,'Verify authentication and idempotency against the real payment flow.']
];
// Context is derived locally; never transmit arbitrary source text or literals.
// This remains a lexical heuristic, not a parser or a data-flow proof.
export function inspectSource(path,source){
 const lines=source.split(/\r?\n/);const syntax=supportedSource(path)?inspectJavaScript(source,path):null;const syntaxRules=new Set(['empty-catch','dynamic-evaluation','html-injection','environment','network']);const server=apiPath(path),client=/^(?:public|client)\//i.test(path);
 return rules.flatMap(([id,title,re,action])=>{const matches=[];const contexts=new Set();
 lines.forEach((l,i)=>{const matched=syntax&&syntaxRules.has(id)?syntax.hits.get(id)?.has(i+1):!/^\s*(?:\/\/|\*|#)/.test(l)&&re.test(l);if(matches.length>=3||!matched)return;
 matches.push(i+1);
 if(id==='empty-catch'){
 const nearby=lines.slice(Math.max(0,i-3),i+2).join('\n');
 const fallback=nearby.match(/\blet\s+([A-Za-z_$][\w$]*)\s*=\s*null\s*;/);
 if(fallback&&/new\s+URL\(/.test(l)&&l.includes(fallback[1]+'=')&&/\.href\s*;/.test(l))contexts.add('Optional URL validation with null fallback pattern detected; verify intended behavior, do not replace with HTTP 500 solely for this catch.');
 else contexts.add('Empty catch pattern; purpose and consequences not established.');
 }
 if(id==='environment')contexts.add(server?'Server/API path convention; environment access is normal here. Client exposure not established.':client?'Public/client path convention; inspect actual bundling and exposed values.':'Execution boundary not established from path.');
 if(id==='network')contexts.add(/AbortSignal\.timeout|signal\s*:/.test(l)?'Request cancellation option detected on matching line; effectiveness not verified.':'Timeout handling not established from matching line.');
 });
 if(!matches.length)return [];
 const context=[...contexts].join(' ');const informational=['environment','network','ai','payment'].includes(id)||(id==='empty-catch'&&contexts.size===1&&context.startsWith('Optional URL'));
 return [{id,title,method:syntax&&syntaxRules.has(id)?'syntax tree':'lexical heuristic',location:`${path}:${matches.join(',')}`,action,context,severity:informational?'info':'warning'}];});
}
export async function collectDeep(repository,{fetcher=fetch,enhanced=false}={}){
 const repo=parseRepository(repository),base='https://api.github.com/repos/'+repo;
 async function get(path){const r=await fetcher(base+path,{headers:{Accept:'application/vnd.github+json','User-Agent':'XPlain-Public-Investigation','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(4500)});if(r.status===404)return null;if(!r.ok)throw Error('GitHub API request unavailable or rate limited.');const raw=await r.text();if(Buffer.byteLength(raw)>DEEP_LIMITS.tree)throw Error('GitHub response too large.');return JSON.parse(raw);}
 const meta=await get('');if(!meta||meta.private!==false||typeof meta.default_branch!=='string')throw Error('Public repository not found.');
 const commit=await get('/commits/'+encodeURIComponent(meta.default_branch));const sha=commit?.sha,treeSha=commit?.commit?.tree?.sha;if(!/^[a-f0-9]{40}$/i.test(sha||'')||!/^[a-f0-9]{40}$/i.test(treeSha||''))throw Error('Could not pin repository revision.');
 const tree=await get('/git/trees/'+treeSha+'?recursive=1');if(!Array.isArray(tree?.tree))throw Error('Repository tree unavailable.');
 const blobs=tree.tree.filter(x=>x?.type==='blob'&&typeof x.path==='string');const allowed=blobs.filter(x=>safePath(x.path)&&x.mode!=='120000');const candidates=allowed.filter(x=>sourcePath(x.path));
 const score=p=>apiPath(p)?0:/^lib\//.test(p)?1:/^(?:src\/)?(?:app|index|main|server)\./i.test(p)?2:3;
 const sorted=candidates.sort((a,b)=>score(a.path)-score(b.path)||a.path.localeCompare(b.path));const config=FILES.filter(p=>allowed.some(x=>x.path===p));
 // Sample distinct layers instead of consuming all slots on API entry points.
 const selected=[...config.slice(0,2)];
 if(enhanced){const html=['public/index.html','index.html'].find(p=>config.includes(p));if(html&&!selected.includes(html))selected.push(html);}
 const pools=[sorted.filter(x=>apiPath(x.path)),sorted.filter(x=>/^lib\//.test(x.path)),sorted.filter(x=>/^(?:src|public|client)\//.test(x.path))];
 for(let i=0;i<3;i++)for(const pool of pools){const item=pool[i];if(item&&!selected.includes(item.path)&&selected.length<DEEP_LIMITS.files-1)selected.push(item.path);}
 const testPath=allowed.find(x=>/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(x.path)&&x.size!==0);if(testPath&&selected.length<DEEP_LIMITS.files)selected.push(testPath.path);
 for(const x of sorted)if(selected.length<DEEP_LIMITS.files&&!selected.includes(x.path))selected.push(x.path);
 for(const p of config)if(selected.length<DEEP_LIMITS.files&&!selected.includes(p))selected.push(p);
 const findings=[fact('source','Pinned repository',`${repo} · commit ${sha}.`),fact('architecture','Repository architecture',`${blobs.length} listed files; ${candidates.length} eligible source files; ${candidates.filter(x=>apiPath(x.path)).length} API/server-path candidates. ${tree.truncated!==false?'Tree completeness not established.':'Tree not marked truncated.'}`,tree.truncated!==false?'unknown':'ok'),fact('tests','Tests and automation',`Test-like paths: ${allowed.filter(x=>/(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\./i.test(x.path)).length}. Workflow files: ${allowed.filter(x=>/^\.github\/workflows\/.+\.ya?ml$/.test(x.path)).length}. Presence only; not executed.`,'info'),fact('dependencies','Dependency inventory',`Lockfiles detected: ${allowed.filter(x=>/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|uv\.lock)$/.test(x.path)).length}. Lockfile path presence only; advisory results are reported separately when available.`,'info')];
 const recentPromise=get('/commits?sha='+sha+'&per_page='+DEEP_LIMITS.commits).catch(()=>null);
 const read=async (paths,revision=sha)=>{const results=await Promise.allSettled(paths.map(async p=>{const f=await get('/contents/'+p.split('/').map(encodeURIComponent).join('/')+'?ref='+revision);const max=enhanced&&['package-lock.json','npm-shrinkwrap.json'].includes(p)?500000:enhanced?DEEP_LIMITS.enhancedBytes:DEEP_LIMITS.bytes;if(f?.type!=='file'||f.encoding!=='base64'||typeof f.content!=='string'||f.size>max||!Number.isSafeInteger(f.size)||f.size<0)return null;const b64=f.content.replace(/\s/g,'');if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(b64))return null;const buf=Buffer.from(b64,'base64');if(buf.length!==f.size||buf.length>max||buf.toString('base64')!==b64)return null;let source;try{source=new TextDecoder('utf-8',{fatal:true}).decode(buf);}catch{return null;}return {path:p,source};}));return results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);};
 const reviewed=await read(selected);const initialCount=selected.length, attempted=new Set(selected);let expanded=0;const linkedPaths=[];
 // Two bounded waves of import-driven follow-up, pinned to the same commit.
 for(let wave=0;wave<2&&expanded<DEEP_LIMITS.contextFiles;wave++){
  const targets=contextTargets(reviewed,[...candidates.map(x=>x.path),...config],attempted).slice(0,DEEP_LIMITS.contextFiles-expanded);if(!targets.length)break;
  targets.forEach(p=>attempted.add(p));linkedPaths.push(...targets);expanded+=targets.length;selected.push(...targets);reviewed.push(...await read(targets));
 }
 // The consolidated engine fills unused context with actual source rather than repeatedly reporting incomplete paths.
 let supplemental=0;
 if(enhanced){
  const lock=allowed.find(x=>x.path==='package-lock.json'||x.path==='npm-shrinkwrap.json');
  const changedPaths=new Set(Array.isArray(commit?.files)?commit.files.filter(f=>['modified','added'].includes(f.status)).map(f=>f.filename):[]);
  const remaining=sorted.filter(x=>!attempted.has(x.path));const changedFirst=remaining.filter(x=>changedPaths.has(x.path)).slice(0,3);
  const more=[...(lock&&!attempted.has(lock.path)?[lock.path]:[]),...changedFirst.map(x=>x.path),...remaining.filter(x=>!changedFirst.includes(x)).map(x=>x.path)].slice(0,Math.max(0,24-selected.length));
  more.forEach(p=>attempted.add(p));selected.push(...more);supplemental=more.length;reviewed.push(...await read(more));
 }
 if(expanded)findings.push(fact('context-expansion','Automatic context expansion',`Initial sample: ${initialCount} paths. Follow-up: ${expanded} linked paths attempted; ${reviewed.filter(x=>linkedPaths.includes(x.path)).length} retrieved. ${linkedPaths.join(', ').slice(0,650)}. Static imports and explicit public entry-point script references; two waves, maximum six extra files.`,'info','Follow-up completed within the collection budget; no additional AI request was used.'));
 for(const x of reviewed.filter(x=>config.includes(x.path))){
 let summary=summarize(x.path,x.source);
 if(x.path==='package.json'){try{const j=JSON.parse(x.source);const n=['dependencies','devDependencies','optionalDependencies','peerDependencies'].reduce((a,k)=>a+Object.keys(j[k]||{}).length,0);const versions=Object.entries({...j.dependencies,...j.devDependencies,...j.optionalDependencies,...j.peerDependencies}).filter(([k,v])=>/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/i.test(k)&&k.length<=80&&typeof v==='string'&&/^[~^<>=*0-9.xX| +.-]{1,40}$/.test(v)).slice(0,8).map(([k,v])=>k+' '+v);summary+=` Declared dependency entries: ${n}. ${versions.length?'Declared version ranges (sample): '+versions.join('; ')+'. ':''} ${n===0?'No dependencies declared in this manifest; missing lockfile alone is not a defect.':'Declared ranges are not installed versions; advisory scope is reported separately.'}`;}catch{}}
 if(x.path==='vercel.json'){try{const j=JSON.parse(x.source);if(j.buildCommand===null)summary+=' Build command explicitly null; absence of a package build script is not evidence of a build failure.';if(j.outputDirectory==='public')summary+=' Public output directory declared; api/ paths are server-function candidates, not proof of client exposure.';}catch{}}
 findings.push(fact('config-'+findings.length,x.path,summary,'info'));}

 const sampledCount=reviewed.filter(x=>sourcePath(x.path)).length;
 const code=reviewed.filter(x=>sourcePath(x.path));const flows=code.filter(x=>supportedSource(x.path)).map(x=>({path:x.path,source:x.source,context:inspectContext(x.path,x.source,{earlier:earlierEncoderDeclarations(x.path,reviewed)})}));const parsedFlows=new Set(flows.filter(x=>x.context!==null).map(x=>x.path));const signals=code.flatMap(x=>inspectSource(x.path,x.source).filter(f=>!['html-injection','empty-catch'].includes(f.id)||!parsedFlows.has(x.path)));
 for(const x of flows){if(!x.context)continue;const sites=x.context.sites;if(sites.length){const fmt=kind=>[...new Set(sites.filter(z=>z.kind===kind).map(z=>z.line))].slice(0,12).join(', ')||'none';const unresolved=sites.filter(z=>['unresolved','encoder-context'].includes(z.kind));const definitions=[...new Set(sites.flatMap(z=>z.definitions))];const origins=[...new Set(sites.flatMap(z=>z.origins))];const external=[...new Map(sites.flatMap(z=>z.external).map(z=>[z.path+':'+z.line,z])).values()];const f=fact('html-context-'+findings.length,'HTML rendering investigation',`${x.path}: ${sites.length} assignments. Literal expressions or resolved literal aliases: lines ${fmt('literal')}. Matching five-character encoder declaration for text expressions: ${fmt('encoder-text')}; encoder with unverified HTML context: ${fmt('encoder-context')}; unresolved expressions: ${fmt('unresolved')}. Encoder declaration lines: ${definitions.join(', ')||'none'}. Earlier classic-script encoder candidates: ${external.map(z=>z.path+':'+z.line).join(', ')||'none'}. Traced origin patterns: ${origins.join(', ')||'not resolved'}. Bounded local resolution and matching declarations only; no complete runtime or cross-function flow proof.`,unresolved.length?'warning':'info',unresolved.length?'Unresolved paths remain: use textContent for plain text and context-appropriate rendering for dynamic HTML where applicable. No exploit is established.':'No specific defect established in these expression patterns.');f.locations=[...new Set([...sites.map(z=>z.line),...definitions])].slice(0,12).map(line=>({path:x.path,line})).concat(external.slice(0,3));findings.push(f);}
 for(const c of x.context.catches.slice(0,Math.max(0,18-findings.filter(f=>f.id.startsWith('gh-deep-catch-context-')).length))){const lines=x.source.split(/\r?\n/);const nearby=lines.slice(Math.max(0,c.line-4),c.line).join('\n');const fallback=nearby.match(/\blet\s+([A-Za-z_$][\w$]*)\s*=\s*null\s*;/);const optional=c.kind==='url'&&Boolean(fallback&&lines[c.line-1]?.includes(fallback[1]+'=')&&/\.href\s*;/.test(lines[c.line-1]));const descriptions={'storage-read':'Browser storage read or parsing may fail; an empty catch can leave default state in place.','storage-write':'Browser storage mutation is present; a failed write may prevent persistence.','url':'URL construction is present; the catch suppresses parsing failures.','unknown':'No supported operation pattern established.'};const f=fact('catch-context-'+findings.length,optional?'Optional URL fallback':'Empty catch context',`${x.path}:${c.line}. Operations detected: ${c.operations.join(', ')||'not resolved'}. ${optional?'Optional URL validation with null fallback pattern; preserve fallback.':descriptions[c.kind]} Actual failure consequences not proven.`,optional?'info':'warning',optional?'No HTTP 500 change indicated.':c.kind==='storage-write'?'Expose a non-sensitive persistence failure if the operation is important; retain usable in-memory state.':c.kind==='storage-read'?'Retain defaults on unavailable or corrupt storage; consider a user-visible recovery notice if saved data is expected.':'Confirm the operation is optional before changing exception handling.');f.locations=[{path:x.path,line:c.line}];findings.push(f);}}
 for(const [id,title,,action] of rules){if(enhanced&&['ai','payment'].includes(id))continue;const hits=signals.filter(s=>s.id===id);if(hits.length)findings.push(fact(id,title,`${hits.length} sampled file(s): ${hits.slice(0,3).map(h=>h.location+(h.context?' — '+h.context:'')).join('; ').slice(0,1250)}. Syntax-tree or lexical signal, not a confirmed defect.`,hits.some(h=>h.severity==='warning')?'warning':'info',id==='empty-catch'&&hits.every(h=>h.severity==='info')?'Preserve optional fallback unless independent evidence establishes a defect.':action));}
 const errorPaths=code.flatMap(x=>inspectErrorPaths(x.path,x.source));
 // Keep explicit failure paths separate rather than collapsing distinct HTTP statuses or catches.
 const retainedPaths=errorPaths.slice(0,30);
 findings.push(...retainedPaths);
 if(errorPaths.length>retainedPaths.length)findings.push({...fact('error-path-scope','Error path detail limit',`${errorPaths.length-retainedPaths.length} additional source error paths were not retained; a narrower investigation is needed.`,'unknown','Inspect the remaining source paths in a narrower case.'),assessment:'inconclusive'});
 const ctx=describeContext(reviewed,allowed.map(x=>x.path));
 const js=code.filter(x=>supportedSource(x.path));const parsed=js.map(x=>({path:x.path,result:inspectJavaScript(x.source,x.path)})).filter(x=>x.result);
 if(parsed.length)findings.push(fact('syntax','JavaScript syntax inspection',parsed.map(x=>`${x.path}: ${x.result.stats.functions} function nodes, ${x.result.stats.imports} import declarations, ${x.result.stats.tries} try blocks, ${x.result.stats.awaits} await expressions`).join('\n').slice(0,1100),'info','These are parsed syntax nodes, not proof of runtime behavior.'));
 for(const x of js.filter(x=>!parsed.some(p=>p.path===x.path))){
 const failure=sourceParseFailure(x.source,x.path);
 if(failure)findings.push({...fact('parse-rejection-'+findings.length,'Source parser rejection',`${x.path}:${failure.line}. The supported JavaScript/JSX parser rejected the file near column ${failure.column}; unsupported syntax or an actual syntax error may explain this.`,'unknown','Reproduce using the actual project compiler; correct the syntax only if that compiler reports a defect.'),assessment:'inconclusive',check:'source-parse-rejection',locations:[{path:x.path,line:failure.line}]});
}
if(js.length!==parsed.length||code.length!==js.length)findings.push(fact('parser-limits','Unsupported or unparsed source',`${code.length-parsed.length} sampled source files were not parsed as JavaScript/JSX; lexical checks only.`,'unknown','TypeScript, TSX, Python or syntax not supported by this parser require a language-specific review.'));
 if(ctx.edges.length)findings.push(fact('links','Local module relationships',ctx.edges.join('\n').slice(0,850),'info','Follow these import references to verify integration boundaries. References are lexical, not a runtime call graph.'));
 if(ctx.files.length)findings.push({...fact('controls','Implementation control locations',ctx.files.join('\n').slice(0,950),'info','Inspect the named locations for actual enforcement; presence of a marker is not proof of correctness.'),locations:ctx.controlLocations});
 if(ctx.tests.length)findings.push(fact('test-sample','Sampled test declarations',ctx.tests.join('\n').slice(0,500),'info','Test declarations were inspected, not executed; coverage and assertions are not verified.'));
 const changed=Array.isArray(commit?.files)?commit.files.filter(f=>safePath(f.filename)).slice(0,6):[];
 if(changed.length)findings.push(fact('changes','Pinned commit changed files',changed.map(f=>`${f.filename}: ${['added','removed','modified','renamed','copied','changed','unchanged'].includes(f.status)?f.status:'status unverified'}; +${Number.isSafeInteger(f.additions)?f.additions:0} / -${Number.isSafeInteger(f.deletions)?f.deletions:0}`).join('\n').slice(0,700),'info','Change metadata only; no diff semantics or regression conclusion established.'));
 const recent=await recentPromise;const commits=Array.isArray(recent)?recent.slice(0,5).flatMap(c=>/^[a-f0-9]{40}$/i.test(c?.sha||'')?[c.sha.slice(0,12)]:[]):[];
 findings.push(fact('history','Recent commit history',commits.length?`Recent revisions: ${commits.join(', ')}. No diffs or deployment correlation reviewed.`:'Commit history not retrieved.',commits.length?'info':'unknown'));
 if(enhanced){
  const complete=tree.truncated===false,allPaths=blobs.map(x=>x.path),verified=new Map();
  for(const x of code){const v=inspectVerified(x.path,x.source,{paths:allPaths,treeComplete:complete});if(v.parsed)verified.set(x.path,v);}
  // Preserve all collected evidence; only the assessment engine promotes actionable candidates.
  for(let i=0;i<findings.length;i++)findings[i]=assessLegacy(findings[i]);
  const checkGroups=new Map();for(const f of [...verified.values()].flatMap(x=>x.facts)){const key=f.check+'|'+f.assessment+'|'+f.locations[0]?.path;if(!checkGroups.has(key))checkGroups.set(key,{...f,locations:[...f.locations],occurrences:1});else{const item=checkGroups.get(key);item.occurrences++;item.locations=[...new Map([...item.locations,...f.locations].map(l=>[l.path+':'+l.line,l])).values()].slice(0,12);if(item.occurrences<=3&&item.evidence.length+f.evidence.length<1400)item.evidence+=' '+f.evidence;}}
  const checks=[...checkGroups.values()].map(f=>({...f,evidence:f.occurrences>1?`${f.occurrences} matching observations in this file. ${f.evidence}`:f.evidence})).sort((a,b)=>({issue:0,risk:1,protected:2,expected:3,context:4,inconclusive:5}[a.assessment]-{issue:0,risk:1,protected:2,expected:3,context:4,inconclusive:5}[b.assessment]));
  for(const [i,f] of checks.slice(0,14).entries())findings.push({...f,id:f.id+'-'+i});
  const contracts=inspectModuleContracts(code);
  findings.push(...contracts.results);
  if(contracts.checked||contracts.unknown)findings.push({...fact('module-contract-scope','Module contract coverage',`${contracts.checked} explicit import declarations compared against sampled ESM exports; ${contracts.matched} matched. ${contracts.unknown} references lacked a fully resolved sampled ESM target. ${contracts.limited?'Detail limit reached. ':''}No execution or runtime call graph.`,'info','Inspect unresolved module references only if relevant to the investigation.'),assessment:'context'});
  findings.push(...inspectStaticAssets(reviewed,allPaths,{treeComplete:complete}));
  if(checks.length>14)findings.push({...fact('verified-cap','Verification detail limit',`${checks.length-14} additional structural check results omitted by the detail cap.`, 'unknown'),assessment:'inconclusive'});
  let manifest=null,lock=null;
  for(const [path,kind] of [['package.json','manifest'],['vercel.json','deployment configuration'],['package-lock.json','lockfile'],['npm-shrinkwrap.json','lockfile']]){
   const f=reviewed.find(x=>x.path===path);if(!f)continue;try{const value=JSON.parse(f.source);if(!value||typeof value!=='object'||Array.isArray(value))throw Error();if(path==='package.json')manifest=value;else if(kind==='lockfile'&&lock===null)lock=value;}catch{findings.push({...fact('invalid-json-'+findings.length,'Invalid '+kind,`${path} could not be parsed as a JSON object at the pinned revision. This is a source-format finding, not a confirmed deployment failure.`, 'error','Correct JSON syntax/structure and validate the file in the project build.'),assessment:'issue',locations:[{path,line:1}]});}
  }
  if(manifest||lock){findings.push(...await inspectDependencies(manifest,lock,{fetcher,vendored:blobs.some(x=>/(?:^|\/)(?:vendor|third_party)\//i.test(x.path))}));}
  else findings.push({...fact('dependency-check','Dependency advisory scope','No valid root npm manifest or npm lockfile was retrieved. Other ecosystems and vendored code are not checked.', 'unknown'),assessment:'inconclusive'});
  const parent=commit?.parents?.[0]?.sha;
  const targets=Array.isArray(commit?.files)&&/^[a-f0-9]{40}$/i.test(parent||'')?commit.files.filter(f=>f.status==='modified'&&verified.has(f.filename)).map(f=>f.filename).filter((x,i,a)=>a.indexOf(x)===i).slice(0,3):[];
  if(targets.length){
   const prior=await read(targets,parent);let compared=0,added=0;
   for(const f of prior){const old=inspectVerified(f.path,f.source,{treeComplete:false});if(!old.parsed)continue;compared++;const current=verified.get(f.path);const relevant=x=>x.endsWith('|risk')&&!x.startsWith('missing-import|');const newly=compareSignals(current.signatures.filter(relevant),old.signatures.filter(relevant));if(newly.length){added+=newly.length;findings.push({...fact('regression-'+findings.length,'Risk-pattern count versus parent',`${f.path}: ${newly.length} additional supported risk pattern(s) relative to first parent ${parent.slice(0,12)}. Count comparison, not proof of a runtime regression or individual changed line.`, 'info','Review the changed file and test the affected behavior before release.'),assessment:'context',locations:[]});}}
   findings.push({...fact('regression-scope','Parent revision comparison',`${compared}/${targets.length} selected modified JavaScript/JSX files compared against first parent ${parent.slice(0,12)}; ${added} additional risk-pattern occurrence(s). No runtime regression testing.`, 'info'),assessment:'context'});
  }else findings.push({...fact('regression-scope','Parent revision comparison','No eligible modified sampled JavaScript file with a valid first-parent revision was available. No regression conclusion.', 'unknown'),assessment:'inconclusive'});
 }
 findings.push(fact('scope','Coverage and limitations',`${reviewed.length}/${selected.length} selected files read; ${sampledCount}/${candidates.length} eligible source files sampled. Sample: ${reviewed.map(x=>x.path).join(', ').slice(0,520)||'none'}. JavaScript and JSX parsed where supported; remaining languages lexical only. Empty-catch detail capped at 18 records; no execution, full audit or private access.${enhanced?' Advisory lookup scope is reported separately.':' No live vulnerability database.'}`, 'info','Coverage is bounded; unreviewed files and unresolved flows remain outside the conclusion.'));
 // The AI endpoint accepts at most 80 records and a bounded request body. Keep
 // the evidence snapshot itself within those limits, with explicit disclosure.
 if(enhanced){
  const all=findings.map(assessLegacy),priority=f=>f.assessment==='issue'?0:f.assessment==='risk'?1:/^(error-path-|source-parse-rejection)/.test(f.check||'')?2:/Coverage and limitations|Pinned repository|Dependency advisory|Parent revision comparison/.test(f.title)?2:f.assessment==='protected'||f.assessment==='expected'?3:4;
  const keep=new Set();let bytes=0;
  for(const f of [...all].sort((a,b)=>priority(a)-priority(b))){const n=Buffer.byteLength(JSON.stringify(f));if(keep.size<67&&bytes+n<45000){keep.add(f);bytes+=n;}}
  findings.splice(0,findings.length,...all.filter(f=>keep.has(f)));
  if(keep.size<all.length)findings.push({...fact('record-cap','Evidence retention limit',`${all.length-keep.size} low-priority or excess records omitted by the bounded evidence snapshot.`, 'unknown'),assessment:'inconclusive'});
 }
 return {repository:repo,commit:sha,created:new Date().toISOString(),mode:'deep',coverage:{read:reviewed.length,selected:selected.length,sampled:sampledCount,eligible:candidates.length,parsed:parsed.length,unparsed:code.length-parsed.length,truncated:tree.truncated!==false,expanded:expanded+supplemental},...(enhanced?{engine:3}:{}),findings:enhanced?findings.map(assessLegacy):findings};
}
