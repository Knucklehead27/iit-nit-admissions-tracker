const $ = id => document.getElementById(id);
let admissions = [], sources = [], institutes = [], candidates = [], candidateLimit = 24, candidatePeriod = "current";
const escapeHtml = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
function safeHref(value){try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?escapeHtml(u.href):"#";}catch{return "#";}}
const fmt = (value, opts={day:'2-digit',month:'short',year:'numeric'}) => value ? new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',...opts}).format(new Date(value)) : 'Not announced';
const statusFor = item => { if(item.status==='Closed') return 'Closed'; if(item.applicationStart && new Date(item.applicationStart)>new Date())return 'Upcoming'; if(!item.applicationDeadline) return item.status||'Upcoming'; return new Date(item.applicationDeadline) >= new Date() ? 'Open' : 'Closed'; };
function daysLeft(date){ if(!date)return null; return Math.ceil((new Date(date)-new Date())/86400000); }
function updateHero(){ const upcoming=admissions.filter(x=>statusFor(x)==='Open'&&x.applicationDeadline).sort((a,b)=>new Date(a.applicationDeadline)-new Date(b.applicationDeadline))[0]; if(!upcoming){$('countdown').textContent='—';$('countdownLabel').textContent='No verified open deadline';return;} const d=daysLeft(upcoming.applicationDeadline); $('countdown').textContent=d<0?'Closed':`${d} day${d===1?'':'s'}`; $('countdownLabel').textContent=`${upcoming.institution} · ${fmt(upcoming.applicationDeadline,{day:'numeric',month:'short'})}`; }

