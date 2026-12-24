const $ = id => document.getElementById(id);
let admissions = [], sources = [], institutes = [], candidates = [], candidateLimit = 24, candidatePeriod = "current";
const escapeHtml = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
function safeHref(value){try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?escapeHtml(u.href):"#";}catch{return "#";}}
const fmt = (value, opts={day:'2-digit',month:'short',year:'numeric'}) => value ? new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',...opts}).format(new Date(value)) : 'Not announced';
const statusFor = item => { if(item.status==='Closed') return 'Closed'; if(item.applicationStart && new Date(item.applicationStart)>new Date())return 'Upcoming'; if(!item.applicationDeadline) return item.status||'Upcoming'; return new Date(item.applicationDeadline) >= new Date() ? 'Open' : 'Closed'; };
function daysLeft(date){ if(!date)return null; return Math.ceil((new Date(date)-new Date())/86400000); }
function updateHero(){ const upcoming=admissions.filter(x=>statusFor(x)==='Open'&&x.applicationDeadline).sort((a,b)=>new Date(a.applicationDeadline)-new Date(b.applicationDeadline))[0]; if(!upcoming){$('countdown').textContent='—';$('countdownLabel').textContent='No verified open deadline';return;} const d=daysLeft(upcoming.applicationDeadline); $('countdown').textContent=d<0?'Closed':`${d} day${d===1?'':'s'}`; $('countdownLabel').textContent=`${upcoming.institution} · ${fmt(upcoming.applicationDeadline,{day:'numeric',month:'short'})}`; }
function verifiedCard(x){const s=statusFor(x), dates=[['Application opens',x.applicationStart],['Application deadline',x.applicationDeadline],['Written test',x.writtenTest],['Interview',x.interview],['Result',x.result],['Registration',x.registration]].filter(a=>a[1]);return `<article class="op-card"><div><div class="op-top"><span class="inst-type">${x.instituteType}</span><span class="status ${s.toLowerCase()}">${s}</span><span class="period-tag current">Verified</span><span class="op-sub">${x.academicYear||''} · ${x.term||''}</span></div><h3>${x.institution} — ${x.programme} ${x.mode?`(${x.mode})`:''}</h3><div class="op-sub">${x.department||'Department not specified'} · ${x.specialisation||''}</div><div class="chips"><span class="chip">${x.mode||'Mode not stated'}</span><span class="chip">${x.gate||'GATE status not stated'}</span></div><div class="timeline">${[['Application opens',x.applicationStart],['Application deadline',x.applicationDeadline],['Written test',x.writtenTest],['Interview',x.interview],['Result',x.result],['Registration',x.registration]].map(a=>`<div class="milestone"><b>${a[0]}</b>${a[1]?fmt(a[1],{day:'numeric',month:'short',year:'numeric'}):'<span>Not announced</span>'}</div>`).join('')}</div><div class="op-sub" style="margin-top:12px;line-height:1.55">${x.notes||''}</div></div><aside class="op-side"><div class="deadline-label">APPLICATION DEADLINE</div><div class="deadline">${x.applicationDeadline?fmt(x.applicationDeadline,{day:'numeric',month:'short',year:'numeric'}):'Not announced'}</div><div class="deadline-time">${x.applicationDeadline?new Date(x.applicationDeadline).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST':'Check official notice'}</div><div class="op-actions"><a class="linkbtn primary" href="${x.applyUrl||x.sourceUrl}" target="_blank" rel="noopener">Apply ↗</a><a class="linkbtn" href="${x.noticeUrl||x.sourceUrl}" target="_blank" rel="noopener">Notice ↗</a><a class="linkbtn" href="${x.sourceUrl}" target="_blank" rel="noopener">Source ↗</a></div><div class="source-type" style="margin-top:10px">Verified: ${fmt(x.lastVerified,{day:'numeric',month:'short',year:'numeric'})}</div></aside></article>`;}

