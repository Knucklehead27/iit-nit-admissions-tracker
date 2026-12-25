using System.Text.Json.Serialization;
namespace AdmissionsTracker.Models;

public sealed record SourceConfig(string Id, string Name, string Url, string Institution, string Type, bool Enabled, string? Scope);
public sealed record NoticeLink(string Title, string Url, bool IsPdf = false, int Score = 0);
public sealed record DateEvidence(string Event, string Date, string AsPublished, string Evidence, bool Ambiguous);
public sealed record Candidate
{
    public string Id {get;init;} = "";
    public string Institution {get;init;} = "";
    public string SourceName {get;init;} = "";
    public string SourceUrl {get;init;} = "";
    public string NoticeUrl {get;init;} = "";
    public string Title {get;init;} = "";
    public string Kind {get;init;} = "HTML";
    public string ParseStatus {get;init;} = "link-only";
    public string ReviewStatus {get;init;} = "Needs verification";
    public string[] Programmes {get;init;} = [];
    public string[] Modes {get;init;} = [];
    public string[] DepartmentEvidence {get;init;} = [];
    public DateEvidence[] DateEvidence {get;init;} = [];
    public string[] GateEvidence {get;init;} = [];
    public string[] EligibilityEvidence {get;init;} = [];
    public string[] ModeEvidence {get;init;} = [];
    public NoticeLink[] ApplyLinks {get;init;} = [];
    public DateTimeOffset CheckedAt {get;init;}
    public bool DeadlineFromOfficialFeed {get;init;}
    public bool UsedOcr {get;init;}
    public bool ExplicitlyClosed {get;init;}
    public bool Stale {get;init;}
    public string? ParseError {get;init;}
    public DateTimeOffset? LastAttempt {get;init;}
}
public sealed record SourceState
{
    public string Status {get;init;} = "pending";
    public DateTimeOffset? LastChecked {get;init;}
    public string? Hash {get;init;}
    public bool Changed {get;init;}
    public int Changes {get;init;}
    public string? Error {get;init;}
    public NoticeLink[] DiscoveredLinks {get;init;} = [];
    public Candidate[] Candidates {get;init;} = [];
    public int CheckedChildren {get;init;}
    public int PdfFailures {get;init;}
    public bool PdfReaderAvailable {get;init;}
}

