'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const monitor = require('./monitor');
const PORT = Number(process.env.PORT || 4173);
const DATA = path.join(__dirname,'data');
const PUBLIC = path.join(__dirname,'public');
const read = name => JSON.parse(fs.readFileSync(path.join(DATA,name),'utf8'));
let sourceStates = monitor.readState(), running=false, lastStart=0;
const INTERVAL=6*60*60*1000, COOLDOWN=15*60*1000;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
function send(res,status,body,type='application/json; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"});
  res.end(type.startsWith('application/json')?JSON.stringify(body):body);
}
function newestCheck(){return Object.values(sourceStates).map(s=>s.lastChecked).filter(Boolean).sort().pop()||null;}
async function refresh(){
  if(running)return;
  running=true;lastStart=Date.now();
  try{sourceStates=await monitor.scanAll({state:sourceStates,onUpdate:s=>{sourceStates=s;}});}
  catch(e){console.error('Scan failed',e);}
  finally{running=false;}
}
function refreshIfStale(){const latest=newestCheck();if(latest&&!monitor.HAS_PDF)return;if(!latest||Date.now()-Date.parse(latest)>INTERVAL)refresh();}
if(process.env.DISABLE_AUTO_SCAN!=='1'){setTimeout(refreshIfStale,2500);setInterval(refreshIfStale,INTERVAL);}
const server=http.createServer((req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(req.method!=='GET'&&!(url.pathname==='/api/refresh'&&req.method==='POST'))return send(res,405,{error:'Method not allowed'});
    const sources=monitor.readSources();
    if(url.pathname==='/api/health')return send(res,200,{ok:true,service:'IIT/NIT Admissions Tracker',refreshIntervalHours:6,refreshRunning:running,pdfReaderAvailable:monitor.HAS_PDF,lastChecked:newestCheck(),candidateCount:monitor.listCandidates(sourceStates,sources).length});
    if(url.pathname==='/api/admissions')return send(res,200,read('admissions.json'));
    if(url.pathname==='/api/institutes')return send(res,200,read('institutes.json'));
    if(url.pathname==='/api/candidates')return send(res,200,monitor.listCandidates(sourceStates,sources));
    if(url.pathname==='/api/discoveries')return send(res,200,sources.flatMap(s=>(sourceStates[s.id]?.discoveredLinks||[]).map(l=>({...l,institution:s.institution,sourceName:s.name,sourceUrl:s.url,lastChecked:sourceStates[s.id]?.lastChecked||null}))));
    if(url.pathname==='/api/sources')return send(res,200,sources.map(s=>({...s,...(sourceStates[s.id]||{status:'pending',lastChecked:null,changed:false})})));
    if(url.pathname==='/api/refresh'&&req.method==='POST'){
      if(running)return send(res,202,{message:'Scan already running.'});
      if(newestCheck()&&!monitor.HAS_PDF)return send(res,202,{message:'Using saved scan. PDF refresh runs through GitHub Actions.'});
      if(Date.now()-lastStart<COOLDOWN)return send(res,429,{message:'Please wait 15 minutes between manual scans.'});
      refresh();return send(res,202,{message:'Scan started. Results appear as each source completes.'});
    }
    if(url.pathname.startsWith('/api/'))return send(res,404,{error:'Unknown endpoint'});
    const file=path.resolve(PUBLIC,'.'+(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(PUBLIC+path.sep))return send(res,403,{error:'Forbidden'});
    fs.readFile(file,(err,buf)=>err?send(res,404,{error:'Not found'}):send(res,200,buf,mime[path.extname(file)]||'application/octet-stream'));
  }catch(e){console.error(e);send(res,500,{error:'Server error'});}
});
server.listen(PORT,()=>console.log('Admissions Tracker running on port '+PORT));
