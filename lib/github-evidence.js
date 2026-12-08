/* Public repositories only. Fixed GitHub endpoints, bounded requests, no credentials. */
export const FILES=['package.json','vercel.json','vite.config.js','robots.txt','sitemap.xml','index.html','public/robots.txt','public/sitemap.xml','public/index.html'];
export function parseRepository(value){
 const s=String(value??'').trim().replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/,'');
 if(!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(s)||s.endsWith('/.')||s.endsWith('/..'))throw Error('Enter a public GitHub repository as owner/name.');
 return s;
}
const fact=(id,title,evidence,severity='ok',action='Review alongside live website evidence.')=>({id:'gh-'+id,severity,title:'GitHub / '+title,evidence,action});
const clip=(s,n=180)=>String(s??'').slice(0,n);
const safeUrl=s=>{try{const u=new URL(s);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?clip(u.origin):null}catch{return null}};
export function summarize(path,source){
 const name=path.split('/').pop();let summary='File present; raw contents are not included.';
 if(name==='package.json'){try{const j=JSON.parse(source);const deps={...j.dependencies,...j.devDependencies};const known=['react','next','vite','express','typescript','@anthropic-ai/sdk','@upstash/redis','maplibre-gl'].filter(x=>Object.hasOwn(deps,x));summary=`Recognized packages: ${known.join(', ')||'none of the selected packages'}. Build script: ${typeof j.scripts?.build==='string'?'present':'not declared'}. Start script: ${typeof j.scripts?.start==='string'?'present':'not declared'}.`;}catch{summary='JSON could not be parsed.';}}
 if(name==='vercel.json'){try{const j=JSON.parse(source);summary=`Functions configured: ${Object.keys(j.functions||{}).length}. Rewrites: ${Array.isArray(j.rewrites)?j.rewrites.length:0}. Redirects: ${Array.isArray(j.redirects)?j.redirects.length:0}. Output directory: ${typeof j.outputDirectory==='string'?'declared':'not declared'}.`;}catch{summary='JSON could not be parsed.';}}
 if(name==='vite.config.js')summary=`Vite config exists. defineConfig reference: ${/\bdefineConfig\b/.test(source)?'yes':'no'}. No execution or code extraction performed.`;
 if(name==='robots.txt')summary=`User-agent directives: ${(source.match(/^\s*User-agent:/gim)||[]).length}. Disallow directives: ${(source.match(/^\s*Disallow:/gim)||[]).length}. Sitemap directives: ${(source.match(/^\s*Sitemap:/gim)||[]).length}.`;
 if(name==='sitemap.xml'){const locs=[...source.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)].map(m=>safeUrl(m[1])).filter(Boolean);summary=`URL entries: ${locs.length}. Hostnames: ${[...new Set(locs.map(x=>new URL(x).hostname))].slice(0,4).join(', ')||'none parsed'}.`;}
 if(name==='index.html'){const tags=source.match(/<link\b[^>]*>/gi)||[];const canonical=tags.find(t=>/\brel\s*=\s*["']canonical["']/i.test(t));const url=canonical?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];summary=`Title: ${/<title\b/i.test(source)?'present':'not detected'}. Description: ${/<meta\b[^>]*name\s*=\s*["']description["']/i.test(source)?'present':'not detected'}. Canonical origin: ${safeUrl(url)||'not parsed'}.`;}
 return summary;
}
export async function collectRepository(repository,{fetcher=fetch}={}){
 const repo=parseRepository(repository),base='https://api.github.com/repos/'+repo;
 const get=async path=>{const r=await fetcher(base+path,{headers:{Accept:'application/vnd.github+json','User-Agent':'XPlain-Public-Investigation','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(4500)});if(r.status===404)return null;if(!r.ok)throw Error(r.status===403||r.status===429?'GitHub public API rate limit or access restriction.':'GitHub API unavailable.');const s=await r.text();if(Buffer.byteLength(s)>1500000)throw Error('GitHub response exceeds collection limit.');return JSON.parse(s);};
 const meta=await get('');if(!meta||meta.private!==false)throw Error('Public repository not found. Private repositories are not supported.');
 const branch=clip(meta.default_branch,200);if(!branch)throw Error('Default branch unavailable.');
 const commit=await get('/commits/'+encodeURIComponent(branch));const sha=commit?.sha;if(!/^[a-f0-9]{40}$/i.test(sha||''))throw Error('Commit could not be pinned.');
 const findings=[fact('source','Repository snapshot',`${repo} · commit ${sha} · public default branch.`, 'ok','Compare this commit with the deployed revision; deployment is not verified.')];
 const results=await Promise.allSettled(FILES.map(async(path,i)=>{const f=await get('/contents/'+path+'?ref='+sha);if(!f)return fact('file-'+i,path,'File not found at this path.','unknown','May be located elsewhere or generated during build.');if(f.type!=='file'||f.encoding!=='base64'||!Number.isFinite(f.size)||f.size>100000||typeof f.content!=='string')return fact('file-'+i,path,'File skipped: unsupported type or size.','unknown');return fact('file-'+i,path,summarize(path,Buffer.from(f.content,'base64').toString('utf8')));}));
 results.forEach((r,i)=>findings.push(r.status==='fulfilled'?r.value:fact('file-'+i,FILES[i],'File retrieval unsuccessful.','unknown')));
 return {repository:repo,commit:sha,created:new Date().toISOString(),findings};
}
