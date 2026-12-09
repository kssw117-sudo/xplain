/* Acorn parses source without executing it. Only fixed labels, locations and counters are returned. */
import {parse} from './vendor/acorn.mjs';
const prop=n=>n?.type==='Identifier'?n.name:n?.type==='Literal'&&typeof n.value==='string'?n.value:'';
const named=(n,name)=>n?.type==='Identifier'&&n.name===name;
const member=(n,o,p)=>n?.type==='MemberExpression'&&named(n.object,o)&&prop(n.property)===p;
export function inspectJavaScript(source){
 let ast;try{ast=parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true});}catch{try{ast=parse(source,{ecmaVersion:'latest',sourceType:'script',locations:true,allowHashBang:true});}catch{return null;}}
 const hits=new Map(), stats={functions:0,imports:0,awaits:0,tries:0,throws:0}, stack=[ast];
 const add=(key,node)=>{const line=node.loc.start.line;const a=hits.get(key)||new Set();a.add(line);hits.set(key,a);};
 while(stack.length){const n=stack.pop();if(!n||typeof n.type!=='string')continue;
  if(/Function(?:Declaration|Expression)$/.test(n.type)||n.type==='ArrowFunctionExpression')stats.functions++;
  if(n.type==='ImportDeclaration')stats.imports++;
  if(n.type==='AwaitExpression')stats.awaits++;
  if(n.type==='TryStatement')stats.tries++;
  if(n.type==='ThrowStatement')stats.throws++;
  if(n.type==='CatchClause'&&n.body.body.length===0)add('empty-catch',n);
  if((n.type==='CallExpression'||n.type==='NewExpression')&&(named(n.callee,'eval')||named(n.callee,'Function')))add('dynamic-evaluation',n);
  if(n.type==='AssignmentExpression'&&n.left?.type==='MemberExpression'&&prop(n.left.property)==='innerHTML')add('html-injection',n);
  if(n.type==='MemberExpression'&&(member(n,'process','env')||member(n,'os','environ')||(n.object?.type==='MetaProperty'&&prop(n.property)==='env')))add('environment',n);
  if(n.type==='CallExpression'&&(named(n.callee,'fetch')||named(n.callee,'axios')||(n.callee?.type==='MemberExpression'&&(named(n.callee.object,'axios')||named(n.callee.object,'requests')))))add('network',n);
  for(const [key,v] of Object.entries(n)){if(key==='loc')continue;if(Array.isArray(v)){for(let i=v.length-1;i>=0;i--)if(v[i]?.type)stack.push(v[i]);}else if(v?.type)stack.push(v);}
 }
 return {hits,stats};
}
