import { LIMITS, BudgetError, redisConfig, reserveBudget } from '../lib/ai-budget.js';
import { authorized, prepare, explainCase, countInput, IntelligenceError } from '../lib/intelligence.js';
import { randomUUID } from 'node:crypto';
export function createHandler({env=process.env,fetcher=fetch,now=Date.now,logger=console.info}={}) {
 let active=false, last=-Infinity;
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'POST required'});
  const {ANTHROPIC_API_KEY:key,XPLAIN_MODEL:model,XPLAIN_AI_ACCESS_TOKEN:token}=env;
  if(!key||!model||!token||token.length<24)return res.status(503).json({error:'Private AI beta is not configured.'});
  if(!authorized(req.headers?.authorization,token))return res.status(401).json({error:'Valid private beta access code required.'});
  let input;try{input=prepare(typeof req.body==='string'?JSON.parse(req.body):req.body)}catch{return res.status(400).json({error:'Invalid case or question.'})}
  if(model!==LIMITS.model)return res.status(503).json({error:'AI budget supports only Claude Sonnet 4.6.'});
  if(active||now()-last<10000)return res.status(429).json({error:'Please retry later.'});
  const id=randomUUID(), started=now();
  const log=(event,meta={})=>logger('[XPlain]',JSON.stringify({id,event,elapsedMs:Math.max(0,now()-started),...meta}));
  let stage='REDIS_CONFIG',reserved=false;
  active=true;last=now();
  try{
   log('AUTHORIZATION_OK');
   const config=redisConfig(env);
   stage='TOKEN_COUNT';await countInput(input,{key,model,fetcher,log});
   stage='REDIS_RESERVATION';await reserveBudget(config,{fetcher,now});reserved=true;log('REDIS_RESERVATION_OK',{reservedMicrodollars:LIMITS.reserve});
   stage='GENERATION';const result=await explainCase(input,{key,model,fetcher,log});
   log('COMPLETE');return res.status(200).json(result);
  }catch(e){
   const code=e instanceof IntelligenceError?e.code:e instanceof BudgetError?stage+'_BLOCKED':stage+'_FAILED';
   log('FAILED',{stage,code,reserved});
   const status=e instanceof BudgetError?e.status:502;
   const message=e instanceof BudgetError||e instanceof IntelligenceError?e.message:'AI analysis could not be completed.';
   return res.status(status).json({error:message+' ['+code+'] Reference: '+id,code,reference:id});
  }finally{active=false}
 };
}
export default createHandler();
