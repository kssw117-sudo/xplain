import test from 'node:test';import assert from 'node:assert/strict';
import {authorized,prepare,validateAnswer,explainCase} from '../lib/intelligence.js';
import {createHandler} from '../api/explain.js';
const token='a'.repeat(32), body={question:'Why?',case:{demo:false,url:'https://example.com',findings:[{id:'x',severity:'warning',title:'Canonical',evidence:'Mismatch',action:'Review'}]}};
const output={observations:[{text:'Mismatch',refs:['E1']}],hypotheses:[{text:'Possible configuration conflict',refs:['E1']}],nextSteps:[{text:'Verify',refs:['E1']}],limitations:[{text:'Indexing unknown',refs:[]}]};
test('access requires matching strong token',()=>{assert.equal(authorized('Bearer '+token,token),true);assert.equal(authorized('Bearer wrong',token),false);assert.equal(authorized('Bearer short','short'),false)});
test('only bounded live cases',()=>{assert.throws(()=>prepare({...body,case:{...body.case,demo:true}}));assert.equal(prepare(body).findings[0].ref,'E1');assert.throws(()=>prepare({...body,case:{...body.case,findings:Array(81).fill({})}}))});
test('invalid references rejected',()=>{assert.throws(()=>validateAnswer(JSON.stringify({...output,observations:[{text:'x',refs:['E99']}]}),prepare(body).findings));assert.equal(validateAnswer(JSON.stringify(output),prepare(body).findings).length,4)});
test('provider request and evidence response',async()=>{const result=await explainCase(prepare(body),{key:'test',model:'test-model',fetcher:async(url,opts)=>{assert.equal(url,'https://api.anthropic.com/v1/messages');assert.equal(opts.headers['x-api-key'],'test');assert.equal(JSON.parse(opts.body).model,'test-model');return {ok:true,json:async()=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(output)}]})}}});assert.match(result.answer,/E1 — Canonical/)});
test('unauthorized requests never reach provider',async()=>{let called=false;const h=createHandler({env:{ANTHROPIC_API_KEY:'test',XPLAIN_MODEL:'test',ACCESS_CODE:token},fetcher:async()=>{called=true}});const res={setHeader(){},status(n){this.code=n;return this},json(x){return x}};await h({method:'POST',headers:{},body},res);assert.equal(res.code,401);assert.equal(called,false)});
test('provider failure is not fabricated',async()=>{await assert.rejects(explainCase(prepare(body),{fetcher:async()=>({ok:false,status:429})}),/rate limit/)});

test('informational evidence retains its severity in AI input',()=>{
 const result=prepare({question:'Review',case:{demo:false,findings:[{severity:'info',title:'Server environment access',evidence:'Not proof of exposure'}]}});assert.equal(result.findings[0].severity,'info');
});
