using System.Text.Json;
using AdmissionsTracker.Models;
namespace AdmissionsTracker.Services;

public sealed class DataStore
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private readonly string _dir;
    private readonly object _lock = new();
    private Dictionary<string,SourceState> _state;
    public SourceConfig[] Sources {get;}
    public DataStore(IHostEnvironment env)
    {
        _dir=Path.Combine(env.ContentRootPath,"data");
        Sources=Read<SourceConfig[]>("sources.json");
        try { _state=Read<Dictionary<string,SourceState>>("source-state.json"); } catch(IOException) { _state=new(); } catch(JsonException) { _state=new(); }
    }
    public T Read<T>(string name) => JsonSerializer.Deserialize<T>(File.ReadAllText(Path.Combine(_dir,name)),Json) ?? throw new InvalidDataException(name);
    public SourceState State(string id) { lock(_lock) return _state.GetValueOrDefault(id) ?? new(); }
    public DateTimeOffset? LastChecked {get {lock(_lock) return _state.Values.Select(s=>s.LastChecked).Max();}}
    public Candidate[] Candidates()
    {
        lock(_lock) return Sources.Where(s=>s.Enabled).SelectMany(s=>_state.GetValueOrDefault(s.Id)?.Candidates ?? [])
            .Where(AdmissionPolicy.IsApplication).Select(AdmissionPolicy.ApplicationOnly)
            .OrderBy(c=>c.Stale).ThenByDescending(c=>c.DeadlineFromOfficialFeed).ThenByDescending(c=>c.ParseStatus=="parsed").ThenByDescending(c=>c.CheckedAt)
            .DistinctBy(c=>c.Id).ToArray();
    }
    public object[] Applications() => Candidates().Select(AdmissionPolicy.Listing).ToArray();
    public void Update(string id,SourceState value)
    {
        lock(_lock)
        {
            _state[id]=value;
            var temp=Path.Combine(_dir,"source-state.json.tmp");
            File.WriteAllText(temp, JsonSerializer.Serialize(_state,Json));
            File.Move(temp,Path.Combine(_dir,"source-state.json"),true);
        }
    }
    public object[] SourceRows() => Sources.Select(s=>{
        var state=State(s.Id);
        return (object)new {s.Id,s.Name,s.Url,s.Institution,s.Type,s.Enabled,s.Scope,state.Status,state.LastChecked,state.Changed,state.Error,discoveredLinkCount=state.DiscoveredLinks.Length,candidateCount=state.Candidates.Count(AdmissionPolicy.IsApplication)};
    }).ToArray();
}
