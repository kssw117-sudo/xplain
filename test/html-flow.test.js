import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectHtmlFlow} from '../lib/html-flow.js';
test('classifies literal, escaping call and unresolved HTML expressions separately',()=>{
 const s='el.innerHTML = "<p>fixed</p>";\nel.innerHTML = `<p>${esc(value)}</p>`;\nel.innerHTML = `<p>${value}</p>`;';
 assert.deepEqual(inspectHtmlFlow(s),[{line:1,kind:'literal'},{line:2,kind:'escape-call'},{line:3,kind:'unresolved'}]);
});
test('does not infer safety from mixed expressions, comments or strings',()=>{
 const s='// el.innerHTML = value;\nconst x="el.innerHTML = value";\nel["innerHTML"] = esc(a)+b;\nel.innerHTML += esc(a);';
 assert.deepEqual(inspectHtmlFlow(s),[{line:3,kind:'unresolved'},{line:4,kind:'unresolved'}]);
});
test('unsupported syntax reports no parse result',()=>assert.equal(inspectHtmlFlow('const x=<div/>'),null));
