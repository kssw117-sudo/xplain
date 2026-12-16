/* Browser-only case archive. The AI API receives only the selected evidence. */
(function(root){
 'use strict';
 const CASES='xplain-cases-v1',WORKSPACE='xplain-workspace-v2',MAX_CASES=12,MAX_ANALYSES=10;
 const views=new Set(['overview','evidence','intelligence','history']);
 function id(){return root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
 function load(storage){
  let cases=[],state={};
  try{const data=JSON.parse(storage.getItem(CASES)||'[]');if(Array.isArray(data))cases=data.filter(c=>c&&c.demo===false&&Array.isArray(c.findings)).slice(0,MAX_CASES).map(c=>({...c,archiveId:typeof c.archiveId==='string'?c.archiveId:id(),analyses:Array.isArray(c.analyses)?c.analyses.filter(a=>typeof a?.answer==='string'&&typeof a.question==='string').slice(0,MAX_ANALYSES):[],draftQuestion:typeof c.draftQuestion==='string'?c.draftQuestion.slice(0,800):''}));}catch{}
  try{const data=JSON.parse(storage.getItem(WORKSPACE)||'{}');if(data&&typeof data==='object')state=data;}catch{}
  const selected=state.selected===null?null:cases.find(c=>c.archiveId===state.selected)||cases[0]||null;
  return {cases,selected,view:views.has(state.view)?state.view:'overview',url:typeof state.url==='string'?state.url:selected?.url||''};
 }
 function save(storage,cases,selected,view,url){try{storage.setItem(CASES,JSON.stringify(cases.slice(0,MAX_CASES)));storage.setItem(WORKSPACE,JSON.stringify({selected:selected?.demo?null:selected?.archiveId||null,view:views.has(view)?view:'overview',url:String(url||'').slice(0,2048)}));return true;}catch{return false;}}
 function newCase(c){return {...c,archiveId:id(),analyses:[],draftQuestion:''};}
 function record(c,question,answer,created=new Date().toISOString()){c.analyses=[{question,answer,created},...(c.analyses||[])].slice(0,MAX_ANALYSES);c.draftQuestion=question;return c;}
 function evidence(c){return {demo:c.demo,url:c.url,finalUrl:c.finalUrl,findings:c.findings,...(c.github?{github:{engine:c.github.engine||null,mode:c.github.mode||'surface'}}:{})};}
 root.XPlainWorkspace={CASES,WORKSPACE,MAX_CASES,MAX_ANALYSES,load,save,newCase,record,evidence};
})(globalThis);
