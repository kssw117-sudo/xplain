import { createHmac, timingSafeEqual, createHash, randomBytes } from 'node:crypto';
import { redisConfig, BudgetError } from './ai-budget.js';
export const TTL=30*24*60*60*1000;
export const normalizeCode=v=>typeof v==='string'?v.trim():'';
const equal=(a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const sign=(payload,key,code)=>createHmac('sha256',key).update('xplain-session-v1\0'+code+'\0'+payload).digest('base64url');
export function issueSession(key,code,now){const payload=`${now+TTL}.${randomBytes(24).toString('base64url')}`;return `xp1.${payload}.${sign(payload,key,code)}`;}
export function validSession(header,key,code,now){if(typeof header!=='string')return false;const m=/^Bearer xp1\.(\d{13})\.([\w-]{32})\.([\w-]{43})$/.exec(header);if(!m)return false;const expiry=Number(m[1]);return expiry>now&&expiry<=now+TTL&&equal(m[3],sign(m[1]+'.'+m[2],key,code));}
export const LOGIN_SCRIPT=`local n=tonumber(redis.call('GET',KEYS[1]) or '0')
if n>=5 then return 0 end
n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],900) end; return 1`;
export async function login(code,{env,key,expected,fetcher,now,client='unknown'}){
 const cfg=redisConfig(env);let result;
 try{const r=await fetcher(cfg.url,{method:'POST',headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},body:JSON.stringify(['EVAL',LOGIN_SCRIPT,'1','xplain:ai:login:v2:'+createHash('sha256').update(String(client).slice(0,256)).digest('hex')]),signal:AbortSignal.timeout(4000),redirect:'error'});if(!r.ok)throw Error();const data=await r.json();if(data.error)throw Error();result=data.result;}catch{throw new BudgetError('Access verification temporarily unavailable.');}
 if(result===0)throw new BudgetError('Too many access attempts. Try again in 15 minutes.',429);
 if(result!==1)throw new BudgetError('Access verification temporarily unavailable.');
 const value=normalizeCode(code);if(!value||value.length>256||!equal(value,expected))return null;
 return issueSession(key,expected,now());
}
