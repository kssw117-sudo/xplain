import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectVerified,assessLegacy,npmInventory,inspectDependencies,compareSignals} from '../lib/investigation-engine.js';
import {collectDeep} from '../lib/github-deep.js';
import {prepare} from '../lib/intelligence.js';
const scan=s=>inspectVerified('public/app.js',s).facts;
const risks=f=>f.filter(x=>x.assessment==='risk');
test('finds concrete URL-to-HTML paths through constants and simple return wrappers',()=>{
 const s='const wrap=v=>`<p>${v}</p>`;\nconst input=location.hash;\nconst markup=wrap(input);\ndocument.querySelector("#x").innerHTML=markup;';
 const r=risks(scan(s));assert.equal(r.length,1);assert.equal(r[0].check,'html-flow');assert.deepEqual(new Set(r[0].locations.map(x=>x.line)),new Set([1,2,3,4]));assert.match(r[0].evidence,/browser URL hash/);assert.match(r[0].evidence,/not tested/);
});
test('recognizes DOM source and additional HTML sinks, without treating code strings as execution',()=>{
 const r=risks(scan('const v=document.querySelector("#x").value;\ndocument.querySelector("#x").insertAdjacentHTML("beforeend",v);\ndocument.write(window.location.search);\nconst text="el.innerHTML=location.hash"; // el.innerHTML=location.hash'));
 assert.equal(r.length,2);assert.ok(r.every(x=>x.check==='html-flow'));assert.ok(r.some(x=>x.evidence.includes('DOM input value')));
});
test('literal templates, actual escaping calls, shadowed global and reassigned aliases are not promoted to risks',()=>{
 const s='const esc=v=>String(v).replace(/[&<>]/g,c=>"x");\nel.innerHTML=`<p>${esc(location.hash)}</p>`;\nel.innerHTML="<p>fixed</p>";\nlet a=location.hash;a="fixed";el.innerHTML=a;';
 assert.equal(risks(scan(s)).length,0);assert.equal(risks(scan('function f(location){el.innerHTML=location.hash}')).length,0);
});
test('a rejected or unresolved lexical marker is not a confirmed issue',()=>{
 for(const title of ['GitHub / HTML rendering investigation','GitHub / Empty catch context','GitHub / Possible embedded credential']){const f=assessLegacy({title,severity:'warning',action:'old'});assert.equal(f.assessment,'inconclusive');assert.equal(f.severity,'info');}
 assert.equal(assessLegacy({title:'GitHub / Optional URL fallback',severity:'info'}).assessment,'expected');
});
test('recognizes observed failure branch after empty catch rather than reporting a defect',()=>{
 const r=scan('function persist(){let ok=false;try{ok=save()}catch{}if(!ok){status.textContent="Could not save";}return ok;}');
 assert.equal(risks(r).length,0);assert.ok(r.some(x=>x.assessment==='protected'&&x.check==='fallback-status'));
 assert.equal(scan('let ok=true;try{ok=save()}catch{}if(!ok){status.textContent="failed"}').some(x=>x.check==='fallback-status'),false);
});
test('credential-shaped string is retained only as a redacted risk observation',()=>{
 const value='ghp_'+'a'.repeat(30);const r=scan(`const key='${value}';`);assert.ok(r.some(x=>x.check==='credential-literal'));assert.ok(!JSON.stringify(r).includes(value));assert.equal(inspectVerified('test/fixture.test.js',`const key='${value}'`).facts.length,0);
});
test('relative import matching requires complete tree and allows common TS/JSX resolution',()=>{
 const s='import foo from "../lib/helper.js";';const p='api/run.js';assert.equal(risks(inspectVerified(p,s,{paths:[],treeComplete:true}).facts).length,1);assert.equal(risks(inspectVerified(p,s,{paths:['lib/helper.ts'],treeComplete:true}).facts).length,0);assert.equal(risks(inspectVerified(p,s,{paths:[],treeComplete:false}).facts).length,0);
});
test('provider call requires a fetch expression with known literal host, not a regex or comment',()=>{
 const s='const pattern=/webhook|stripe|lava\\.top/;const text="api.anthropic.com";fetch("https://api.anthropic.com/v1/messages",{signal:AbortSignal.timeout(1000)});';const f=inspectVerified('api/run.js',s).facts;assert.equal(f.filter(x=>x.check==='provider-call').length,1);assert.ok(f.some(x=>x.check==='request-timeout'));assert.ok(!f.some(x=>x.title.includes('Payment provider')));
});
test('HTTP status guard is a structural safeguard, not proof of correct authentication',()=>{
 const f=inspectVerified('api/run.js','function handler(req,res){if(!allowed(req))return res.status(401).json({});}').facts;assert.ok(f.some(x=>x.check==='http-guard'&&x.assessment==='protected'&&x.evidence.includes('not established')));
});
test('npm inventory uses resolved lockfile versions and never guesses a version range',()=>{
 const manifest={dependencies:{foo:'^1.0.0',bar:'2.0.0'}};assert.deepEqual(npmInventory(manifest,null).entries,[{name:'bar',version:'2.0.0',source:'manifest'}]);
 const lock={lockfileVersion:3,packages:{'':{},'node_modules/foo':{version:'1.2.3'},'node_modules/@scope/bar':{version:'2.0.0'},'node_modules/link':{link:true},'node_modules/alias':{name:'actual',version:'3.0.0'}}};const r=npmInventory(manifest,lock);assert.equal(r.entries.length,3);assert.equal(r.unresolved,1);assert.ok(r.entries.some(x=>x.name==='actual'));
});
test('OSV checks exact pairs, validates responses, preserves real IDs and paginated scope',async()=>{
 const f=await inspectDependencies({dependencies:{foo:'1.2.3',bar:'^4.0.0'}},null,{fetcher:async(url,opts)=>{assert.equal(url,'https://api.osv.dev/v1/querybatch');assert.equal(opts.redirect,'error');assert.deepEqual(JSON.parse(opts.body).queries,[{package:{ecosystem:'npm',name:'foo'},version:'1.2.3'}]);return {ok:true,text:async()=>JSON.stringify({results:[{vulns:[{id:'GHSA-test-1234'}],next_page_token:'next'}]})};}});assert.ok(f.some(x=>x.assessment==='risk'&&x.advisories.includes('GHSA-test-1234')));assert.match(f[0].evidence,/Pagination not exhausted/);
});
test('OSV failure or malformed response is inconclusive, not a clean result',async()=>{
 for(const results of [[],[{error:'invalid'}],[{vulns:[{}]}]]){const f=await inspectDependencies({dependencies:{foo:'1.2.3'}},null,{fetcher:async()=>({ok:true,text:async()=>JSON.stringify({results})})});assert.equal(f[0].assessment,'inconclusive');}
 const f=await inspectDependencies({dependencies:{foo:'^1.2.3'}},null,{fetcher:async()=>{throw Error('must not fetch');}});assert.match(f[0].evidence,/No exact versions submitted/);
});
test('regression matching compares counts and not unstable source line numbers',()=>{
 assert.deepEqual(compareSignals(['html-flow|risk','html-flow|risk','credential-literal|risk'],['html-flow|risk']),['html-flow|risk','credential-literal|risk']);
});
test('consolidated collector integrates parent comparison and advisories at pinned revisions',async()=>{
 const sha='a'.repeat(40),parent='c'.repeat(40),tree='b'.repeat(40),paths=['package.json','vercel.json','package-lock.json','public/app.js','api/run.js'];const reads=[];let advisory=0;
 const files={'package.json':'{"dependencies":{"foo":"^1.0.0"}}','vercel.json':'{invalid','package-lock.json':'{"lockfileVersion":3,"packages":{"node_modules/foo":{"version":"1.0.0"}}}','public/app.js':'const v=location.hash;document.querySelector("#x").innerHTML=v;','api/run.js':'const pattern=/webhook|stripe/;function handler(req,res){if(!ok)return res.status(401).json({});}'};
 const reply=data=>({ok:true,status:200,text:async()=>JSON.stringify(data)});
 const r=await collectDeep('owner/repo',{enhanced:true,fetcher:async(url,opts)=>{const u=new URL(url);if(u.origin==='https://api.osv.dev'){advisory++;return reply({results:[{vulns:[{id:'GHSA-test-1234'}]}]});}assert.equal(u.origin,'https://api.github.com');assert.equal(opts.redirect,'error');if(u.pathname.endsWith('/owner/repo'))return reply({private:false,default_branch:'main'});if(u.pathname.endsWith('/commits/main'))return reply({sha,parents:[{sha:parent}],commit:{tree:{sha:tree}},files:[{filename:'public/app.js',status:'modified',additions:1,deletions:1}]});if(u.pathname.includes('/git/trees/'))return reply({tree:paths.map(path=>({path,type:'blob'})),truncated:false});if(u.pathname.endsWith('/commits'))return reply([{sha}]);const p=u.pathname.split('/contents/')[1],rev=u.searchParams.get('ref');reads.push([p,rev]);assert.ok(rev===sha||rev===parent);const src=rev===parent?'el.textContent=location.hash;':files[p];assert.equal(typeof src,'string');return reply({type:'file',encoding:'base64',size:Buffer.byteLength(src),content:Buffer.from(src).toString('base64')});}});
 assert.equal(r.engine,3);assert.equal(advisory,1);assert.ok(reads.some(([p,rev])=>p==='public/app.js'&&rev===parent));assert.ok(r.findings.some(f=>f.assessment==='issue'&&f.title.includes('deployment configuration')));assert.ok(r.findings.some(f=>f.assessment==='risk'&&f.title.includes('Direct unescaped HTML')));assert.ok(r.findings.some(f=>f.assessment==='context'&&f.title.includes('versus parent')));assert.ok(!r.findings.some(f=>f.title.includes('Payment integration signal')));assert.ok(r.findings.some(f=>f.advisories?.includes('GHSA-test-1234')));assert.ok(r.findings.length<=68);assert.ok(!JSON.stringify(r).includes('el.innerHTML=v'));
});
test('AI selection retains deterministic assessment and preserves original evidence identifiers',()=>{
 const fs=[{title:'GitHub / Empty catch context',severity:'info',assessment:'inconclusive',evidence:'unresolved'},{title:'GitHub / Direct unescaped HTML data path',severity:'warning',assessment:'risk',evidence:'path'},{title:'GitHub / Coverage and limitations',severity:'info',assessment:'context',evidence:'scope'}];const p=prepare({question:'Test',focus:'complete',case:{demo:false,github:{engine:3},findings:fs}},{selectionBudget:840});assert.ok(p.findings.some(f=>f.ref==='E2'&&f.assessment==='risk'));assert.ok(p.selection.total===3);
});
