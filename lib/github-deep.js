/* Bounded, read-only static review of a pinned public repository. Never execute code. */
import {parseRepository, summarize, FILES} from './github-evidence.js';
export const DEEP_LIMITS=Object.freeze({tree:1500000,files:8,bytes:80000,commits:5});
const fact=(id,title,evidence,severity='ok',action='Review the evidence at the pinned revision.')=>({id:'gh-deep-'+id,title:'GitHub / '+title,evidence,severity,action});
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
export function inspectSource(path,source){
 const lines=source.split(/\r?\n/);return rules.flatMap(([id,title,re,action])=>{const matches=[];lines.forEach((l,i)=>{if(matches.length<3&&re.test(l))matches.push(i+1)});return matches.length?[{id,title,location:`${path}:${matches.join(',')}`,action}]:[]});
}
export async function collectDeep(repository,{fetcher=fetch}={}){
 const repo=parseRepository(repository),base='https://api.github.com/repos/'+repo;
 async function get(path){const r=await fetcher(base+path,{headers:{Accept:'application/vnd.github+json','User-Agent':'XPlain-Public-Investigation','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(4500)});if(r.status===404)return null;if(!r.ok)throw Error('GitHub API request unavailable or rate limited.');const raw=await r.text();if(Buffer.byteLength(raw)>DEEP_LIMITS.tree)throw Error('GitHub response too large.');return JSON.parse(raw);}
 const meta=await get('');if(!meta||meta.private!==false||typeof meta.default_branch!=='string')throw Error('Public repository not found.');
 const commit=await get('/commits/'+encodeURIComponent(meta.default_branch));const sha=commit?.sha,treeSha=commit?.commit?.tree?.sha;if(!/^[a-f0-9]{40}$/i.test(sha||'')||!/^[a-f0-9]{40}$/i.test(treeSha||''))throw Error('Could not pin repository revision.');
 const tree=await get('/git/trees/'+treeSha+'?recursive=1');if(!Array.isArray(tree?.tree))throw Error('Repository tree unavailable.');
 const blobs=tree.tree.filter(x=>x?.type==='blob'&&typeof x.path==='string');const allowed=blobs.filter(x=>safePath(x.path));const candidates=allowed.filter(x=>sourcePath(x.path));
 const score=p=>apiPath(p)?0:/^(?:src\/)?(?:app|index|main|server)\./i.test(p)?1:/^src\//.test(p)?2:3;
 const sorted=candidates.sort((a,b)=>score(a.path)-score(b.path)||a.path.localeCompare(b.path));const config=FILES.filter(p=>allowed.some(x=>x.path===p));
 // Keep two configuration slots, at least six source slots; unused slots are reused.
 const selected=[...config.slice(0,2),...sorted.slice(0,DEEP_LIMITS.files-Math.min(config.length,2)).map(x=>x.path)];for(const p of config)if(selected.length<DEEP_LIMITS.files&&!selected.includes(p))selected.push(p);
 const findings=[fact('source','Pinned repository',`${repo} · commit ${sha}.`),fact('architecture','Repository architecture',`${blobs.length} listed files; ${candidates.length} eligible source files; ${candidates.filter(x=>apiPath(x.path)).length} API/server-path candidates. ${tree.truncated?'Tree truncated by GitHub.':'Tree not marked truncated.'}`,tree.truncated?'unknown':'ok'),fact('tests','Tests and automation',`Test-like paths: ${allowed.filter(x=>/(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\./i.test(x.path)).length}. Workflow files: ${allowed.filter(x=>/^\.github\/workflows\/.+\.ya?ml$/.test(x.path)).length}. Presence only; not executed.`,'unknown'),fact('dependencies','Dependency inventory',`Lockfiles detected: ${allowed.filter(x=>/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|uv\.lock)$/.test(x.path)).length}. No advisory or version freshness lookup performed.`,'unknown')];
 const recentPromise=get('/commits?sha='+sha+'&per_page='+DEEP_LIMITS.commits).catch(()=>null);
 const results=await Promise.allSettled(selected.map(async p=>{const f=await get('/contents/'+p.split('/').map(encodeURIComponent).join('/')+'?ref='+sha);if(f?.type!=='file'||f.encoding!=='base64'||typeof f.content!=='string'||f.size>DEEP_LIMITS.bytes||!Number.isFinite(f.size))return null;const buf=Buffer.from(f.content,'base64');if(buf.length>DEEP_LIMITS.bytes)return null;return {path:p,source:buf.toString('utf8')};}));
 const reviewed=results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
 for(const x of reviewed.filter(x=>config.includes(x.path)))findings.push(fact('config-'+findings.length,x.path,summarize(x.path,x.source)));
 const code=reviewed.filter(x=>sourcePath(x.path)&&!config.includes(x.path));const signals=code.flatMap(x=>inspectSource(x.path,x.source));
 for(const [id,title,,action] of rules){const hits=signals.filter(s=>s.id===id);if(hits.length)findings.push(fact(id,title,`${hits.length} sampled file(s): ${hits.slice(0,3).map(h=>h.location).join('; ').slice(0,550)}. Heuristic match, not a confirmed defect.`,['dynamic-evaluation','html-injection','wildcard-cors','credential-pattern','empty-catch'].includes(id)?'warning':'unknown',action));}
 const recent=await recentPromise;const commits=Array.isArray(recent)?recent.slice(0,5).flatMap(c=>/^[a-f0-9]{40}$/i.test(c?.sha||'')?[c.sha.slice(0,12)]:[]):[];
 findings.push(fact('history','Recent commit history',commits.length?`Recent revisions: ${commits.join(', ')}. No diffs or deployment correlation reviewed.`:'Commit history not retrieved.','unknown'));
 findings.push(fact('scope','Coverage and limitations',`${reviewed.length}/${selected.length} selected files read; ${code.length}/${candidates.length} eligible source files sampled. Sample: ${reviewed.map(x=>x.path).join(', ').slice(0,520)||'none'}. No execution, full audit, private access or live vulnerability database.`, 'unknown','Expand the sample and verify suspected findings manually.'));
 return {repository:repo,commit:sha,created:new Date().toISOString(),mode:'deep',findings};
}
