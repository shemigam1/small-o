# Smallo — backend

Go API + judge for the Smallo competitive-programming platform. Fully self-hosted
on one machine; untrusted submissions run in hardened, ephemeral Docker containers.

## Layout

```
cmd/api          HTTP API (chi). Grades inline via goroutine in M1.
cmd/worker       asynq grading worker — stub until M2.
internal/api     router, middleware, handlers (auth, problems, testcases, submissions, event)
internal/auth    bcrypt + JWT
internal/judge   container runner (runner.go) + grading/scoring (grader.go)
internal/store   sqlc-generated data layer (do not edit)
internal/config  env-based config
sql/schema       goose migrations
sql/queries      sqlc query sources
spike/           validation spikes: scorer (timing infeasibility), judge (callgrind/massif)
```

## Prerequisites

- Docker Desktop running (the judge spawns sibling containers via the daemon)
- Go 1.25+, `sqlc`, `goose`
- Pre-pull the language images: `python:3.12-slim`, `gcc:13` (C/C++), `node:24-slim` (JS/TS)

Supported languages: `python`, `c`, `cpp`, `javascript`, `typescript`. TypeScript
runs via Node 24's native type-stripping (no separate compile step).

## Run (local dev)

```bash
make infra-up                 # postgres (host :5433) + redis (:6379)
make migrate-up DB_URL=postgres://smallo:smallo@localhost:5433/smallo?sslmode=disable

# in two terminals (API enqueues; worker grades):
DATABASE_URL=postgres://smallo:smallo@localhost:5433/smallo?sslmode=disable \
  JWT_SECRET=dev-secret go run ./cmd/api
DATABASE_URL=postgres://smallo:smallo@localhost:5433/smallo?sslmode=disable \
  JWT_SECRET=dev-secret GRADER_CONCURRENCY=2 go run ./cmd/worker
```

`GRADER_CONCURRENCY` (default 2) bounds how many submissions grade at once —
kept low so a deadline rush queues instead of overwhelming the single host.

> Host Postgres port is **5433** (5432 is taken on this machine). The API default
> DSN points at 5432, so pass `DATABASE_URL` explicitly as above, or set it in `.env`.

`make ip` prints the LAN URL participants should use for the event.

## API surface (M1)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | – | register (first user becomes admin) |
| POST | `/api/auth/login` | – | login → JWT |
| GET | `/api/me` | user | current user |
| GET | `/api/event` | – | event open/close state |
| GET | `/api/problems` | – | list open problems |
| GET | `/api/problems/{id}` | user | problem + visible samples |
| POST | `/api/problems/{id}/submissions` | user | submit code (returns PENDING) |
| GET | `/api/submissions/{id}` | owner/admin | status + per-test results |
| POST/PUT/DELETE | `/api/admin/problems...` | admin | problem + testcase authoring |
| PUT | `/api/admin/event` | admin | open/close the event |

## Status

- **M1 done:** schema, auth, problem/testcase CRUD, container judge, run-one-testcase
  end-to-end. Verified: correct=full marks, wrong=0, network blocked, infinite loop killed.
- **M2 done:** grading runs on a Redis-backed asynq worker (`cmd/worker`) with bounded
  concurrency; API enqueues and returns PENDING. Verified: stays PENDING with no worker,
  worker drains the queue, a burst of 6 grades 2-at-a-time. Retries x3 then marks ERROR.
- **Leaderboard:** `GET /api/leaderboard` — best submission per (user, problem) summed
  per user, ranked by score desc, tie-broken by earliest-to-reach. Returns solved count,
  last-solve time, and total open problems.
- **Next (M3):** complexity scoring via callgrind (time) + massif (space) — see `spike/judge`.
