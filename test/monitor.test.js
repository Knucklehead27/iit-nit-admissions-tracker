'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const m=require('../monitor');
const source={id:'sample',institution:'IIT Example',name:'Official admissions',url:'https://example.ac.in/admissions',scope:'programme-admissions'};
const fixture=`
PhD admissions for January 2027
Department of Computer Science and Engineering
Full-time and part-time applicants
Eligibility: B.Tech with minimum CGPA 8.0
GATE is not mandatory for sponsored candidates.
Applications open: 12 December 2026
Last date for application: 26 December 2026, 6 PM
Written test: 6 January 2027
Interview: 9 January 2027
Result: 15 January 2027
Registration: 21 January 2027
Apply online: https://example.ac.in/apply
`;
test('date parsing is explicit and calendar-validated',()=>{
 assert.equal(m.dateISO('26 December 2026'),'2026-12-26');
 assert.equal(m.dateISO('Dec 26, 2026'),'2026-12-26');
 assert.equal(m.dateISO('26/12/2026'),'2026-12-26');
 assert.equal(m.dateISO('2027-01-06'),'2027-01-06');
 assert.equal(m.dateISO('31 February 2027'),null);
 assert.equal(m.extractDateEvidence('Last date: 18 January').length,0);
 assert.equal(m.extractDateEvidence('Deadline 20 January 2027 or 21 January 2027').every(d=>d.ambiguous),true);
 assert.equal(m.extractDateEvidence('Last date / interview 20 January 2027').length,0);
});
test('notice extracts all six events, programme, modes, GATE and apply evidence without marking open',()=>{
 const r=m.extractedRecord({title:'PhD admission notice',text:fixture,url:source.url,source});
 assert.deepEqual(r.programmes,['PhD']);assert.deepEqual(r.modes,['Full-time','Part-time','Sponsored']);
 for(const x of ['Application opens','Application deadline','Written test','Interview','Result','Registration']) assert.ok(r.dateEvidence.some(d=>d.event===x),x);
 assert.match(r.gateEvidence[0],/not mandatory/); assert.ok(r.eligibilityEvidence.some(x=>x.includes('8.0')));
 assert.equal(r.applyLinks[0].url,'https://example.ac.in/apply');
 assert.equal(r.reviewStatus,'Needs verification'); assert.equal(r.status,undefined);
});
test('safe relative links and institutional boundary',()=>{
 const links=m.discoveries('<a href="/phd/brochure.pdf">PhD admission brochure</a><a href=https://evil.test/phd.pdf>PhD admission</a><a href="javascript:alert(1)">PhD admission</a><a href="/help">Contact</a>',source.url);
 assert.equal(links.length,2);assert.ok(links.some(x=>x.isPdf&&x.url==='https://example.ac.in/phd/brochure.pdf'));
 assert.equal(m.sameInstitution('https://pg.example.ac.in/phd',source.url),true);
 assert.equal(m.sameInstitution('https://example.ac.in.evil.test/phd',source.url),false);
 assert.equal(m.sameInstitution('http://127.0.0.1/private',source.url),false);
 assert.equal(m.sameInstitution('https://user:pw@example.ac.in/',source.url),false);
});
function samplePDF(lines){
 const esc=s=>s.replace(/[()\\]/g,'\\$&');
 const stream='BT /F1 12 Tf 45 750 Td 16 TL '+lines.map((l,i)=>(i?'T* ':'')+'('+esc(l)+') Tj').join('\n')+' ET\n';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'];
 let out='%PDF-1.4\n'; const offsets=[0]; for(let i=0;i<objs.length;i++){offsets.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n';}
 const start=Buffer.byteLength(out);out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
 return Buffer.from(out);
}
test('real text PDF extraction and crawler integration', {skip:!m.HAS_PDF}, async()=>{
 const pdf=samplePDF(fixture.trim().split('\n'));
 const text=await m.pdfText(pdf);assert.match(text,/26 December 2026/);
 const visited=[];
 const html='<title>Admissions</title><a href="/phd-admission.pdf">PhD admission brochure 2026</a><a href="https://evil.test/phd.pdf">PhD admission brochure</a>';
 const res=await m.scanSource(source,{},async(url)=>{visited.push(url);return url===source.url?{url,kind:'HTML',html,text:m.htmlText(html),hash:'html'}:{url,kind:'PDF',bytes:pdf,hash:'pdf'};});
 assert.equal(res.status,'healthy');assert.ok(res.candidates.some(c=>c.kind==='PDF'&&c.parseStatus==='parsed'&&c.dateEvidence.some(d=>d.date==='2026-12-26')));
 assert.ok(visited.every(u=>u.includes('example.ac.in')));
});
test('errors preserve old candidate as stale, not current',async()=>{
 const old={candidates:[m.extractedRecord({title:'PhD',text:fixture,url:source.url,source})]};
 const res=await m.scanSource(source,old,async()=>{throw Error('blocked');});
 assert.equal(res.status,'unreachable');assert.equal(res.candidates[0].stale,true);
});

test('publication stays within M.Tech, PhD and MS Research admission scope',()=>{
 const record=(title,extra={})=>({title,noticeUrl:'https://example.ac.in/notice',parseStatus:'link-only',programmes:[],...extra});
 for(const title of ['M.Tech Leave Application','M.Tech Open Elective','PhD Academic Calendar','PhD Hostel Admission','Post-Doctoral Fellowship (IPDF) application','Advertisement for JRF','MBA Admission 2027','PhD Orientation Programme','Placement Brouchure','Ph.D. Shortlisted Candidates','PhD Admission Results','PhD Provisionally Selected Candidates','M.Tech reporting instructions','PhD written test schedule'])assert.equal(m.isAdmissionCandidate(record(title)),false,title);
 for(const title of ['PhD Admission Notice','M.Tech Applications invited','MS Research Admission Brochure','MS(Research) Admission'])assert.equal(m.isAdmissionCandidate(record(title)),true,title);
 const previous={sample:{candidates:[{...record('M.Tech Leave Application'),id:'bad'},{...record('PhD Admission Notice'),id:'good'}]}};
 assert.deepEqual(m.listCandidates(previous,[{...source,enabled:true}]).map(x=>x.id),['good']);
});
