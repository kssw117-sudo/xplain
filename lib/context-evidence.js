import { posix } from 'node:path';
// Only structural facts, fixed labels and validated repository paths leave the collector.
// No arbitrary source excerpts, string literals, commit messages or secret values.
export function describeContext(reviewed, paths) {
 const known=new Set(paths), edges=[], tests=[], files=[],controlLocations=[];
 for(const {path,source} of reviewed){
  if(!/\.(?:[cm]?js|jsx|ts|tsx|py)$/.test(path))continue;
  const lines=source.split(/\r?\n/), links=[];
  for(const [i,line] of lines.entries()){
   if(/^\s*(?:\/\/|\*|#)/.test(line))continue;
   for(const m of line.matchAll(/(?:\bfrom\s*|\bimport\s*|\brequire\(\s*|\bimport\(\s*)['"](\.{1,2}\/[\w./-]+)['"]/g)){
    const base=posix.normalize(posix.join(posix.dirname(path),m[1]));
    const target=[base,...['.js','.ts','.jsx','.tsx','/index.js'].map(x=>base+x)].find(x=>known.has(x));
    if(target&&links.length<5&&!links.some(x=>x.target===target))links.push({target,line:i+1});
   }
  }
  edges.push(...links.map(x=>`${path}:${x.line} → ${x.target}`));
  const counters={auth:/\b(?:validSession|authenticate|verifyToken|authorization)\b/i,validation:/\b(?:validate|parseRepository|safeParse|JSON\.parse)\b/,rate:/\b(?:reserveBudget|rateLimit|redisConfig)\b/,timeout:/AbortSignal\.timeout|\btimeout\s*:/,catch:/\bcatch\b/,test:/\b(?:test|it)\s*\(/};
  const signals=Object.entries(counters).flatMap(([name,re])=>{const n=lines.findIndex(l=>!/^\s*(?:\/\/|\*|#)/.test(l)&&re.test(l));if(n<0)return [];controlLocations.push({path,line:n+1});return [`${name} L${n+1}`]});
  if(signals.length)files.push(`${path}: ${signals.join(', ')}`);
  if(/(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\./.test(path))tests.push(`${path}: ${lines.filter(l=>/\b(?:test|it)\s*\(/.test(l)).length} test declaration-like lines`);
 }
 return {edges:edges.slice(0,10),files:files.slice(0,10),tests:tests.slice(0,3),controlLocations:controlLocations.slice(0,40)};
}
