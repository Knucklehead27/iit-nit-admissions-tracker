using System.Text.Json;
using AdmissionsTracker.Models;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Npgsql;
using NpgsqlTypes;

namespace AdmissionsTracker.Services;

/// <summary>
/// PostgreSQL persistence for scan snapshots and the institute link catalog.
/// The JSON source catalog is used only to bootstrap a new database. After that,
/// source links are read from PostgreSQL.
/// </summary>
public sealed class PostgresAdmissionRepository : IAdmissionRepository
{
    private readonly string _connectionString;
    private readonly SourceConfig[] _sources;
    private readonly Institute[] _institutes;

    public PostgresAdmissionRepository(IHostEnvironment environment, IConfiguration configuration)
    {
        var configured = configuration.GetConnectionString("AdmissionsDb")
            ?? Environment.GetEnvironmentVariable("DATABASE_URL");
        _connectionString = ToNpgsqlConnectionString(configured)
            ?? throw new InvalidOperationException(
                "PostgreSQL persistence is enabled but no AdmissionsDb connection string or DATABASE_URL was provided.");

        var dataDirectory = Path.Combine(environment.ContentRootPath, "data");
        var bootstrapSources = Read<SourceConfig[]>(Path.Combine(dataDirectory, "sources.json"));
        _institutes = Read<Institute[]>(Path.Combine(dataDirectory, "institutes.json"));
        InitializeSchema();
        SeedMissingSources(bootstrapSources);
        _sources = LoadSources();
    }

    public string Provider => "postgres";
    public SourceConfig[] Sources => _sources;

    public DateTimeOffset? LastChecked
    {
        get
        {
            using var connection = Open();
            using var command = new NpgsqlCommand("SELECT MAX(last_checked) FROM source_states", connection);
            var value = command.ExecuteScalar();
            return value switch
            {
                DateTimeOffset timestamp => timestamp,
                DateTime timestamp => new DateTimeOffset(DateTime.SpecifyKind(timestamp, DateTimeKind.Utc)),
                _ => null
            };
        }
    }

    public SourceState State(string id)
    {
        using var connection = Open();
        using var command = new NpgsqlCommand(
            "SELECT payload FROM source_states WHERE source_id = @source_id", connection);
        command.Parameters.AddWithValue("source_id", id);
        var payload = command.ExecuteScalar() as string;
        return string.IsNullOrWhiteSpace(payload)
            ? new SourceState()
            : JsonSerializer.Deserialize<SourceState>(payload, PersistenceJson.Options) ?? new SourceState();
    }

    public Institute[] Institutes() => _institutes;

    public void Update(string id, SourceState value)
    {
        using var connection = Open();
        using var command = new NpgsqlCommand("""
            INSERT INTO source_states (source_id, last_checked, payload)
            VALUES (@source_id, @last_checked, @payload)
            ON CONFLICT (source_id) DO UPDATE SET
                last_checked = EXCLUDED.last_checked,
                payload = EXCLUDED.payload
            """, connection);
        command.Parameters.AddWithValue("source_id", id);
        command.Parameters.Add("last_checked", NpgsqlDbType.TimestampTz).Value =
            (object?)value.LastChecked ?? DBNull.Value;
        command.Parameters.Add("payload", NpgsqlDbType.Jsonb).Value =
            JsonSerializer.Serialize(value, PersistenceJson.Options);
        command.ExecuteNonQuery();
    }

    private NpgsqlConnection Open()
    {
        var connection = new NpgsqlConnection(_connectionString);
        connection.Open();
        return connection;
    }

    private void InitializeSchema()
    {
        using var connection = Open();
        using var command = new NpgsqlCommand("""
            CREATE TABLE IF NOT EXISTS institute_links (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                url TEXT NOT NULL,
                institution TEXT NOT NULL,
                type TEXT NOT NULL,
                enabled BOOLEAN NOT NULL DEFAULT TRUE,
                scope TEXT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS ix_institute_links_institution
                ON institute_links (institution);
            CREATE INDEX IF NOT EXISTS ix_institute_links_enabled
                ON institute_links (enabled);
            CREATE TABLE IF NOT EXISTS source_states (
                source_id TEXT PRIMARY KEY,
                last_checked TIMESTAMPTZ NULL,
                payload JSONB NOT NULL
            );
            CREATE INDEX IF NOT EXISTS ix_source_states_last_checked
                ON source_states (last_checked);
            """, connection);
        command.ExecuteNonQuery();
    }

    private void SeedMissingSources(IEnumerable<SourceConfig> sources)
    {
        using var connection = Open();
        using var transaction = connection.BeginTransaction();
        foreach (var source in sources)
        {
            using var command = new NpgsqlCommand("""
                INSERT INTO institute_links (id, name, url, institution, type, enabled, scope)
                VALUES (@id, @name, @url, @institution, @type, @enabled, @scope)
                ON CONFLICT (id) DO NOTHING;
                """, connection, transaction);
            command.Parameters.AddWithValue("id", source.Id);
            command.Parameters.AddWithValue("name", source.Name);
            command.Parameters.AddWithValue("url", source.Url);
            command.Parameters.AddWithValue("institution", source.Institution);
            command.Parameters.AddWithValue("type", source.Type);
            command.Parameters.AddWithValue("enabled", source.Enabled);
            command.Parameters.AddWithValue("scope", (object?)source.Scope ?? DBNull.Value);
            command.ExecuteNonQuery();
        }

        transaction.Commit();
    }

    private SourceConfig[] LoadSources()
    {
        using var connection = Open();
        using var command = new NpgsqlCommand("""
            SELECT id, name, url, institution, type, enabled, scope
            FROM institute_links
            ORDER BY institution, name, id
            """, connection);
        using var reader = command.ExecuteReader();
        var sources = new List<SourceConfig>();
        while (reader.Read())
        {
            sources.Add(new SourceConfig(
                reader.GetString(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetString(3),
                reader.GetString(4),
                reader.GetBoolean(5),
                reader.IsDBNull(6) ? null : reader.GetString(6)));
        }

        return sources.ToArray();
    }

    private static T Read<T>(string path) =>
        JsonSerializer.Deserialize<T>(File.ReadAllText(path), PersistenceJson.Options)
        ?? throw new InvalidDataException(path);

    private static string? ToNpgsqlConnectionString(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        if (!value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)) return value;

        var uri = new Uri(value);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.IsDefaultPort ? 5432 : uri.Port,
            Database = uri.AbsolutePath.Trim('/'),
            SslMode = SslMode.Require
        };
        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            var credentials = uri.UserInfo.Split(':', 2);
            builder.Username = Uri.UnescapeDataString(credentials[0]);
            if (credentials.Length == 2) builder.Password = Uri.UnescapeDataString(credentials[1]);
        }
        return builder.ConnectionString;
    }
}
