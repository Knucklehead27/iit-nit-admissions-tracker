using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using AdmissionsTracker.Models;
namespace AdmissionsTracker.Services;

public sealed class NoticeExtractor
{
    private static Regex Rx(string p)=>new(p,RegexOptions.IgnoreCase|RegexOptions.Singleline|RegexOptions.CultureInvariant,TimeSpan.FromSeconds(2));
    public static string Hash(byte[] value)=>Convert.ToHexString(SHA256.HashData(value)).ToLowerInvariant();
    public static string Clean(string value)=>Regex.Replace(value,@"\s+"," ").Trim();
    static string Visible(string html)=>Rx(@"<!--.*?-->|<(script|style|template|noscript|del|s|strike)\b[^>]*>.*?</\1>").Replace(html," ");
    public static string Text(string html) => WebUtility.HtmlDecode(Rx(@"<[^>]+>").Replace(Rx(@"<\/?(?:p|div|li|tr|h[1-6]|br|section|article)\b[^>]*>").Replace(Rx(@"<(script|style|noscript|svg|nav|footer)\b[^>]*>.*?</\1>").Replace(Visible(html)," "),"\n")," "));
    public static string? Url(string value,string? baseUrl=null)
    {
        if(!(baseUrl is null?Uri.TryCreate(value,UriKind.Absolute,out var u):Uri.TryCreate(new Uri(baseUrl),value,out u))||u is null||u.Scheme is not ("https" or "http")||!string.IsNullOrEmpty(u.UserInfo)||!u.IsDefaultPort||u.HostNameType!=UriHostNameType.Dns||!u.Host.Contains('.'))return null;
        return new UriBuilder(u){Fragment=""}.Uri.AbsoluteUri;
    }
    public static bool SameInstitution(string url,string source)
    {
        if(Url(url) is null)return false;
        var host=new Uri(url).Host;var parts=new Uri(source).Host.Split('.');
        var suffix=string.Join(".",parts.TakeLast(2));
        var root=string.Join(".",parts.TakeLast(suffix is "ac.in" or "edu.in" or "gov.in"?3:2));
        return host.Equals(root,StringComparison.OrdinalIgnoreCase)||host.EndsWith("."+root,StringComparison.OrdinalIgnoreCase);
    }
    public static NoticeLink[] Links(string html,string baseUrl)
    {
        html=Visible(html);
        var links=new Dictionary<string,NoticeLink>();
        foreach(Match a in Rx(@"<a\b([^>]*?)>(.*?)</a\s*>").Matches(html))
        {
            var h=Rx(@"\bhref\s*=\s*(?:""([^""]*)""|'([^']*)'|([^\s>]+))").Match(a.Groups[1].Value);
            if(!h.Success)continue;
            var href=WebUtility.HtmlDecode(h.Groups.Cast<Group>().Skip(1).FirstOrDefault(g=>g.Success)?.Value??"");
            if(href.StartsWith('#')||string.IsNullOrWhiteSpace(href))continue;
            var url=Url(href,baseUrl);if(url is null)continue;
            var title=Clean(Text(a.Groups[2].Value));if(title.Length==0)title=new Uri(url).Segments.LastOrDefault()??url;
            if(title.Length>240)title=title[..240];
            var pdf=Rx(@"\.pdf(?:$|[?#])").IsMatch(url);
            var identity=AdmissionPolicy.Normalize(title+" "+url);
            var score=(AdmissionPolicy.Programme.IsMatch(identity)?6:0)+(AdmissionPolicy.ApplicationContext.IsMatch(identity)?5:0)+(pdf?2:0)+(identity.Contains(DateTime.UtcNow.Year.ToString())||identity.Contains((DateTime.UtcNow.Year+1).ToString())?3:0);
            if(pdf&&AdmissionPolicy.Programme.IsMatch(identity))score+=3;
            if(AdmissionPolicy.ApplicationContext.IsMatch(identity)&&Rx(@"\b(extended|revised|extension)\b").IsMatch(identity))score+=4;
            if(AdmissionPolicy.IsExcluded(title,url))score=0;
            if(!links.TryGetValue(url,out var prior)||prior.Score<score)links[url]=new(title,url,pdf,score);
        }
        return links.Values.OrderByDescending(x=>x.Score).ToArray();
    }
    static readonly Regex DatePattern=Rx(@"\b(?:\d{1,2}(?:st|nd|rd|th)?[\s.-]+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\s,.-]+20\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\s.-]+\d{1,2}(?:st|nd|rd|th)?(?:,\s*|\s+)20\d{2}|\d{1,2}[./-]\d{1,2}[./-]20\d{2}|20\d{2}-\d{2}-\d{2})\b");
    static readonly (string Event,Regex Rule)[] DateRules=[
        ("Application opens",Rx(@"\b(?:opening date|start(?:ing)? date|commencement|applications? (?:opens?|starts?)|date of opening|start of (?:online )?application)\b")),
        ("Application deadline",Rx(@"\b(?:last date|closing date|deadline|last (?:day|date) to apply|submit (?:your )?applications? by|applications? (?:must be )?(?:submitted|received) (?:by|before)|applications? (?:accepted )?(?:up\s*to|until|till)|application (?:window|portal) closes|apply (?:by|before)|last day|apply (?:until|till|up to)|applications? (?:accepted|invited) (?:until|till|up to)|closing of (?:online )?applications?|last date of submission|applications? (?:closes?|ends?)|end date for (?:online )?application)\b"))];
    static readonly Regex OtherStage=Rx(@"\b(?:interviews?|written tests?|entrance exam|results?|registrations?|short[ -]?list\w*|reporting|withdrawal|payment|fees?|acceptance|offer letters?|departments? to|recommendations?|document verification|hard cop(?:y|ies)|counsell?ing|joining|correction|refund|allotment|admit cards?|publication|updated on|published on)\b");
    static readonly Regex Extension=Rx(@"\b(?:extended|revised|postponed)\s+(?:up\s*to|to|till|until)\b");
    static readonly Regex Context=Rx(@"\b(?:applications?|apply|deadline|last date|closing date)\b");
    static readonly Regex RangeSeparator=Rx(@"^\s*(?:to|until|till|through|[-–])\s*$");
    static readonly Regex Window=Rx(@"\b(?:applications?|apply|application forms?)\b.{0,65}?\bfrom\b");
    static readonly Regex Split=Rx(@";|\||(?=\b(?:updated on|published on|last date|closing date|application deadline|interviews?|written tests?|results?|shortlisted candidates)\b)");
    public static string? DateIso(string raw)
    {
        var s=Regex.Replace(raw,@"(?<=\d)(st|nd|rd|th)\b","",RegexOptions.IgnoreCase).Replace(","," ");
        if(Regex.IsMatch(s,@"^20\d{2}-\d{2}-\d{2}$"))return DateOnly.TryParseExact(s,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var iso)?iso.ToString("yyyy-MM-dd"):null;
        s=Regex.Replace(s,@"\bSept\b","Sep",RegexOptions.IgnoreCase);s=Regex.Replace(s,@"[./-]+"," ");s=Clean(s);
        string[] formats=["d M yyyy","d MMM yyyy","d MMMM yyyy","MMM d yyyy","MMMM d yyyy"];
        return DateOnly.TryParseExact(s,formats,CultureInfo.InvariantCulture,DateTimeStyles.None,out var date)?date.ToString("yyyy-MM-dd"):null;
    }
    public static DateEvidence[] Dates(string text)
    {
        text=Regex.Replace(text,@"(?<=\d)\s+(st|nd|rd|th)\b","$1",RegexOptions.IgnoreCase);
        text=Regex.Replace(text,@"(?<=\d)\s*([./-])\s*(?=\d)","$1");
        text=Regex.Replace(text,@"(?i)\b(last date|deadline|apply by|closing date)([^\n]{0,90}?)\n\s*([^\n]{0,60}?)\n\s*(?=\d{1,2}(?:[./-]|\s+\w{3}))",m=>
            DatePattern.IsMatch(m.Value)||OtherStage.IsMatch(m.Value)?m.Value:m.Value.Replace('\n',' '));
        var lines=text.Split('\n').Select(Clean).Where(x=>x.Length>0).ToArray();
        var result=new List<DateEvidence>();
        for(int i=0;i<lines.Length && result.Count<24;i++)
        {
            var line=lines[i];
            if(line.Length>6000)continue;
            if(!DatePattern.IsMatch(line)&&i+1<lines.Length&&lines[i+1].Length<160 &&
                DatePattern.Match(lines[i+1]) is {Success:true,Index:<12} &&
                !DateRules.Any(r=>r.Rule.IsMatch(lines[i+1]))&&!OtherStage.IsMatch(lines[i+1]))
                line+=" "+lines[i+1];
            // Split adjacent milestones only after a date, retaining the context before a label.
            int start=0;
            foreach(Match boundary in Split.Matches(line))
            {
                if(boundary.Index<=start||!DatePattern.IsMatch(line[start..boundary.Index]))continue;
                Parse(line[start..boundary.Index]);
                start=boundary.Index+boundary.Length;
            }
            Parse(line[start..]);
        }
        return result.Distinct().Take(24).ToArray();

        void Parse(string part)
        {
            if(OtherStage.IsMatch(part))return;
            var hits=DatePattern.Matches(part).Cast<Match>().ToArray();
            if(hits.Length==0)return;
            var rules=DateRules.Where(r=>r.Rule.IsMatch(part)).ToArray();
            var extension=Extension.Match(part);
            var context=Context.IsMatch(part);
            var label=rules.FirstOrDefault().Event;
            if(extension.Success&&context&&hits.Length<=2&&hits.Count(m=>m.Index>=extension.Index)==1)
            {
                Add("Application deadline",hits.Last(),false);
                return;
            }
            if(hits.Length==2&&Window.IsMatch(part[..hits[0].Index])&&
                RangeSeparator.IsMatch(part[(hits[0].Index+hits[0].Length)..hits[1].Index]))
            {
                if(string.CompareOrdinal(DateIso(hits[0].Value),DateIso(hits[1].Value))<=0&&DateIso(hits[0].Value)!=null)
                {
                    Add("Application opens",hits[0],false);
                    Add("Application deadline",hits[1],false);
                }
                return;
            }
            if(rules.Length!=1||label is null)return;
            var position=rules[0].Rule.Match(part).Index;
            var conflicting=hits.Select(m=>DateIso(m.Value)).Distinct().Count()>1;
            foreach(var hit in hits)
                if(Math.Abs(position-hit.Index)<=180)Add(label,hit,conflicting);

            void Add(string name,Match hit,bool ambiguous)
            {
                if(DateIso(hit.Value) is not string date)return;
                var begin=Math.Max(0,hit.Index-155);
                result.Add(new(name,date,hit.Value,part[begin..Math.Min(part.Length,hit.Index+70)],ambiguous));
            }
        }
    }
    static string[] Lines(string text,string pattern,int limit)
    {
        var r=Rx(pattern);
        return text.Split('\n').Select(Clean).Where(x=>r.IsMatch(x)).Select(x=>{
            var m=r.Match(x);var start=Math.Max(0,m.Index-80);return x[start..Math.Min(x.Length,m.Index+230)];
        }).Distinct().Take(limit).ToArray();
    }
    public Candidate Extract(SourceConfig source,string title,string url,string text,string kind,NoticeLink[] links,string status="parsed")
    {
        if(kind=="PDF" && Rx(@"^(?:click here|here|details|download|view|link|pdf|download notice|view brochure)$").IsMatch(Clean(title)))
        {
            var filename=Path.GetFileNameWithoutExtension(new Uri(url).AbsolutePath);
            var description=Clean(AdmissionPolicy.Normalize(filename));
            if(AdmissionPolicy.Programme.IsMatch(description))title=description;
        }
        var combined=title+"\n"+text;
        var programmes=new List<string>();var modes=new List<string>();
        if(Rx(@"\bph\.?\s*d\b|doctoral").IsMatch(combined))programmes.Add("PhD");
        if(Rx(@"\bm\.?\s*tech\b").IsMatch(combined))programmes.Add("M.Tech");
        if(Rx(@"\bm\.?\s*s\.?\s*(?:\(?research\)?|by research)").IsMatch(combined))programmes.Add("MS Research");
        // Eligibility text often names a qualifying degree rather than the programme on offer.
        var identity=AdmissionPolicy.Normalize(title);
        if(!AdmissionPolicy.Programme.IsMatch(identity))identity=AdmissionPolicy.Normalize(new Uri(url).AbsolutePath);
        if(AdmissionPolicy.Programme.IsMatch(identity))
        {
            var named=new List<string>();
            if(Rx(@"\bph[.\s]*d\b|doctoral").IsMatch(identity))named.Add("PhD");
            if(Rx(@"\bm[.\s]*tech\b").IsMatch(identity))named.Add("M.Tech");
            if(Rx(@"\bm[.\s]*s[.\s]*(?:\(?research\)?|by research)").IsMatch(identity))named.Add("MS Research");
            if(named.Count>0)programmes=named;
        }
        foreach(var (name,pattern) in new[]{("Full-time","full[ -]?time"),("Part-time","part[ -]?time"),("Sponsored","sponsored"),("External","external")})if(Rx(@"\b"+pattern+@"\b").IsMatch(combined))modes.Add(name);
        var applies=links.Where(l=>!l.IsPdf&&!AdmissionPolicy.IsExcluded(l.Title,l.Url)&&Rx(@"\b(?:apply(?: online| now)?|online application(?: form| portal)?|application (?:form|portal|link))\b").IsMatch(l.Title)).ToList();
        foreach(var line in text.Split('\n').Where(l=>Rx(@"apply|application (?:form|portal|link)").IsMatch(l)))foreach(Match link in Rx(@"https?://[^\s<>""]+").Matches(line))
        {var u=Url(link.Value.TrimEnd(')',',','.',';'));if(u is not null)applies.Add(new("Application-related URL",u));}
        return new Candidate{Id=Hash(Encoding.UTF8.GetBytes(source.Institution+"\n"+url))[..24],Institution=source.Institution,SourceName=source.Name,SourceUrl=source.Url,NoticeUrl=url,Title=Clean(title)[..Math.Min(Clean(title).Length,240)],Kind=kind,ParseStatus=status,Programmes=programmes.ToArray(),Modes=modes.ToArray(),DepartmentEvidence=Lines(combined,@"computer science|\bCSE\b|information technology|software engineering|artificial intelligence|data science",3),ExplicitlyClosed=Rx(@"\b(?:applications?|application (?:portal|window)|admissions?) (?:is |are |have been |has been )?(?:now )?closed\b|\b(?:application deadline|last date (?:to apply|for applications?)) (?:has |is )?(?:already )?(?:passed|over|expired)\b").IsMatch(combined) && !Rx(@"\b(?:reopened|applications? (?:are )?(?:now )?open)\b").IsMatch(combined),DateEvidence=Dates(title+"\n"+text),GateEvidence=Lines(text,@"\bGATE\b|NET[ -]?JRF",6),EligibilityEvidence=Lines(text,@"eligib|\bB\.?\s*(?:Tech|E)\b|\bM\.?\s*(?:Tech|E)\b|CGPA|CPI|minimum marks|work experience|employer|\bNOC\b|no objection certificate|applications? (?:are )?invited|apply for|admission brochure",8),ModeEvidence=Lines(text,@"full[ -]?time|part[ -]?time|sponsored|external candidate",5),ApplyLinks=applies.DistinctBy(l=>l.Url).Take(5).ToArray(),CheckedAt=DateTimeOffset.UtcNow};
    }
}

