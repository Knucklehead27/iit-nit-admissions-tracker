# Architecture and persistence boundaries

The application is intentionally split into four projects. A project may only depend on the layer immediately below it.

```text
ASP.NET Core MVC + React (Presentation)
                |
        Application services
                |
       Domain models and policy
                |
     Infrastructure adapters
       |                    |
   PostgreSQL         JSON fallback
```

## Responsibilities

- `Domain/`: admission models and rules. No ASP.NET, database, filesystem or HTTP code.
- `Application/`: use cases and ports (`IAdmissionRepository`, `IAdmissionScanner`). API projections are produced here.
- `Infrastructure/`: scanners, HTTP/PDF/OCR adapters and persistence implementations.
- `Controllers/`, `Views/`, `ClientApp/`: presentation only. Controllers do not read files or execute SQL.

## Storage selection

`Program.cs` selects `PostgresAdmissionRepository` when `DATABASE_URL` or `ConnectionStrings__AdmissionsDb` is present (or when `Persistence:Provider` is `postgres`). Otherwise it selects `JsonAdmissionRepository` for local development and CI self-tests.

Both repositories implement the same application port. The scanner therefore has no database-specific code. PostgreSQL stores each source's latest `SourceState` as JSONB in `source_states`; this preserves the current candidate shape while making the snapshot durable across Render redeploys.

## Environment isolation

Staging and production must use different `DATABASE_URL` values. Branches and databases are mapped as follows:

| Environment | Branch | Render service | Database |
|---|---|---|---|
| Staging | `development` | staging service | staging PostgreSQL |
| Production | `main` | production service | production PostgreSQL |

No credentials are committed to the repository. Render injects the connection string as an environment variable.
