import test from 'node:test';import assert from 'node:assert/strict';
import {createHandler} from '../api/explain.js';import {LIMITS,reserveBudget} from '../lib/ai-budget.js';
const token='z'.repeat(32), env={ANTHROPIC_API_KEY:'mock',XPLAIN_MODEL:LIMITS.model,XPLAIN_AI_ACCESS_TOKEN:token,UPSTASH_REDIS_REST_URL:'https://redis.example',UPSTASH_REDIS_REST_TOKEN:'mock'};
const body={question:'Why?',case:{demo:false,findings:[{title:'HTTP',evidence:'200',severity:'ok'}]}};
const output={observations:[{text:'HTTP 200',refs:['E1']}],hypotheses:[],nextSteps:[],limitations:[{text:'Limited evidence',refs:[]}]};
const reply=data=>({ok:true,json:async()=>data});
async function invoke(fetcher,override={}){const res={setHeader(){},status(n){this.code=n;return this},json(x){this.data=x;return x}};await createHandler({env:{...env,...override},fetcher,now:()=>Date.UTC(2026,11,5)})({method:'POST',headers:{authorization:'Bearer '+token},body},res);return res;}
test('count then reserve then generate with output cap',async()=>{const calls=[];const r=await invoke(async(url,o)=>{calls.push(url);const p=JSON.parse(o.body);if(url.endsWith('count_tokens')){assert.equal(p.max_tokens,undefined);return reply({input_tokens:4000})}if(url.includes('redis.example')){assert.equal(p[0],'EVAL');assert.deepEqual(p.slice(-4),['30000','10','300000','5000000']);return reply({result:1})}assert.equal(p.max_tokens,1200);return reply({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(output)}]})});assert.equal(r.code,200);assert.equal(calls.length,3)});
test('oversize token count never generates',async()=>{let n=0;const r=await invoke(async()=>{n++;return reply({input_tokens:4001})});assert.equal(r.code,413);assert.equal(n,1)});
test('missing storage blocks all provider calls',async()=>{const r=await invoke(async()=>assert.fail(),{UPSTASH_REDIS_REST_TOKEN:''});assert.equal(r.code,503)});
test('budget exhausted blocks generation',async()=>{let n=0;const r=await invoke(async()=>++n===1?reply({input_tokens:100}):reply({result:0}));assert.equal(r.code,429);assert.equal(n,2)});
test('uncertain reservation blocks generation',async()=>{let n=0;const r=await invoke(async()=>++n===1?reply({input_tokens:100}):reply({result:null}));assert.equal(r.code,503);assert.equal(n,2)});
test('redis unavailable blocks generation',async()=>{let n=0;const r=await invoke(async()=>{if(++n===1)return reply({input_tokens:100});throw Error('network')});assert.equal(r.code,503);assert.equal(n,2)});
test('unpriced model blocked',async()=>{const r=await invoke(async()=>assert.fail(),{XPLAIN_MODEL:'other'});assert.equal(r.code,503)});
test('UTC keys are shared by deployments',async()=>{await reserveBudget({url:'https://redis.example',token:'mock'},{now:()=>Date.UTC(2026,11,31,23,59),fetcher:async(_,o)=>{const p=JSON.parse(o.body);assert.deepEqual(p.slice(3,6),['xplain:ai:budget:v1:count:2026-12-31','xplain:ai:budget:v1:day:2026-12-31','xplain:ai:budget:v1:month:2026-12']);return reply({result:1})}})});
