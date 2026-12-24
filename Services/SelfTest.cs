using AdmissionsTracker.Models;
namespace AdmissionsTracker.Services;
public static class SelfTest
{
    public static void Run()
    {
        var source=new SourceConfig("test","Official admissions","https://example.ac.in/admissions","IIT Example","Official admissions",true,"programme-admissions");
        var e=new NoticeExtractor();
        void Require(bool value,string message){if(!value)throw new Exception(message);}
        var c=e.Extract(source,"PhD admission applications invited","https://example.ac.in/admissions/phd.pdf","PhD admissions\nApplication opens: 20 December 2026\nLast date for application: 26 December 2026\nInterview: 2 January 2027\nGATE not mandatory\nEligibility: B.Tech CGPA 8.0","PDF",[new("Apply online","https://example.ac.in/apply")]);
        Require(AdmissionPolicy.IsApplication(c),"Admission rejected");
        Require(c.DateEvidence.Length==2&&c.DateEvidence.Any(d=>d.Date=="2026-12-26"),"Application dates incorrect");
        Require(c.ApplyLinks.Length==1&&c.GateEvidence.Length==1,"Evidence missing");
        foreach(var title in new[]{"PhD Admission Results","PhD Shortlisted Candidates","PhD Provisional Selection List","M.Tech reporting instructions","PhD interview schedule","M.Tech Leave Application","Post-Doctoral Fellowship application","MBA Admission","PhD hostel admission"})
            Require(!AdmissionPolicy.IsApplication(c with{Title=title,NoticeUrl="https://example.ac.in/notice",Programmes=title.Contains("MBA")?[]:c.Programmes}),"Excluded notice: "+title);
        Require(!NoticeExtractor.SameInstitution("https://example.ac.in.evil.test/x",source.Url),"Cross domain accepted");
        Require(NoticeExtractor.DateIso("31 February 2026") is null,"Invalid date accepted");
        Require(NoticeExtractor.DateIso("26/12/2026")=="2026-12-26","Numeric date failed");
        var listing=System.Text.Json.JsonSerializer.SerializeToElement(AdmissionPolicy.Listing(c),DataStore.Json);
        Require(listing.GetProperty("applicationDeadline").GetString()=="2026-12-26"&&!listing.TryGetProperty("dateEvidence",out _),"Single deadline projection failed");
        var conflict=System.Text.Json.JsonSerializer.SerializeToElement(AdmissionPolicy.Listing(c with{DateEvidence=[..c.DateEvidence,new("Application deadline","2027-01-03","3 January 2027","conflicting date",false)]}),DataStore.Json);
        Require(conflict.GetProperty("applicationDeadline").ValueKind==System.Text.Json.JsonValueKind.Null&&conflict.GetProperty("deadlineStatus").GetString()=="ambiguous","Conflicting deadlines not suppressed");
        Require(!AdmissionPolicy.IsApplication(e.Extract(source,"Institute home","https://example.ac.in/phd/admissions","","HTML",[])),"Empty generic landing page accepted");
        var feed=RoparAdmissionFeed.Parse(source,"""
        {"success":true,"admissions":[{"status":1,"type":"phd","title":"PhD Admission Applications","last_date":"2027-01-05T00:00:00Z","application_link":"https://example.ac.in/apply","page_link":"/phd","files":[{"type":"selected","download_url":"admission-file/result.pdf"},{"type":"advertisement","download_url":"admission-file/advertisement.pdf"}]},{"status":1,"type":"pg","sub_type":"mtech","title":"M.Tech GATE Cut Off","files":[{"type":"advertisement","download_url":"admission-file/cutoff.pdf"}]}]}
        """,e);
        Require(feed.Length==1&&feed[0].DeadlineFromOfficialFeed&&feed[0].NoticeUrl.EndsWith("advertisement.pdf")&&feed[0].DateEvidence.Single().Date=="2027-01-05"&&feed[0].ApplyLinks.Single().Url=="https://example.ac.in/apply","Official feed parsing failed");
        Console.WriteLine("All application policy, date, URL and evidence checks passed.");
    }
}
