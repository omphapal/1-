# ONEPERCENT OS — Frontend (v0.2.0)

React 19 + TypeScript + Vite + Three.js (R3F) + Motion + GSAP + Zustand + Tailwind 4. Works in browser-only demo mode or with the included Node.js API backend.

## What's new in 0.2.0
- **Real numbers, no hard-coding** — every dashboard figure (focus time, tasks, habits, net cash flow, life balance, best focus window, timeline, cash-flow bars) is computed from your own records in `src/lib/stats.ts`.
- **Focus timer survives reloads and background tabs** (wall-clock `endsAt`), logs finished sessions, updates the tab title, optional desktop notification.
- **Working modules**: Tasks, Habits (14-day grid + streaks), Inbox (important / archive / delete / turn into task / search), Money (month picker, category breakdown, CSV export, delete), Focus (sessions + stats).
- **Money in integer paise**, so totals never drift; amount input validated.
- **Honest UI**: new workspaces start empty; dashboard metrics and notifications reflect your own records, with sample data available only when explicitly loaded.
- **Performance**: Three.js scene lazy-loaded (separate chunk), paused when off-screen / tab hidden, still frame with reduced motion, 2D SVG fallback without WebGL or on error.
- **Accessibility**: skip link, focus-visible rings, dialog roles + focus trap + Esc, keyboard nav in the command palette, aria labels/pressed states, reduced-motion CSS, larger minimum text size.
- **PWA**: improved service worker (network-first pages, cache-first hashed assets, stale-while-revalidate rest); theme applied before first paint (no flash).
- **Tests**: `npm test` (Vitest) covers date/format/stats helpers and sample-data sanity.
- **Writing workspace**: Journal is a searchable notebook with an autosaving editor, live word/character counts, and per-note timestamps.
- **Local API + SQLite database**: `npm run backend` starts a Node.js HTTP API backed by `backend/onepercent.sqlite`. Workspace records and notes persist across restarts; notes are stored in their own SQLite table.

## Run
```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck && npm run lint && npm test && npm run build
```
Node 22.5+ (uses the built-in `node:sqlite` module).

## Run with the backend
Start the API and frontend in separate terminals:

```bash
npm run backend    # http://localhost:3000/api/v1
npm run dev        # http://localhost:5173
```

In the frontend terminal, set `VITE_APP_MODE=api` (PowerShell: `$env:VITE_APP_MODE='api'`) before `npm run dev`, or create a `.env.local` file with:

```dotenv
VITE_APP_MODE=api
VITE_API_BASE_URL=http://localhost:3000/api/v1
```

Restart Vite after changing the environment. The backend binds to `127.0.0.1` by default, allows the local Vite origin, and stores one shared local workspace without accounts or authentication. Do not expose it to a public network as-is. Set `CORS_ORIGINS` to a comma-separated origin allowlist if using another frontend origin. Existing `backend/data.json` data is imported into SQLite the first time the backend starts.

## Still preview-only
Assistant, Calendar, Goals, Reports, Career, Freelance, Learning, Coding, GitHub, Knowledge, Content, Automation, People, Life admin and Settings are visual workspaces — no integrations are connected. Sample data can be loaded explicitly with `loadSample()`; `clearAll()` resets the workspace.

## Next steps
Settings page (name, clear/reset data, export/import JSON), Goals/Journal/Reports pages, router (`react-router`) for deep links, and user accounts for multi-user deployment.
