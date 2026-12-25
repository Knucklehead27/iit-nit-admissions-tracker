using System.Text.Json;
using AdmissionsTracker.Models;
using Microsoft.Extensions.Hosting;

namespace AdmissionsTracker.Services;

public static class PersistenceJson
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true
    };
}

/// <summary>
/// Local-development repository. It deliberately implements the same contract as
/// PostgreSQL so the application and scanner do not know which storage is active.
/// </summary>
public sealed class JsonAdmissionRepository : IAdmissionRepository
{
    private readonly string _directory;
    private readonly object _sync = new();
    private Dictionary<string, SourceState> _state;

    public JsonAdmissionRepository(IHostEnvironment environment)
    {
        _directory = Path.Combine(environment.ContentRootPath, "data");
        Sources = Read<SourceConfig[]>("sources.json");
        try
        {
            _state = Read<Dictionary<string, SourceState>>("source-state.json");
        }
        catch (IOException) { _state = new(); }
        catch (JsonException) { _state = new(); }
    }

    public string Provider => "json";
    public SourceConfig[] Sources { get; }

    public DateTimeOffset? LastChecked
    {
        get
        {
            lock (_sync) return _state.Values.Select(state => state.LastChecked).Max();
        }
    }

    public SourceState State(string id)
    {
        lock (_sync) return _state.GetValueOrDefault(id) ?? new SourceState();
    }

    public Institute[] Institutes() => Read<Institute[]>("institutes.json");

    public void Update(string id, SourceState state)
    {
        lock (_sync)
        {
            _state[id] = state;
            var temporary = Path.Combine(_directory, "source-state.json.tmp");
            File.WriteAllText(temporary, JsonSerializer.Serialize(_state, PersistenceJson.Options));
            File.Move(temporary, Path.Combine(_directory, "source-state.json"), true);
        }
    }

    private T Read<T>(string name) =>
        JsonSerializer.Deserialize<T>(File.ReadAllText(Path.Combine(_directory, name)), PersistenceJson.Options)
        ?? throw new InvalidDataException(name);
}
