import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectVerified} from '../lib/investigation-engine.js';
import {collectDeep} from '../lib/github-deep.js';
import {prepare,explainCase} from '../lib/intelligence.js';
import {selectEvidence} from '../lib/analysis-selection.js';
import '../public/evidence-report.js';
import '../public/guided.js';

const R=globalThis.XPlainEvidenceReport;
const findings=[
 {id:'gh-one',ref:'E99',title:'GitHub / Module contract mismatch',assessment:'risk',severity:'warning',evidence:'Module contract evidence.',action:'Check export.',locations:[null,{path:'main.js',line:3}]},
 {id:'gh-two',ref:'E99',title:'GitHub / Credential-shaped literal',assessment:'risk',severity:'warning',evidence:'Credential format observed.',action:'Check whether active.'},
 {id:'gh-three',title:'GitHub / Coverage and limitations',severity:'info',assessment:'context',evidence:'Bounded sample.'}
];
const reportInput=()=>({question:'Review security',focus:'security',case:{demo:false,github:{engine:3},findings}});
test('submitted refs never override original archive indexes, even if duplicated',()=>{
 const records=R.records(findings);
 assert.deepEqual(records.map(f=>f.ref),['E1','E2','E3']);
 assert.deepEqual(records[0].locations,[{path:'main.js',line:3}]);
 const input=prepare(reportInput());
 assert.deepEqual(input.findings.map(f=>f.ref),['E1','E2','E3']);
 assert.throws(()=>R.validateRanking('{"priority":["E99"]}',input.findings));
 assert.ok(R.compose(findings).answer.includes('E1 — GitHub / Module contract mismatch'));
});
test('selected evidence refs are retained through the paid response and invalid-ranking fallback',async()=>{
 const input=prepare(reportInput(),{selectionBudget:1});
 assert.deepEqual(input.findings.map(f=>f.ref),['E2']);
 for(const [ranking,mode] of [[['E2'],'ai-ranked'],[['E1'],'evidence-fallback']]){
  const result=await explainCase(input,{key:'mock',model:'mock',fetcher:async()=>({ok:true,json:async()=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({priority:ranking})}]})})});
  assert.equal(result.reportMode,mode);
  assert.ok(result.sections[0].items.some(x=>x.refs.includes('E2')));
  assert.ok(result.answer.includes('E1 —'));
  assert.equal(result.diagnostics.length,3);
  assert.match(result.answer,/All retained records are explained locally/);
 }
});
test('local report prioritizes the selected goal without hiding other risks or using AI',()=>{
 const sec=R.compose(findings,{priority:R.focusPriority(findings,'security')});
 const arch=R.compose(findings,{priority:R.focusPriority(findings,'architecture')});
 assert.deepEqual(sec.sections[0].items[0].refs,['E2']);
 assert.deepEqual(arch.sections[0].items[0].refs,['E1']);
 assert.ok(sec.sections[0].items.some(x=>x.refs.includes('E1')));
 assert.equal(sec.reportMode,'evidence-only');
});
test('invalid repository focus defaults to the bounded complete selection',()=>{
 const p=prepare({...reportInput(),focus:'invalid'}, {selectionBudget:1});
 assert.equal(p.selection.focus,'complete');assert.equal(p.findings.length,1);
});
test('equal-severity records relevant to the chosen goal survive a tight evidence budget',()=>{
 const f=R.records(findings);
 assert.equal(selectEvidence(f,'security',1).findings[0].ref,'E2');
 assert.equal(selectEvidence(f,'architecture',1).findings[0].ref,'E1');
});
test('root-level React and browser JS are checked without relying on a public directory convention',()=>{
 const jsx='export default function App(){return <main dangerouslySetInnerHTML={{__html:location.hash}}/>}';
 assert.ok(inspectVerified('App.jsx',jsx).facts.some(f=>f.check==='html-flow'&&f.assessment==='risk'));
 assert.ok(inspectVerified('app.js','document.querySelector("main").innerHTML=location.hash').facts.some(f=>f.check==='html-flow'&&f.assessment==='risk'));
 assert.equal(inspectVerified('App.jsx','export default function App(){return <main>{location.hash}</main>}').facts.filter(f=>f.assessment==='risk').length,0);
});
test('literal short-circuit and loop branches are not reported as executable data paths',()=>{
 const sink='document.querySelector("main").innerHTML=location.hash';
 for(const source of ['false && ('+sink+')','true || ('+sink+')','1 ?? ('+sink+')','if(0){'+sink+'}','for(;false;){'+sink+'}']){
  assert.equal(inspectVerified('public/app.js',source).facts.filter(f=>f.assessment==='risk').length,0,source);
 }
 assert.ok(inspectVerified('public/app.js','true && ('+sink+')').facts.some(f=>f.assessment==='risk'));
 assert.ok(inspectVerified('public/app.js','null ?? ('+sink+')').facts.some(f=>f.assessment==='risk'));
});
test('shadowed function-expression names are not treated as browser globals',()=>{
 const s='const f=function document(){document.querySelector("main").innerHTML=location.hash};';
 assert.equal(inspectVerified('public/app.js',s).facts.filter(f=>f.assessment==='risk').length,0);
});
const sha='a'.repeat(40),tree='b'.repeat(40);
const reply=x=>({status:200,ok:true,text:async()=>JSON.stringify(x)});
test('collector rejects malformed, mismatched and non-UTF8 content; does not follow symlink blobs',async()=>{
 const files={
  'package.json':{content:Buffer.from('{}').toString('base64'),size:2},
  'app.js':{content:'!!!',size:0},
  'broken.js':{content:Buffer.from('const x=1;').toString('base64'),size:1},
  'binary.js':{content:Buffer.from([0xff]).toString('base64'),size:1},
  'valid.jsx':{content:Buffer.from('export default <main/>;').toString('base64'),size:22},
  'linked.js':{content:Buffer.from('x').toString('base64'),size:1}
 };
 files['valid.jsx'].size=Buffer.from(files['valid.jsx'].content,'base64').length;
 const seen=[];
 const r=await collectDeep('owner/repo',{enhanced:true,fetcher:async(url)=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/owner/repo'))return reply({private:false,default_branch:'main'});
  if(u.pathname.endsWith('/commits/main'))return reply({sha,commit:{tree:{sha:tree}}});
  if(u.pathname.includes('/git/trees/'))return reply({tree:Object.keys(files).map(path=>({path,type:'blob',mode:path==='linked.js'?'120000':'100644'}))});
  if(u.pathname.endsWith('/commits'))return reply([{sha}]);
  const path=u.pathname.split('/contents/')[1];seen.push(path);
  return reply({type:'file',encoding:'base64',...files[path]});
 }});
 assert.equal(r.coverage.sampled,1);assert.equal(r.coverage.parsed,1);assert.equal(r.coverage.eligible,4);
 assert.equal(r.coverage.truncated,true);
 assert.ok(!seen.includes('linked.js'));
});
test('guided and report share legacy classification, and zero parsed files are incomplete',()=>{
 globalThis.esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const all=[{title:'GitHub / Legacy issue',assessment:'risk',severity:'warning',evidence:'Prior classification.'}];
 const old=globalThis.XPlainGuided.evidenceMarkup({findings:all});
 assert.ok(!old.includes('02 / Supported risks'));
 assert.match(old,/Earlier investigation or configuration snapshot/);
 const modern=globalThis.XPlainGuided.evidenceMarkup({github:{engine:3,coverage:{sampled:2,eligible:2,parsed:0}},findings:[findings[2]]});
 assert.match(modern,/Investigation incomplete/);
 const valid=globalThis.XPlainGuided.evidenceMarkup({github:{engine:3,coverage:{sampled:2,eligible:2,parsed:2}},findings});
 assert.match(valid,/data-evidence-ref="E1"/);assert.ok(!valid.includes('data-evidence-ref="E99"'));
});
test('guided Analyze control generates a local report for each selected preset and preserves earlier reports',()=>{
 globalThis.esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const W=globalThis.W={record(c,question,answer){c.analyses=[{question,answer},...(c.analyses||[])];}};
 globalThis.aiBusy=false;globalThis.busy=false;globalThis.loginBusy=false;
 const make=()=>({hidden:false,innerHTML:'',textContent:'',dataset:{},classList:{toggle(){}},setAttribute(){},removeAttribute(){},addEventListener(name,fn){this[name]=fn;}});
 let selected='complete';const nodes=new Map(),form=make(),custom=make(),field=make();
 form.querySelector=s=>s==='input:checked'?{value:selected}:null;
 custom.querySelector=()=>field;nodes.set('.gd-form',form);nodes.set('.gd-custom',custom);
 const output=make();output.querySelector=s=>{if(!nodes.has(s))nodes.set(s,make());return nodes.get(s);};
 output.querySelectorAll=()=>[];
 const c={github:{engine:3,repository:'owner/repo',commit:'a'.repeat(40),coverage:{sampled:2,eligible:2,parsed:2}},findings,analyses:[]};
 globalThis.XPlainGuided.mount(output,c,{preview:true});
 const el=s=>output.querySelector(s);
 el('.gd-next').onclick();selected='security';form.change();assert.equal(custom.hidden,true);
 el('.gd-local').onclick();assert.equal(c.analyses.length,1);assert.match(c.analyses[0].answer,/Credential-shaped literal:[\s\S]*Module contract mismatch:/);
 el('.gd-next').onclick();selected='architecture';form.change();el('.gd-local').onclick();
 assert.equal(c.analyses.length,2);assert.match(c.analyses[0].answer,/Module contract mismatch:[\s\S]*Credential-shaped literal:/);
 el('.gd-next').onclick();selected='custom';form.change();assert.equal(custom.hidden,false);assert.equal(field.required,true);
 el('.gd-next').onclick();selected='architecture';form.change();el('.gd-local').onclick();
 assert.equal(c.analyses.length,2,'same result may be reopened, not duplicated');
});
