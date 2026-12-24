const $ = id => document.getElementById(id);
let admissions = [], sources = [], institutes = [], candidates = [], candidateLimit = 24, candidatePeriod = "current";
const escapeHtml = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
function safeHref(value){try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?escapeHtml(u.href):"#";}catch{return "#";}}
const fmt = (value, opts={day:'2-digit',month:'short',year:'numeric'}) => value ? new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',...opts}).format(new Date(value)) : 'Not announced';
const statusFor = item => { if(item.status==='Closed') return 'Closed'; if(item.applicationStart && new Date(item.applicationStart)>new Date())return 'Upcoming'; if(!item.applicationDeadline) return item.status||'Upcoming'; return new Date(item.applicationDeadline) >= new Date() ? 'Open' : 'Closed'; };
function daysLeft(date){ if(!date)return null; return Math.ceil((new Date(date)-new Date())/86400000); }
function updateHero(){ const upcoming=admissions.filter(x=>statusFor(x)==='Open'&&x.applicationDeadline).sort((a,b)=>new Date(a.applicationDeadline)-new Date(b.applicationDeadline))[0]; if(!upcoming){$('countdown').textContent='—';$('countdownLabel').textContent='No verified open deadline';return;} const d=daysLeft(upcoming.applicationDeadline); $('countdown').textContent=d<0?'Closed':`${d} day${d===1?'':'s'}`; $('countdownLabel').textContent=`${upcoming.institution} · ${fmt(upcoming.applicationDeadline,{day:'numeric',month:'short'})}`; }
function renderAdmissions(){ const q=$('search').value.toLowerCase(), it=$('instituteFilter').value, p=$('programmeFilter').value, m=$('modeFilter').value, g=$('gateFilter').value, st=$('statusFilter').value;
 const list=admissions.filter(x=>{const text=[x.institution,x.department,x.programme,x.specialisation,x.mode].join(' ').toLowerCase();return (!q||text.includes(q))&&(it==='all'||x.instituteType===it)&&(p==='all'||x.programme===p)&&(m==='all'||x.mode===m)&&(g==='all'||(g==='GATE status not confirmed'&&!/gate required/i.test(x.gate||''))||(g==='GATE required'&&/gate required/i.test(x.gate||'')))&&(st==='all'||(st==='active'&&['Open','Upcoming'].includes(statusFor(x)))||statusFor(x)===st);});
 $('resultCount').textContent=`${list.length} opportunit${list.length===1?'y':'ies'}`; $('totalCount').textContent=admissions.length; $('openCount').textContent=admissions.filter(x=>statusFor(x)==='Open').length; $('navAdmissions').textContent=admissions.filter(x=>['Open','Upcoming'].includes(statusFor(x))).length;
 $('opportunityList').innerHTML=list.length?list.map(x=>{const s=statusFor(x), dates=[['Application opens',x.applicationStart],['Application deadline',x.applicationDeadline],['Written test',x.writtenTest],['Interview',x.interview],['Result',x.result],['Registration',x.registration]].filter(a=>a[1]);return `<article class="op-card"><div><div class="op-top"><span class="inst-type">${x.instituteType}</span><span class="status ${s.toLowerCase()}">${s}</span><span class="op-sub">${x.academicYear||''} · ${x.term||''}</span></div><h3>${x.institution} — ${x.programme} ${x.mode?`(${x.mode})`:''}</h3><div class="op-sub">${x.department||'Department not specified'} · ${x.specialisation||''}</div><div class="chips"><span class="chip">${x.mode||'Mode not stated'}</span><span class="chip">${x.gate||'GATE status not stated'}</span></div><div class="timeline">${[['Application opens',x.applicationStart],['Application deadline',x.applicationDeadline],['Written test',x.writtenTest],['Interview',x.interview],['Result',x.result],['Registration',x.registration]].map(a=>`<div class="milestone"><b>${a[0]}</b>${a[1]?fmt(a[1],{day:'numeric',month:'short',year:'numeric'}):'<span>Not announced</span>'}</div>`).join('')}</div><div class="op-sub" style="margin-top:12px;line-height:1.55">${x.notes||''}</div></div><aside class="op-side"><div class="deadline-label">APPLICATION DEADLINE</div><div class="deadline">${x.applicationDeadline?fmt(x.applicationDeadline,{day:'numeric',month:'short',year:'numeric'}):'Not announced'}</div><div class="deadline-time">${x.applicationDeadline?new Date(x.applicationDeadline).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST':'Check official notice'}</div><div class="op-actions"><a class="linkbtn primary" href="${x.applyUrl||x.sourceUrl}" target="_blank" rel="noopener">Apply ↗</a><a class="linkbtn" href="${x.noticeUrl||x.sourceUrl}" target="_blank" rel="noopener">Notice ↗</a><a class="linkbtn" href="${x.sourceUrl}" target="_blank" rel="noopener">Source ↗</a></div><div class="source-type" style="margin-top:10px">Verified: ${fmt(x.lastVerified,{day:'numeric',month:'short',year:'numeric'})}</div></aside></article>`;}).join(''):'<div class="empty">No matching opportunities. Try changing the filters.</div>';
 updateHero(); }
