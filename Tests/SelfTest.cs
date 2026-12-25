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
        foreach(var title in new[]{"Syllabus for M.Tech Admission","PhD Admission Results","PhD Shortlisted Candidates","PhD Provisional Selection List","M.Tech reporting instructions","PhD interview schedule","M.Tech Leave Application","Post-Doctoral Fellowship application","MBA Admission","PhD hostel admission"})
            Require(!AdmissionPolicy.IsApplication(c with{Title=title,NoticeUrl="https://example.ac.in/notice",Programmes=title.Contains("MBA")?[]:c.Programmes}),"Excluded notice: "+title);
        Require(!NoticeExtractor.SameInstitution("https://example.ac.in.evil.test/x",source.Url),"Cross domain accepted");
        Require(NoticeExtractor.DateIso("31 February 2026") is null,"Invalid date accepted");
        Require(NoticeExtractor.DateIso("26/12/2026")=="2026-12-26","Numeric date failed");
        var listing=System.Text.Json.JsonSerializer.SerializeToElement(AdmissionsService.Listing(c),PersistenceJson.Options);
        Require(listing.GetProperty("applicationDeadline").GetString()=="2026-12-26"&&!listing.TryGetProperty("dateEvidence",out _),"Single deadline projection failed");
        var conflict=System.Text.Json.JsonSerializer.SerializeToElement(AdmissionsService.Listing(c with{DateEvidence=[..c.DateEvidence,new("Application deadline","2027-01-03","3 January 2027","conflicting date",false)]}),PersistenceJson.Options);
        Require(conflict.GetProperty("applicationDeadline").ValueKind==System.Text.Json.JsonValueKind.Null&&conflict.GetProperty("deadlineStatus").GetString()=="ambiguous","Conflicting deadlines not suppressed");
        Require(!AdmissionPolicy.IsApplication(e.Extract(source,"Institute home","https://example.ac.in/phd/admissions","","HTML",[])),"Empty generic landing page accepted");
        var feed=RoparAdmissionFeed.Parse(source,"""
        {"success":true,"admissions":[{"status":1,"type":"phd","title":"PhD Admission Applications","last_date":"2027-01-05T00:00:00Z","application_link":"https://example.ac.in/apply","page_link":"/phd","files":[{"type":"selected","download_url":"admission-file/result.pdf"},{"type":"advertisement","download_url":"admission-file/advertisement.pdf"}]},{"status":1,"type":"pg","sub_type":"mtech","title":"M.Tech GATE Cut Off","files":[{"type":"advertisement","download_url":"admission-file/cutoff.pdf"}]}]}
        """,e);
        Require(feed.Length==1&&feed[0].DeadlineFromOfficialFeed&&feed[0].NoticeUrl.EndsWith("advertisement.pdf")&&feed[0].DateEvidence.Single().Date=="2027-01-05"&&feed[0].ApplyLinks.Single().Url=="https://example.ac.in/apply","Official feed parsing failed");
        void Expect(string text,string? expected)
        {
            var test=c with {DateEvidence=NoticeExtractor.Dates(text)};
            var actual=AdmissionPolicy.ResolveDeadline(test);
            Require(actual.Date==expected,$"Expected {expected} for {text}, got {actual}");
        }
        Expect("Last date for application:\n25th December, 2026","2026-12-25");
        Expect("Applications from 1 Dec 2026 to 5 Jan 2027","2027-01-05");
        Expect("Last date extended till 20.11.2026 (11:59 PM) ] Updated on 13.11.2026","2026-11-20");
        Expect("Application deadline 01/12/2026 extended to 12/12/2026","2026-12-12");
        Expect("Application opens 2 Jan 2027 | Application deadline 3 Feb 2027 | Interview 1 Mar 2027","2027-02-03");
        Expect("Last date for application April 25,2026 May 8,2026",null);
        Expect("Last date of application 02/03/2027\nLast date of application 2 Mar 2027","2027-03-02");
        Expect("Last date for fee payment is 4th January 2024",null);
        Expect("Last date for Departments to send the list of candidates 30 October 2026",null);
        Expect("The deadline for withdrawal from the admission is December 13, 2026",null);
        Expect("Last date of registration of new students January 04, 2027",null);
        Expect("Interview deadline 14 December 2026",null);
        Expect(NoticeExtractor.Text("<!--Application deadline 22 Dec 2026--><del>Apply by 20 Dec 2026</del>Apply by 26 Dec 2026"),"2026-12-26");
        Require(NoticeExtractor.Links("<!--<a href='/old.pdf'>PhD admission</a>--><a href='/phd_application.pdf'>Details</a>",source.Url) is [{Score:>=8}],"Hidden link or PDF ranking failed");
        var page=e.Extract(source,"PhD admissions","https://example.ac.in/phd","Eligibility M.Tech. Last date for application: 26 December 2026","HTML",[]);
        var ad=c with {Title="Advertisement"};
        Require(page.Programmes.SequenceEqual(new[]{"PhD"}),"Eligibility degree classified as programme");
        Require(AdmissionPolicy.CombineAdvertisement(page,[ad])?.SourceUrl==page.NoticeUrl,"Matching advertisement missed");
        Require(AdmissionPolicy.CombineAdvertisement(page,[ad,ad]) is null,"Multiple advertisements collapsed");
        Require(AdmissionPolicy.CombineAdvertisement(page,[ad with{DateEvidence=[]}]) is null,"Unknown deadline collapsed");
        var today=new DateOnly(2026,12,24);
        Candidate Notice(string body)=>e.Extract(source,"PhD admissions",source.Url,body,"HTML",[new("Apply online","https://example.ac.in/apply")]);
        Require(!AdmissionPolicy.Publish(c with{Title="Information Brochure - PhD admissions",DateEvidence=[]}),"Brochure became a card");
        Require(!AdmissionPolicy.Publish(Notice("See downloads")),"Generic navigation became an opening");
        Require(AdmissionPolicy.Publish(Notice("Applications are invited for PhD admission")),"Undated invitation lost");
        Require(AdmissionPolicy.IsClosed(Notice("Applications are now closed"),today),"Explicit closure missed");
        Require(AdmissionPolicy.IsClosed(Notice("Last date: 1 June 2026\nLast date: 20 June 2026") with{Stale=true},today),"Past conflicts left in review");
        Require(!AdmissionPolicy.IsClosed(Notice("Last date: 1 June 2026\nLast date: 20 June 2027"),today),"Mixed deadlines deemed closed");
        Require(!AdmissionPolicy.IsClosed(Notice("Last date: 24 December 2026"),today),"Deadline day prematurely closed");
        Expect("Applications must be received by 30 th June 2026","2026-06-30");
        Expect("Closing date\nfor submission of online applications\n30 / 06 / 2026","2026-06-30");
        if(Environment.GetEnvironmentVariable("OCR_TEST_PDF") is string fixture)
        {
            var (text,used)=PdfReader.Read(File.ReadAllBytes(fixture),CancellationToken.None).GetAwaiter().GetResult();
            Require(used,"Expected an image-only PDF");
            Expect(text,"2026-06-25");
            Console.WriteLine("Scanned PDF deadline verified.");
        }
        Console.WriteLine("All application policy, date, URL and evidence checks passed.");
    }
}
