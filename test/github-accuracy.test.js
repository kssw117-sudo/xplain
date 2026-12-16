import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectVerified} from '../lib/investigation-engine.js';
import {inspectModuleContracts,inspectStaticAssets} from '../lib/repository-context.js';
import {prepare,explainCase} from '../lib/intelligence.js';
import '../public/evidence-report.js';
const R=globalThis.XPlainEvidenceReport;
const inspect=s=>inspectVerified('public/app.js',s).facts;
const risk=s=>inspect(s).filter(f=>f.assessment==='risk');
test('non-DOM innerHTML and dead branches are not a supported HTML risk',()=>{
 const f=inspect('const model={};model.innerHTML=location.hash;');
 assert.equal(f.some(x=>x.assessment==='risk'),false);
 assert.ok(f.some(x=>x.assessment==='inconclusive'&&x.title.includes('receiver')));
 assert.equal(risk('if(false){document.querySelector("#x").innerHTML=location.hash;}').length,0);
 assert.equal(risk('const text="document.querySelector().innerHTML=location.hash";').length,0);
});
test('actual document selector, alias and simple selector wrapper keep the concrete path',()=>{
 const s='const $=q=>document.querySelector(q);const e=$("#x");const value=location.hash;e.innerHTML=value;';
 const r=risk(s);assert.equal(r.length,1);assert.ok(r[0].impact&&r[0].verification);
 assert.equal(risk('const e=document.querySelector("#x");e.innerHTML=location.hash;').length,1);
 assert.equal(risk('const e=document.querySelector("#x");e.textContent=location.hash;').length,0);
 assert.equal(risk('function f(document){document.querySelector("#x").innerHTML=location.hash;}').length,0);
});
test('named import mismatch requires parsed source and explicit complete exports',()=>{
 const files=[{path:'api/run.js',source:'import {missing} from "../lib/helper.js";'},{path:'lib/helper.js',source:'export function run(){};'}];
 const r=inspectModuleContracts(files);
 assert.equal(r.results.length,1);assert.equal(r.results[0].check,'module-contract');
 assert.equal(r.results[0].assessment,'risk');
 assert.deepEqual(r.results[0].locations.map(x=>x.path),['api/run.js','lib/helper.js']);
 for(const source of ['export function missing(){}','export * from "./other.js";','module.exports={run(){}}','broken syntax !!'])assert.equal(inspectModuleContracts([files[0],{...files[1],source}]).results.length,0);
 assert.equal(inspectModuleContracts(files.slice(0,1)).results.length,0);
});
test('default export and aliased re-export are valid module contracts',()=>{
 const files=[{path:'main.js',source:'import x,{z as y} from "./helper.js";'},{path:'helper.js',source:'export default 1;export {foo as z} from "./else.mjs";'}];
 const r=inspectModuleContracts(files);assert.equal(r.checked,1);assert.equal(r.matched,1);assert.equal(r.results.length,0);
});
test('only static no-build asset links with complete tree produce missing-file risk',()=>{
 const reviewed=[{path:'vercel.json',source:'{"outputDirectory":"public","buildCommand":null}'},{path:'public/index.html',source:'<!-- <script src="./ghost.js"></script> -->\n<script>const example=\'<link rel="stylesheet" href="./ghost.css">\';</script>\n<script defer src="./app.js?v=2"></script>\n<link href="/ok.css" rel="stylesheet">\n<script src="https://example.com/missing.js"></script>'}];
 const paths=['public/index.html','public/ok.css','vercel.json'];
 const f=inspectStaticAssets(reviewed,paths,{treeComplete:true});assert.equal(f.filter(x=>x.assessment==='risk').length,1);assert.match(f[0].evidence,/public\/app.js/);assert.equal(f[0].locations[0].line,3);
 assert.equal(inspectStaticAssets(reviewed,paths,{treeComplete:false}).length,0);
 assert.equal(inspectStaticAssets([{...reviewed[0],source:'{"outputDirectory":"public","buildCommand":"npm run build"}'},reviewed[1]],paths,{treeComplete:true}).length,0);
 assert.equal(inspectStaticAssets([{...reviewed[0],source:'{"outputDirectory":"public","buildCommand":null,"rewrites":[{}]}'},reviewed[1]],paths,{treeComplete:true}).length,0);
 assert.equal(inspectStaticAssets(reviewed,[...paths,'public/app.js'],{treeComplete:true}).filter(x=>x.assessment==='risk').length,0);
});
const facts=[
 {id:'gh-a',title:'GitHub / Expected optional fallback',assessment:'expected',severity:'info',evidence:'Optional configuration is allowed to be absent.',action:'Preserve fallback.'},
 {id:'gh-b',title:'GitHub / Module contract mismatch',assessment:'risk',severity:'warning',evidence:'A named import is absent in the parsed target.',action:'Verify matching exports.',impact:'Native ESM linking may fail.',verification:'Run a module-link test.',locations:[{path:'api/run.js',line:4}]},
 {id:'gh-c',title:'GitHub / Empty catch',assessment:'inconclusive',severity:'info',evidence:'Purpose unknown.',action:'Replace all catches with HTTP 500.'},
 {id:'gh-d',title:'GitHub / Coverage and limitations',assessment:'context',severity:'info',evidence:'Sample only.'}
];
function input(){return prepare({case:{demo:false,github:{engine:3},findings:facts},question:'Assess reliability',focus:'complete'});}
test('evidence-only composed report excludes unresolved repair and separates observed facts from consequences',()=>{
 const report=R.compose(facts);assert.equal(report.reportMode,'evidence-only');
 assert.ok(report.sections[0].items.some(x=>x.refs.includes('E2')));
 assert.match(report.sections[1].items[0].text,/may fail/);
 assert.ok(report.sections[2].items.some(x=>x.text.includes('api/run.js:4')));
 assert.ok(!report.answer.includes('HTTP 500'));assert.ok(!report.answer.includes('No source repair is justified'));
});
test('no supported risk does not become fabricated repair, legacy records require recollection',()=>{
 const r=R.compose([facts[0],facts[2]]);assert.match(r.answer,/No source repair is justified/);assert.ok(!r.answer.includes('HTTP 500'));
 const legacy=R.compose(facts,{legacy:true});assert.match(legacy.answer,/Collect a fresh Deep/);assert.ok(!legacy.answer.includes('Native ESM linking may fail'));
});
test('ranking schema accepts only unique references, no new claims even if citation is valid',()=>{
 const f=input().findings;
 assert.deepEqual(R.validateRanking('{"priority":["E2","E1"]}',f),['E2','E1']);
 for(const bad of [{priority:['E2'],text:'Authentication broken'},{priority:['E99']},{priority:['E2','E2']},{priority:['E2'],nextSteps:['Delete code']},{priority:[{ref:'E2',text:'False'}]},{priority:[]}])assert.throws(()=>R.validateRanking(JSON.stringify(bad),f));
});
test('AI prioritization composes from real case evidence and ignores free-text false claims',async()=>{
 const f=input();
 for(const [obj,mode] of [[{priority:['E3','E2']},'ai-ranked'],[{priority:['E2'],text:'Your account has been hacked'},'evidence-fallback']]){
  const r=await explainCase(f,{key:'fixture',model:'fixture',fetcher:async(url,opts)=>{
   const body=JSON.parse(opts.body);assert.match(body.system,/Return ONLY a JSON object/);assert.equal(body.max_tokens,1200);
   return {ok:true,json:async()=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(obj)}]})};
  }});
  assert.equal(r.reportMode,mode);assert.ok(!r.answer.includes('account has been hacked'));assert.ok(!r.answer.includes('HTTP 500'));assert.ok(r.answer.includes('Verify matching exports'));
 }
});
test('case classification recognizes old GitHub records even without metadata; old risk is not promoted',()=>{
 const p=prepare({question:'Review',case:{demo:false,findings:facts},focus:'complete'});assert.equal(p.reportKind,'repository-evidence');assert.equal(p.legacy,true);assert.equal(p.findings.find(f=>f.ref==='E2').assessment,'inconclusive');
});
import {parseSource} from '../lib/source-parser.js';
import {collectDeep} from '../lib/github-deep.js';
test('JSX syntax is parsed; ordinary React interpolation is not a raw HTML vulnerability',()=>{
 const p='src/App.jsx';
 const safe='export default function App(){const value=location.hash;return <main>{value}</main>}';
 const unsafe='export default function App(){const value=location.hash;return <main dangerouslySetInnerHTML={{__html:value}}/>}';
 const custom='export default function App(){const value=location.hash;return <Custom dangerouslySetInnerHTML={{__html:value}}/>}';
 assert.ok(parseSource(safe,{path:p}));
 assert.equal(inspectVerified(p,safe).facts.filter(x=>x.assessment==='risk').length,0);
 assert.ok(inspectVerified(p,unsafe).facts.some(x=>x.title.includes('React raw HTML')&&x.assessment==='risk'));
 assert.ok(inspectVerified(p,custom).facts.some(x=>x.title.includes('receiver unresolved')&&x.assessment==='inconclusive'));
 assert.equal(parseSource('const x: string = "a"',{path:'src/x.ts'}),null);
});
test('enhanced deep mode reads and parses large JSX entry while keeping the size ceiling',async()=>{
 const sha='a'.repeat(40),tree='b'.repeat(40),src='/*'+('x'.repeat(100000))+'*/\nexport default function App(){return <main>{1}</main>;}';
 const files={'package.json':'{"dependencies":{}}','src/App.jsx':src,'src/TooLarge.jsx':'/*'+'x'.repeat(181000)+'*/'};
 const reply=data=>({ok:true,status:200,text:async()=>JSON.stringify(data)});
 const r=await collectDeep('owner/repo',{enhanced:true,fetcher:async(url)=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/owner/repo'))return reply({private:false,default_branch:'main'});
  if(u.pathname.endsWith('/commits/main'))return reply({sha,commit:{tree:{sha:tree}}});
  if(u.pathname.includes('/git/trees/'))return reply({tree:Object.keys(files).map(path=>({path,type:'blob'})),truncated:false});
  if(u.pathname.endsWith('/commits'))return reply([{sha}]);
  const path=u.pathname.split('/contents/')[1],source=files[path];
  return reply({type:'file',encoding:'base64',size:Buffer.byteLength(source),content:Buffer.from(source).toString('base64')});
 }});
 assert.equal(r.coverage.sampled,1);assert.equal(r.coverage.eligible,2);assert.ok(r.findings.some(f=>f.title.includes('syntax inspection')&&f.evidence.includes('src/App.jsx')));
 assert.ok(!r.findings.some(f=>f.title.includes('syntax inspection')&&f.evidence.includes('TooLarge')));
});
import '../public/guided.js';
test('guided report renders pinned evidence links and marks earlier assessments unresolved',()=>{
 globalThis.esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const caseData={github:{engine:3,repository:'owner/repo',commit:'a'.repeat(40),coverage:{sampled:2,eligible:3,parsed:2}},findings:facts};
 const evidence=globalThis.XPlainGuided.evidenceMarkup(caseData);
 assert.match(evidence,/Supported risks/);assert.match(evidence,/https:\/\/github.com\/owner\/repo\/blob\/a{40}\/api\/run.js#L4/);
 assert.match(evidence,/Conditional consequence/);assert.match(evidence,/2 parsed/);
 const html=globalThis.XPlainGuided.reportMarkup(R.compose(facts),caseData);assert.match(html,/NO AI CREDITS USED/);assert.match(html,/Native ESM linking may fail/);
 const old=globalThis.XPlainGuided.evidenceMarkup({...caseData,github:{...caseData.github,engine:2}});
 assert.match(old,/Recollect Deep evidence/);assert.ok(!old.includes('02 / Supported risks'));
});
