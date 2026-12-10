import {collectDeep} from '../lib/github-deep.js';
import {collectRepository,parseRepository} from '../lib/github-evidence.js';
import {normalizeCode,validSession} from '../lib/ai-session.js';
import {redisConfig} from '../lib/ai-budget.js';
const RATE=`local n=tonumber(redis.call('GET',KEYS[1]) or '0') if n>=4 then return 0 end n=redis.call('INCR',KEYS[1]) if n==1 then redis.call('EXPIRE',KEYS[1],3600) end return 1`;
export function createHandler({env=process.env,fetcher=fetch,now=Date.now}={}){return async(req,res)=>{
 res.setHeader('Cache-Control','no-store');if(req.method!=='POST')return res.status(405).json({error:'POST required.'});
 const key=env.ANTHROPIC_API_KEY,code=normalizeCode(env.ACCESS_CODE);if(!key||code.length<8||!validSession(req.headers?.authorization,key,code,now()))return res.status(401).json({error:'Unlock XPlain Intelligence first.'});
 if(env.XPLAIN_GITHUB_BETA!=='true')return res.status(403).json({error:'GitHub beta is not enabled on this deployment.'});
 let repo, mode;try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;if(JSON.stringify(body||{}).length>512)throw Error();repo=parseRepository(body?.repository);mode=body?.mode==='deep'?'deep':'surface';}catch{return res.status(400).json({error:'Enter a public repository as owner/name.'});}
 try{const cfg=redisConfig(env);const r=await fetcher(cfg.url,{method:'POST',headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},body:JSON.stringify(['EVAL',RATE,'1','xplain:github:public:v1']),redirect:'error',signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error();const j=await r.json();if(j.result===0)return res.status(429).json({error:'Shared GitHub collection limit reached. Try again later.'});if(j.result!==1)throw Error();}catch{return res.status(503).json({error:'Collection limit storage unavailable.'});}
 try{return res.status(200).json(await (mode==='deep'?collectDeep:collectRepository)(repo,{fetcher,enhanced:true}));}catch(e){return res.status(502).json({error:e.message||'GitHub collection failed.'});}
};}export default createHandler();
