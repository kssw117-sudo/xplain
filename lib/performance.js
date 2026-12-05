// Static HTML and server-side measurements only. No browser rendering or asset requests.
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b(?:"[^"]*"|'[^']*'|[^'">])* >`.replace(' >','>'),'gi'))].map(m => m[0]);
function attributes(tag) {
  const result = new Map();
  const body = tag.replace(/^<[^\s/>]+/, '').replace(/\/?\s*>$/, '');
  for (const m of body.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    const name = m[1].toLowerCase();
    if (!result.has(name)) result.set(name, m[2] ?? m[3] ?? m[4] ?? '');
  }
  return result;
}
const finding = (id,severity,title,evidence,action) => ({id,severity,title,evidence,action});
export function performanceFindings(page) {
  const out = [];
  const add = (...args) => out.push(finding(...args));
  if (Number.isFinite(page.ttfb)) {
    add('perf-response',page.ttfb>800?'warning':'ok','Performance Lab — response latency',`${page.ttfb} ms to response headers; ${page.elapsed ?? 'unknown'} ms total. Includes DNS and connection setup for the final HTTP request.`, '800 ms is a screening threshold, not a browser TTFB or Core Web Vitals result. Repeat measurements before diagnosing server latency.');
  } else add('perf-response','unknown','Performance Lab — response latency','No measurement available.','Repeat the scan.');
  if (Number.isFinite(page.bytes)) add('perf-html-size',page.bytes>250000?'warning':'ok','Response body size',`${page.bytes} bytes received. Request asked for identity encoding; this is not total page weight.`, 'Review large HTML responses above the 250 kB screening threshold; scripts, images and fonts are not downloaded by this check.');
  const encoding=page.headers?.['content-encoding'];
  if (encoding && !/^identity$/i.test(String(encoding).trim())) {
    add('perf-static','unknown','Static HTML analysis','Encoded response body; HTML analysis skipped.','Use a decoded response for analysis.');return out;
  }
  if (!(page.status>=200 && page.status<300) || !/text\/html|application\/xhtml\+xml/i.test(page.headers?.['content-type']||'') || typeof page.body!=='string') {
    add('perf-static','unknown','Static HTML analysis','No successful HTML response available.','Inspect the response before evaluating page markup.');return out;
  }
  const html=page.body.replace(/<!--[\s\S]*?(?:-->|$)/g,'').replace(/(<(?:script|style|textarea|title)\b[^>]*>)[\s\S]*?<\/(?:script|style|textarea|title)\s*>/gi,'$1');
  const images=tags(html,'img').map(attributes);
  const missingAlt=images.filter(a=>!a.has('alt')).length;
  const missingDimensions=images.filter(a=>!/^\d+$/.test(a.get('width')||'')||!/^\d+$/.test(a.get('height')||'')||Number(a.get('width'))===0||Number(a.get('height'))===0).length;
  add('a11y-alt',!images.length?'unknown':missingAlt?'warning':'ok','Image alternative text',`${images.length} img elements; ${missingAlt} without an alt attribute. Empty alt is allowed for decorative images.`, 'Review missing or inappropriate alternatives; semantic quality cannot be verified automatically here.');
  add('perf-image-dimensions',!images.length?'unknown':missingDimensions?'warning':'ok','Image layout hints',`${images.length} img elements; ${missingDimensions} without positive numeric width and height attributes.`, 'Reserve layout space using dimensions or CSS aspect-ratio. Missing attributes alone do not establish layout shift.');
  const root=tags(html,'html')[0];
  const lang=root?attributes(root).get('lang')?.trim():null;
  add('a11y-lang',!root?'unknown':lang?'ok':'warning','Document language',lang?`HTML lang: ${lang.slice(0,100)}`:'No non-empty lang attribute detected.', 'Declare the primary language on the html element. This does not validate the language tag or actual content.');
  const scripts=tags(html,'script').map(attributes).filter(a=>a.has('src')&&!!a.get('src')&&(!a.get('type')||/^(?:text|application)\/(?:java|ecma)script$/i.test(a.get('type').trim())));
  const blocking=scripts.filter(a=>!a.has('async')&&!a.has('defer'));
  add('perf-scripts',blocking.length?'warning':'ok','Potential parser-blocking scripts',`${blocking.length} of ${scripts.length} external classic script declarations lack async/defer.`, 'Review script order and necessity before deferring. This is a markup heuristic, not a measured render-blocking cost.');
  const viewport=tags(html,'meta').map(attributes).find(a=>a.get('name')?.toLowerCase()==='viewport')?.get('content');
  const restricted=viewport&&/(?:^|[,;])\s*user-scalable\s*=\s*(?:no|0)\s*(?:[,;]|$)/i.test(viewport);
  add('a11y-zoom',!viewport?'unknown':restricted?'warning':'ok','Viewport zoom restriction',viewport?viewport.slice(0,400):'No viewport declaration detected.', 'Avoid disabling user zoom. This is not a mobile rendering or accessibility compliance test.');
  add('perf-browser','unknown','Browser performance and accessibility','LCP, INP, CLS, rendered layout and contrast were not measured.','Browser-based testing is required. Static HTML evidence does not certify accessibility or mobile usability.');
  return out;
}
