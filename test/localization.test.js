import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/i18n-data.js';
import '../public/i18n.js';
import {prepare} from '../lib/intelligence.js';
const I=globalThis.XPlainI18n, catalogs=globalThis.XPlainTranslations;
const ids=s=>[...s.matchAll(/\{\{(\d+)\}\}/g)].map(m=>m[1]).sort();
test('all 20 supported languages have complete built-in catalogs and intact placeholders',()=>{
 assert.equal(I.languages.length,20);
 const keys=Object.keys(catalogs.ru).sort();
 assert.ok(keys.length>=989);
 for(const {code} of I.languages){
  if(code==='en')continue;
  assert.deepEqual(Object.keys(catalogs[code]).sort(),keys,code);
  for(const key of keys){const v=catalogs[code][key];assert.ok(v.trim(),code+' '+key);assert.deepEqual(ids(v),ids(key),code+' '+key);}
 }
});
const samples=[
 ['Observed facts','Установленные факты'],
 ['Potential consequences','Возможные последствия'],
 ['Resolution plan','План устранения'],
 ['Investigation limits','Ограничения расследования'],
 ['Pinned commit 7f7d7401a7a4 · 32 records','Зафиксированный коммит 7f7d7401a7a4 · записей: 32'],
 ['7 / 7 eligible files sampled · 7 parsed','Проверено 7 / 7 подходящих файлов · разобрано 7'],
 ['0 eligible files not sampled. 12 unresolved records remain in the evidence archive.','Подходящих файлов вне выборки: 0. Неопределённых записей в архиве доказательств: 12.'],
 ['Implementation control locations: api/generate.js: auth L34, error L49\nsrc/App.jsx: validation L130, error L35\napi/redeem-appsumo.js: auth L16, validation L26, error L65','Места реализации проверок: api/generate.js: авторизация L34, ошибка L49\nsrc/App.jsx: валидация L130, ошибка L35\napi/redeem-appsumo.js: авторизация L16, валидация L26, ошибка L65'],
 ['Local module relationships: src/App.jsx:2 → src/LocalSignalCity.jsx\nsrc/main.jsx:3 → src/App.jsx','Локальные связи модулей: src/App.jsx:2 → src/LocalSignalCity.jsx\nsrc/main.jsx:3 → src/App.jsx'],
 ['E25 / Implementation control locations','E25 / Места реализации проверок'],
 ['12 unresolved record(s) in the selected set; not promoted to defects.','Неопределённых записей в выбранном наборе: 12; они не классифицированы как дефекты.'],
 ['No item identified in this section.','В этом разделе ничего не выявлено.'],
 ['SECTION / 01','РАЗДЕЛ / 01'],
 ['10 / 10 left','Осталось 10 / 10']
];
test('Russian output translates the reported Local Signal case while preserving line and reference data',()=>{
 for(const [en,ru] of samples){assert.equal(I.translate(en,'ru'),ru,en);assert.equal(I.translate(en,'en'),en);}
});
test('coverage, local report headings and technical data translate in every non-English locale',()=>{
 for(const {code} of I.languages.filter(x=>x.code!=='en')){
   for(const [en] of samples.slice(0,7)){const actual=I.translate(en,code);assert.notEqual(actual,en,code+' '+en);assert.ok(!/\{\{\d+\}\}/.test(actual));}
   const path='src/App.jsx:2 → src/LocalSignalCity.jsx';
   const value=I.translate('Local module relationships: '+path,code);
   assert.ok(value.includes(path),code+' '+value);
   assert.notEqual(value,'Local module relationships: '+path);
 }
});
test('only allowlisted AI answer languages are passed into the existing paid request',()=>{
 const data={question:'Explain the evidence.',case:{demo:false,url:'https://example.invalid',findings:[{title:'Evidence',evidence:'Public',severity:'info'}]}};
 for(const {code} of I.languages)assert.equal(prepare({...data,language:code}).language,code);
 assert.equal(prepare({...data,language:'untrusted instruction'}).language,undefined);
 assert.equal(prepare(data).language,undefined);
});
