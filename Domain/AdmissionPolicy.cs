using System.Net;
using System.Text.RegularExpressions;
using AdmissionsTracker.Models;

namespace AdmissionsTracker.Services;
public static class AdmissionPolicy
{
    private static Regex Rx(string value) => new(value, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
    public static readonly Regex Programme = Rx(@"\b(?:ph[.\s_-]*d|doctoral|m[.\s_-]*tech|m[.\s_-]*s[.\s_-]*(?:\(?research\)?|by research))\b");
    private static readonly Regex Outside = Rx(@"\b(?:post[ -]?doctoral|postdoc|ipdf|recruitment|jrf|junior research fellow|project associate|faculty position|faculty on temporary|post of|leave application|open elective|academic calendar|class timetable|time table|end semester examinations?|dissertation|name correction|hostel|orientation|alumni awards|placement (?:brochure|brouchure)|students[’']? council|scholarship applications|faculty development|short.term course|international conference|teaching assistantship|semester registration|pre registration|ph[.\s]*d awarded|centenary carnival|quality improvement programme|refund|existing b[.\s]*tech.*semester|results?|shortlist(?:ed|ing)?|short[ -]?list(?:ed|ing)?|selection list|selected (?:candidates|candidate|students)|candidates selected|provisionally selected|provisional selection|merit list|final selection|selected for admission|written test|entrance (?:test|exam)|interviews?|counsell?ing|reporting|registration guidelines|registration instructions|new entrants|admitted students|fee structure|seat matrix|admission instructions|submission of documents|documents to be submitted|selection process|selection schedule|hall allotment|cut[ -]?off|important information for the candidates|syllabus|sample questions?|question papers?|answer keys?|eligible candidates|ineligible candidates|physical verification|changing the registration|withdrawal|waiting list|waitlisted|offer letters?|seat acceptance|list of eligible|list of ineligible|provisional list|admission offers?|revision of seats|seat allotment|summer internship|admission fee)\b");
    public static readonly Regex ApplicationContext = Rx(@"\b(?:admissions?|apply|applications?|brochure|prospectus|spot round|information bulletin|call for|advertisement|vacan(?:cy|cies))\b");
    private static readonly Regex Invite = Rx(@"\b(?:applications? (?:are )?invited|apply for|application deadline|last date (?:for|of) application|admission brochure|admission notification|admission application|application form|apply online)\b");
    public static string Normalize(string? text)
    {
        try { return Regex.Replace(Uri.UnescapeDataString(WebUtility.HtmlDecode(text ?? "")), @"[_%\-]+", " "); }
        catch { return text ?? ""; }
    }
    public static bool IsExcluded(string label, string url) => Outside.IsMatch(Normalize(label) + " " + Normalize(url));
    public static bool IsApplication(Candidate c)
    {
        var identity = Normalize(c.Title) + " " + Normalize(c.NoticeUrl);
        if (Outside.IsMatch(identity)||c.Title.Contains("-->")) return false;
        if (c.Kind=="HTML" && c.ApplyLinks.Length==0 && c.DateEvidence.Length==0 &&
            !ApplicationContext.IsMatch(Normalize(c.Title)) && !Invite.IsMatch(string.Join(" ",c.EligibilityEvidence)))return false;
        if (!Programme.IsMatch(identity) && !c.Programmes.Any(p => p is "PhD" or "M.Tech" or "MS Research")) return false;
        if (c.ParseStatus == "parsed" && !(Programme.IsMatch(Normalize(c.Title)) && ApplicationContext.IsMatch(Normalize(c.Title))) && c.DateEvidence.Length == 0 && c.ApplyLinks.Length == 0 && c.EligibilityEvidence.Length == 0) return false;
        if (ApplicationContext.IsMatch(identity)) return true;
        if (c.ParseStatus != "parsed") return false;
        var evidence = string.Join(" ", c.EligibilityEvidence.Concat(c.ModeEvidence).Concat(c.DateEvidence.Where(d=>IsApplicationEvent(d.Event)).Select(d=>d.Evidence)));
        return Invite.IsMatch(evidence);
    }
    private static readonly Regex ReferenceOnly=Rx(@"broch(?:ure|uer|er)|brouchure|prospectus|information (?:bulletin|booklet|leaflet)|syllabus|guidelines|admission test|application form\s*(?:\(pdf file\)|\(doc\)|$)");
    private static readonly Regex Invitation=Rx(@"\b(?:applications? (?:are |is )?(?:invited|open|being accepted)|open applications|admissions? (?:are |is )?(?:now )?open|call for (?:applications?|admissions?)|apply now|round the year admission)\b");
    private static readonly Regex AcademicYear=Rx(@"\b20(?:0\d|1\d|2[0-9])(?:\s*[-/]\s*20\d{2})?\b");
    public static bool Publish(Candidate c)
    {
        if(!IsApplication(c))return false;
        var title=Normalize(c.Title);
        var currentYear=DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromMinutes(330)).Year;
        var years=AcademicYear.Matches(title).Select(m=>int.Parse(m.Value[..4])).ToArray();
        if(years.Length>0 && years.Max()<currentYear-1 && !Rx(@"round the year|rolling admissions?").IsMatch(title))return false;
        if(!c.DeadlineFromOfficialFeed && ReferenceOnly.IsMatch(title+" "+Normalize(c.NoticeUrl).Split('/').Last()) && !DeadlineEvidence(c).Any())return false;
        if(c.DeadlineFromOfficialFeed||DeadlineEvidence(c).Any())return true;
        // An undated download, navigation page or old form alone is not an opening.
        return !c.Stale && c.ParseStatus=="parsed" && c.ApplyLinks.Length>0 &&
            (Invitation.IsMatch(title) || (Programme.IsMatch(title)&&Invitation.IsMatch(string.Join(" ",c.EligibilityEvidence))));
    }
    private static IEnumerable<DateEvidence> DeadlineEvidence(Candidate c) =>
        c.DateEvidence.Where(d=>d.Event=="Application deadline"&&!UnrelatedDeadline.IsMatch(d.Evidence)&&!d.Evidence.Contains("-->"));
    public static bool IsClosed(Candidate c,DateOnly today)
    {
        var dates=DeadlineEvidence(c).Select(d=>DateOnly.TryParseExact(d.Date,"yyyy-MM-dd",System.Globalization.CultureInfo.InvariantCulture,System.Globalization.DateTimeStyles.None,out var value)?value:(DateOnly?)null).ToArray();
        return c.ExplicitlyClosed || (dates.Length>0 && dates.All(d=>d.HasValue && d.Value<today));
    }
    private static readonly Regex UnrelatedDeadline=Rx(@"\b(?:withdrawal|fee payment|seat acceptance|departments? to|registration of new students|offer letters?|document verification|payment of fees?|reporting date)\b");
    public static (string? Date,bool Conflict) ResolveDeadline(Candidate c)
    {
        var evidence=DeadlineEvidence(c).ToArray();
        var dates=evidence.Where(d=>DateOnly.TryParseExact(d.Date,"yyyy-MM-dd",System.Globalization.CultureInfo.InvariantCulture,System.Globalization.DateTimeStyles.None,out _)).Select(d=>d.Date).Distinct().ToArray();
        var conflict=dates.Length>1||evidence.Any(d=>d.Ambiguous);
        var deadline=!conflict&&dates.Length==1?dates[0]:null;
        return (deadline,conflict);
    }
    public static Candidate? CombineAdvertisement(Candidate page,IEnumerable<Candidate> linked)
    {
        if(page.Stale||page.Kind!="HTML"||page.Programmes.Length!=1||ResolveDeadline(page).Date is not string date)return null;
        var matches=linked.Where(pdf=>pdf.Kind=="PDF"&&!pdf.Stale&&pdf.ParseStatus=="parsed"
            &&pdf.Institution==page.Institution&&pdf.Programmes.SequenceEqual(page.Programmes)
            &&ResolveDeadline(pdf).Date==date&&Rx(@"\b(?:advt|advertisement)\b").IsMatch(Normalize(pdf.Title))
            &&(page.Modes.Length==0||pdf.Modes.Length==0||page.Modes.SequenceEqual(pdf.Modes))).Take(2).ToArray();
        if(matches.Length!=1)return null;
        var ad=matches[0];
        return ad with {Title=page.Title,SourceUrl=page.NoticeUrl,
            ApplyLinks=ad.ApplyLinks.Concat(page.ApplyLinks).DistinctBy(l=>l.Url).ToArray(),
            Modes=ad.Modes.Length>0?ad.Modes:page.Modes};
    }
    public static bool IsApplicationEvent(string name) => name is "Application opens" or "Application deadline";
    public static Candidate ApplicationOnly(Candidate c) => c with { DateEvidence = c.DateEvidence.Where(d=>IsApplicationEvent(d.Event)).ToArray() };
}
