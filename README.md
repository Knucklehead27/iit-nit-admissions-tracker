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

The application runs entirely on ASP.NET Core MVC and React; Node.js is used only as the React build tool. The previous Node backend and plain JavaScript frontend have been removed.

## Next architecture step

The next planned refactor is an n-tier structure: separate Presentation (MVC + React), Application (use cases and contracts), Domain (admission rules and models), and Infrastructure (source crawlers, storage and external integrations) projects. The current MVC structure is retained until that refactor is requested.

## Updates and scope

GitHub Actions runs the .NET scan roughly every six hours with a persisted source-state.json committed to main. The web service loads the snapshot and may scan while awake. Current view shows verified openings and detected application dates, but automatically extracted dates are not verified deadlines. Date-only data is classified in IST and missing dates or scanned PDFs are shown as review leads when the notice meets application scope. OCR, JavaScript-only portals, and complete portal coverage are not guaranteed. Check official application forms and brochures before applying.

## API

GET /api/health, /api/admissions, /api/candidates, /api/sources, /api/institutes, /api/discoveries; POST /api/refresh (rate limited).
