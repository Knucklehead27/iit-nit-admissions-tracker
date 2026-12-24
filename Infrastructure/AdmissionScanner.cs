using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using AdmissionsTracker.Models;

namespace AdmissionsTracker.Services;

public sealed class AdmissionScanner(IAdmissionRepository store,NoticeExtractor extractor,ILogger<AdmissionScanner> logger) : IAdmissionScanner
{
    private static readonly HttpClient Http=new(new HttpClientHandler{AllowAutoRedirect=false,AutomaticDecompression=DecompressionMethods.All}){Timeout=TimeSpan.FromSeconds(18)};
    private readonly object _gate=new();
    private bool _running;
    private DateTimeOffset _last=DateTimeOffset.MinValue;
    public bool Running { get{lock(_gate)return _running;} }
    public bool PdfAvailable {get;}=File.Exists("/usr/bin/pdftotext")||File.Exists("/usr/local/bin/pdftotext");
    record Document(string Url,string Kind,byte[] Bytes,string Text,string Html,string Hash);
    public (int Code,string Message) Request()
    {
        lock(_gate)
        {
            if(_running)return (202,"Scan already running.");
            if(DateTimeOffset.UtcNow-_last<TimeSpan.FromMinutes(15))return (429,"Wait 15 minutes between manual scans.");
            _running=true;_last=DateTimeOffset.UtcNow;
        }
        _=Task.Run(()=>RunCore(CancellationToken.None));
        return (202,"Scan started. Data updates as sources complete.");
    }
    public async Task ScanAsync(CancellationToken ct)
    {
        lock(_gate){if(_running)return;_running=true;_last=DateTimeOffset.UtcNow;}
        await RunCore(ct);
    }
    async Task RunCore(CancellationToken ct)
    {
        try
        {
            var groups=store.Sources.Where(s=>s.Enabled).GroupBy(s=>s.Institution);
            await Parallel.ForEachAsync(groups,new ParallelOptions{MaxDegreeOfParallelism=4,CancellationToken=ct},async (group,token)=>{
                foreach(var s in group){var result=await ScanSource(s,store.State(s.Id),token);store.Update(s.Id,result);logger.LogInformation("{Source}: {Status}, {Count} applications",s.Id,result.Status,result.Candidates.Length);}
            });
        }
        catch(Exception e){logger.LogError(e,"Scan failed");if(ct.IsCancellationRequested)throw;}
        finally{lock(_gate)_running=false;}
    }
    async Task<Document> Fetch(string raw,string source,CancellationToken ct)
    {
        var url=raw;
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);timeout.CancelAfter(TimeSpan.FromSeconds(18));
        for(var n=0;n<5;n++)
        {
            if(!NoticeExtractor.SameInstitution(url,source))throw new IOException("External URL not crawled");
            using var req=new HttpRequestMessage(HttpMethod.Get,url);
            req.Headers.UserAgent.ParseAdd("AdmissionsTracker/3.0");
            req.Headers.Accept.ParseAdd("text/html, application/pdf, application/json, */*;q=0.4");
            using var res=await Http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,timeout.Token);
            if((int)res.StatusCode is >=300 and <400){url=NoticeExtractor.Url(res.Headers.Location?.ToString()??"",url)??throw new IOException("Invalid redirect");continue;}
            res.EnsureSuccessStatusCode();
            var type=res.Content.Headers.ContentType?.MediaType??"";
            var limit=type.Contains("pdf")||url.Contains(".pdf",StringComparison.OrdinalIgnoreCase)?8*1024*1024:3*1024*1024;
            if(res.Content.Headers.ContentLength>limit)throw new IOException("Document too large");
            await using var stream=await res.Content.ReadAsStreamAsync(timeout.Token);
            using var ms=new MemoryStream();var buffer=new byte[8192];
            int read;while((read=await stream.ReadAsync(buffer,timeout.Token))>0){if(ms.Length+read>limit)throw new IOException("Document too large");ms.Write(buffer,0,read);}
            var bytes=ms.ToArray();var pdf=bytes.AsSpan().StartsWith("%PDF-"u8);
            if(pdf)return new(url,"PDF",bytes,"","",NoticeExtractor.Hash(bytes));
            var html=Encoding.UTF8.GetString(bytes);
            if(type.Contains("json"))return new(url,"JSON",bytes,html,"",NoticeExtractor.Hash(bytes));
            if(!type.Contains("html")&&!Regex.IsMatch(html[..Math.Min(html.Length,4000)],@"<(html|body|div|a)\b",RegexOptions.IgnoreCase))throw new IOException("Unsupported document");
            return new(url,"HTML",bytes,NoticeExtractor.Text(html),html,NoticeExtractor.Hash(bytes));
        }
        throw new IOException("Too many redirects");
    }
    async Task<string> Pdf(byte[] bytes,CancellationToken ct)
    {
        if(!PdfAvailable)throw new IOException("PDF reader unavailable");
        var path=Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString("N")+".pdf");
        try
        {
            await File.WriteAllBytesAsync(path,bytes,ct);
            using var proc=new Process{StartInfo=new ProcessStartInfo("pdftotext"){UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardError=true}};
            foreach(var arg in new[]{"-layout","-f","1","-l","30",path,"-"})proc.StartInfo.ArgumentList.Add(arg);
            proc.Start();using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);timeout.CancelAfter(TimeSpan.FromSeconds(15));
            try{
                var err=proc.StandardError.ReadToEndAsync(timeout.Token);var text=proc.StandardOutput.ReadToEndAsync(timeout.Token);
                await proc.WaitForExitAsync(timeout.Token);var value=await text;await err;
                if(proc.ExitCode!=0||value.Length>1024*1024||NoticeExtractor.Clean(value).Length<35)throw new IOException("No readable PDF text or extraction limit");
                return value;
            }catch{if(!proc.HasExited)proc.Kill(true);throw;}
        }
        finally{File.Delete(path);}
    }
    async Task<SourceState> ScanSource(SourceConfig source,SourceState old,CancellationToken ct)
    {
        var checkedAt=DateTimeOffset.UtcNow;var candidates=new Dictionary<string,Candidate>();var seen=new HashSet<string>();var discovered=Array.Empty<NoticeLink>();int children=0,pdfFailures=0;
        bool registry=source.Institution is "All IITs" or "All NITs";
        void AddLink(NoticeLink link,string error)
        {
            var prev=old.Candidates.FirstOrDefault(c=>c.NoticeUrl==link.Url&&AdmissionPolicy.IsApplication(c));
            var candidate=prev is not null&&prev.ParseStatus=="parsed"?prev with{Stale=true,LastAttempt=checkedAt,ParseError=error}:extractor.Extract(source,link.Title,link.Url,"",link.IsPdf?"PDF":"HTML",[],"link-only") with{ParseError=error};
            if(AdmissionPolicy.IsApplication(candidate))candidates.TryAdd(link.Url,candidate);
        }
        async Task Process(Document doc,string title,int depth)
        {
            seen.Add(doc.Url);
            if(doc.Kind=="PDF"){
                try{var text=await Pdf(doc.Bytes,ct);var c=extractor.Extract(source,title,doc.Url,text,"PDF",[]);if(!AdmissionPolicy.IsExcluded(string.Join(" ",text.Split('\n').Select(NoticeExtractor.Clean).Where(l=>l.Length>0).Take(2)),"")&&AdmissionPolicy.IsApplication(c))candidates[doc.Url]=c;}
                catch(Exception e)when(!ct.IsCancellationRequested){pdfFailures++;AddLink(new(title,doc.Url,true),e.Message);}
                return;
            }
            if(doc.Kind!="HTML")throw new IOException("Expected HTML or PDF");
            var links=NoticeExtractor.Links(doc.Html,doc.Url);
            var pageTitle=Regex.Match(doc.Html,@"<title[^>]*>(.*?)</title>",RegexOptions.IgnoreCase|RegexOptions.Singleline).Groups[1].Value;
            var label=depth==0&&!string.IsNullOrWhiteSpace(pageTitle)?NoticeExtractor.Clean(NoticeExtractor.Text(pageTitle)):title;
            if(depth>0 && AdmissionPolicy.IsExcluded(NoticeExtractor.Text(pageTitle),doc.Url))return;
            var c2=extractor.Extract(source,label,doc.Url,doc.Text,"HTML",links);
            if(!registry&&(depth>0||source.Scope!="homepage-discovery")&&AdmissionPolicy.IsApplication(c2))candidates[doc.Url]=c2;
            var found=links.Where(l=>l.Score>=5).Take(35).ToArray();if(depth==0)discovered=found;
            if(registry||depth>=2)return;
            foreach(var link in found.Where(l=>l.Score>=8&&NoticeExtractor.SameInstitution(l.Url,source.Url)&&!seen.Contains(l.Url)).Take(depth==0?5:2))
            {
                if(children>=7)break;seen.Add(link.Url);children++;
                try{await Process(await Fetch(link.Url,source.Url,ct),link.Title,depth+1);}
                catch(Exception e)when(!ct.IsCancellationRequested){AddLink(link,e.Message);}
            }
            foreach(var link in found.Where(l=>l.IsPdf&&l.Score>=10&&!seen.Contains(l.Url)&&NoticeExtractor.SameInstitution(l.Url,source.Url)).Take(8))AddLink(link,"Not yet text-extracted");
            if(candidates.ContainsKey(doc.Url))
            {
                var linked=links.Where(l=>l.IsPdf&&candidates.ContainsKey(l.Url)).Select(l=>candidates[l.Url]);
                if(AdmissionPolicy.CombineAdvertisement(c2,linked) is Candidate combined)
                {
                    candidates.Remove(doc.Url);
                    candidates[combined.NoticeUrl]=combined;
                }
            }
        }
        try{
            var root=await Fetch(source.Url,source.Url,ct);
            if(source.Scope=="structured-admissions")
            {
                if(root.Kind!="JSON")throw new IOException("Expected official JSON admissions feed");
                var applications=RoparAdmissionFeed.Parse(source,root.Text,extractor);
                var feedChanged=old.Hash is not null&&old.Hash!=root.Hash;
                return new SourceState{Status="healthy",LastChecked=checkedAt,Hash=root.Hash,Changed=feedChanged,Changes=old.Changes+(feedChanged?1:0),Candidates=applications,DiscoveredLinks=applications.Select(c=>new NoticeLink(c.Title,c.NoticeUrl,c.Kind=="PDF")).ToArray(),PdfReaderAvailable=PdfAvailable};
            }
            await Process(root,source.Name,0);
            var changed=old.Hash is not null&&old.Hash!=root.Hash;
            return new SourceState{Status="healthy",LastChecked=checkedAt,Hash=root.Hash,Changed=changed,Changes=old.Changes+(changed?1:0),DiscoveredLinks=discovered,Candidates=candidates.Values.Where(AdmissionPolicy.IsApplication).Take(18).ToArray(),CheckedChildren=children,PdfFailures=pdfFailures,PdfReaderAvailable=PdfAvailable};
        }catch(Exception e)when(!ct.IsCancellationRequested){return old with{Status="unreachable",LastChecked=checkedAt,Error=e.Message,Changed=false,Candidates=old.Candidates.Where(AdmissionPolicy.IsApplication).Select(c=>c with{Stale=true,LastAttempt=checkedAt}).ToArray()};}
    }
}
public sealed class ScanWorker(IAdmissionRepository store, IAdmissionScanner scanner) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if(Environment.GetEnvironmentVariable("DISABLE_AUTO_SCAN")=="1")return;
        await Task.Delay(TimeSpan.FromSeconds(3),stoppingToken);
        while(!stoppingToken.IsCancellationRequested)
        {
            if(store.Sources.Any(s=>s.Enabled && (store.State(s.Id).LastChecked is not DateTimeOffset checkedAt || DateTimeOffset.UtcNow-checkedAt>=TimeSpan.FromHours(6))))await scanner.ScanAsync(stoppingToken);
            await Task.Delay(TimeSpan.FromHours(6),stoppingToken);
        }
    }
}
