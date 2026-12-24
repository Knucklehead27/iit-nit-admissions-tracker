# IIT/NIT Admissions Tracker

A Node.js dashboard for monitoring official IIT/NIT admission pages, detecting M.Tech, PhD and MS Research notices, and displaying structured admission evidence beside manually verified opportunities.

## Run locally

Node.js 18+ is required; no npm packages are needed. Install Poppler (`poppler-utils` on Ubuntu/Debian) to extract text from PDF brochures. Without it, PDF notices can be linked but not read.

```bash
npm test
npm start
```

Open http://localhost:4173. To run the monitoring worker independently, run `npm run scan`. Set `DISABLE_AUTO_SCAN=1` to disable runtime scans for local testing.

## How updates work

- `data/sources.json` defines official source URLs; `data/institutes.json` lists the 23 IITs and 31 NITs. These registries are configured manually, not discovered from scratch.
- The worker crawls a limited number of related same-institution links per source, reads HTML and text-based PDF notices, and extracts explicit dates, application-related URLs, programme/mode signals and original eligibility/GATE evidence.
- The dashboard's **Newly discovered admission notices** section reads the dynamic results via `/api/candidates`, with search, filters and evidence. All extracted records are **Needs verification**. Dates are not a declaration that admissions are currently open; the notice may be historical, and programme, mode and eligibility evidence may describe different routes.
- Verified opportunities in `data/admissions.json` remain manually reviewed. They include the original IIT Ropar entry. The worker never automatically promotes a candidate to verified.
- The dashboard reloads its API data every 60 seconds. The backend scans at startup if there is no saved result and, when a PDF reader is available, refreshes stale results approximately every six hours. Manual refresh is limited to once per 15 minutes.
- Source-state snapshots are saved to `data/source-state.json`. Previously parsed records may be marked stale when a source cannot be checked again.

## Free hosting: GitHub Actions + Render

The workflow **Refresh admission notice data** runs on main when the monitor, sources or workflow change, approximately every six hours, or when manually started in GitHub Actions. It installs Poppler, runs tests and scans sources, then commits the snapshot back to main. Enable Actions and read/write workflow permissions for this repository, and allow the workflow to write to main. This gives Render a persistent snapshot independent of its ephemeral free filesystem or sleeping web service. Keep Render auto-deploy enabled for main so new snapshots are deployed; otherwise deploy the latest commit manually. A Render server without Poppler uses the saved snapshot once one exists and delegates further PDF scans to the scheduled workflow.

Scheduled workflows may be delayed, fail, or be disabled by GitHub for inactive public repositories. Check the Actions tab and the dashboard's last-check timestamps.

## Limitations

The directory covers 54 institutes, but homepage links are discovery starting points, not confirmed coverage of every admission portal. The worker examines at most 4 related documents per source per run and up to 30 pages of text-based PDFs. Scanned image PDFs, JavaScript-only pages, blocked or login-protected portals, and unusually formatted tables may need dedicated parsers, OCR, source configuration or manual review. Date extraction requires explicit years and retains ambiguous dates as hints. Application-related links are not independently validated, and GATE/eligibility evidence is not a personalized eligibility judgment. Verify all deadlines and conditions against the latest official announcement.

## API

- GET /api/health
- GET /api/admissions
- GET /api/candidates
- GET /api/discoveries
- GET /api/sources
- GET /api/institutes
- POST /api/refresh (rate-limited)

No public endpoint modifies verified admission records.
