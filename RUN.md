# Running smallo on your LAN

Everything runs on this Mac. Other people on the **same Wi-Fi** open one URL.
No internet needed (the code editor is self-hosted too).

- **Host LAN IP:** `192.168.100.245`  ← detect anytime with `ipconfig getifaddr en0`
- **Participants open:** `http://192.168.100.245:3000`
- **First account you register becomes the admin.**

The browser only ever talks to the frontend (`:3000`); it proxies `/api` to the
API internally. So the deployment is **IP-independent** — if your IP changes you
do **not** rebuild anything, you just share the new `:3000` URL.

---

## Prerequisites

- **Docker Desktop running.**
- Language images on the host (the grader runs submissions in them):
  ```bash
  docker pull python:3.12-slim gcc:13 node:24-slim
  ```
- The complexity-measurement image (valgrind sandbox, built once):
  ```bash
  docker build -t smallo-judge backend/judge-image
  ```
  (All already present on this machine.)

---

## Option A — one command (recommended)

The whole stack (Postgres, Redis, migrations, API, worker, frontend) in containers:

```bash
cd /Users/semil/Documents/swdev/small-o/backend
make up        # cross-compiles the Go binaries on the host, then docker compose up -d
make down      # stop the stack
```

> **Why `make up` and not `docker compose up --build`?** This machine's Docker has
> a corrupted multi-stage build cache that serves *stale* Go binaries (a result of
> Docker Desktop crashing repeatedly). So the Go binaries are compiled on the host
> (`make backend-bin`) and copied into the image. `make up` does both steps. If you
> change backend Go code, re-run `make up`. The frontend builds normally in Docker.

First run builds the images (a few minutes); after that it's fast. When it's up,
open the URL (run `make ip` to print it) from another device on the same Wi-Fi.

> The worker grades by launching sandbox containers on the host Docker daemon
> (the socket is mounted into the worker). That's why Docker must be running and
> the language images must be on the host.

---

## Option B — host-dev (no containers for the app)

Faster iteration; runs the app on the host, infra in Docker. Four terminals:

```bash
cd backend && make infra-up      # T1: postgres + redis only
cd backend && make migrate-up    # T1: apply schema (safe to re-run)
cd backend && make run-api       # T2
cd backend && make run-worker    # T3
cd frontend && npm run dev        # T4 (serves 0.0.0.0:3000, proxies /api → :8080)
```

Same as Option A, participants open `http://192.168.100.245:3000`.

---

## Deploy on a native Linux host (recommended for scale / reliability)

Docker Desktop on macOS is the weak link at 100-user scale: it's slower at the
high container churn the grader creates, and it has crashed repeatedly here. A
native Linux box (a mini-PC, spare laptop, or VM) runs the *exact same stack*
far more reliably. The build auto-detects the host arch, so nothing changes but
the machine.

On the Linux host (one time):
```bash
# install docker + go, then:
git clone <repo> && cd small-o
cd backend && make setup     # pull language images + build the judge image
```
Run it:
```bash
cd backend && make up        # same command; BIN_ARCH auto-detects (amd64/arm64)
make ip                      # prints http://<linux-ip>:3000 for participants
```
Everything else (the `:3000` URL, firewall, keep-awake) is the same — just point
participants at the Linux box's LAN IP. Bump `GRADER_CONCURRENCY` in
`docker-compose.yml` to match the host's core count.

## Make it reachable + keep it alive

- **Firewall:** on first start macOS may prompt to allow incoming connections —
  click **Allow** (System Settings → Network → Firewall).
- **Keep awake** (if the host sleeps, the event stops):
  ```bash
  caffeinate -dimsu &
  ```
  Keep it on the charger.

---

## Confirm others can connect (do this before the event)

1. From a **second device** on the same Wi-Fi, open `http://192.168.100.245:3000`.
2. Register → you land on Problems.
3. As admin (your first account): create + publish a problem with a test case,
   submit a solution, watch it grade, and check the Leaderboard updates.

---

## Troubleshooting

- **Page won't load on other devices (most common):** the venue/guest Wi-Fi is
  blocking device-to-device traffic ("AP/client isolation"). Use a phone hotspot
  or a travel router you control, and join the host + all devices to it. Test days
  before the event.
- **Host works but phones don't:** put everyone on the **same band/SSID** (some
  routers split 2.4 / 5 GHz into separate subnets).
- **Submissions stuck on PENDING:** the worker isn't running, or Docker isn't
  reachable from the worker. In Option A check `docker compose logs worker`.
- **C/C++ submissions error:** `docker pull gcc:13` on the host.
- **Port already in use:** something else is on 3000/8080/5433 —
  `lsof -nP -iTCP:3000 -sTCP:LISTEN -t | xargs kill`.

---

## Reset / wipe data

```bash
cd /Users/semil/Documents/swdev/small-o
docker compose down -v      # -v also deletes the database volume
docker compose up --build   # fresh DB; first user to register is admin again
```

---

## Notes

- Languages: Python, JavaScript, TypeScript, C, C++.
- Grader concurrency is capped at 2 so a submission rush queues instead of
  overwhelming the host (`GRADER_CONCURRENCY` in `docker-compose.yml`).
- **Resubmission policy** (tunable in `docker-compose.yml`): max **10** attempts per
  problem (`MAX_ATTEMPTS`) and a **15s** cooldown between a user's resubmits
  (`SUBMISSION_COOLDOWN_SECONDS`).
- **Complexity bonus** is capped at **25% of the correctness pool** per problem
  (enforced on save and at scoring). Compile/runtime errors are shown to the
  participant in the verdict's "Error output" panel.
- Change `JWT_SECRET` in `docker-compose.yml` for anything beyond local testing.
