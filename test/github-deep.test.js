import test from 'node:test';import assert from 'node:assert/strict';import {collectDeep,inspectSource,DEEP_LIMITS} from '../lib/github-deep.js';
const sha='a'.repeat(40),tree='b'.repeat(40),secret='ghp_'+ 'A'.repeat(30);
const reply=(data,status=200)=>({status,ok:status===200,text:async()=>JSON.stringify(data)});
test('static inspection reports locations but not source or credential values',()=>{const signals=inspectSource('api/run.js',`const key='${secret}';\nfetch(url);\ntry{}catch{}\neval(input);`);assert.ok(signals.some(x=>x.id==='credential-pattern'));assert.ok(signals.some(x=>x.id==='dynamic-evaluation'));assert.ok(!JSON.stringify(signals).includes(secret));});
test('deep collection pins files, bounds sample, ignores sensitive paths, reports scope',async()=>{const paths=[];const list=['package.json','vercel.json','.env','api/secret.js','api/token.js','node_modules/a.js',...Array.from({length:20},(_,i)=>`api/handler${i}.js`),'test/a.test.js','.github/workflows/ci.yml'];const result=await collectDeep('owner/repo',{fetcher:async(url,opts)=>{const u=new URL(url);assert.equal(u.origin,'https://api.github.com');assert.equal(opts.redirect,'error');paths.push(u.pathname);if(u.pathname.endsWith('/owner/repo'))return reply({private:false,default_branch:'main'});if(u.pathname.endsWith('/commits/main'))return reply({sha,commit:{tree:{sha:tree}}});if(u.pathname.includes('/git/trees/'))return reply({tree:list.map(path=>({type:'blob',path})),truncated:false});if(u.pathname.endsWith('/commits'))return reply([{sha,commit:{message:secret}}]);assert.equal(u.searchParams.get('ref'),sha);const content=u.pathname.endsWith('.json')?'{}':`const key='${secret}'; fetch(url);`;return reply({type:'file',encoding:'base64',size:content.length,content:Buffer.from(content).toString('base64')});}});assert.equal(result.mode,'deep');assert.equal(paths.filter(p=>p.includes('/contents/')).length,DEEP_LIMITS.files);assert.ok(!paths.some(p=>/contents\/.*(?:secret|token|node_modules|\.env)/.test(p)));assert.ok(!JSON.stringify(result).includes(secret));assert.ok(result.findings.some(f=>f.id==='gh-deep-scope'&&f.evidence.includes('9/20')));});
test('private repositories rejected before tree access',async()=>{let n=0;await assert.rejects(collectDeep('owner/repo',{fetcher:async()=>{n++;return reply({private:true});}}));assert.equal(n,1);});

test('optional URL configuration fallback is informational, not a failure',()=>{
 const source="let checkoutUrl=null;\ntry{const u=new URL(env.XPLAIN_CHECKOUT_URL||'');if(configured&&u.protocol==='https:'){checkoutUrl=u.href;}}catch{}";
 const result=inspectSource('api/explain.js',source).find(f=>f.id==='empty-catch');
 assert.equal(result.severity,'info');assert.match(result.context,/null fallback/);assert.match(result.context,/do not replace with HTTP 500/);
});
test('unexplained empty catch remains a candidate for review',()=>{
 const f=inspectSource('api/pay.js','try{charge()}catch{}').find(x=>x.id==='empty-catch');assert.equal(f.severity,'warning');assert.match(f.context,/not established/);
});
test('server environment access is informational and not proof of exposure',()=>{
 const f=inspectSource('api/github.js','function handler(env=process.env){}').find(x=>x.id==='environment');assert.equal(f.severity,'info');assert.match(f.context,/Client exposure not established/);
});
test('full-line comments are ignored by lexical rules',()=>{
 assert.equal(inspectSource('api/run.js','// eval(input)\n// try{}catch{}').length,0);
});
