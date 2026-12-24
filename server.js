const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4173);
const DATA = path.join(ROOT, 'data');
const read = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));
const write = (name, value) => fs.writeFileSync(path.join(DATA, name), JSON.stringify(value, null, 2));
let sourceStates = {};
try { sourceStates = read('source-state.json'); } catch {}

const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
function send(res, status, body, type='application/json; charset=utf-8') { res.writeHead(status, {'Content-Type':type,'Cache-Control':'no-store','Access-Control-Allow-Origin':'*'}); res.end(type.startsWith('application/json') ? JSON.stringify(body) : body); }

function decodeHtml(value) {
  return String(value||'').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&#(\\d+);/g,(_,n)=>String.fromCodePoint(Number(n)));
}
const ADMISSION_TERMS = /admission|admissions|m\\.?tech|ph\\.?d|doctoral|research programme|research program|postgraduate|post graduate|pg admission|application form|brochure|advertisement|notice|circular|2026.?27|2027.?28/i;
function extractAdmissionLinks(html, baseUrl) {
  const found = new Map();
  const anchors = html.matchAll(/<a\\b([^>]*?)href\\s*=\\s*["']([^"']+)["']([^>]*)>([\\s\\S]*?)<\\/a>/gi);
  for (const match of anchors) {
    const href = decodeHtml(match[2]).trim();
    const label = decodeHtml(match[4].replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ')).trim();
    if (!href || /^(javascript:|mailto:|tel:|#)/i.test(href)) continue;
    let absolute;
    try { absolute = new URL(href, baseUrl); } catch { continue; }
    if (!['http:','https:'].includes(absolute.protocol)) continue;
    const text = label + ' ' + absolute.pathname + ' ' + absolute.search;
    if (!ADMISSION_TERMS.test(text)) continue;
    const url = absolute.href;
    if (!found.has(url)) found.set(url, {title:label || absolute.pathname.split('/').pop() || url, url, isPdf:/\\.pdf(?:$|[?#])/i.test(url), matchedTerms:[...new Set((text.match(/admission|admissions|m\\.?tech|ph\\.?d|doctoral|research|postgraduate|application|brochure|advertisement|notice|2026.?27|2027.?28/gi)||[]).map(x=>x.toLowerCase()))].slice(0,8)});
    if (found.size >= 40) break;
  }
  return [...found.values()];
}

function extractDates(text) {
  const patterns = [/(?:last date|deadline|apply before|application closes|closing date)[^\n.]{0,100}/ig, /(?:written test|entrance test|interview|shortlist|result|registration)[^\n.]{0,100}/ig];
  const hits = [];
  for (const p of patterns) for (const m of text.matchAll(p)) hits.push(m[0].replace(/\s+/g,' ').trim());
  return [...new Set(hits)].slice(0, 30);
}
async function checkSources() {
  const sources = read('sources.json');
  for (const s of sources.filter(x => x.enabled)) {
    const state = sourceStates[s.id] || {changes:0};
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(s.url, {signal:controller.signal, headers:{'User-Agent':'AdmissionsTrackerBot/1.0 (polite official-page monitor)'}});
      clearTimeout(timer);
      const body = await response.text();
      const contentType = response.headers.get('content-type') || '';
      const isHtml = /html|xhtml/i.test(contentType) || /<html|<a\\b/i.test(body.slice(0,5000));
      const discoveredLinks = isHtml ? extractAdmissionLinks(body, response.url || s.url) : [];
      const hash = crypto.createHash('sha256').update(body).digest('hex');
      const changed = Boolean(state.hash && state.hash !== hash);
      sourceStates[s.id] = {...state, status:response.ok?'healthy':'http-error', httpStatus:response.status, lastChecked:new Date().toISOString(), hash, changed, changes:(state.changes||0)+(changed?1:0), dateMentions:extractDates(body.replace(/<[^>]+>/g,' ')), discoveredLinks, discoveredLinkCount:discoveredLinks.length, contentType, title:(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]?.replace(/\s+/g,' ').trim() || s.name, error:null};
    } catch (e) {
      sourceStates[s.id] = {...state, status:'unreachable', lastChecked:new Date().toISOString(), error:e.message, changed:false};
    }
    write('source-state.json', sourceStates);
  }
  return sourceStates;
}
let refreshRunning = false;
async function refresh() { if (refreshRunning) return; refreshRunning=true; try { await checkSources(); } finally { refreshRunning=false; } }
setTimeout(refresh, 2500);
setInterval(refresh, 6 * 60 * 60 * 1000);

const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') return send(res,204,{});
  if (url.pathname === '/api/health') return send(res,200,{ok:true,service:'IIT/NIT Admissions Tracker',refreshIntervalHours:6,refreshRunning});
  if (url.pathname === '/api/admissions') return send(res,200,read('admissions.json'));
  if (url.pathname === '/api/institutes') return send(res,200,read('institutes.json'));
  if (url.pathname === '/api/discoveries') { const sources=read('sources.json'); const discoveries=sources.flatMap(s=>(sourceStates[s.id]?.discoveredLinks||[]).map(link=>({...link,institution:s.institution,sourceName:s.name,sourceUrl:s.url,lastChecked:sourceStates[s.id]?.lastChecked||null}))); return send(res,200,discoveries); }
  if (url.pathname === '/api/sources') {
    const sources = read('sources.json').map(s => ({...s,...(sourceStates[s.id]||{status:'pending',lastChecked:null,changed:false})}));
    return send(res,200,sources);
  }
  if (url.pathname === '/api/refresh' && req.method === 'POST') {
    if (refreshRunning) return send(res,202,{message:'Refresh already running'});
    refresh(); return send(res,202,{message:'Official source check started. Reload source status in a few seconds.'});
  }
  // Public write endpoint intentionally disabled for safe initial deployment.
  const safe = path.normalize(path.join(ROOT,'public',url.pathname === '/' ? 'index.html' : url.pathname));
  if (!safe.startsWith(path.join(ROOT,'public'))) return send(res,403,{error:'Forbidden'});
  fs.readFile(safe,(err,buf)=> err ? send(res,404,{error:'Not found'}) : send(res,200,buf,mime[path.extname(safe)]||'application/octet-stream'));
});
server.listen(PORT,()=>console.log(`Admissions Tracker running at http://localhost:${PORT}`));
