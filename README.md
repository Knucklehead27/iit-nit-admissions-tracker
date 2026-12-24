# IIT/NIT Admissions Tracker

A responsive admissions dashboard with a Node.js backend, official-source page monitor, filters, direct application/notice links, and a timeline for application, test, interview, result and registration dates.

## Run locally

Requirements: Node.js 18 or newer. No npm packages are required.

```bash
npm start
```

Open http://localhost:4173

## Live update behaviour

- The backend checks the configured official pages on startup and every 6 hours.
- Use **Check official pages** to request an immediate check.
- The dashboard refreshes API data every 60 seconds.
- A page change is flagged for review; it is not automatically treated as a new admission or a confirmed deadline.
- Add/edit monitored pages in `data/sources.json`.
- Add verified opportunities to `data/admissions.json`, or POST a JSON opportunity to `/api/admissions`.
- Source check state is stored in `data/source-state.json`.

## Important limitations before public deployment

1. The institute directory contains 23 IITs and 31 NITs. The source registry includes an official institute homepage monitor for each institute plus the initial IIT Ropar admissions pages and government directory sources. Homepage monitoring confirms site reachability/change only; it does not mean the admissions subpage is fully configured. Replace or supplement each homepage with its verified central admissions page and relevant CSE/IT department pages in `data/sources.json`.
2. Institute pages vary widely and some use PDFs, JavaScript, CAPTCHA or portals that block automated access. Such sources need manual review or a dedicated parser.
3. Dates are intentionally not inferred from unreviewed page text. Verify every date and application link against the official advertisement before publishing it.
4. For production use, add authentication to the admin endpoint, persistent database storage, backups, email/Telegram notifications, HTTPS, rate limits and a proper deployment host. Do not expose the write endpoint publicly as-is.

## API

- `GET /api/health`
- `GET /api/admissions`
- `GET /api/sources`
- `POST /api/refresh`
- `POST /api/admissions` (admin-only in a production deployment)

## Seed listing

The seed listing is the IIT Ropar CSE part-time PhD advertisement for AY 2026–27, with a published deadline of 26 December 2026 at 6:00 PM IST. Its official advertisement and application links are included in the dashboard. Check the official notice for eligibility and any subsequent updates.


## Admission notice discovery (candidate-only)
The source monitor now extracts links from static HTML pages whose labels or URLs contain admission, M.Tech, PhD, research, application, brochure, advertisement, notice, or academic-year terms. It also surfaces date-like text as review hints. These are **candidates only**: the system does not infer eligibility, GATE exemption, programme mode, application deadlines, or create verified opportunity records from scraped text. PDF links are detected and linked, but PDF contents are not parsed by this lightweight Node-only engine. JavaScript-rendered pages, CAPTCHA-protected pages, and blocked sites may not expose links to the fetcher.

The API endpoint `/api/discoveries` returns detected candidate links. Source state is stored in `data/source-state.json`; on Render's free instance this filesystem is ephemeral, so discovered state can reset on restart/redeploy. A durable database or external scheduled worker is needed for reliable long-term history. The monitor runs every six hours while the service is awake; Render free services may sleep, so this is not a guaranteed schedule.
