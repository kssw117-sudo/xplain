import test from 'node:test';
import assert from 'node:assert/strict';
import {scan,parseHTML,canonicalSignal} from '../lib/scan.js';
import {crawlSite,crawlPolicy,crawlURL} from '../lib/crawl.js';
const origin='https://example.com';
const page=(url,body,status=200,type='text/html')=>({url,body,status,headers:{'content-type':type},chain:[{url,status}]});
test('robots policy conservatively blocks disallowed paths, delay and unavailable policy',()=>{
 const p=crawlPolicy({status:200,body:'User-agent: *\nDisallow: /private*\nAllow: /private/open\nUser-agent: OtherBot\nDisallow: /public'});
 assert.equal(p.allowed(origin+'/private/open'),false);assert.equal(p.allowed(origin+'/public'),true);
 assert.equal(crawlPolicy({status:200,body:'User-agent: *\nCrawl-delay: 2'}).allowed(origin+'/a'),false);
 assert.equal(crawlPolicy({error:'network'}).allowed(origin+'/a'),false);
 assert.equal(crawlPolicy({status:404}).allowed(origin+'/a'),true);
});
test('discovery rejects external origins, queries, sensitive actions and assets',()=>{for(const x of ['https://other.com/','/a?x=1','/logout','/a.pdf','/a%2fb'])assert.equal(crawlURL(x,origin,origin),null);assert.equal(crawlURL('/a#anchor',origin,origin),origin+'/a')});
test('crawl enforces page limit and depth, filters blocked paths, preserves failures',async()=>{
 const root=page(origin+'/', '<a href="/a">A</a><a href="/b">B</a><a href="/private">Private</a>');const calls=[];
 const r=await crawlSite({page:root,html:parseHTML(root.body),robots:{status:200,body:'User-agent: *\nDisallow: /private'},fetcher:async u=>{calls.push(u);if(u.endsWith('/b'))throw Error('timeout');return page(u,'<a href="/c">C</a><a href="/d">D</a>')},parseHTML,canonicalSignal,remaining:()=>44000,maxPages:4,maxDepth:2});
 assert.equal(r.pages.length,4);assert.equal(r.skipped,1);assert.equal(r.pending,1);assert.equal(r.pages.find(x=>x.url===origin+'/b').error,'timeout');assert.ok(calls.every(x=>!x.includes('private')));assert.ok(r.pages.every(x=>x.depth<=2));
});
test('end-to-end scan discovers duplicates and sitemap/noindex conflict with indexing unverified',async()=>{
 const root='<title>Shared</title><meta name="description" content="Same"><a href="/a">A</a><a href="/b">B</a>';
 const result=await scan(origin+'/',{fetcher:async u=>{if(u.endsWith('/robots.txt'))return page(u,'User-agent: *',200,'text/plain');if(u.endsWith('/sitemap.xml'))return page(u,`<urlset><url><loc>${origin}/a</loc></url></urlset>`,200,'application/xml');if(u.endsWith('/a'))return page(u,'<title>Shared</title><meta name="description" content="Same"><meta name="robots" content="noindex">');if(u.endsWith('/b'))return page(u,'Not found',404);return page(u,root)}});
 const f=id=>result.findings.find(x=>x.id===id);assert.equal(f('duplicate-title').severity,'warning');assert.equal(f('duplicate-description').severity,'warning');assert.equal(f('links').severity,'warning');assert.equal(f('sitemap-noindex').severity,'warning');assert.equal(f('index').severity,'unknown');assert.equal(result.investigations[0].code,'XP-002');
});
test('robots unavailable skips additional pages and coverage is unknown',async()=>{const r=await scan(origin+'/',{fetcher:async u=>{if(u.endsWith('robots.txt'))throw Error('timeout');if(u.endsWith('sitemap.xml'))return page(u,'',404);assert.equal(u,origin+'/');return page(u,'<a href="/extra">Extra</a>')}});assert.equal(r.crawl.pages.length,1);assert.equal(r.findings.find(f=>f.id==='crawl').severity,'unknown')});
