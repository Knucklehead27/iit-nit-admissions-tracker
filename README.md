# IIT & NIT Admissions Tracker

Application-focused tracker for M.Tech, PhD and MS Research across 54 institutes. ASP.NET Core MVC (.NET 10 LTS) backend with React 19 views. Only application openings, application deadlines, forms, brochures and eligibility evidence are published. Results, selected-candidate lists, interviews, reporting and administrative notices are excluded.

## Architecture
- **Models/**: typed source, candidate and date-evidence models.
- **Controllers/**: MVC home view and JSON endpoints.
- **Services/**: application publication policy, HTML/PDF extraction, bounded crawling, source snapshot storage and scheduled/manual refresh.
- **Views/Home/Index.cshtml**: MVC host view for the React application.
- **ClientApp/**: React components for admissions, grouped sources and institute directory.
- **data/**: shared source registry, verified records and persisted scan snapshot.
- **Dockerfile**: multi-stage React + ASP.NET Core build; installs Poppler for text PDF reading.

## Local development

Install .NET 10 SDK, Node.js 22 and Poppler (pdftotext).

```sh
npm ci --prefix ClientApp
npm run build --prefix ClientApp
dotnet build AdmissionsTracker.csproj
dotnet run --project AdmissionsTracker.csproj -- --self-test
dotnet run --project AdmissionsTracker.csproj
```

Open the URL printed by ASP.NET Core. Set `PORT=4173` to select a port or `DISABLE_AUTO_SCAN=1` for local preview without network crawling.

## Deploy on Render

For the existing Web Service, change Settings → Build → Source → Edit, select the same GitHub repository, branch main, Runtime Docker, Dockerfile path ./Dockerfile and root directory blank. Keep the existing free instance and auto-deploy enabled. Deploy. The ASP.NET Core process listens on Render's PORT. Confirm /api/health reports backend ASP.NET Core MVC and frontend React. No separate frontend hosting or database required.

The existing Node files are a short-term rollback/compatibility path for the old native runtime until the Docker runtime is activated. They are not used by the Docker build or .NET scan workflow.

## Updates and scope

GitHub Actions runs the .NET scan roughly every six hours with a persisted source-state.json committed to main. The web service loads the snapshot and may scan while awake. Current view shows verified openings and detected application dates, but extracted evidence is not a verified deadline. Date-only data is classified in IST and missing dates or scanned PDFs are shown as review leads when the notice meets application scope. OCR, JavaScript-only portals, and complete portal coverage are not guaranteed. Check official application forms and brochures before applying.

## API

GET /api/health, /api/admissions, /api/candidates, /api/sources, /api/institutes, /api/discoveries; POST /api/refresh (rate limited).
