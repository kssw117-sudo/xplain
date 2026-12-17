import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectErrorPaths} from '../lib/error-paths.js';
import {describeContext} from '../lib/context-evidence.js';
import {prepare,explainCase} from '../lib/intelligence.js';
import '../public/evidence-report.js';
import '../public/guided.js';
import '../public/i18n-data.js';
import '../public/i18n.js';
const R=globalThis.XPlainEvidenceReport;
const fixture=[
 {id:'gh-links',title:'GitHub / Local module relationships',severity:'info',evidence:'src/App.jsx:2 → src/LocalSignalCity.jsx\nsrc/main.jsx:3 → src/App.jsx\nsrc/main.jsx:4 → src/LocalSignalHeader.jsx'},
 {id:'gh-controls',title:'GitHub / Implementation control locations',severity:'info',evidence:'api/generate.js: auth L34, error L49\nsrc/App.jsx: validation L130, error L35\napi/redeem-appsumo.js: auth L16, validation L26, error L65'},
 {id:'gh-provider',title:'GitHub / LLM provider request',severity:'info',check:'provider-call',evidence:'api/generate.js:155. A fetch call has a literal HTTPS prefix matching a recognized provider.',locations:[{path:'api/generate.js',line:155}]},
 ...Array.from({length:12},(_,i)=>({id:'gh-unresolved-'+i,title:'GitHub / Empty catch context',assessment:'inconclusive',severity:'unknown',evidence:'src/App.jsx:'+(200+i),action:'Replace all catches with HTTP 500.'}))
];
test('reported Local Signal example has meaningful diagnostics for all 15 retained records, including 12 unresolved',()=>{
 const r=R.compose(fixture);
 assert.equal(r.diagnostics.length,15);
 assert.equal(new Set(r.diagnostics.map(d=>d.ref)).size,15);
 for(const d of r.diagnostics){for(const k of ['explanation','cause','impact','severity','location','action','verification'])assert.ok(d[k]?.trim(),d.ref+' '+k);}
 assert.equal(r.diagnostics.filter(x=>x.status==='Unresolved signal').length,12);
 assert.ok(r.sections[1].items.length>=12);assert.ok(r.sections[2].items.length>=12);
 assert.match(r.diagnostics.find(x=>x.ref==='E2').location,/api\/generate.js:49/);
 assert.match(r.diagnostics.find(x=>x.ref==='E3').cause,/invalid credentials/);
 assert.doesNotMatch(r.answer,/Replace all catches/);
 assert.match(r.answer,/catch L49/);assert.doesNotMatch(r.answer,/error L49/);
 assert.match(r.diagnostics.find(x=>x.ref==='E1').explanation,/not an observed error/);
});
test('all concrete risk records get impact and verification, not the first six',()=>{
 const records=Array.from({length:14},(_,i)=>({id:'gh-risk-'+i,title:'GitHub / Static module contract mismatch',severity:'warning',assessment:'risk',evidence:'Mismatch '+i,locations:[{path:'src/App.jsx',line:i+1}]}));
 const r=R.compose(records);
 assert.equal(r.sections[0].items.length,14);assert.equal(r.sections[1].items.length,14);assert.equal(r.diagnostics.length,14);
});
test('HTTP status and exception branches retain distinct locations and no raw exception or secret',()=>{
 const source=`export async function handler(req,res){
 if(!req.body)return res.status(400).json({error:"private body"});
 if(!req.headers.authorization)return res.status(401).json({});
 try{const r=await fetch("https://api.anthropic.com/v1/messages");return await r.json();}
 catch(e){return res.status(502).json({error:"private secret"});}
 }
 function x(){try{JSON.parse("private invalid")}catch(e){}}
 function y(){throw Error("private exception")}
 `;
 const found=inspectErrorPaths('api/generate.js',source);
 assert.deepEqual(found.filter(f=>f.diagnostic.kind==='http').map(f=>f.diagnostic.status),[400,401,502]);
 assert.equal(found.filter(f=>f.diagnostic.kind==='catch').length,2);
 assert.ok(found.every(f=>f.assessment==='context'));
 const report=R.compose(found);
 assert.match(report.answer,/Bad Gateway/);assert.match(report.answer,/JSON parsing/);assert.match(report.answer,/catch body is empty/);
 assert.doesNotMatch(JSON.stringify({found,report}),/private body|private secret|private invalid|private exception/);
 assert.ok(describeContext([{path:'api/generate.js',source}],[]).files[0].includes('catch L'));
});
test('a browser status property and comments do not become server HTTP error branches',()=>{
 const s='// res.status(500)\nfunction x(res){return res.status(500)}';
 assert.equal(inspectErrorPaths('src/App.jsx',s).length,0);
});
test('HTTP failures from website status evidence are decoded without claiming root cause',()=>{
 const r=R.compose([{id:'links',title:'Sample internal links',severity:'warning',evidence:'https://example.test/one: 404\nhttps://example.test/two: 503'}]);
 assert.match(r.diagnostics[0].explanation,/Not Found/);assert.match(r.diagnostics[0].explanation,/Service Unavailable/);
});
test('paid ranking sends only a bounded evidence selection yet returns complete local diagnostics',async()=>{
 const input=prepare({question:'Explain all',focus:'complete',case:{demo:false,github:{engine:3},findings:fixture}},{selectionBudget:1});
 assert.equal(input.findings.length,1);
 const result=await explainCase(input,{model:'mock',key:'mock',fetcher:async(url,opts)=>{
  const payload=JSON.parse(JSON.parse(opts.body).messages[0].content);
  assert.equal(payload.findings.length,1);assert.equal(payload.allFindings,undefined);
  return {ok:true,json:async()=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({priority:[payload.findings[0].ref]})}]})};
 }});
 assert.equal(result.diagnostics.length,fixture.length);
});
test('old evidence-only empty reports are recomposed on read and Russian diagnosis labels and content are localized',()=>{
 globalThis.esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const c={github:{engine:3,repository:'owner/repo',commit:'a'.repeat(40)},findings:fixture};
 const old={reportMode:'evidence-only',answer:'Old',sections:[{items:[]},{items:[]},{items:[]},{items:[]}]};
 const html=globalThis.XPlainGuided.reportMarkup(old,c);
 assert.equal((html.match(/class="gd-diagnosis"/g)||[]).length,fixture.length);
 assert.match(html,/Complete diagnostic breakdown/);
 assert.equal(globalThis.XPlainI18n.translate('Explanation','ru'),'Расшифровка');
 assert.match(globalThis.XPlainI18n.translate(R.compose(fixture).diagnostics.find(x=>x.ref==='E3').cause,'ru'),/неверный ключ/);
 assert.equal(old.answer,'Old');
});
import {sourceParseFailure} from '../lib/source-parser.js';
test('parser rejection provides line and column without embedding code or error text',()=>{
 const rejection=sourceParseFailure('const first=1;\nconst = "private source"', 'src/App.jsx');
 assert.equal(rejection.line,2);assert.ok(rejection.column>0);
 assert.equal(sourceParseFailure('const valid=1','src/App.jsx'),null);
 assert.equal(sourceParseFailure('const x: string = "value"','src/App.ts'),null);
});
