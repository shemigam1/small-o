# smallo

A self-hostable competitive-programming platform — a focused slice of
LeetCode/HackerEarth for running coding challenges at a community event. Admins
author problems with test cases; participants write and submit code in the
browser; submissions run in a sandbox and are scored on **correctness** and, the
differentiator, **empirical algorithmic complexity** (measured Big-O).

The whole thing runs on a single machine and is served to participants over the
local network — no cloud, no internet required.

> The name is a "small-O": a scaled-down take on the big platforms, and a nod to
> the product's differentiator — complexity scoring.

---

## What it does

- **Problem authoring** — statements, constraints, allowed languages, weighted
  visible/hidden test cases, and *scaling cases* (the same test at increasing
  input sizes) used to infer complexity.
- **In-browser editor** — Monaco (the editor LeetCode uses), self-hosted so it
  works fully offline.
- **Five languages** — Python, JavaScript, TypeScript, C, C++.
- **Free "Run"** against sample tests (or your own custom input) with an
  expected-vs-got diff — iterate without spending a submission.
- **Sandboxed grading** — untrusted code runs in hardened, ephemeral containers
  (no network, non-root, dropped capabilities, capped memory/CPU/PIDs, wall-clock
  kill). A crashing or malicious submission can't affect the host or other users.
- **Complexity scoring (the differentiator)** — for correct Python/C/C++
  solutions, the grader runs the code under `valgrind` across the scaling cases,
  measures **instruction counts (callgrind)** and **peak heap (massif)**, and
  fits the growth curve to infer time/space Big-O. This is *deterministic* (immune
  to CPU load), so it works reliably even on a busy single host. It awards a bonus
  pool capped at 25% of the correctness score.
- **Live leaderboard** — best score per problem, summed, ranked with an
  earliest-to-reach tie-break; cached for scale.
- **Admin dashboard** — problem/test authoring, live submissions feed, participant
  roster, a grading-queue ops strip, and an event open/close kill-switch.
- **One-command LAN deploy** — `make up` brings up the entire stack in Docker.

---

## Architecture

```
   participants' browsers  ──►  frontend :3000 (Next.js)
                                   │  proxies /api  (IP-independent, no CORS)
                                   ▼
                                 api :8080 (Go / chi)  ──►  Postgres
                                   │  enqueue grade jobs        (data)
                                   ▼
                                 Redis (asynq queues)
                                   │
                                   ▼
                                 worker (Go)  ── spawns hardened sandbox
                                                 containers on the host Docker
                                                 daemon (Docker-out-of-Docker)
```

- Grading is split into a fast **correctness** pass (batched: all tests in one
  container) and a slower **complexity** pass (valgrind), on separate queues so
  the verdict returns in ~seconds while the bonus lands shortly after.
- The browser only ever talks to the frontend, which proxies `/api` to the API —
  so the deployment is IP-independent (participants just need `http://<host>:3000`).

**Tech stack:** Next.js 16 · React 19 · Tailwind 4 · Monaco · Go (chi, sqlc, pgx,
asynq) · Postgres · Redis · Docker.

---

## Prerequisites

- **Docker** (Docker Desktop on macOS, or native Docker on Linux — Linux is
  recommended for real scale).
- **Go 1.25** and **Node 20+** on the host (the build cross-compiles the Go
  binaries on the host and the frontend build runs in Docker).
- For local development only: [`sqlc`](https://sqlc.dev) and
  [`goose`](https://github.com/pressly/goose).

---

## Installation & setup

```bash
git clone <repo-url> smallo
cd smallo

# 1. Frontend deps
cd frontend && npm install && cd ..

# 2. One-time host bootstrap: pull the language images + build the judge image
cd backend && make setup
```

`make setup` pulls the sandbox images (`python:3.12-slim`, `gcc:13`,
`node:24-slim`) and builds `smallo-judge` (the valgrind image used for complexity
measurement).

---

## Running it

### Full stack in Docker (recommended)

```bash
cd backend
make up      # cross-compiles the Go binaries, then brings the whole stack up
make ip      # prints the URL to share: http://<host-LAN-IP>:3000
make down    # stop everything
```

Open the printed URL from any device on the same network. **The first account you
register becomes the admin.**

> **Use `make up`, not `docker compose up --build`.** The Go binaries are
> cross-compiled on the host and copied into the image (a workaround for a Docker
> Desktop multi-stage build issue on the dev Mac); `make up` does both steps. On a
> healthy Linux host it works unchanged and auto-detects the CPU architecture.

### Local development (app on the host, infra in Docker)

Faster iteration — runs the API/worker/frontend directly on the host:

```bash
cd backend
make infra-up                                                   # Postgres + Redis
make migrate-up DB_URL=postgres://smallo:smallo@localhost:5433/smallo?sslmode=disable
make run-api      # terminal 2
make run-worker   # terminal 3
cd ../frontend && npm run dev   # terminal 4  → http://localhost:3000
```

> Postgres is published on host port **5433** (5432 is often taken). Config is
> read from `backend/.env` (see `backend/.env.example`).

---

## Deploying for an event

See **[RUN.md](RUN.md)** for the full LAN event runbook: making the host reachable
from other devices, firewall/keep-awake, the device-to-device dry run, resetting
data, and migrating to a native Linux host for scale.

---

## Repository layout

```
backend/         Go: API (cmd/api), grading worker (cmd/worker), migrations (cmd/migrate)
  internal/api     HTTP handlers, auth, middleware
  internal/judge   the sandbox runner, grader, and complexity scorer
  internal/store   sqlc-generated data layer
  sql/             schema (goose) + queries (sqlc)
  judge-image/     the valgrind image for complexity measurement
frontend/        Next.js app (participant + admin UI, Monaco editor)
docker-compose.yml   the full stack (Postgres, Redis, migrate, api, worker, frontend)
RUN.md               event/LAN deployment runbook
DEVELOPMENT_PLAN.md  roadmap (security, LeetCode-feel UX, scale, content)
```

---

## Status & roadmap

The core platform is complete and verified: auth, problem/test authoring,
sandboxed grading across five languages, empirical complexity scoring, the live
leaderboard, the admin dashboard, free Run-on-samples, and one-command deploy.
Security hardening (no hidden-test leaks, non-root sandbox, output/size caps,
login lockout) is done.

See **[DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md)** for what's next (the biggest
open decision being whether to keep the current stdin/stdout I/O model or move to
a LeetCode-style function-signature model).
