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
        Console.WriteLine("All application policy, date, URL and evidence checks passed.");
    }
}
