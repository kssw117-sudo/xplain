import {inspectHtmlFlow} from './html-flow.js';
/* Bounded, read-only static review of a pinned public repository. Never execute code. */
import {inspectJavaScript} from './js-syntax.js';
import {describeContext} from './context-evidence.js';
import {parseRepository, summarize, FILES} from './github-evidence.js';
export const DEEP_LIMITS=Object.freeze({tree:1500000,files:12,bytes:80000,commits:5});
const fact=(id,title,evidence,severity='ok',action='Use this observation as context; no repair is indicated by this record alone.')=>({id:'gh-deep-'+id,title:'GitHub / '+title,evidence,severity,action});
const safePath=p=>typeof p==='string'&&p.length<=150&&/^[a-zA-Z0-9_./@-]+$/.test(p)&&!p.split('/').some(s=>s==='..'||s==='.'||/^\./.test(s)&&s!=='.github'||/^(?:node_modules|vendor|dist|build|coverage|secrets?|credentials?|private|keys?)$/i.test(s))&&!/(?:\.env|\.pem$|\.key$|\.p12$|credential|secret|token)/i.test(p);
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
 const lines=source.split(/\r?\n/);const syntax=/\.[cm]?js$/i.test(path)?inspectJavaScript(source):null;const syntaxRules=new Set(['empty-catch','dynamic-evaluation','html-injection','environment','network']);const server=apiPath(path),client=/^(?:public|client)\//i.test(path);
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
export async function collectDeep(repository,{fetcher=fetch}={}){
 const repo=parseRepository(repository),base='https://api.github.com/repos/'+repo;
 async function get(path){const r=await fetcher(base+path,{headers:{Accept:'application/vnd.github+json','User-Agent':'XPlain-Public-Investigation','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(4500)});if(r.status===404)return null;if(!r.ok)throw Error('GitHub API request unavailable or rate limited.');const raw=await r.text();if(Buffer.byteLength(raw)>DEEP_LIMITS.tree)throw Error('GitHub response too large.');return JSON.parse(raw);}
 const meta=await get('');if(!meta||meta.private!==false||typeof meta.default_branch!=='string')throw Error('Public repository not found.');
 const commit=await get('/commits/'+encodeURIComponent(meta.default_branch));const sha=commit?.sha,treeSha=commit?.commit?.tree?.sha;if(!/^[a-f0-9]{40}$/i.test(sha||'')||!/^[a-f0-9]{40}$/i.test(treeSha||''))throw Error('Could not pin repository revision.');
 const tree=await get('/git/trees/'+treeSha+'?recursive=1');if(!Array.isArray(tree?.tree))throw Error('Repository tree unavailable.');
 const blobs=tree.tree.filter(x=>x?.type==='blob'&&typeof x.path==='string');const allowed=blobs.filter(x=>safePath(x.path));const candidates=allowed.filter(x=>sourcePath(x.path));
 const score=p=>apiPath(p)?0:/^lib\//.test(p)?1:/^(?:src\/)?(?:app|index|main|server)\./i.test(p)?2:3;
 const sorted=candidates.sort((a,b)=>score(a.path)-score(b.path)||a.path.localeCompare(b.path));const config=FILES.filter(p=>allowed.some(x=>x.path===p));
 // Sample distinct layers instead of consuming all slots on API entry points.
 const selected=[...config.slice(0,2)];
 const pools=[sorted.filter(x=>apiPath(x.path)),sorted.filter(x=>/^lib\//.test(x.path)),sorted.filter(x=>/^(?:src|public|client)\//.test(x.path))];
 for(let i=0;i<3;i++)for(const pool of pools){const item=pool[i];if(item&&!selected.includes(item.path)&&selected.length<DEEP_LIMITS.files-1)selected.push(item.path);}
 const testPath=allowed.find(x=>/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(x.path)&&x.size!==0);if(testPath&&selected.length<DEEP_LIMITS.files)selected.push(testPath.path);
 for(const x of sorted)if(selected.length<DEEP_LIMITS.files&&!selected.includes(x.path))selected.push(x.path);
 for(const p of config)if(selected.length<DEEP_LIMITS.files&&!selected.includes(p))selected.push(p);
 const findings=[fact('source','Pinned repository',`${repo} · commit ${sha}.`),fact('architecture','Repository architecture',`${blobs.length} listed files; ${candidates.length} eligible source files; ${candidates.filter(x=>apiPath(x.path)).length} API/server-path candidates. ${tree.truncated?'Tree truncated by GitHub.':'Tree not marked truncated.'}`,tree.truncated?'unknown':'ok'),fact('tests','Tests and automation',`Test-like paths: ${allowed.filter(x=>/(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\./i.test(x.path)).length}. Workflow files: ${allowed.filter(x=>/^\.github\/workflows\/.+\.ya?ml$/.test(x.path)).length}. Presence only; not executed.`,'info'),fact('dependencies','Dependency inventory',`Lockfiles detected: ${allowed.filter(x=>/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|uv\.lock)$/.test(x.path)).length}. No advisory or version freshness lookup performed.`,'info')];
 const recentPromise=get('/commits?sha='+sha+'&per_page='+DEEP_LIMITS.commits).catch(()=>null);
 const results=await Promise.allSettled(selected.map(async p=>{const f=await get('/contents/'+p.split('/').map(encodeURIComponent).join('/')+'?ref='+sha);if(f?.type!=='file'||f.encoding!=='base64'||typeof f.content!=='string'||f.size>DEEP_LIMITS.bytes||!Number.isFinite(f.size))return null;const buf=Buffer.from(f.content,'base64');if(buf.length>DEEP_LIMITS.bytes)return null;return {path:p,source:buf.toString('utf8')};}));
 const reviewed=results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
 for(const x of reviewed.filter(x=>config.includes(x.path))){
 let summary=summarize(x.path,x.source);
 if(x.path==='package.json'){try{const j=JSON.parse(x.source);const n=['dependencies','devDependencies','optionalDependencies','peerDependencies'].reduce((a,k)=>a+Object.keys(j[k]||{}).length,0);const versions=Object.entries({...j.dependencies,...j.devDependencies,...j.optionalDependencies,...j.peerDependencies}).filter(([k,v])=>/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/i.test(k)&&k.length<=80&&typeof v==='string'&&/^[~^<>=*0-9.xX| +.-]{1,40}$/.test(v)).slice(0,8).map(([k,v])=>k+' '+v);summary+=` Declared dependency entries: ${n}. ${versions.length?'Declared version ranges (sample): '+versions.join('; ')+'. ':''} ${n===0?'No dependencies declared in this manifest; missing lockfile alone is not a defect.':'Advisories and installed versions not checked.'}`;}catch{}}
 if(x.path==='vercel.json'){try{const j=JSON.parse(x.source);if(j.buildCommand===null)summary+=' Build command explicitly null; absence of a package build script is not evidence of a build failure.';if(j.outputDirectory==='public')summary+=' Public output directory declared; api/ paths are server-function candidates, not proof of client exposure.';}catch{}}
 findings.push(fact('config-'+findings.length,x.path,summary,'info'));}

 const code=reviewed.filter(x=>sourcePath(x.path)&&!config.includes(x.path));const flows=code.filter(x=>/\.[cm]?js$/i.test(x.path)).map(x=>({path:x.path,sites:inspectHtmlFlow(x.source)}));const parsedFlows=new Set(flows.filter(x=>x.sites!==null).map(x=>x.path));const signals=code.flatMap(x=>inspectSource(x.path,x.source).filter(f=>f.id!=='html-injection'||!parsedFlows.has(x.path)));
 for(const x of flows){if(!x.sites?.length)continue;const unresolved=x.sites.filter(z=>z.kind==='unresolved');const escaped=x.sites.filter(z=>z.kind==='escape-call');const literals=x.sites.filter(z=>z.kind==='literal');const fmt=a=>a.slice(0,8).map(z=>z.line).join(', ')||'none';const f=fact('html-flow-'+findings.length,'HTML assignment context',`${x.path}: ${x.sites.length} assignments; literal-only RHS lines: ${fmt(literals)}; recognized escaping/sanitizing call patterns: ${fmt(escaped)}; unresolved expression lines: ${fmt(unresolved)}. Call names do not prove sanitization or safe HTML context. No interprocedural data flow established.`,unresolved.length?'warning':'info',unresolved.length?'Trace unresolved expressions to their origin and verify escaping for the actual HTML context before changing code.':'No repair established from these expression patterns alone.');f.locations=x.sites.slice(0,12).map(z=>({path:x.path,line:z.line}));findings.push(f);}

 for(const [id,title,,action] of rules){const hits=signals.filter(s=>s.id===id);if(hits.length)findings.push(fact(id,title,`${hits.length} sampled file(s): ${hits.slice(0,3).map(h=>h.location+(h.context?' — '+h.context:'')).join('; ').slice(0,1250)}. Syntax-tree or lexical signal, not a confirmed defect.`,hits.some(h=>h.severity==='warning')?'warning':'info',id==='empty-catch'&&hits.every(h=>h.severity==='info')?'Preserve optional fallback unless independent evidence establishes a defect.':action));}
 const ctx=describeContext(reviewed,allowed.map(x=>x.path));
 const js=code.filter(x=>/\.[cm]?js$/i.test(x.path));const parsed=js.map(x=>({path:x.path,result:inspectJavaScript(x.source)})).filter(x=>x.result);
 if(parsed.length)findings.push(fact('syntax','JavaScript syntax inspection',parsed.map(x=>`${x.path}: ${x.result.stats.functions} function nodes, ${x.result.stats.imports} import declarations, ${x.result.stats.tries} try blocks, ${x.result.stats.awaits} await expressions`).join('\n').slice(0,1100),'info','These are parsed syntax nodes, not proof of runtime behavior.'));
 if(js.length!==parsed.length||code.length!==js.length)findings.push(fact('parser-limits','Unsupported or unparsed source',`${code.length-parsed.length} sampled source files were not parsed as plain JavaScript; lexical checks only.`,'unknown','JSX, TypeScript, Python or syntax not supported by this parser require a language-specific review.'));
 if(ctx.edges.length)findings.push(fact('links','Local module relationships',ctx.edges.join('\n').slice(0,850),'info','Follow these import references to verify integration boundaries. References are lexical, not a runtime call graph.'));
 if(ctx.files.length)findings.push(fact('controls','Implementation control locations',ctx.files.join('\n').slice(0,950),'info','Inspect the named locations for actual enforcement; presence of a marker is not proof of correctness.'));
 if(ctx.tests.length)findings.push(fact('test-sample','Sampled test declarations',ctx.tests.join('\n').slice(0,500),'info','Test declarations were inspected, not executed; coverage and assertions are not verified.'));
 const changed=Array.isArray(commit?.files)?commit.files.filter(f=>safePath(f.filename)).slice(0,6):[];
 if(changed.length)findings.push(fact('changes','Pinned commit changed files',changed.map(f=>`${f.filename}: ${['added','removed','modified','renamed','copied','changed','unchanged'].includes(f.status)?f.status:'status unverified'}; +${Number.isSafeInteger(f.additions)?f.additions:0} / -${Number.isSafeInteger(f.deletions)?f.deletions:0}`).join('\n').slice(0,700),'info','Change metadata only; no diff semantics or regression conclusion established.'));
 const recent=await recentPromise;const commits=Array.isArray(recent)?recent.slice(0,5).flatMap(c=>/^[a-f0-9]{40}$/i.test(c?.sha||'')?[c.sha.slice(0,12)]:[]):[];
 findings.push(fact('history','Recent commit history',commits.length?`Recent revisions: ${commits.join(', ')}. No diffs or deployment correlation reviewed.`:'Commit history not retrieved.',commits.length?'info':'unknown'));
 findings.push(fact('scope','Coverage and limitations',`${reviewed.length}/${selected.length} selected files read; ${code.length}/${candidates.length} eligible source files sampled. Sample: ${reviewed.map(x=>x.path).join(', ').slice(0,520)||'none'}. Plain JavaScript parsed where supported; remaining languages lexical only. No execution, full audit, private access or live vulnerability database.`, 'info','Expand the sample and verify suspected findings manually.'));
 return {repository:repo,commit:sha,created:new Date().toISOString(),mode:'deep',coverage:{read:reviewed.length,selected:selected.length,sampled:code.length,eligible:candidates.length,truncated:Boolean(tree.truncated)},findings};
}
