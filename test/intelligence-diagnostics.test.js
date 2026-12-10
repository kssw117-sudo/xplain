import {issueSession} from '../lib/ai-session.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/explain.js';
const token='private-test-token-'.repeat(3), key='private-api-key', redis='private-redis-token';
const env={ANTHROPIC_API_KEY:key,XPLAIN_MODEL:'claude-sonnet-4-6',ACCESS_CODE:token,KV_REST_API_URL:'https://redis.example',KV_REST_API_TOKEN:redis};
const body={question:'private question',case:{demo:false,findings:[{title:'Canonical',evidence:'private evidence',severity:'warning'}]}};
const output={observations:[{text:'Mismatch',refs:['E1']}],hypotheses:[],nextSteps:[{text:'Verify',refs:['E1']}],limitations:[{text:'Not independently verified',refs:[]}]};
const reply=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
async function run(generation,count=reply({input_tokens:300}),reservation=reply({result:1})){
 const logs=[],calls=[];const res={setHeader(){},status(n){this.code=n;return this},json(x){this.data=x;return x}};
 await createHandler({env,now:()=>Date.UTC(2026,11,6),logger:(...a)=>logs.push(JSON.parse(a[1])),fetcher:async(url,o)=>{calls.push(url);if(url.endsWith('count_tokens'))return count;if(url.includes('redis.example'))return reservation;assert.equal(JSON.parse(o.body).max_tokens,1200);return generation()}})({method:'POST',headers:{authorization:'Bearer '+issueSession(key,token,Date.UTC(2026,11,6))},body},res);
 return {res,logs,calls};
}
test('fenced JSON accepted with valid evidence; logs only safe metadata',async()=>{const {res,logs,calls}=await run(()=>reply({stop_reason:'end_turn',usage:{input_tokens:300,output_tokens:90},content:[{type:'text',text:'```json\n'+JSON.stringify(output)+'\n```'}]}));assert.equal(res.code,200);assert.equal(calls.length,3);assert.ok(logs.some(l=>l.event==='VALIDATION_OK'));assert.ok(logs.some(l=>l.event==='GENERATION_HTTP'&&l.status===200));for(const secret of [token,key,redis,body.question,body.case.findings[0].evidence])assert.ok(!JSON.stringify(logs).includes(secret));});
test('output limit returns exact diagnostic without retry',async()=>{const {res,logs,calls}=await run(()=>reply({stop_reason:'max_tokens',content:[{type:'text',text:'{"partial":'}]}));assert.equal(res.code,502);assert.equal(res.data.code,'OUTPUT_LIMIT');assert.equal(calls.length,3);assert.equal(logs.at(-1).reserved,true)});
test('malformed output and invalid references stay rejected',async()=>{for(const [text,code] of [['not JSON','RESPONSE_INVALID_JSON'],[JSON.stringify({...output,observations:[{text:'x',refs:['E999']}]}),'RESPONSE_INVALID_SCHEMA']]){const {res}=await run(()=>reply({stop_reason:'end_turn',content:[{type:'text',text}]}));assert.equal(res.data.code,code);assert.ok(!res.data.answer)}});
test('provider HTTP error is distinguishable and body never exposed',async()=>{const {res,logs}=await run(()=>reply({error:{message:'private-provider-body'}},429));assert.equal(res.data.code,'GENERATION_HTTP_429');assert.ok(!JSON.stringify({res,logs}).includes('private-provider-body'))});
test('token count error blocks paid request',async()=>{const {res,calls,logs}=await run(()=>assert.fail(),reply({},401));assert.equal(res.data.code,'TOKEN_COUNT_HTTP_401');assert.equal(calls.length,1);assert.equal(logs.at(-1).reserved,false)});
test('reservation failure blocks paid request',async()=>{const {res,calls,logs}=await run(()=>assert.fail(),reply({input_tokens:300}),reply({result:0}));assert.equal(res.code,429);assert.equal(res.data.code,'REDIS_RESERVATION_BLOCKED');assert.equal(calls.length,2);assert.equal(logs.at(-1).reserved,false)});
test('generation timeout yields explicit code',async()=>{const {res,calls}=await run(()=>{throw new DOMException('secret detail','TimeoutError')});assert.equal(res.data.code,'GENERATION_TIMEOUT');assert.equal(calls.length,3);assert.ok(!res.data.error.includes('secret detail'))});

test('oversized guided selection is reduced before the single paid reservation and generation',async()=>{
 const calls=[];let countCalls=0,usedRefs=[];const res={setHeader(){},status(n){this.code=n;return this},json(x){this.data=x;return x}};
 const findings=Array.from({length:25},(_,i)=>({title:i===0?'Coverage and limitations':'Evidence '+i,severity:i===1?'warning':'info',assessment:i===1?'risk':'context',evidence:'x'.repeat(430)}));
 const payload={question:'Explain selected facts',focus:'complete',case:{demo:false,findings}};
 const current=Date.UTC(2026,11,6);
 await createHandler({env,now:()=>current,logger:()=>{},fetcher:async(url,o)=>{calls.push(url);if(url.endsWith('count_tokens')){countCalls++;return reply({input_tokens:countCalls===1?4100:1200});}if(url.includes('redis.example'))return reply({result:1});const input=JSON.parse(JSON.parse(o.body).messages[0].content);usedRefs=input.findings.map(x=>x.ref);return reply({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({...output,observations:[{text:'Observed fact',refs:[usedRefs[0]]}]})}]});}})({method:'POST',headers:{authorization:'Bearer '+issueSession(key,token,current)},body:payload},res);
 assert.equal(res.code,200);assert.equal(countCalls,2);assert.equal(calls.filter(x=>x.includes('redis.example')).length,1);assert.equal(calls.filter(x=>x.endsWith('/messages')).length,1);assert.ok(usedRefs.includes('E2'));assert.equal(res.data.selection.included,usedRefs.length);assert.equal(res.data.selection.total,25);
});
