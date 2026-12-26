using AdmissionsTracker.Models;
namespace AdmissionsTracker.Services;

public sealed record Institute(string Name,string Type,string State);
public interface IAdmissionRepository
{
    string Provider { get; }
    SourceConfig[] Sources {get;}
    DateTimeOffset? LastChecked {get;}
    SourceState State(string id);
    Institute[] Institutes();
    void Update(string id,SourceState state);
}
public interface IAdmissionScanner
{
    bool Running {get;}
    bool OcrAvailable {get;}
    bool PdfAvailable {get;}
    (int Code,string Message) Request();
    Task ScanAsync(CancellationToken cancellationToken);
}
public sealed class AdmissionsService(IAdmissionRepository repository)
{
    public string Provider => repository.Provider;
    public DateTimeOffset? LastChecked=>repository.LastChecked;
    public Institute[] Institutes()=>repository.Institutes();
    static string? SafeLink(string url)=>Uri.TryCreate(url,UriKind.Absolute,out var u)
        && u.Scheme is "https" or "http" && u.UserInfo=="" && u.IsDefaultPort && u.HostNameType==UriHostNameType.Dns ? u.AbsoluteUri : null;
    public Candidate[] Candidates()
    {
        return repository.Sources.Where(s=>s.Enabled).SelectMany(s=>repository.State(s.Id).Candidates)
            .Where(AdmissionPolicy.Publish).Select(AdmissionPolicy.ApplicationOnly)
            .OrderBy(c=>c.Stale).ThenByDescending(c=>c.DeadlineFromOfficialFeed).ThenByDescending(c=>c.ParseStatus=="parsed").ThenByDescending(c=>c.CheckedAt)
            .DistinctBy(c=>c.Id).ToArray();
    }
    public object[] Applications() => Candidates().Select(Listing).ToArray();
    public static object Listing(Candidate c)
    {
        var (deadline,conflict)=AdmissionPolicy.ResolveDeadline(c);
        var today=DateOnly.FromDateTime(DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromMinutes(330)).DateTime);
        var closed=AdmissionPolicy.IsClosed(c,today);
        var period=closed ? "past" : deadline is not null ? "current" : "review";
        return new {closed,period,c.UsedOcr,c.Id,c.Institution,c.SourceName,c.SourceUrl,c.NoticeUrl,c.Title,c.Kind,c.ParseStatus,c.Stale,c.Programmes,c.Modes,
            applyUrl=c.ApplyLinks.Select(l=>SafeLink(l.Url)).FirstOrDefault(u=>u is not null),
            applicationDeadline=deadline,deadlineStatus=conflict?"ambiguous":deadline is null?"missing":c.DeadlineFromOfficialFeed?"official":"detected",
            officialFeed=c.DeadlineFromOfficialFeed,gateMentioned=c.GateEvidence.Length>0,searchText=string.Join(" ",c.EligibilityEvidence.Concat(c.GateEvidence))};
    }
    public object[] SourceRows() => repository.Sources.Select(s=>{
        var state=repository.State(s.Id);
        return (object)new {s.Id,s.Name,s.Url,s.Institution,s.Type,s.Enabled,s.Scope,state.Status,state.LastChecked,state.Changed,state.Error,discoveredLinkCount=state.DiscoveredLinks.Length,candidateCount=state.Candidates.Count(AdmissionPolicy.Publish)};
    }).ToArray();
}
