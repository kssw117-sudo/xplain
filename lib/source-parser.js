/* Locally vendored Acorn + acorn-jsx; parse owned/public source without execution.
 * TypeScript/TSX remains unsupported and is reported as such. */
import {Parser} from './vendor/acorn.mjs';
import jsx from './vendor/acorn-jsx/index.js';
const JSXParser=Parser.extend(jsx());
export const supportedSource=path=>/\.(?:[cm]?js|jsx)$/i.test(path);
export function parseSource(source,{path='',moduleOnly=false}={}){
 if(path&&!supportedSource(path))return null;
 const parser=/\.jsx$/i.test(path)?JSXParser:Parser;
 const options={ecmaVersion:'latest',locations:true,allowHashBang:true};
 try{return parser.parse(source,{...options,sourceType:'module'});}
 catch{if(moduleOnly)return null;try{return parser.parse(source,{...options,sourceType:'script'});}catch{return null;}}
}
// Return bounded syntax-parser location only. Parser error text can include
// identifiers or literals; never retain it as repository evidence.
export function sourceParseFailure(source,path){
 if(!supportedSource(path))return null;
 const parser=/\.jsx$/i.test(path)?JSXParser:Parser;
 const options={ecmaVersion:'latest',locations:true,allowHashBang:true};
 const failures=[];
 for(const sourceType of ['module','script']){
  try{parser.parse(source,{...options,sourceType});return null;}
  catch(err){if(Number.isSafeInteger(err?.loc?.line)&&Number.isSafeInteger(err?.loc?.column))failures.push({line:err.loc.line,column:err.loc.column+1});}
 }
 // The module and script parsers can disagree. Prefer the module position and
 // label it as a parser rejection, not proof that the actual compiler will fail.
 return failures[0]||null;
}
