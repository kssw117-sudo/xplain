/* XPlain localization. Presentation only: no case mutation, no translation API. */
(function(root){
'use strict';
const LANGS=[['en','English','English'],['ru','Русский','Russian'],['ar','العربية','Arabic'],['fa','فارسی','Persian'],['es','Español','Spanish'],['fr','Français','French'],['de','Deutsch','German'],['it','Italiano','Italian'],['pt','Português','Portuguese'],['tr','Türkçe','Turkish'],['zh','中文','Chinese'],['hi','हिन्दी','Hindi'],['ja','日本語','Japanese'],['sv','Svenska','Swedish'],['no','Norsk','Norwegian'],['da','Dansk','Danish'],['fi','Suomi','Finnish'],['uk','Українська','Ukrainian'],['be','Беларуская','Belarusian'],['el','Ελληνικά','Greek']];
const codes=new Set(LANGS.map(x=>x[0])),rtl=new Set(['ar','fa']),key='xplain.ui.language.v1';
const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
const escRE=s=>s.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&');
const data=root.XPlainTranslations||{};
const compiled=new Map();
function catalog(code){
 if(compiled.has(code))return compiled.get(code);
 const map=new Map(),upper=new Map(),templates=[],fragments=[];
 for(const [raw,translated] of Object.entries(code==='ru'?{...(data[code]||{}),...(root.XPlainDiagnosticTranslations||{})}:data[code]||{})){
  if(typeof translated!=='string'||!translated.trim())continue;
  const src=norm(raw);if(!src)continue;
  if(/\{\{\d+\}\}/.test(src)){
   if(src.replace(/\{\{\d+\}\}/g,'').replace(/[^A-Za-z]/g,'').length<3)continue;
   const parts=src.split(/(\{\{\d+\}\})/g),ids=[];
   const pattern=parts.map((p,i)=>{const m=p.match(/^\{\{(\d+)\}\}$/);if(m){ids.push(m[1]);const after=parts[i+1]||'',before=parts[i-1]||'';const numeric=/^\s*(?:\/\s*$|(?:eligible|unresolved|technical|additional|declared|distinct|sampled|selected|matching|shared|function|import|try|await|source|JavaScript|modified|risk-pattern)\s+(?:files?|records?|attempts?|entries|nodes|declarations|blocks|expressions|occurrence|references)|records?\b|file\(s\)|files?\b|parsed\b|left\b|of\s|\/)/i.test(after)||/\b(?:L|SECTION \/\s*)$/.test(before);return numeric?'(\\d+)':'([\\s\\S]*?)';}return escRE(p)}).join('');
   if(ids.length)templates.push({src,translated,ids,re:new RegExp('^'+pattern+'$'),partial:new RegExp(pattern,'g')});
  }else{
   map.set(src,translated);if(/[a-z]/i.test(src))upper.set(src.toUpperCase(),translated);
   // Whole phrase substitutions only; single words are handled by exact matching.
   if(src.length>=6&&/\s/.test(src))fragments.push([src,translated]);
  }
 }
 templates.sort((a,b)=>b.src.replace(/\{\{\d+\}\}/g,'').length-a.src.replace(/\{\{\d+\}\}/g,'').length);
 fragments.sort((a,b)=>b[0].length-a[0].length);
 const result={map,upper,templates,fragments};compiled.set(code,result);return result;
}
let lang='en';try{const saved=root.localStorage?.getItem(key);if(codes.has(saved))lang=saved;}catch{}
function translate(value,code=lang,depth=0){
 if(typeof value!=='string'||code==='en'||!codes.has(code)||!value.trim()||depth>6)return value;
 const {map,upper,templates,fragments}=catalog(code),s=norm(value);
 if(map.has(s))return map.get(s);
 if(/[A-Z]/.test(s)&&s===s.toUpperCase()&&upper.has(s))return upper.get(s).toLocaleUpperCase(code);
 // Exact dynamic patterns first; only the matched placeholders are recursively localized.
 const exactTemplate=(input)=>{
  for(const t of templates){const m=input.match(t.re);if(!m)continue;
   const vals=new Map(t.ids.map((id,i)=>[id,m[i+1]]));
   return t.translated.replace(/\{\{(\d+)\}\}/g,(_,id)=>translate(vals.get(id)||'',code,depth+1));
  }
  return null;
 };
 // Preserve whitespace in evidence with multi-line source locations.
 if(value.includes('\n'))return value.split('\n').map(x=>translate(x,code,depth+1)).join('\n');
 const templated=exactTemplate(s);if(templated!==null)return templated;
 // Structured separators are independently translated (coverage, counts, status).
 if(s.includes(' · ')){
  const parts=s.split(' · '),translated=parts.map(x=>translate(x,code,depth+1));if(translated.some((x,i)=>x!==parts[i]))return translated.join(' · ');
 }
 // Preserve evidence references and source paths. Translating the title after a reference
 // or before a colon does not alter identifiers, file names, or line numbers.
 const ref=s.match(/^((?:E[1-9]\d*|0[1-9])\s*\/\s*)(.+)$/);
 if(ref)return ref[1]+translate(ref[2],code,depth+1);
 const title=s.match(/^([^:\n]+):\s+([\s\S]+)$/);
 if(title&&map.has(title[1]))return map.get(title[1])+': '+translate(title[2],code,depth+1);
 if(/^\S+$/.test(s))return value;
 if(/^[A-Za-z ]+(?:, [A-Za-z ]+)+$/.test(s)){const items=s.split(', ');if(items.every(x=>map.has(x)))return items.map(x=>map.get(x)).join(', ');}
 let out=s,changed=false;
 // Protect URLs, file paths, line/commit/evidence IDs. Never alter source references.
 const parts=[];
 out=out.replace(/https?:\/\/[^\s<>]+|(?:[\w.@-]+\/)+[\w.@-]+\.[a-zA-Z0-9]{1,9}(?::\d+)?|\b[a-f0-9]{12,40}\b|\bE[1-9]\d*\b/g,m=>{parts.push(m);return '\uE000'+(parts.length-1)+'\uE001';});
 for(const [a,b] of fragments){if(!out.includes(a))continue;
  out=out.replace(new RegExp('(^|[\\s:;,.·(/])'+escRE(a)+'(?=$|[\\s:;,.·)↗↓])','g'),(_,pre)=>{changed=true;return pre+b;});
 }
 out=out.replace(/\uE000(\d+)\uE001/g,(_,i)=>parts[+i]||'');
 // After replacements, handle composed count sentences and dynamic sub-templates.
 const sentences=out.split(/(?<=[.!?])\s+(?=[A-Z0-9])/g);
 if(sentences.length>1){const translated=sentences.map(p=>translate(p,code,depth+1));if(translated.some((x,i)=>x!==sentences[i])){out=translated.join(' ');changed=true;}}
 // Nested technical context often consists of source location + a known explanation.
 if(!changed&&out.includes(' — ')){const ps=out.split(' — '),tr=ps.map(x=>translate(x,code,depth+1));if(tr.some((x,i)=>x!==ps[i])){out=tr.join(' — ');changed=true;}}
 return changed?out:value;
}
const originals=new WeakMap(),attrOriginals=new WeakMap();
const skipParent=e=>!e||e.closest?.('script,style,textarea,input,code,pre,[data-i18n-skip],.gd-source,.xpf-title');
function textNode(n){
 if(skipParent(n.parentElement)||!n.nodeValue?.trim())return;
 const previous=originals.get(n),current=n.nodeValue;
 const source=previous&&current===previous.applied?previous.source:current;
 const next=source.replace(/^(\s*)([\s\S]*?)(\s*)$/,(_,a,b,c)=>a+translate(b)+c);
 originals.set(n,{source,applied:next});if(current!==next)n.nodeValue=next;
}
const attrs=['title','placeholder','aria-label','alt'];
function element(e){if(!e||e.nodeType!==1||e.closest?.('[data-i18n-skip]')||e.tagName==='OPTION')return;
 let store=attrOriginals.get(e);if(!store){store=new Map();attrOriginals.set(e,store)}
 for(const a of attrs)if(e.hasAttribute(a)){const value=e.getAttribute(a),old=store.get(a),source=old&&value===old.applied?old.source:value,next=translate(source);store.set(a,{source,applied:next});if(value!==next)e.setAttribute(a,next);}
}
function visit(node){if(!node)return;if(node.nodeType===3){textNode(node);return;}if(node.nodeType!==1&&node.nodeType!==9&&node.nodeType!==11)return;
 if(node.nodeType===1)element(node);
 const walker=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 let child;while(child=walker.nextNode()){if(child.nodeType===3)textNode(child);else element(child);}
}
function setLanguage(code){if(!codes.has(code))return false;lang=code;try{root.localStorage?.setItem(key,code)}catch{}
 if(typeof document!=='undefined'){document.documentElement.lang=code;document.documentElement.dir=rtl.has(code)?'rtl':'ltr';const selector=document.getElementById('lang');if(selector?.tagName==='SELECT'){selector.value=code;selector.setAttribute('aria-label',translate('Switch language',code));}visit(document.documentElement);document.dispatchEvent(new CustomEvent('xplain:language',{detail:{language:code}}));}
 return true;
}
function init(){
 const btn=document.getElementById('lang');
 if(btn&&btn.tagName!=='SELECT'){
  const menu=document.createElement('select');menu.id='lang';menu.className=btn.className+' xp-language-select';menu.setAttribute('aria-label','Switch language');menu.setAttribute('data-i18n-skip','');
  for(const [code,label] of LANGS){const option=document.createElement('option');option.value=code;option.textContent=label;option.lang=code;option.dir=rtl.has(code)?'rtl':'ltr';menu.append(option)}
  menu.value=lang;menu.addEventListener('change',()=>setLanguage(menu.value));btn.replaceWith(menu);
 }
 setLanguage(lang);const observer=new MutationObserver(records=>{for(const m of records){if(m.type==='characterData')textNode(m.target);else if(m.type==='attributes')element(m.target);else for(const n of m.addedNodes)visit(n);}});
 observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
}
root.XPlainI18n=Object.freeze({languages:LANGS.map(x=>({code:x[0],label:x[1],englishName:x[2],rtl:rtl.has(x[0])})),translate,setLanguage,getLanguage:()=>lang,englishName:()=>LANGS.find(x=>x[0]===lang)?.[2]||'English'});
if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init,{once:true}):init();
})(globalThis);
