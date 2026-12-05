// Deterministic cases. An observed conflict does not establish causation.
export function investigate({findings,crawl,sitemapURLs=[]}) {
  const cases=[];
  const identity=findings.find(f=>f.id==='identity'&&f.severity==='warning');
  if(identity)cases.push({code:'XP-001',title:'Domain identity conflict',evidenceIds:['identity','redirect','canonical','sitemap-host'],certainty:'observed conflict',nextStep:'Confirm preferred hostname, then align redirects, canonical and sitemap. Re-scan to verify consistency.'});
  const listed=new Set();for(const raw of sitemapURLs){try{const u=new URL(raw);u.hash='';listed.add(u.href)}catch{}}
  const conflicts=[...new Set((crawl?.pages||[]).filter(p=>p.html&&p.noindex&&p.status>=200&&p.status<300&&listed.has(p.url)).map(p=>p.url))];
  if(conflicts.length){findings.push({id:'sitemap-noindex',severity:'warning',title:'XP-002 — Sitemap and noindex conflict',evidence:conflicts.join('\n'),action:'Confirm whether these pages should be indexed. Remove noindex only if appropriate, or remove the URLs from the sitemap. Re-scan; Google indexing is still unverified.'});cases.push({code:'XP-002',title:'Sitemap and noindex conflict',evidenceIds:['sitemap-noindex','sitemap','crawl-noindex'],certainty:'observed conflict',nextStep:'Confirm intended indexability, correct the inconsistent signal and re-scan.'});}
  return cases;
}
