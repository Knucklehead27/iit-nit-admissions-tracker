# IIT & NIT Admissions Tracker

Application-focused tracker for M.Tech, PhD and MS Research across 54 institutes. It uses an ASP.NET Core MVC (.NET 10 LTS) backend with React 19 views. Only admission applications and associated deadlines, forms and notices are published. Results, selected-candidate lists, interviews, reporting and administrative notices are excluded.

## N-tier architecture

The application is organized into four .NET projects. The web host wires dependencies in `Program.cs`. Mutable scan snapshots are persisted through `IAdmissionRepository`; PostgreSQL is used when `DATABASE_URL` or `ConnectionStrings__AdmissionsDb` is present, and JSON is retained as a local fallback.

- **Presentation** — `AdmissionsTracker.csproj` hosts MVC controllers, Razor and React. Controllers use the application service and scanner contract.
- **Application** — `Application/Application.csproj` defines repository and scanner interfaces, queries, deduplication and public API projections.
- **Domain** — `Domain/Domain.csproj` owns models, publication rules and deadline resolution. It has no framework or storage dependencies.
- **Infrastructure** — `Infrastructure/Infrastructure.csproj` implements persistence (`Persistence/JsonAdmissionRepository` and `Persistence/PostgresAdmissionRepository`), the background scanner, HTTP, PDF and official JSON adapters.

Application references Domain. Infrastructure references Application. The MVC host references Application and Infrastructure for dependency injection. `Tests/SelfTest.cs` runs through the host's `--self-test` option.

## Local setup

### 1. Install prerequisites

Install:

- .NET 10 SDK
- Node.js 22 or later
- Poppler utilities: `pdftotext` and `pdftoppm`
- Tesseract OCR with English language data
- PostgreSQL (optional; JSON fallback works without it)

Verify the required tools:

```sh
dotnet --version
node --version
npm --version
pdftotext -v
tesseract --version
```

### 2. Clone the repository

```sh
git clone https://github.com/Knucklehead27/iit-nit-admissions-tracker.git
cd iit-nit-admissions-tracker
```

### 3. Install frontend dependencies

```sh
npm ci --prefix ClientApp
```

### 4. Build the React frontend

```sh
npm run build --prefix ClientApp
```

The generated frontend assets are copied into the ASP.NET Core static-content pipeline during the .NET build.

### 5. Build the .NET application

```sh
dotnet restore AdmissionsTracker.csproj
dotnet build AdmissionsTracker.csproj
```

### 6. Run automated self-tests

```sh
dotnet run --project AdmissionsTracker.csproj -- --self-test
```

### 7. Start the application

```sh
dotnet run --project AdmissionsTracker.csproj
```

Open the local URL printed by ASP.NET Core, usually:

```text
http://localhost:5000
```

To use another port:

```sh
PORT=4173 dotnet run --project AdmissionsTracker.csproj
```

On Windows PowerShell:

```powershell
$env:PORT = "4173"
dotnet run --project AdmissionsTracker.csproj
```

To run the UI without automatic network scans:

```sh
DISABLE_AUTO_SCAN=1 dotnet run --project AdmissionsTracker.csproj
```

## Local PostgreSQL setup

PostgreSQL is optional for local development. Without a connection string, the application uses the JSON files in `data/`.

To use PostgreSQL locally, set `DATABASE_URL` before starting the application:

```sh
DATABASE_URL=postgresql://user:password@localhost:5432/admissions_tracker dotnet run --project AdmissionsTracker.csproj
```

On Windows PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://user:password@localhost:5432/admissions_tracker"
dotnet run --project AdmissionsTracker.csproj
```

When PostgreSQL is enabled, the application creates:

- `institute_links` — institute/source URLs and link metadata
- `source_states` — scan status, discovered links and admission candidates

The first startup imports missing links from `data/sources.json`. Existing database rows are not overwritten. The API health response reports `storage: "postgres"` for PostgreSQL and `storage: "json"` for the local JSON fallback.

## Deadline policy

Structured feeds supply their own date. For HTML and PDF notices, the scanner reads labelled deadlines, explicit application windows and extensions. It filters hidden HTML, unrelated administrative dates and result links. Repeated identical dates count once. Ambiguous or conflicting dates go to review. Numeric dates follow day/month/year unless written in ISO format. A detected deadline is an estimate from the notice; check the original notice for the exact cutoff time.

## Updates and scope

All admissions are sourced dynamically from official pages, PDFs or structured feeds; there is no manually seeded `admissions.json`. IIT Ropar uses its public admissions API for the application title, last date, application link and advertisement. The API and each application card expose a single application deadline. If every plausible application deadline has passed in India, the notice moves to Past even when the precise date is ambiguous. An undated application needs an explicit invitation and an application link to appear for review. Standalone brochures and prospectuses are filtered from the application feed. Date-only data is classified in IST; the official notice remains authoritative.

For sparse PDF pages, the scanner runs local English Tesseract OCR on up to five pages among the first 30 (the first three and last two sparse pages), with a 35-second OCR budget per PDF. Low-quality scans and JavaScript-only portals can still be missed. Always check the official application form and notice before applying.

## API

- `GET /api/health`
- `GET /api/admissions`
- `GET /api/candidates`
- `GET /api/sources`
- `GET /api/institutes`
- `GET /api/discoveries`
- `POST /api/refresh` (rate limited)
