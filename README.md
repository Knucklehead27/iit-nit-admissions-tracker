# IIT & NIT Admissions Tracker

Application-focused tracker for M.Tech, PhD and MS Research across 54 institutes. ASP.NET Core MVC (.NET 10 LTS) backend with React 19 views. Only admission applications and associated deadlines, forms and brochures are published. Results, selected-candidate lists, interviews, reporting and administrative notices are excluded.

## N-tier architecture

The four .NET projects run in one Render container. The web host wires dependencies in Program.cs. Mutable scan snapshots are persisted through `IAdmissionRepository`; PostgreSQL is used when `DATABASE_URL` or `ConnectionStrings__AdmissionsDb` is present, and JSON is retained as a local fallback.

- **Presentation** — AdmissionsTracker.csproj hosts MVC controllers, Razor and React. Controllers use the application service and scanner contract.
- **Application** — Application/Application.csproj defines repository and scanner interfaces, queries, deduplication and public API projections.
- **Domain** — Domain/Domain.csproj owns models, publication rules and deadline resolution. It has no framework or storage dependencies.
- **Infrastructure** — Infrastructure/Infrastructure.csproj implements persistence (`Persistence/JsonAdmissionRepository` and `Persistence/PostgresAdmissionRepository`), the background scanner, HTTP, PDF and official JSON adapters.

Application references Domain. Infrastructure references Application. The MVC host references Application and Infrastructure for dependency injection. Tests/SelfTest.cs runs through the host's --self-test option.

## Local development

Install .NET 10 SDK, Node.js 22 and Poppler (pdftotext and pdftoppm) plus Tesseract with English data.

```sh
npm ci --prefix ClientApp
npm run build --prefix ClientApp
dotnet build AdmissionsTracker.csproj
dotnet run --project AdmissionsTracker.csproj -- --self-test
dotnet run --project AdmissionsTracker.csproj
```

Open the URL printed by ASP.NET Core. Set `PORT=4173` to select a port or `DISABLE_AUTO_SCAN=1` for local preview without network crawling.

## Deploy on Render

For the existing Web Service, change Settings → Build → Source → Edit, select the same GitHub repository, branch main, Runtime Docker, Dockerfile path ./Dockerfile and root directory blank. Keep the existing free instance and auto-deploy enabled. Deploy. The ASP.NET Core process listens on Render's PORT. Confirm /api/health reports backend ASP.NET Core MVC, frontend React and the expected storage provider.

The application runs entirely on ASP.NET Core MVC and React; Node.js is used only as the React build tool. The previous Node backend and plain JavaScript frontend have been removed.

## Database setup

Create one PostgreSQL database for staging and a separate PostgreSQL database for production. Set the following environment variable on each Render service:

```text
DATABASE_URL=postgresql://user:password@host:5432/database
```

On first startup, PostgreSQL creates `institute_links` and `source_states`. The application imports any missing links from `data/sources.json) once, then reads the complete institute link catalog from `institute_links`. You can add, disable or correct a link directly in that table without changing the application image. Existing rows are never overwritten by the bootstrap import. Scan snapshots remain in `source_states` as JSONB, so scanner behavior is unchanged while data survives redeploys. Never share the production `DATABASE_URL` with staging. `/api/health` reports `storage: "postgres"` when the service is using the database and `storage: "json"` when running locally without a connection string.

For local development, omit `DATABASE_URL` to use the checked-in JSON snapshot. To test PostgreSQL locally, set `DATABASE_URL` before starting the app.

## Deadline policy

Structured feeds supply their own date. For HTML and PDF notices the scanner reads labelled deadlines, explicit application windows and extensions. It filters hidden HTML, unrelated administrative dates and result links. Repeated identical dates count once. Ambiguous or conflicting dates go to review. Numeric dates follow day/month/year unless written in ISO format. A detected deadline is an estimate from the notice. Check the original notice for the exact cutoff time.

## Updates and scope

GitHub Actions validates the scanner roughly every six hours without writing to a protected branch. The running web service performs the actual refresh and persists the snapshot through the configured repository. All admissions are sourced dynamically from official pages, PDFs or structured feeds; there is no manually seeded admissions.json. IIT Ropar uses its public admissions API for the application title, last date, application link and advertisement. The API and each application card expose a single application deadline. If every plausible application deadline has passed in India, the notice moves to Past even when the precise date is ambiguous. An undated application needs an explicit invitation and an application link to appear for review. Standalone brochures and prospectuses are filtered from the application API. Date-only data is classified in IST; the official notice remains authoritative. The generated source-state.json is a local/CI fallback cache, not manually entered admissions. For sparse PDF pages, the scanner runs local English Tesseract OCR on up to five pages among the first 30 (first three and last two sparse pages), with a 35-second OCR budget per PDF. Low-quality scans and JavaScript-only portals can still be missed. Check official application forms and brochures before applying.

## API

GET /api/health, /api/admissions, /api/candidates, /api/sources, /api/institutes, /api/discoveries; POST /api/refresh (rate limited).
