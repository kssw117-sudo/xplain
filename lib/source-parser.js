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