let sourcesType='IIT', institutesType='IIT';
const alphabet=(x,y)=>x.name.localeCompare(y.name,'en-IN',{sensitivity:'base',ignorePunctuation:true});
function coverageFor(name){
 const linked=sources.filter(s=>s.enabled&&s.institution===name);
 if(linked.some(s=>s.scope==='programme-admissions'||/official admissions page|department page/i.test(s.type||'')))return {label:'Programme page linked',kind:'configured'};
 if(linked.length)return {label:'Homepage linked',kind:'discovery'};
 return {label:'Setup pending',kind:'pending'};
}
function coverageBadge(name){const c=coverageFor(name);return '<span class="coverage-label '+c.kind+'">'+c.label+'</span>';}
function renderInstitutes(){
 const q=$('instituteSearch').value.trim().toLowerCase();
 const rows=institutes.filter(x=>x.type===institutesType&&(!q||x.name.toLowerCase().includes(q)||x.state.toLowerCase().includes(q))).sort(alphabet);
 $('instituteDirectory').className='directory '+institutesType.toLowerCase()+'-theme';
 $('instituteDirectory').innerHTML=rows.map(x=>'<div class="directory-item"><span class="inst-type">'+escapeHtml(x.type)+'</span><span class="directory-name">'+escapeHtml(x.name)+'</span><span class="directory-state">'+escapeHtml(x.state)+'</span><div class="directory-pending">'+coverageBadge(x.name)+'</div></div>').join('')||'<div class="empty">No matching institutes.</div>';
}
function sourceRow(s){
 const title=s.name.startsWith(s.institution+' — ')?s.name.slice(s.institution.length+3):s.name;
 const status=s.status||'pending';
 return '<div class="source-row"><div><a class="source-link" href="'+safeHref(s.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(title)+' ↗</a><div class="source-type">'+escapeHtml(s.type)+(s.changed?' · Page changed':'')+'</div>'+(s.error?'<div class="source-type">'+escapeHtml(s.error)+'</div>':'')+'</div><div class="source-state '+(status==='healthy'?'healthy':status==='unreachable'?'unreachable':'')+'">'+escapeHtml(status)+'<br>'+(s.lastChecked?fmt(s.lastChecked,{hour:'2-digit',minute:'2-digit'}):'Not checked')+'</div></div>';
}
function renderSources(){
 const enabled=sources.filter(s=>s.enabled);
 $('sourceCount').textContent=enabled.filter(s=>s.status==='healthy').length+'/'+enabled.length;
 const checks=enabled.map(s=>s.lastChecked).filter(Boolean).sort().pop();
 $('sourceChecked').textContent=checks?'Last check '+fmt(checks,{hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'}):'First check pending';
 const rows=institutes.filter(i=>i.type===sourcesType).sort(alphabet);
 $('sourceList').className='grouped-sources '+sourcesType.toLowerCase()+'-theme';
 const card=(name,list,reference=false)=>'<article class="source-group"><header class="source-group-head"><div><h3>'+escapeHtml(name)+'</h3>'+(reference?'':coverageBadge(name))+'</div><span class="source-group-count">'+list.filter(s=>s.status==='healthy').length+'/'+list.length+' reachable</span></header>'+(list.length?list.sort(alphabet).map(sourceRow).join(''):'<div class="source-row source-type">No configured sources.</div>')+'</article>';
 const main=rows.map(i=>card(i.name,enabled.filter(s=>s.institution===i.name))).join('');
 const references=enabled.filter(s=>s.institution==='All '+sourcesType+'s');
 $('sourceList').innerHTML=main+(references.length?card('Central reference sources',references,true):'');
}
function detail(title,items){
 if(!items?.length)return '';
 return `<details><summary>${escapeHtml(title)} (${items.length})</summary><ul>${items.map(x=>'<li>'+escapeHtml(x)+'</li>').join('')}</ul></details>`;
}
// Date-only evidence uses the admissions timezone, including today until midnight IST.
function istDay(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
}
function candidateTiming(c,today=istDay()){
 const events=(c.dateEvidence||[]).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.date||''));
 const applications=events.filter(d=>['Application deadline','Application opens'].includes(d.event));
 const deadlines=applications.filter(d=>d.event==='Application deadline');
 const future=applications.filter(d=>d.date>=today);
 if(applications.length && !future.length)return {period:'past',label:'Application dates passed',sortDate:applications.map(d=>d.date).sort().pop()};
 if(!applications.length && events.length && events.every(d=>d.date<today))return {period:'past',label:'Past dated notice',sortDate:events.map(d=>d.date).sort().pop()};
 const other=/\b(?:leave application|open elective|academic calendar|recruitment|post[ -]?doctoral|selection list|selected candidates|shortlisted candidates|merit list|reporting instructions|alumni awards)\b/i.test(c.title||'');
 if(c.stale||c.parseStatus!=='parsed'||other||!future.length||!c.programmes?.length)return {period:'review',label:c.stale?'Stale notice':other?'Admission stage / review':'Application dates unclear',sortDate:''};
 // Mixed or ambiguous application dates are review leads, not confirmed openings.
 const clearFuture=future.filter(d=>!d.ambiguous);
 if(!clearFuture.length)return {period:'review',label:'Ambiguous application dates',sortDate:''};
 const futureDeadlines=clearFuture.filter(d=>d.event==='Application deadline');
 const sortDate=(futureDeadlines.length?futureDeadlines:clearFuture).map(d=>d.date).sort()[0];
 return {period:'current',label:futureDeadlines.length?'Deadline detected':'Opening date detected',sortDate};
}

function candidateCard(c,t){const dates=(c.dateEvidence||[]);const grouped=[...new Map(dates.map(x=>[x.event+'|'+x.date,x])).values()];
  const gateHint=c.gateEvidence?.length?'GATE mentioned · read evidence':'GATE requirement not established';
  const list=(arr)=>arr?.length?arr.map(escapeHtml).join(' / '):'Not established';
  const apply=(c.applyLinks||[]).map(l=>'<a class="linkbtn" href="'+safeHref(l.url)+'" target="_blank" rel="noopener noreferrer">Application-related link ↗</a>').join('');
  const evidence=detail('Date evidence',dates.map(d=>d.event+': '+d.evidence+(d.ambiguous?' (multiple dates; verify)':'')))+detail('Eligibility evidence',c.eligibilityEvidence)+detail('GATE evidence',c.gateEvidence)+detail('Department evidence',c.departmentEvidence)+detail('Study-mode evidence',c.modeEvidence);
  return `<article class="op-card candidate-card"><div class="candidate-header"><div><div class="op-top"><span class="inst-type">${escapeHtml(c.kind)}</span><span class="op-sub">${escapeHtml(c.institution)}</span><span class="period-tag ${t.period}">${escapeHtml(t.label)}</span></div><h3>${escapeHtml(c.title)}</h3><div class="candidate-text">${list(c.programmes)} · ${list(c.modes)}</div></div><span class="candidate-badge">${c.stale?'Stale · needs review':c.parseStatus==='parsed'?'Text extracted · needs verification':'Link only · needs review'}</span></div><div class="chips"><span class="chip">${gateHint}</span>${c.departmentEvidence?.length?'<span class="chip">CSE / IT-related wording detected</span>':''}</div><div class="candidate-dates">${grouped.length?grouped.slice(0,12).map(d=>`<div class="candidate-date"><small>${escapeHtml(d.event)}${d.ambiguous?' · check range':''}</small>${escapeHtml(d.asPublished||d.date)}</div>`).join(''):'<div class="candidate-text">No explicit dates extracted from this notice.</div>'}</div>${c.parseError?'<div class="candidate-error">'+escapeHtml(c.parseError)+'</div>':''}${evidence?'<div class="candidate-evidence">'+evidence+'</div>':''}<div class="op-actions"><a class="linkbtn primary" href="${safeHref(c.noticeUrl)}" target="_blank" rel="noopener noreferrer">Open notice ↗</a>${apply}<a class="linkbtn" href="${safeHref(c.sourceUrl)}" target="_blank" rel="noopener noreferrer">Official source ↗</a></div><div class="source-type" style="margin-top:10px">Extracted / detected: ${fmt(c.checkedAt,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})} IST</div></article>`;
}
function canonicalLink(value){try{const u=new URL(value);u.hash='';u.pathname=u.pathname.replace(/\/$/,'');return u.href;}catch{return '';}}
function unifiedRecords(){
 const verifiedLinks=new Set(admissions.map(x=>canonicalLink(x.noticeUrl)).filter(Boolean));
 const today=istDay();
 const records=admissions.map(x=>{const s=statusFor(x),period=s==='Closed'?'past':(!x.applicationDeadline&&!x.applicationStart?'review':'current');return {item:x,verified:true,period,sortDate:x.applicationDeadline||x.applicationStart||'',programmes:[x.programme],modes:[x.mode],type:x.instituteType,search:[x.institution,x.department,x.programme,x.specialisation,x.mode,x.notes,x.gate].join(' '),gate:/\bGATE\b/i.test(x.gate||'')};});
 for(const c of candidates){
  if(verifiedLinks.has(canonicalLink(c.noticeUrl)))continue;
  const t=candidateTiming(c,today);
  const type=institutes.find(i=>i.name===c.institution)?.type||(/\bIIT\b/i.test(c.institution)?'IIT':'NIT');
  records.push({item:c,verified:false,...t,timing:t,programmes:c.programmes||[],modes:c.modes||[],type,search:[c.institution,c.title,...(c.programmes||[]),...(c.modes||[]),...(c.departmentEvidence||[]),...(c.eligibilityEvidence||[]),...(c.gateEvidence||[])].join(' '),gate:!!c.gateEvidence?.length});
 }
 return records;
}
function renderAdmissions(){
 const q=$('search').value.trim().toLowerCase(), type=$('instituteFilter').value, program=$('programmeFilter').value, mode=$('modeFilter').value, verification=$('verificationFilter').value, gate=$('gateFilter').value;
 const records=unifiedRecords(),counts={current:0,review:0,past:0,all:records.length};
 for(const r of records)counts[r.period]++;
 for(const key of Object.keys(counts))$('period-'+key).textContent=counts[key];
 $('navAdmissions').textContent=counts.current;
 const rank={current:0,review:1,past:2};
 const list=records.filter(r=>(candidatePeriod==='all'||r.period===candidatePeriod)&&(!q||r.search.toLowerCase().includes(q))&&(type==='all'||r.type===type)&&(program==='all'||r.programmes.includes(program))&&(mode==='all'||r.modes.includes(mode))&&(verification==='all'||(verification==='verified')===r.verified)&&(gate==='all'||(gate==='mentioned')===r.gate));
 list.sort((a,b)=>rank[a.period]-rank[b.period]||(a.period==='current'?String(a.sortDate).localeCompare(String(b.sortDate)):a.period==='past'?String(b.sortDate).localeCompare(String(a.sortDate)):0)||Number(b.verified)-Number(a.verified)||String(a.item.institution).localeCompare(String(b.item.institution)));
 $('resultCount').textContent=list.length+' admissions · '+list.filter(r=>r.verified).length+' verified · '+list.filter(r=>!r.verified).length+' auto-detected';
 $('opportunityList').innerHTML=list.slice(0,candidateLimit).map(r=>r.verified?verifiedCard(r.item):candidateCard(r.item,r.timing)).join('')||'<div class="empty">No admissions match this view. Change your filters or check Needs date review.</div>';
 $('candidateMore').hidden=list.length<=candidateLimit;
 updateHero();
}
async function load(){
 try{
  const [a,s,i,c]=await Promise.all(['/api/admissions','/api/sources','/api/institutes','/api/candidates'].map(async p=>{const response=await fetch(p,{cache:'no-store'});if(!response.ok)throw Error(p);return response.json();}));
  admissions=a;sources=s;institutes=i;candidates=c;
  renderAdmissions();renderSources();renderInstitutes();
  $('updatedAt').textContent='Dashboard loaded '+new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST';
  $('liveStatus').textContent='Connected';
 }catch(e){$('liveStatus').textContent='API offline';$('resultCount').textContent='Could not load latest data. Try refreshing the page.';}
}
['search','instituteFilter','programmeFilter','modeFilter','gateFilter','verificationFilter'].forEach(id=>$(id).addEventListener('input',()=>{candidateLimit=24;renderAdmissions();}));
$('instituteSearch').addEventListener('input',renderInstitutes);
for(const button of document.querySelectorAll('[data-group][data-type]'))button.addEventListener('click',()=>{
 const group=button.dataset.group,type=button.dataset.type;
 if(group==='sources')sourcesType=type;else institutesType=type;
 for(const item of document.querySelectorAll('[data-group="'+group+'"]'))item.setAttribute('aria-pressed',String(item===button));
 if(group==='sources')renderSources();else renderInstitutes();
});
const viewNames=['admissions','sources','institutes'];
function showView(){
 const requested=location.hash.slice(1);
 const view=viewNames.includes(requested)?requested:'admissions';
 for(const name of viewNames)$('view-'+name).hidden=name!==view;
 for(const link of document.querySelectorAll('.dashboard-nav [data-view]')){
  if(link.dataset.view===view)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
}
window.addEventListener('hashchange',showView);
showView();
for(const button of document.querySelectorAll('[data-period]'))button.addEventListener('click',()=>{
 candidatePeriod=button.dataset.period;candidateLimit=24;
 for(const item of document.querySelectorAll('[data-period]'))item.setAttribute('aria-pressed',String(item===button));
 renderAdmissions();
});
$('candidateMore').addEventListener('click',()=>{candidateLimit+=24;renderAdmissions();});
$('refreshBtn').addEventListener('click',async()=>{
 const btn=$('refreshBtn');btn.disabled=true;btn.textContent='Requesting scan…';
 try{const res=await fetch('/api/refresh',{method:'POST'});const body=await res.json();btn.textContent=body.message||'Scan requested';setTimeout(load,4000);}
 catch{btn.textContent='Could not start scan';}
 finally{setTimeout(()=>{btn.textContent='↻ Check official pages';btn.disabled=false;},6000);}
});
load();setInterval(load,60000);
