// Limit guided requests without changing evidence identifiers. The provider's actual
// token count remains the final authority before any paid generation.
import '../public/evidence-report.js';
const matches=(f,focus)=>globalThis.XPlainEvidenceReport.matchesFocus(f,focus);
export function selectEvidence(findings,focus,budget=6800){
 if(!['complete','security','architecture','reliability','seo','custom'].includes(focus))return null;
 const rank=f=>f.assessment==='issue'?0:f.assessment==='risk'?1:f.assessment==='protected'?3:f.assessment==='inconclusive'&&!/advisory|scope|parent revision/i.test(f.title)?8:/coverage and limitations|unsupported or unparsed|pinned repository|repository snapshot/i.test(f.title)?2:(matches(f,focus)&&['error','warning'].includes(f.severity)?1:['error','warning'].includes(f.severity)?2:/automatic context expansion|optional URL fallback/i.test(f.title)?3:matches(f,focus)?4:/syntax inspection|implementation control locations/i.test(f.title)?6:5);
 const ordered=[...findings].sort((a,b)=>rank(a)-rank(b)||Number(matches(b,focus))-Number(matches(a,focus)));let used=0;const keep=[];
 for(const f of ordered){const cost=JSON.stringify(f).length;if(used+cost<=budget||!keep.length){keep.push(f);used+=cost;}}
 return {findings:keep.sort((a,b)=>Number(a.ref.slice(1))-Number(b.ref.slice(1))),selection:{included:keep.length,total:findings.length,focus}};
}
