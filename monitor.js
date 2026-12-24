'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile, spawnSync } = require('node:child_process');

const DATA = path.join(__dirname, 'data');
const STATE = path.join(DATA, 'source-state.json');
const readSources = () => JSON.parse(fs.readFileSync(path.join(DATA, 'sources.json'), 'utf8'));
function readState() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return {}; } }
function saveState(state) { const temp = STATE + '.tmp'; fs.writeFileSync(temp, JSON.stringify(state, null, 2)+'\n'); fs.renameSync(temp, STATE); }
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const now = () => new Date().toISOString();
const clean = value => String(value || '').replace(/\s+/g,' ').trim();
const unique = values => [...new Set(values)];
function decode(value) {
  return String(value||'').replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi, s => {
    const v = s.slice(1,-1).toLowerCase(), named={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
    if (v in named) return named[v];
    const n = v.startsWith('#x') ? parseInt(v.slice(2),16) : Number(v.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });
}
function htmlText(html) {
  return decode(html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<\/?(?:p|div|li|tr|h[1-6]|br|section|article)\b[^>]*>/gi,'\n').replace(/<\/?t[dh]\b[^>]*>/gi,' ').replace(/<[^>]+>/g,' '));
}
function safeUrl(value, base) {
  try { const u = new URL(value,base); if (!['https:','http:'].includes(u.protocol) || u.username || u.password || u.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return null; u.hash=''; return u.href; } catch { return null; }
}
function domainRoot(value) {
  const parts = new URL(value).hostname.toLowerCase().split('.');
  return parts.slice(-(parts.slice(-2).join('.') === 'ac.in' || parts.slice(-2).join('.') === 'edu.in' || parts.slice(-2).join('.') === 'gov.in' ? 3 : 2)).join('.');
}
function sameInstitution(value, source) {
  try { const candidate=safeUrl(value); if(!candidate) return false; const host=new URL(candidate).hostname.toLowerCase(), root=domainRoot(source); return host===root || host.endsWith('.'+root); } catch { return false; }
}
function anchors(html, base) {
  const found = new Map();
  const scrubbed=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
  for(const m of scrubbed.matchAll(/<a\b([^>]*?)>([\s\S]*?)<\/a\s*>/gi)) {
    const attr=m[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if(!attr) continue;
    const href=decode(attr[1]??attr[2]??attr[3]).trim();
    if(!href || href.startsWith('#')) continue;
    const url=safeUrl(href,base); if(!url) continue;
    const title=clean(htmlText(m[2])).slice(0,220) || new URL(url).pathname.split('/').pop() || url;
    const item={url,title,isPdf:/\.pdf(?:$|[?#])/i.test(url)};
    if(!found.has(url) || title.length>found.get(url).title.length) found.set(url,item);
  }
  return [...found.values()];
}
const PROGRAMME = /\b(?:ph\.?\s*d\.?|doctoral|m\.?\s*tech\.?|m\.?\s*s\.?\s*(?:\(research\)|research|by research)|post\s*graduate)\b/i;
const ADMISSION = /admission|application|apply|brochure|prospectus|advertisement|notification|information bulletin/i;
function linkScore(link, year=new Date().getUTCFullYear()) {
  const raw=link.title+' '+decode(link.url);
  let score=0;
  if(PROGRAMME.test(raw)) score+=6;
  if(ADMISSION.test(raw)) score+=5;
  if(link.isPdf) score+=2;
  if(new RegExp(''+year+'|'+(year+1)).test(raw)) score+=3;
  if(/result|shortlist|merit list|selected candidates|interview schedule|recruitment|tender|undergraduate|b\.?tech/i.test(raw) && !PROGRAMME.test(raw)) score-=7;
  if(/login|sign in|register now|apply now|apply online/i.test(link.title)) score-=4;
  return score;
}
function discoveries(html, base) {
  return anchors(html,base).map(x=>({...x,score:linkScore(x)})).filter(x=>x.score>=5).sort((a,b)=>b.score-a.score).slice(0,35);
}
const DATE_PATTERN = /\b(?:\d{1,2}(?:st|nd|rd|th)?[\s.-]+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\s,.-]+20\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\s.-]+\d{1,2}(?:st|nd|rd|th)?[,]?\s+20\d{2}|\d{1,2}[./-]\d{1,2}[./-]20\d{2}|20\d{2}-\d{2}-\d{2})\b/gi;
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function dateISO(raw) {
  let y,m,d; const val=raw.toLowerCase().replace(/(\d)(?:st|nd|rd|th)\b/g,'$1');
  if(/^20\d{2}-/.test(val)) [y,m,d]=val.split('-').map(Number);
  else if(/^\d{1,2}[./-]\d{1,2}[./-]20\d{2}$/.test(val)) [d,m,y]=val.split(/[./-]/).map(Number);
  else {const parts=val.split(/[\s,.-]+/);const month=parts.find(p=>/^[a-z]/.test(p)); const nums=parts.filter(p=>/^\d+$/.test(p)).map(Number); if(!month||nums.length!==2)return null; [d,y]=nums; m=MONTHS.indexOf(month.slice(0,3))+1;}
  if(!y||!m||!d||m>12||m<1||d<1||d>31)return null;
  const dt=new Date(Date.UTC(y,m-1,d)); if(dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)return null;
  return dt.toISOString().slice(0,10);
}
const FIELDS=[
 ['Application opens',/\b(?:opening date|start(?:ing)? date|commencement|applications? (?:open|start)|date of opening|start of (?:online )?application)\b/i],
 ['Application deadline',/\b(?:last date|closing date|deadline|apply (?:by|before)|last day|applications? (?:close|end)|end date for (?:online )?application)\b/i],
 ['Written test',/\b(?:written (?:test|exam)|entrance (?:test|exam))\b/i],
 ['Interview',/\binterviews?\b/i],
 ['Shortlist',/\b(?:shortlist(?:ed|ing)?|short-listed)\b/i],
 ['Result',/\b(?:result|merit list|selection list)\b/i],
 ['Registration',/\b(?:registration|joining|reporting)\b/i]
];
function extractDateEvidence(text) {
  const lines=String(text).split(/\r?\n/).map(clean).filter(Boolean);
  const out=[];
  for(let i=0;i<lines.length;i++) {
    const line=lines[i].slice(0,1000);
    const matched=FIELDS.filter(([,re])=>re.test(line));
    if(matched.length!==1) continue;
    const [event,re]=matched[0];
    let phrase=line;
    let dates=[...phrase.matchAll(DATE_PATTERN)];
    if(!dates.length && lines[i+1]?.length<=180 && !FIELDS.some(([,r])=>r.test(lines[i+1]))) {phrase=line+' '+lines[i+1];dates=[...phrase.matchAll(DATE_PATTERN)];}
    // Do not choose a deadline from a range or multiple dates. Retain each as a hint.
    for(const d of dates) {
      const iso=dateISO(d[0]); if(!iso)continue;
      const at=phrase.search(re), pos=d.index;
      if(Math.abs(pos-at)>220)continue;
      const evidence=phrase.slice(Math.max(0,Math.min(at,pos)-25),Math.min(phrase.length,Math.max(at,pos)+100)).slice(0,340);
      if(!out.some(x=>x.event===event&&x.date===iso&&x.evidence===evidence))out.push({event,date:iso,asPublished:d[0],evidence,ambiguous:dates.length>1});
      if(out.length>=24)return out;
    }
  }
  return out;
}
function evidenceLines(text,re,limit=5) {
  return unique(String(text).split(/\r?\n/).map(clean).filter(x=>re.test(x)).map(x=>{const m=x.search(re);return x.slice(Math.max(0,m-80),Math.min(x.length,m+230));})).slice(0,limit);
}
function extractedRecord({title,text,url,source,links=[],kind='HTML',status='parsed'}) {
  const combined=title+'\n'+text;
  const programmes=[];
  if(/\bph\.?\s*d\b|doctoral/i.test(combined))programmes.push('PhD');
  if(/\bm\.?\s*tech\b/i.test(combined))programmes.push('M.Tech');
  if(/\bm\.?\s*s\.?\s*(?:\(research\)|research|by research)/i.test(combined))programmes.push('MS Research');
  const modes=[];
  if(/\bfull[ -]?time\b/i.test(combined))modes.push('Full-time');
  if(/\bpart[ -]?time\b/i.test(combined))modes.push('Part-time');
  if(/\bsponsored\b/i.test(combined))modes.push('Sponsored');
  if(/\bexternal\b/i.test(combined))modes.push('External');
  const dept=evidenceLines(combined,/computer science|\bCSE\b|information technology|software engineering|artificial intelligence|data science/i,3);
  const dates=extractDateEvidence(text);
  const gateEvidence=evidenceLines(text,/\bGATE\b|NET[ -]?JRF/i,6);
  const eligibility=evidenceLines(text,/eligib|\bB\.?\s*(?:Tech|E)\b|\bM\.?\s*(?:Tech|E)\b|CGPA|CPI|minimum marks|work experience|employer|\bNOC\b|no objection certificate/i,8);
  const modeEvidence=evidenceLines(text,/full[ -]?time|part[ -]?time|sponsored|external candidate/i);
  const applications=links.filter(l=>/\b(?:apply(?: online| now)?|online application(?: form| portal)?|application (?:form|portal|link))\b/i.test(l.title)&&!l.isPdf).map(l=>({title:l.title,url:l.url}));
  for(const line of String(text).split(/\r?\n/)) {
    if(!/apply|application (?:form|portal|link)/i.test(line))continue;
    for(const m of line.matchAll(/https?:\/\/[^\s<>"]+/gi)) {const u=safeUrl(m[0].replace(/[),.;]+$/,'')); if(u) applications.push({title:'Application-related URL in notice',url:u});}
  }
  const applyLinks=[...new Map(applications.map(l=>[l.url,l])).values()].slice(0,5);
  return {id:hash(source.institution+'\n'+url).slice(0,24),institution:source.institution,sourceName:source.name,sourceUrl:source.url,noticeUrl:url,title:clean(title).slice(0,240),kind,parseStatus:status,reviewStatus:'Needs verification',programmes,modes,departmentEvidence:dept,dateEvidence:dates,gateEvidence,eligibilityEvidence:eligibility,modeEvidence,applyLinks,checkedAt:now()};
}
// Filter publication independently of discovery: broad crawl links are not admission records.
const TARGET_PROGRAMME=/\b(?:ph[.\s_-]*d|doctoral|m[.\s_-]*tech|m[.\s_-]*s[.\s_-]*(?:\(?research\)?|by research))\b/i;
const OUTSIDE_SCOPE=/\b(?:post[ -]?doctoral|postdoc|ipdf|recruitment|jrf|junior research fellow|project associate|faculty position|faculty on temporary|post of|leave application|open elective|academic calendar|class timetable|time table|end semester examinations?|dissertation|name correction|hostel|orientation|alumni awards|placement (?:brochure|brouchure)|students[’']? council|scholarship applications|faculty development|short.term course|international conference|teaching assistantship|semester registration|pre[ -]?registration|ph[.\s]*d awarded|centenary carnival|quality improvement programme|refund|existing b[.\s]*tech.*semester)\b/i;
const APPLICATION_CONTEXT=/\b(?:admissions?|apply|applications?|brochure|prospectus|spot round|information bulletin|call for|advertisement|vacan(?:cy|cies))\b/i;
const NON_APPLICATION=/\b(?:results?|shortlist(?:ed|ing)?|short[ -]?list(?:ed|ing)?|selection list|selected (?:candidates|candidate|students)|candidates selected|provisionally selected|provisional selection|merit list|final selection|selected for admission|written test|entrance (?:test|exam)|interviews?|counsell?ing|reporting|registration guidelines|registration instructions|new entrants|admitted students|fee structure|seat matrix|admission instructions|submission of documents|documents to be submitted|selection process|selection schedule|hall allotment)\b/i;
function scopeText(value){try{return decodeURIComponent(String(value||'')).replace(/[_%\-]+/g,' ');}catch{return String(value||'');}}
function isAdmissionCandidate(c){
 const identity=scopeText(c.title)+' '+scopeText(c.noticeUrl);
 if(OUTSIDE_SCOPE.test(identity)||NON_APPLICATION.test(identity))return false;
 const evidence=[...(c.eligibilityEvidence||[]),...(c.dateEvidence||[]).filter(d=>['Application deadline','Application opens'].includes(d.event)).map(d=>d.evidence||''),...(c.modeEvidence||[])].join(' ');
 const programmes=(c.programmes||[]).some(p=>['PhD','M.Tech','MS Research'].includes(p));
 if(!TARGET_PROGRAMME.test(identity)&&!programmes)return false;
 if(APPLICATION_CONTEXT.test(identity))return true;
 if(c.parseStatus!=='parsed')return false;
 return /\b(?:applications? (?:are )?invited|apply for|application deadline|last date (?:for|of) application|admission brochure|admission notification)\b/i.test(evidence);
}
function hasAdmissionEvidence(record,text) {
  return isAdmissionCandidate(record) && record.programmes.length>0 && ADMISSION.test(record.title+' '+text) && (record.dateEvidence.length>0 || record.applyLinks.length>0 || record.eligibilityEvidence.length>0 || /admission|brochure|prospectus|advertisement/i.test(record.title));
}
const HAS_PDF=spawnSync('pdftotext',['-v'],{stdio:'ignore',timeout:2000}).status===0;
async function pdfText(bytes) {
  if(!HAS_PDF)throw new Error('PDF reader not installed on this server');
  return new Promise((resolve,reject)=>{
    const p=execFile('pdftotext',['-layout','-f','1','-l','30','-','-'],{encoding:'utf8',timeout:15000,maxBuffer:1024*1024},(error,out)=>error?reject(new Error('PDF text extraction failed or exceeded limits')):resolve(out));
    p.stdin.on('error',()=>{}); p.stdin.end(bytes);
  });
}
async function fetchDocument(raw, sourceUrl) {
  let url=raw;
  const signal=AbortSignal.timeout(18000);
  for(let redirect=0;redirect<5;redirect++){
    if(!sameInstitution(url,sourceUrl))throw new Error('External or unsupported URL not crawled');
    const res=await fetch(url,{signal,redirect:'manual',headers:{'User-Agent':'AdmissionsTracker/2.0 (public admissions notices; low-frequency monitor)','Accept':'text/html,application/pdf,*/*;q=0.4'}});
    if(res.status>=300&&res.status<400){const loc=res.headers.get('location');await res.body?.cancel();if(!loc)throw new Error('Redirect missing location');url=safeUrl(loc,url);if(!url)throw new Error('Invalid redirect');continue;}
    if(!res.ok){await res.body?.cancel();throw new Error('HTTP '+res.status);}
    const type=res.headers.get('content-type')||'';
    const limit=/pdf/i.test(type)||/\.pdf(?:$|[?#])/i.test(url)?8*1024*1024:3*1024*1024;
    if(Number(res.headers.get('content-length'))>limit){await res.body?.cancel();throw new Error('Document exceeds size limit');}
    const chunks=[];let length=0;
    for await(const chunk of res.body){length+=chunk.length;if(length>limit)throw new Error('Document exceeds size limit');chunks.push(Buffer.from(chunk));}
    const bytes=Buffer.concat(chunks);
    const isPdf=bytes.subarray(0,5).toString()==='%PDF-';
    if(isPdf)return {url,kind:'PDF',bytes,hash:hash(bytes)};
    const html=bytes.toString('utf8');
    if(!/html|xhtml/i.test(type)&&!/<(?:html|body|a|div)\b/i.test(html.slice(0,4000)))throw new Error('Unsupported document content');
    return {url,kind:'HTML',text:htmlText(html),html,hash:hash(bytes)};
  }
  throw new Error('Too many redirects');
}
async function scanSource(source,old={},fetcher=fetchDocument) {
  const checkedAt=now();
  const candidates=new Map();const visited=new Set();const oldByUrl=new Map((old.candidates||[]).map(x=>[x.noticeUrl,x]));
  let root; let discoveredLinks=[]; let checkedChildren=0, pdfFailures=0;
  const isRegistry = ['All IITs','All NITs'].includes(source.institution);
  const addLinkOnly=(link,error)=>{
    const prev=oldByUrl.get(link.url);
    if(prev&&prev.parseStatus==='parsed'){candidates.set(link.url,{...prev,stale:true,parseError:String(error),lastAttempt:checkedAt});return;}
    candidates.set(link.url,{...extractedRecord({title:link.title,text:'',url:link.url,source,kind:link.isPdf?'PDF':'HTML',status:'link-only'}),parseError:String(error)});
  };
  async function process(doc,title,depth) {
    visited.add(doc.url);
    if(doc.kind==='PDF'){
      try {
        const text=await pdfText(doc.bytes);
        if(clean(text).length<35) throw new Error('No readable text; scanned PDF may require OCR');
        const record=extractedRecord({title,text,url:doc.url,source,kind:'PDF'});
        if(hasAdmissionEvidence(record,text))candidates.set(doc.url,record);
        else addLinkOnly({title,url:doc.url,isPdf:true},'No clear programme admission evidence in readable text');
      }catch(e){pdfFailures++; addLinkOnly({title,url:doc.url,isPdf:true},e.message);}
      return;
    }
    const links=anchors(doc.html,doc.url);
    const pageTitle=clean(htmlText((doc.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||''))||title;
    const record=extractedRecord({title:depth===0?pageTitle:title,text:doc.text,url:doc.url,source,links,kind:'HTML'});
    if(!isRegistry && hasAdmissionEvidence(record,doc.text) && (depth>0||source.scope!=='homepage-discovery'))candidates.set(doc.url,record);
    const found=discoveries(doc.html,doc.url);
    if(depth===0)discoveredLinks=found;
    if(isRegistry||depth>=2)return;
    // Crawl at most four relevant documents per source per run. Never follow external application forms.
    for(const link of found.filter(l=>sameInstitution(l.url,source.url)&&l.score>=8&&!visited.has(l.url)).slice(0,depth===0?3:2)){
      if(checkedChildren>=4)break; visited.add(link.url); checkedChildren++;
      if(link.isPdf&&!HAS_PDF){addLinkOnly(link,'PDF processing requires scheduled worker');continue;}
      try{const child=await fetcher(link.url,source.url); await process(child,link.title,depth+1);}
      catch(e){addLinkOnly(link,e.message);}
    }
    // Surface other strong notice links without implying that their contents were parsed.
    for(const link of found.filter(l=>l.score>=10&&l.isPdf&&!visited.has(l.url)).slice(0,8)){
      if(sameInstitution(link.url,source.url))addLinkOnly(link,'Queued for future scan or manual review');
    }
  }
  try{
    root=await fetcher(source.url,source.url);
    await process(root,source.name,0);
    return {status:'healthy',lastChecked:checkedAt,hash:root.hash,changed:Boolean(old.hash&&old.hash!==root.hash),changes:(old.changes||0)+(old.hash&&old.hash!==root.hash?1:0),discoveredLinks,discoveredLinkCount:discoveredLinks.length,dateMentions:root.text?extractDateEvidence(root.text).slice(0,6).map(x=>x.evidence):[],candidates:[...candidates.values()].filter(isAdmissionCandidate).slice(0,18),checkedChildren,pdfFailures,pdfReaderAvailable:HAS_PDF};
  }catch(e){
    return {...old,status:'unreachable',lastChecked:checkedAt,error:String(e.message).slice(0,200),changed:false,candidates:(old.candidates||[]).map(x=>({...x,stale:true,lastAttempt:checkedAt}))};
  }
}
async function scanAll({state=readState(),sources=readSources(),onUpdate=()=>{},persist=true}={}){
  const active=sources.filter(s=>s.enabled), byInstitute=new Map();
  for(const s of active){const group=byInstitute.get(s.institution)||[];group.push(s);byInstitute.set(s.institution,group);}
  const groups=[...byInstitute.values()];let cursor=0;
  async function worker(){while(cursor<groups.length){const group=groups[cursor++];for(const source of group){state[source.id]=await scanSource(source,state[source.id]);onUpdate(state,source);if(persist)saveState(state);}}}
  await Promise.all(Array.from({length:Math.min(4,groups.length)},worker));
  return state;
}
function listCandidates(state,sources) {
  const map=new Map();
  for(const s of sources.filter(x=>x.enabled))for(const c of state[s.id]?.candidates||[]){
    if(!isAdmissionCandidate(c))continue;
    const prior=map.get(c.id);
    if(!prior || (prior.stale&&!c.stale) || (prior.parseStatus!=='parsed'&&c.parseStatus==='parsed'&&!c.stale))map.set(c.id,c);
  }
  return [...map.values()].sort((a,b)=>Number(!!a.stale)-Number(!!b.stale)||Number(b.parseStatus==='parsed')-Number(a.parseStatus==='parsed')||String(b.checkedAt).localeCompare(String(a.checkedAt)));
}
module.exports={decode,htmlText,anchors,discoveries,dateISO,extractDateEvidence,extractedRecord,hasAdmissionEvidence,isAdmissionCandidate,sameInstitution,scanSource,scanAll,listCandidates,readSources,readState,pdfText,HAS_PDF};
if(require.main===module){
  scanAll({onUpdate:(state,s)=>console.log(s.id,state[s.id].status,'candidates:',state[s.id].candidates?.length||0)}).then(state=>console.log('Scan completed:',listCandidates(state,readSources()).length,'candidates')).catch(e=>{console.error(e);process.exitCode=1;});
}
