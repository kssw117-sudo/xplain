// Conservative prepaid reservations in integer microdollars, shared by all instances.
export const LIMITS=Object.freeze({model:'claude-sonnet-4-6',input:4000,output:1200,requests:10,day:300000,month:5000000,reserve:30000});
// Monthly budget is $5 (5,000,000 microdollars).
export const MONTH_BUDGET=LIMITS.month;
export class BudgetError extends Error {constructor(message,status=503){super(message);this.status=status;}}
export const SCRIPT=`
local n=tonumber(redis.call('GET',KEYS[1]) or '0')
local d=tonumber(redis.call('GET',KEYS[2]) or '0')
local m=tonumber(redis.call('GET',KEYS[3]) or '0')
local cost=tonumber(ARGV[1])
if n>=tonumber(ARGV[2]) or d+cost>tonumber(ARGV[3]) or m+cost>tonumber(ARGV[4]) then return 0 end
redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],172800)
redis.call('INCRBY',KEYS[2],cost); redis.call('EXPIRE',KEYS[2],172800)
redis.call('INCRBY',KEYS[3],cost); redis.call('EXPIRE',KEYS[3],3456000)
return 1`;
export function redisConfig(env){
 // Select a complete credential pair; never mix credentials across integrations.
 const url=env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
 const token=env.KV_REST_API_URL ? env.KV_REST_API_TOKEN : env.UPSTASH_REDIS_REST_TOKEN;
 if(!url||!token)throw new BudgetError('AI budget storage is not configured.');
 let u;try{u=new URL(url)}catch{throw new BudgetError('AI budget storage is not configured.')}
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw new BudgetError('AI budget storage is not configured.');
 return {url:u.href,token};
}
export async function reserveBudget(config,{fetcher=fetch,now=Date.now}={}){
 const date=new Date(now()).toISOString(),day=date.slice(0,10),month=date.slice(0,7),prefix='xplain:ai:budget:v1:';
 const command=['EVAL',SCRIPT,'3',prefix+'count:'+day,prefix+'day:'+day,prefix+'month:'+month,...[LIMITS.reserve,LIMITS.requests,LIMITS.day,MONTH_BUDGET].map(String)];
 let result;try{const r=await fetcher(config.url,{method:'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(4000),redirect:'error'});if(!r.ok)throw Error();const data=await r.json();if(data.error)throw Error();result=data.result;}catch{throw new BudgetError('AI budget storage unavailable. No generation was started.');}
 if(result===0)throw new BudgetError('AI daily or monthly budget reached. Quick Scan is still available.',429);
 if(result!==1)throw new BudgetError('AI budget reservation could not be verified.');
}

// Read-only counter snapshot. Reservations remain atomic and authoritative.
export async function readBudget(config,{fetcher=fetch,now=Date.now}={}){
 const date=new Date(now()).toISOString(),day=date.slice(0,10),month=date.slice(0,7),prefix='xplain:ai:budget:v1:';
 const keys=[prefix+'count:'+day,prefix+'day:'+day,prefix+'month:'+month];
 let values;
 try{
  const r=await fetcher(config.url,{method:'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:JSON.stringify(['MGET',...keys]),signal:AbortSignal.timeout(4000),redirect:'error'});
  if(!r.ok)throw Error(); const data=await r.json();
  if(data.error||!Array.isArray(data.result)||data.result.length!==3)throw Error();
  values=data.result.map(v=>{if(v===null)return 0;if(typeof v!=='string'&&typeof v!=='number')throw Error();if(!/^\d+$/.test(String(v)))throw Error();const n=Number(v);if(!Number.isSafeInteger(n)||n<0)throw Error();return n;});
 }catch{throw new BudgetError('Daily usage is temporarily unavailable.');}
 const [count,spentDay,spentMonth]=values;
 const dailyRemaining=Math.max(0,Math.min(LIMITS.requests-count,Math.floor((LIMITS.day-spentDay)/LIMITS.reserve)));
 const monthRemaining=Math.max(0,Math.floor((LIMITS.month-spentMonth)/LIMITS.reserve));
 return {day,limit:LIMITS.requests,used:Math.min(LIMITS.requests,Math.max(count,LIMITS.requests-dailyRemaining)),remaining:Math.min(dailyRemaining,monthRemaining),dailyRemaining,monthBlocked:monthRemaining===0,resetAt:new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString(),shared:true};
}