function renderInstitutes(){ const q=$('instituteSearch').value.toLowerCase(); const rows=institutes.filter(x=>x.name.toLowerCase().includes(q)||x.state.toLowerCase().includes(q)); $('instituteDirectory').innerHTML=rows.map(x=>{const programmeLinked=sources.some(s=>s.institution===x.name&&s.scope==='programme-admissions');const homepageLinked=sources.some(s=>s.institution===x.name&&s.scope==='homepage-discovery');const label=programmeLinked?'Programme admissions page linked':homepageLinked?'Official site linked · admissions page review':'Source setup pending';return `<div class="directory-item"><span class="inst-type">${x.type}</span><span class="directory-name">${x.name}</span><span class="directory-state">${x.state}</span><span class="directory-pending">${label}</span></div>`;}).join(''); }
function renderSources(){
 const enabled=sources.filter(s=>s.enabled);
 $('sourceCount').textContent=enabled.filter(s=>s.status==='healthy').length+'/'+enabled.length;
 const checks=enabled.map(s=>s.lastChecked).filter(Boolean).sort().pop();
 $('sourceChecked').textContent=checks?'Last check '+fmt(checks,{hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'}):'First check pending';
 $('sourceList').innerHTML=enabled.map(s=>{
  const links=s.discoveredLinks||[];
  const linksHtml=links.slice(0,4).map(x=>'<a class="source-type" style="display:block;margin-top:5px" href="'+safeHref(x.url)+'" target="_blank" rel="noopener noreferrer">'+(x.isPdf?'PDF · ':'')+escapeHtml(x.title||x.url)+' ↗</a>').join('');
  return `<div class="source"><div><div class="source-name"><a href="${safeHref(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)} ↗</a></div><div class="source-type">${escapeHtml(s.type)} · ${escapeHtml(s.institution)}</div>${s.changed?'<div class="source-type" style="color:#a96a0c">Page changed — review notice</div>':''}${links.length?'<div class="source-type" style="margin-top:7px">'+links.length+' possible links · '+(s.candidates||[]).length+' extracted or queued notices</div>'+linksHtml:''}${s.error?'<div class="source-type">'+escapeHtml(s.error)+'</div>':''}</div><div class="source-state ${s.status==='healthy'?'healthy':s.status==='unreachable'?'unreachable':''}">${escapeHtml(s.status||'pending')}<br>${s.lastChecked?fmt(s.lastChecked,{hour:'2-digit',minute:'2-digit'}):'Not checked'}</div></div>`;
 }).join('');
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
 if(c.stale||c.parseStatus!=='parsed'||other||!future.length||!c.programmes?.length)return {period:'review',label:c.stale?'Stale notice':other?'Other notice / review':'Application dates unclear',sortDate:''};
 // Mixed or ambiguous application dates are review leads, not confirmed openings.
 const clearFuture=future.filter(d=>!d.ambiguous);
 if(!clearFuture.length)return {period:'review',label:'Ambiguous application dates',sortDate:''};
 const futureDeadlines=clearFuture.filter(d=>d.event==='Application deadline');
 const sortDate=(futureDeadlines.length?futureDeadlines:clearFuture).map(d=>d.date).sort()[0];
 return {period:'current',label:futureDeadlines.length?'Deadline detected':'Opening date detected',sortDate};
}
function renderCandidates(){
 const q=$('candidateSearch').value.trim().toLowerCase(), program=$('candidateProgramme').value, mode=$('candidateMode').value, format=$('candidateFormat').value, quality=$('candidateQuality').value;
 const today=istDay();
 const timing=new Map(candidates.map(c=>[c.id,candidateTiming(c,today)]));
 const counts={current:0,review:0,past:0,all:candidates.length};
 for(const t of timing.values())counts[t.period]++;
 for(const key of Object.keys(counts))$('period-'+key).textContent=counts[key];
 $('navNotices').textContent=counts.current;
 const filtered=candidates.filter(c=>{
  const text=[c.institution,c.title,...(c.programmes||[]),...(c.modes||[]),...(c.departmentEvidence||[]),...(c.eligibilityEvidence||[]),...(c.gateEvidence||[])].join(' ').toLowerCase();
  return (candidatePeriod==='all'||timing.get(c.id).period===candidatePeriod)&&(!q||text.includes(q))&&(program==='all'||(c.programmes||[]).includes(program))&&(mode==='all'||(c.modes||[]).includes(mode))&&(format==='all'||c.kind===format)&&(quality==='all'||(quality==='stale'?c.stale:c.parseStatus===quality&&!c.stale));
 });
 filtered.sort((a,b)=>{const x=timing.get(a.id),y=timing.get(b.id);const rank={current:0,review:1,past:2};return rank[x.period]-rank[y.period]||(x.period==='current'?x.sortDate.localeCompare(y.sortDate):x.period==='past'?y.sortDate.localeCompare(x.sortDate):0)||String(b.checkedAt).localeCompare(String(a.checkedAt));});
 const parsed=candidates.filter(c=>c.parseStatus==='parsed'&&!c.stale).length;
 $('candidateCount').textContent=candidates.length+' detected · '+parsed+' text extracted';
 $('candidateSummary').textContent=filtered.length+' matching notices · dates are unverified';
 $('candidateList').innerHTML=filtered.slice(0,candidateLimit).map(c=>{
  const t=timing.get(c.id);const dates=(c.dateEvidence||[]);const grouped=[...new Map(dates.map(x=>[x.event+'|'+x.date,x])).values()];
  const gateHint=c.gateEvidence?.length?'GATE mentioned · read evidence':'GATE requirement not established';
  const list=(arr)=>arr?.length?arr.map(escapeHtml).join(' / '):'Not established';
  const apply=(c.applyLinks||[]).map(l=>'<a class="linkbtn" href="'+safeHref(l.url)+'" target="_blank" rel="noopener noreferrer">Application-related link ↗</a>').join('');
  const evidence=detail('Date evidence',dates.map(d=>d.event+': '+d.evidence+(d.ambiguous?' (multiple dates; verify)':'')))+detail('Eligibility evidence',c.eligibilityEvidence)+detail('GATE evidence',c.gateEvidence)+detail('Department evidence',c.departmentEvidence)+detail('Study-mode evidence',c.modeEvidence);
  return `<article class="op-card candidate-card"><div class="candidate-header"><div><div class="op-top"><span class="inst-type">${escapeHtml(c.kind)}</span><span class="op-sub">${escapeHtml(c.institution)}</span><span class="period-tag ${t.period}">${escapeHtml(t.label)}</span></div><h3>${escapeHtml(c.title)}</h3><div class="candidate-text">${list(c.programmes)} · ${list(c.modes)}</div></div><span class="candidate-badge">${c.stale?'Stale · needs review':c.parseStatus==='parsed'?'Text extracted · needs verification':'Link only · needs review'}</span></div><div class="chips"><span class="chip">${gateHint}</span>${c.departmentEvidence?.length?'<span class="chip">CSE / IT-related wording detected</span>':''}</div><div class="candidate-dates">${grouped.length?grouped.slice(0,12).map(d=>`<div class="candidate-date"><small>${escapeHtml(d.event)}${d.ambiguous?' · check range':''}</small>${escapeHtml(d.asPublished||d.date)}</div>`).join(''):'<div class="candidate-text">No explicit dates extracted from this notice.</div>'}</div>${c.parseError?'<div class="candidate-error">'+escapeHtml(c.parseError)+'</div>':''}${evidence?'<div class="candidate-evidence">'+evidence+'</div>':''}<div class="op-actions"><a class="linkbtn primary" href="${safeHref(c.noticeUrl)}" target="_blank" rel="noopener noreferrer">Open notice ↗</a>${apply}<a class="linkbtn" href="${safeHref(c.sourceUrl)}" target="_blank" rel="noopener noreferrer">Official source ↗</a></div><div class="source-type" style="margin-top:10px">Extracted / detected: ${fmt(c.checkedAt,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})} IST</div></article>`;
 }).join('')||'<div class="empty">No notices match this view. Try Needs date review or Past notices, or change your filters.</div>';
 $('candidateMore').hidden=filtered.length<=candidateLimit;
}
async function load(){
 try{
  const [a,s,i,c]=await Promise.all(['/api/admissions','/api/sources','/api/institutes','/api/candidates'].map(async p=>{const response=await fetch(p,{cache:'no-store'});if(!response.ok)throw Error(p);return response.json();}));
  admissions=a;sources=s;institutes=i;candidates=c;
  renderAdmissions();renderSources();renderInstitutes();renderCandidates();
  $('updatedAt').textContent='Dashboard loaded '+new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST';
  $('liveStatus').textContent='Connected';
 }catch(e){$('liveStatus').textContent='API offline';$('candidateSummary').textContent='Could not load latest data. Try refreshing the page.';}
}
['search','instituteFilter','programmeFilter','modeFilter','gateFilter','statusFilter'].forEach(id=>$(id).addEventListener('input',renderAdmissions));
$('instituteSearch').addEventListener('input',renderInstitutes);
['candidateSearch','candidateProgramme','candidateMode','candidateFormat','candidateQuality'].forEach(id=>$(id).addEventListener('input',()=>{candidateLimit=24;renderCandidates();}));
const viewNames=['admissions','notices','sources','institutes'];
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
 renderCandidates();
});
$('candidateMore').addEventListener('click',()=>{candidateLimit+=24;renderCandidates();});
$('refreshBtn').addEventListener('click',async()=>{
 const btn=$('refreshBtn');btn.disabled=true;btn.textContent='Requesting scan…';
 try{const res=await fetch('/api/refresh',{method:'POST'});const body=await res.json();btn.textContent=body.message||'Scan requested';setTimeout(load,4000);}
 catch{btn.textContent='Could not start scan';}
 finally{setTimeout(()=>{btn.textContent='↻ Check official pages';btn.disabled=false;},6000);}
});
load();setInterval(load,60000);
