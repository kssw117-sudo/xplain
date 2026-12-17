/* Shared report composer: references select existing records, not generated claims.
 * Loaded in browser and server. No network, source execution or provider calls. */
(function(root){
'use strict';
const statuses=new Set(['issue','risk','protected','expected','inconclusive','context']);
const clip=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const isRepositoryFinding=f=>/^gh-/.test(f?.id||'')||/^GitHub\s*\//i.test(f?.title||'');
const isRepositoryCase=c=>Boolean(c?.github||(Array.isArray(c?.findings)&&c.findings.some(isRepositoryFinding)));
function assessment(f){
 if(statuses.has(f?.assessment))return f.assessment;
 if(isRepositoryFinding(f))return ['warning','error','unknown'].includes(f?.severity)?'inconclusive':'context';
 return ['error','warning'].includes(f?.severity)?'risk':f?.severity==='unknown'?'inconclusive':'context';
}
function records(findings,{legacy=false,preserveRefs=false}={}){
 return (Array.isArray(findings)?findings:[]).slice(0,80).map((f,i)=>{
  const ref=preserveRefs&&/^E[1-9]\d*$/.test(f?.ref||'')?f.ref:'E'+(i+1);
  let a=assessment(f);
  if(legacy&&isRepositoryFinding(f)&&['risk','issue','protected'].includes(a))a='inconclusive';
  const locations=Array.isArray(f?.locations)?f.locations.filter(x=>x&&typeof x.path==='string'&&/^[\w./@-]{1,150}$/.test(x.path)&&!x.path.split('/').some(p=>p==='.'||p==='..'||!p)&&Number.isSafeInteger(x.line)&&x.line>0).slice(0,4):[];
  return {ref,title:clip(f?.title,200),assessment:a,evidence:clip(f?.evidence,1800),action:clip(f?.action,500),impact:clip(f?.impact,450),verification:clip(f?.verification,450),locations,check:clip(f?.check,60)};
 });
}
const focusPatterns={security:/security|credential|injection|html|cors|dynamic|environment|authorization|access|control/i,architecture:/architecture|module|configuration|syntax|package|dependenc|relationship|static entry/i,reliability:/error|catch|timeout|network|test|performance|control|payment|LLM|provider/i,seo:/canonical|redirect|robots|sitemap|search index|SEO|metadata/i};
function matchesFocus(f,focus){return Boolean(Object.hasOwn(focusPatterns,focus)&&focusPatterns[focus].test((f?.title||'')+' '+(f?.check||'')));}
function focusPriority(findings,focus){return records(findings).filter(f=>matchesFocus(f,focus)).map(f=>f.ref);}
const groupRank={issue:0,risk:1,protected:2,expected:3,context:4,inconclusive:5};
function compose(findings,{priority=[],legacy=false,mode='evidence-only',selection=null,preserveRefs=false}={}){
 const original=records(findings,{legacy,preserveRefs});
 const index=new Map(priority.map((ref,i)=>[ref,i]));
 const ordered=[...original].sort((a,b)=>groupRank[a.assessment]-groupRank[b.assessment]||(index.get(a.ref)??999)-(index.get(b.ref)??999));
 const actionable=ordered.filter(f=>['issue','risk'].includes(f.assessment));
 const controls=ordered.filter(f=>['protected','expected'].includes(f.assessment));
 const contextual=ordered.filter(f=>f.assessment==='context').sort((a,b)=>(index.get(a.ref)??999)-(index.get(b.ref)??999)||Number(!/module contract|static entry|dependency advisory|provider request|implementation control|module relationships/i.test(a.title))-Number(!/module contract|static entry|dependency advisory|provider request|implementation control|module relationships/i.test(b.title)));
 const uncertain=ordered.filter(f=>f.assessment==='inconclusive');
 const item=(text,f)=>({text,refs:f?[f.ref]:[]});
 const loc=f=>f.locations.length?' ['+f.locations.map(x=>x.path+':'+x.line).join(', ')+']':'';
 const observations=[...actionable.slice(0,6),...controls.slice(0,2),...(!actionable.length?contextual.slice(0,3):[])].map(f=>item(`${f.title.replace(/^GitHub \/ /,'')}: ${f.evidence}${loc(f)}`,f));
 if(!observations.length)observations.push(item('No supported observation is available in the selected evidence. The investigation is inconclusive.'));
 const hypotheses=actionable.filter(f=>f.impact).slice(0,6).map(f=>item(f.impact,f));
 const nextSteps=actionable.slice(0,6).flatMap(f=>f.action?[item(f.action+(f.verification?' Verification: '+f.verification:'')+loc(f),f)]:[]);
 if(!actionable.length)nextSteps.push(item('No source repair is justified by the selected evidence. Verify unresolved or unreviewed behavior before changing the code.'));
 const limitations=[item('Read-only source review, not a runtime, deployment or full security audit. Records are from the submitted case; their provenance is not independently authenticated by the report composer.')];
 if(legacy)limitations.push(item('Earlier GitHub evidence: previous risk classifications are not reused as current conclusions. Collect a fresh Deep investigation to use the new checks.'));
 if(uncertain.length)limitations.push(item(`${uncertain.length} unresolved record(s) in the selected set; not promoted to defects.`));
 for(const f of original.filter(f=>/coverage and limitations|dependency advisory lookup unavailable|unsupported or unparsed source|evidence retention limit|parent revision comparison/i.test(f.title)).slice(0,5))limitations.push(item(f.evidence,f));
 if(actionable.length>6)limitations.push(item('Additional actionable records remain in the case verdict and evidence archive; this report displays the first six.'));
 if(selection&&selection.included<selection.total)limitations.push(item('Only the selected records were provided for prioritization; omitted records are not interpreted here.'));
 if(mode==='evidence-fallback')limitations.push(item('The AI ranking response was invalid. A deterministic report was returned instead; the original attempt may still count against the shared budget.'));
 const sections=[{title:'OBSERVATIONS',items:observations},{title:'CONDITIONAL CONSEQUENCES',items:hypotheses},{title:'RESOLUTION & VERIFICATION',items:nextSteps},{title:'LIMITATIONS',items:limitations}];
 const header=mode==='ai-ranked'?'AI-prioritized evidence report — statements reproduced from submitted evidence.':mode==='evidence-fallback'?'Evidence-only fallback — AI ranking was not accepted.':'Evidence-only report — no model generation.';
 const answer=[header,...sections.map(s=>s.title+'\n'+(s.items.map(i=>'• '+i.text+(i.refs.length?' ['+i.refs.join(', ')+']':'')).join('\n')||'None established.')),'EVIDENCE KEY\n'+original.map(f=>f.ref+' — '+f.title).join('\n')].join('\n\n');
 return {answer,sections,reportMode:mode,...(selection?{selection}:{})};
}
function validateRanking(raw,findings){
 const fenced=String(raw).trim().match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\x60``$/i);
 const obj=JSON.parse(fenced?fenced[1]:raw);
 const allowed=new Set(findings.map(f=>f.ref));
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length!==1||!Array.isArray(obj.priority)||obj.priority.length===0||obj.priority.length>12||new Set(obj.priority).size!==obj.priority.length||obj.priority.some(ref=>typeof ref!=='string'||!allowed.has(ref)))throw Error('Invalid evidence ranking');
 return obj.priority;
}
root.XPlainEvidenceReport=Object.freeze({records,assessment,isRepositoryFinding,isRepositoryCase,matchesFocus,focusPriority,compose,validateRanking});
})(globalThis);
