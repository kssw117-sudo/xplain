import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const catalog=fs.readFileSync(new URL('../public/i18n-data.js',import.meta.url),'utf8');
const engine=fs.readFileSync(new URL('../public/i18n.js',import.meta.url),'utf8');
class TextNode{constructor(value){this.nodeType=3;this.nodeValue=value;this.parentElement=null;}}
class Element{
 constructor(tag,attrs={}){this.nodeType=1;this.tagName=tag.toUpperCase();this.attributes=new Map(Object.entries(attrs));this.children=[];this.handlers={};this.parentElement=null;this.className='';this.value='';this.id=attrs.id||'';this.lang='en';}
 append(...children){for(const n of children){n.parentElement=this;this.children.push(n);}}
 replaceWith(next){const p=this.parentElement,i=p.children.indexOf(this);next.parentElement=p;p.children[i]=next;}
 get textContent(){return this.children.map(x=>x.nodeType===3?x.nodeValue:x.textContent).join('');}
 set textContent(s){this.children=[];this.append(new TextNode(s));}
 setAttribute(k,v){this.attributes.set(k,String(v));}
 getAttribute(k){return this.attributes.get(k)??null;}
 hasAttribute(k){return this.attributes.has(k);}
 closest(selector){for(let p=this;p;p=p.parentElement){if(selector.split(',').some(x=>x.startsWith('[')?p.hasAttribute(x.slice(1,-1)):x.startsWith('.')?p.className.split(' ').includes(x.slice(1)):p.tagName===x.toUpperCase()))return p;}return null;}
 addEventListener(k,f){this.handlers[k]=f;}
}
function setup(saved='en'){
 const root=new Element('html');const header=new Element('header'),btn=new Element('button',{id:'lang'});btn.className='ghost';btn.textContent='EN / RU';header.append(btn);
 const h=new Element('h4');h.textContent='Observed facts';
 const p=new Element('p');p.append(new TextNode('Local module relationships: src/App.jsx:2 → src/LocalSignalCity.jsx '));const link=new Element('button');link.textContent='E24';p.append(link);
 const report=new Element('article');report.append(h,p);
 const track=new Element('span');track.className='xpf-title';track.textContent='The Unseen Signal';
 const status=new Element('p');status.textContent='Collecting evidence…';
 const input=new Element('input',{placeholder:'Your access code'});root.append(header,report,track,status,input);
 const flatten=n=>n.children?[n,...n.children.flatMap(flatten)]:[n];
 const store=new Map([['xplain.ui.language.v1',saved]]);
 let observer;
 const context={
  document:{documentElement:root,readyState:'complete',getElementById:id=>flatten(root).find(x=>x.id===id),createElement:tag=>new Element(tag),createTreeWalker:node=>{const list=flatten(node).slice(1);return{nextNode:()=>list.shift()||null};},dispatchEvent:()=>{}},
  NodeFilter:{SHOW_ELEMENT:1,SHOW_TEXT:4},
  CustomEvent:class{constructor(k,opt){this.type=k;this.detail=opt.detail;}},
  MutationObserver:class{constructor(fn){observer=fn;}observe(){}},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
 };
 vm.createContext(context);vm.runInContext(catalog,context);vm.runInContext(engine,context);
 return {root,header,h,p,link,track,status,input,report,store,I:context.XPlainI18n,mutations:r=>observer(r)};
}
test('DOM localization preserves report references, original nodes, options, language preference and dynamic text',()=>{
 const f=setup('ru'),select=f.header.children[0];
 assert.equal(select.tagName,'SELECT');assert.equal(select.children.length,20);
 assert.equal(select.value,'ru');assert.equal(f.root.lang,'ru');
 assert.equal(f.h.textContent,'Установленные факты');
 assert.match(f.p.textContent,/Локальные связи модулей: src\/App.jsx:2 → src\/LocalSignalCity.jsx E24/);
 assert.equal(f.link.textContent,'E24');assert.equal(f.track.textContent,'The Unseen Signal');
 assert.equal(f.input.getAttribute('placeholder'),'Ваш код доступа');
 // A fresh collector message is localized by the MutationObserver without modifying application data.
 f.status.textContent='Investigation complete. Review the evidence.';
 f.mutations([{type:'childList',addedNodes:[f.status.children[0]]}]);
 assert.match(f.status.textContent,/Расследование завершено/);
 const fresh=new Element('p');fresh.textContent='No item identified in this section.';f.report.append(fresh);
 f.mutations([{type:'childList',addedNodes:[fresh]}]);assert.equal(fresh.textContent,'В этом разделе ничего не выявлено.');
 select.value='ar';select.handlers.change();assert.equal(f.root.dir,'rtl');assert.equal(f.store.get('xplain.ui.language.v1'),'ar');assert.notEqual(f.h.textContent,'Установленные факты');
 select.value='en';select.handlers.change();assert.equal(f.root.dir,'ltr');assert.equal(f.h.textContent,'Observed facts');assert.equal(f.status.textContent,'Investigation complete. Review the evidence.');assert.equal(fresh.textContent,'No item identified in this section.');assert.match(f.p.textContent,/Local module relationships: src\/App.jsx:2 → src\/LocalSignalCity.jsx E24/);
});
