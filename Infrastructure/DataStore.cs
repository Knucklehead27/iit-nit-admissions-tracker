using Microsoft.Extensions.Hosting;
using System.Text.Json;
using AdmissionsTracker.Models;
namespace AdmissionsTracker.Services;

public sealed class DataStore : IAdmissionRepository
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
    private T Read<T>(string name) => JsonSerializer.Deserialize<T>(File.ReadAllText(Path.Combine(_dir,name)),Json) ?? throw new InvalidDataException(name);
    public SourceState State(string id) { lock(_lock) return _state.GetValueOrDefault(id) ?? new(); }
    public DateTimeOffset? LastChecked {get {lock(_lock) return _state.Values.Select(s=>s.LastChecked).Max();}}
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
    public Institute[] Institutes()=>Read<Institute[]>("institutes.json");
}