const admissionMilestones=['Application opens','Application deadline','Written test','Interview','Shortlist','Result','Registration'];
function admissionLink(label,url,primary=false){
 if(!url||safeHref(url)==='#')return '';
 return '<a class="linkbtn'+(primary?' primary':'')+'" href="'+safeHref(url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(label)+' ↗</a>';
}
function admissionCard(v){
 const timeline=admissionMilestones.filter(label=>label!=='Shortlist'||v.milestones[label]?.length).map(label=>{
  const values=v.milestones[label]||[];
  return '<div class="milestone"><b>'+escapeHtml(label)+'</b>'+(values.length?values.slice(0,3).map(x=>'<div class="milestone-value">'+escapeHtml(x)+'</div>').join('')+(values.length>3?'<span>+'+(values.length-3)+' other dates</span>':''):'<span>'+escapeHtml(v.missingDate)+'</span>')+'</div>';
 }).join('');
 const actions=v.links.map((l,i)=>admissionLink(l.label,l.url,i===0)).join('');
 return `<article class="op-card admission-card"><div class="admission-main"><div class="op-top"><span class="inst-type">${escapeHtml(v.type)}</span><span class="status ${escapeHtml(v.statusClass)}">${escapeHtml(v.status)}</span><span class="period-tag ${v.verified?'current':'review'}">${v.verified?'Verified':'Needs verification'}</span>${v.periodText?'<span class="op-sub">'+escapeHtml(v.periodText)+'</span>':''}</div><h3>${escapeHtml(v.heading)}</h3>${v.subtitle?'<div class="op-sub notice-title">'+escapeHtml(v.subtitle)+'</div>':''}<div class="chips">${v.chips.filter(Boolean).map(x=>'<span class="chip">'+escapeHtml(x)+'</span>').join('')}</div><div class="timeline">${timeline}</div>${v.notes?'<div class="op-sub admission-notes">'+escapeHtml(v.notes)+'</div>':''}${v.evidence||''}</div><aside class="op-side"><div class="deadline-label">APPLICATION DEADLINE</div><div class="deadline">${v.deadlines.length?v.deadlines.slice(0,3).map(x=>'<div>'+escapeHtml(x)+'</div>').join(''):escapeHtml(v.missingDate)}${v.deadlines.length>3?'<small>+'+(v.deadlines.length-3)+' other dates</small>':''}</div><div class="deadline-time">${escapeHtml(v.deadlineNote)}</div><div class="op-actions">${actions}</div><div class="source-type admission-checked">${escapeHtml(v.checked)}</div></aside></article>`;
}
function verifiedCard(x){
 const s=statusFor(x), fields={'Application opens':x.applicationStart,'Application deadline':x.applicationDeadline,'Written test':x.writtenTest,'Interview':x.interview,'Shortlist':x.shortlist,'Result':x.result,'Registration':x.registration};
 const milestones=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v?[fmt(v)]:[]]));
 const links=[{label:'Apply',url:x.applyUrl},{label:'Notice',url:x.noticeUrl||x.sourceUrl},{label:'Source',url:x.sourceUrl}].filter(l=>l.url);
 return admissionCard({type:x.instituteType,status:s,statusClass:s.toLowerCase(),verified:true,periodText:[x.academicYear,x.term].filter(Boolean).join(' · '),heading:x.institution+' — '+x.programme+(x.mode?' ('+x.mode+')':''),subtitle:[x.department,x.specialisation].filter(Boolean).join(' · '),chips:[x.mode||'Mode not stated',x.gate||'GATE status not stated'],milestones,missingDate:'Not announced',deadlines:milestones['Application deadline'],deadlineNote:x.applicationDeadline?new Date(x.applicationDeadline).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST':'Check official notice',links,notes:x.notes,checked:'Verified: '+fmt(x.lastVerified)});
}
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


function candidateCard(c,t,type){
 const dates=c.dateEvidence||[],milestones={};
 for(const event of admissionMilestones){
  const grouped=new Map();
  for(const d of dates.filter(d=>d.event===event)){
   const prior=grouped.get(d.date);
   grouped.set(d.date,{...d,ambiguous:!!d.ambiguous||!!prior?.ambiguous});
  }
  milestones[event]=[...grouped.values()].sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(d=>({
   text:d.asPublished||d.date,ambiguous:d.ambiguous
  }));
 }
 const deadlines=milestones['Application deadline'];
 const deadlineNote=!deadlines.length?'Deadline not extracted. Check official notice.':deadlines.length>1||deadlines.some(d=>d.ambiguous)?'Multiple or ambiguous dates · verify notice':'Date extracted · time not confirmed';
 const timeline=Object.fromEntries(Object.entries(milestones).map(([key,values])=>[key,values.map(d=>d.text+(d.ambiguous?' · check':'') )]));
 const programmes=(c.programmes||[]).join(' / ');
 const modes=(c.modes||[]).join(' / ');
 const chips=[modes||'Mode not established',c.gateEvidence?.length?'GATE mentioned · read evidence':'GATE requirement not established',c.departmentEvidence?.length?'CSE / IT-related wording detected':''];
 const links=[...(c.applyLinks||[]).map(l=>({label:'Application link',url:l.url})),{label:'Notice',url:c.noticeUrl},{label:'Source',url:c.sourceUrl}].filter(l=>l.url);
 const uniqueLinks=[...new Map(links.map(l=>[l.url,l])).values()];
 const rawEvidence=detail('Date evidence',dates.map(d=>d.event+': '+(d.evidence||d.asPublished||d.date)+(d.ambiguous?' (multiple dates; verify)':'')))+detail('Eligibility evidence',c.eligibilityEvidence)+detail('GATE evidence',c.gateEvidence)+detail('Department evidence',c.departmentEvidence)+detail('Study-mode evidence',c.modeEvidence);
 const evidence=rawEvidence?'<details class="admission-evidence"><summary>View extracted notice evidence</summary><div class="candidate-evidence">'+rawEvidence+'</div></details>':'';
 return admissionCard({type,status:t.label,statusClass:t.period==='past'?'closed':'upcoming',verified:false,periodText:[c.kind,c.stale?'Stale':c.parseStatus==='parsed'?'Text extracted':'Link only'].filter(Boolean).join(' · '),heading:c.institution+(programmes?' — '+programmes:' — Admission notice')+(modes?' ('+modes+')':''),subtitle:c.title,chips,milestones:timeline,missingDate:'Not extracted',deadlines:deadlines.map(d=>d.text),deadlineNote,links:uniqueLinks,notes:c.parseError||'',evidence,checked:'Last detected: '+fmt(c.checkedAt,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' IST'});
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
 $('opportunityList').innerHTML=list.slice(0,candidateLimit).map(r=>r.verified?verifiedCard(r.item):candidateCard(r.item,r.timing,r.type)).join('')||'<div class="empty">No admissions match this view. Change your filters or check Needs date review.</div>';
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
