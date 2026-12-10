import { LIMITS, BudgetError, redisConfig, reserveBudget, readBudget } from '../lib/ai-budget.js';
import { prepare, explainCase, countInput, IntelligenceError } from '../lib/intelligence.js';
import { login, normalizeCode, validSession } from '../lib/ai-session.js';
import { randomUUID } from 'node:crypto';
export function createHandler({env=process.env,fetcher=fetch,now=Date.now,logger=console.info}={}) {
 let active=false, last=-Infinity;
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'POST required'});
  const {ANTHROPIC_API_KEY:key,XPLAIN_MODEL:model}=env;
  const token=normalizeCode(env.ACCESS_CODE);
  const configured=Boolean(key&&model===LIMITS.model&&token.length>=8&&token.length<=256);
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return res.status(400).json({error:'Invalid request.'})}
  // Public checkout configuration never reveals access codes or signs a session.
  if(body?.action==='status'){
   let checkoutUrl=null;
   try{const u=new URL(env.XPLAIN_CHECKOUT_URL||'');if(configured&&u.protocol==='https:'&&!u.username&&!u.password){redisConfig(env);checkoutUrl=u.href;}}catch{}
   const unlocked=configured&&validSession(req.headers?.authorization,key,token,now());
   const result={unlocked,configured,checkoutUrl,priceLabel:checkoutUrl?String(env.XPLAIN_PRICE_LABEL||'').slice(0,60):'',dailyLimit:LIMITS.requests};
   if(unlocked){try{result.usage=await readBudget(redisConfig(env),{fetcher,now});}catch{result.usage=null;result.usageUnavailable=true;}}
   return res.status(200).json(result);
  }
  if(!key||!model||token.length<8||token.length>256)return res.status(503).json({error:'XPlain access is not configured.'});
  if(body?.action==='login'){
   try{const session=await login(body.code,{env,key,expected:token,fetcher,now,client:String(req.headers?.['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim()});
    if(!session){logger('[XPlain]',JSON.stringify({event:'AUTH_CODE_MISMATCH'}));return res.status(401).json({error:'Access code does not match.',code:'AUTH_CODE_MISMATCH'});}
    logger('[XPlain]',JSON.stringify({event:'AUTH_LOGIN_OK'}));return res.status(200).json({session});
   }catch(e){return res.status(e instanceof BudgetError?e.status:503).json({error:e instanceof BudgetError?e.message:'Access verification unavailable.'});}
  }
  const header=req.headers?.authorization;
  if(!validSession(header,key,token,now()))return res.status(401).json({error:'Unlock XPlain Intelligence to continue.',code:header?'AUTH_SESSION_INVALID':'AUTH_HEADER_MISSING'});
  let input;try{input=prepare(body)}catch{return res.status(400).json({error:'Invalid case or question.'})}
  if(model!==LIMITS.model)return res.status(503).json({error:'AI budget supports only Claude Sonnet 4.6.'});
  if(active||now()-last<10000)return res.status(429).json({error:'Please retry later.'});
  const id=randomUUID(), started=now();
  const log=(event,meta={})=>logger('[XPlain]',JSON.stringify({id,event,elapsedMs:Math.max(0,now()-started),...meta}));
  let stage='REDIS_CONFIG',reserved=false;
  active=true;last=now();
  try{
   log('AUTHORIZATION_OK');
   const config=redisConfig(env);
   stage='TOKEN_COUNT';try{await countInput(input,{key,model,fetcher,log});}catch(e){if(!(e instanceof BudgetError)||e.status!==413||!input.selection)throw e;const reduced=prepare(body,{selectionBudget:3600});if(reduced.findings.length>=input.findings.length)throw e;input=reduced;log('TOKEN_COUNT_REDUCED',{selected:input.findings.length});await countInput(input,{key,model,fetcher,log});}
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
