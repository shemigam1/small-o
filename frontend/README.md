# smallo — frontend

Next.js 16 (App Router) + React 19 + Tailwind v4. Implements the "Bracket"
design system (branded **smallo**): a calm light theme on Inter + JetBrains Mono,
with a blue primary and orange accent.

The browser talks to the Go API directly (LAN deploy), carrying a JWT in the
Authorization header. Set `NEXT_PUBLIC_API_URL` to the host's LAN IP at event
time (defaults to `http://localhost:8080` for dev).

## Run

```bash
npm install
echo 'NEXT_PUBLIC_API_URL=http://localhost:8080' > .env.local   # or the host LAN IP
npm run dev      # binds 0.0.0.0:3000
```

The backend (API + worker + Postgres/Redis) must be running — see `../backend`.

## Structure

```
app/
  login, register            auth (screen 05)
  (dash)/                    authed shell (sidebar + guard)
    problems                 participant list (02)
    problems/[id]            solve view — Monaco + verdict stream (01)  ← centerpiece
    leaderboard              live board (03) — table ready, fed by M4 endpoint
    admin/                   admin-only (guarded)
      problems               problem list
      problems/new           authoring: details + testcases + scaling cases (04)
      event                  open/close the event
      submissions, participants   placeholders → M4
lib/
  api.ts                     typed client for the Go API + token storage
  auth.tsx                   AuthProvider / useAuth (localStorage JWT)
components/                  sidebar, brand, icons, code-editor, verdict, ui
```

## What's wired to the backend

- Register / login (first account becomes admin) · `/me` session restore
- Participant: open problems, solve view, submit → poll → verdict with per-test rows
- Admin: list/create problems, attach test cases, open/close the event

## Offline Monaco (done)

The code editor is fully self-hosted — **no CDN**, works offline on the event
LAN. `monaco-editor` is pinned to **0.52.2** (the last release whose `min/vs`
uses the classic AMD layout, incl. the editor web worker). `scripts/copy-monaco.mjs`
stages `min/vs` → `public/monaco/vs` on `postinstall`/`predev`/`prebuild`, and
`components/code-editor.tsx` calls `loader.config({ paths: { vs: "/monaco/vs" }})`
(override with `NEXT_PUBLIC_MONACO_URL`). `public/monaco` is gitignored and
regenerated automatically — a clean `npm install` + `npm run dev/build` just works.

## Known follow-ups

- **Admin submissions + participants:** UIs are placeholders; need M4 endpoints.
  (Leaderboard is live — `GET /api/leaderboard`, polled every 5s.)
- **Scaling cases:** captured in the authoring form; persisted once the M3
  endpoint exists.
- **Difficulty + "your best":** difficulty is derived from the point pool;
  per-user best/status needs a small backend addition.
