import { LIMITS, BudgetError, redisConfig, reserveBudget } from '../lib/ai-budget.js';
import { authorized, prepare, explainCase, countInput } from '../lib/intelligence.js';
export function createHandler({env=process.env,fetcher=fetch,now=Date.now}={}) {
 let active=false, last=-Infinity;
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'POST required'});
  const {ANTHROPIC_API_KEY:key,XPLAIN_MODEL:model,XPLAIN_AI_ACCESS_TOKEN:token}=env;
  if(!key||!model||!token||token.length<24)return res.status(503).json({error:'Private AI beta is not configured.'});
  if(!authorized(req.headers?.authorization,token))return res.status(401).json({error:'Valid private beta access code required.'});
  let input;try{input=prepare(typeof req.body==='string'?JSON.parse(req.body):req.body)}catch(e){return res.status(400).json({error:e.message})}
  if(model!==LIMITS.model)return res.status(503).json({error:'AI budget supports only Claude Sonnet 4.6.'});
  if(active||now()-last<10000)return res.status(429).json({error:'Please retry later.'});
  active=true;last=now();try{const config=redisConfig(env);await countInput(input,{key,model,fetcher});await reserveBudget(config,{fetcher,now});return res.status(200).json(await explainCase(input,{key,model,fetcher}))}catch(e){if(e instanceof BudgetError)return res.status(e.status).json({error:e.message});return res.status(502).json({error:'AI analysis could not be completed. Check provider configuration or retry later.'})}finally{active=false}
 };
}
export default createHandler();
