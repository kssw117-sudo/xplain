import {parse} from './vendor/acorn.mjs';
// Bounded expression-level classification, not interprocedural taint analysis.
export function inspectHtmlFlow(source){
 let ast;try{ast=parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true});}catch{return null;}
 const results=[],stack=[ast];
 const classify=n=>{
  if(!n)return 'unresolved';
  if(n.type==='Literal')return typeof n.value==='string'?'literal':'unresolved';
  if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&['esc','escapeHtml','escapeHTML','sanitizeHtml'].includes(n.callee.name))return 'escape-call';
  if(n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&n.callee.object.name==='DOMPurify'&&n.callee.property.name==='sanitize')return 'escape-call';
  if(n.type==='TemplateLiteral'||n.type==='BinaryExpression'&&n.operator==='+'){
   const kinds=(n.type==='TemplateLiteral'?n.expressions:[n.left,n.right]).map(classify);
   return kinds.every(k=>k==='literal')?'literal':kinds.every(k=>k==='literal'||k==='escape-call')?'escape-call':'unresolved';
  }
  return 'unresolved';
 };
 while(stack.length){const n=stack.pop();if(!n?.type)continue;
  if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression'&&(!n.left.computed&&n.left.property.name==='innerHTML'||n.left.computed&&n.left.property.value==='innerHTML'))results.push({line:n.loc.start.line,kind:n.operator==='='?classify(n.right):'unresolved'});
  for(const [k,v] of Object.entries(n)){if(k==='loc')continue;if(Array.isArray(v))stack.push(...v.filter(x=>x?.type));else if(v?.type)stack.push(v);}
 }
 return results.sort((a,b)=>a.line-b.line);
}
