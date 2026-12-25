using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using AdmissionsTracker.Models;
namespace AdmissionsTracker.Services;

// IIT Ropar's public admissions API is the source of the application metadata.
public static class RoparAdmissionFeed
{
    static string Get(JsonElement e,string key)=>e.TryGetProperty(key,out var v)&&v.ValueKind==JsonValueKind.String?v.GetString()??"":"";
    public static Candidate[] Parse(SourceConfig source,string json,NoticeExtractor extractor)
    {
        using var doc=JsonDocument.Parse(json);
        if(!doc.RootElement.TryGetProperty("success",out var success)||success.ValueKind!=JsonValueKind.True||
           !doc.RootElement.TryGetProperty("admissions",out var rows)||rows.ValueKind!=JsonValueKind.Array)
            throw new InvalidDataException("Unexpected official admissions feed format");
        var origin=new Uri(source.Url).GetLeftPart(UriPartial.Authority);
        var result=new List<Candidate>();
        foreach(var row in rows.EnumerateArray())
        {
            if(!row.TryGetProperty("status",out var status)||status.ValueKind!=JsonValueKind.Number||!status.TryGetInt32(out var active)||active!=1)continue;
            var title=Get(row,"title");var type=Get(row,"type");var subtype=Get(row,"sub_type");
            if(!AdmissionPolicy.ApplicationContext.IsMatch(title)||AdmissionPolicy.IsExcluded(title,""))continue;
            var programmes=type=="phd"?new[]{"PhD"}:type=="pg"&&(subtype=="mtech"||Regex.IsMatch(title,@"\bm[.\s]*tech\b",RegexOptions.IgnoreCase))?new[]{"M.Tech"}:
                type=="pg"&&Regex.IsMatch(title,@"\bm[.\s]*s[.\s]*(?:\(?research\)?|by research)\b",RegexOptions.IgnoreCase)?new[]{"MS Research"}:Array.Empty<string>();
            if(programmes.Length==0||!row.TryGetProperty("files",out var files)||files.ValueKind!=JsonValueKind.Array)continue;
            string? notice=null;
            foreach(var file in files.EnumerateArray())
            {
                if(Get(file,"type") is not ("advertisement" or "brochure"))continue;
                var path=Get(file,"download_url");
                if(string.IsNullOrWhiteSpace(path))continue;
                var url=NoticeExtractor.Url(path,origin+"/api/");
                if(url is not null&&NoticeExtractor.SameInstitution(url,source.Url)&&!AdmissionPolicy.IsExcluded(title,url)){notice=url;break;}
            }
            if(notice is null)continue;
            var rawDate=Get(row,"last_date");
            var date=rawDate.Length>=10&&DateOnly.TryParseExact(rawDate[..10],"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var parsed)?parsed.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture):null;
            var page=Get(row,"page_link");
            var sourcePage=string.IsNullOrWhiteSpace(page)?null:NoticeExtractor.Url(page,origin+"/");
            if(sourcePage is null||!NoticeExtractor.SameInstitution(sourcePage,source.Url))sourcePage=origin+(type=="phd"?"/phd":"/pg-admissions/MTech");
            var rawApply=Get(row,"application_link");
            var apply=string.IsNullOrWhiteSpace(rawApply)?null:NoticeExtractor.Url(rawApply,origin+"/");
            var links=apply is null?Array.Empty<NoticeLink>():new[]{new NoticeLink("Apply online",apply)};
            var candidate=extractor.Extract(source,title,notice,"",notice.EndsWith(".pdf",StringComparison.OrdinalIgnoreCase)?"PDF":"Official feed",links) with {
                SourceUrl=sourcePage,Programmes=programmes,DeadlineFromOfficialFeed=true,ReviewStatus="Official feed",
                DateEvidence=date is null?[]:[new DateEvidence("Application deadline",date,date,"Official admission feed last_date",false)],
                ApplyLinks=links
            };
            if(AdmissionPolicy.IsApplication(candidate))result.Add(candidate);
        }
        return result.DistinctBy(c=>c.Id).ToArray();
    }
}

