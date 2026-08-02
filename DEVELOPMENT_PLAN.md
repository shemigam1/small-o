# smallo — Development Plan

Prioritized roadmap from the current state (M1–M4 + complexity + scaling split all
working) toward a hardened, LeetCode/NeetCode-grade experience.

**Guiding order:** integrity/security first (these can ruin an event), then the
UX that makes it *feel* like a real platform, then scale/reliability, then polish.

Sizing: **S** ≈ hours · **M** ≈ 1–2 days · **L** ≈ 3+ days / a project.

---

## Decision gates (decide these before building past Phase 1)

- **G1 — I/O model.** Stay **Codeforces-style** (read stdin / print stdout, what
  we have) or move to **LeetCode-style** (implement a function signature, the
  judge calls it)? This is the single biggest identity choice; it changes Phases
  2, 3, and the editor. Recommendation: ship Phase 0–1 on the current model, then
  decide G1 with real usage data.
- **G2 — Host.** Commit to a **native Linux host** for the event (reliability),
  or keep the Mac? Everything in Phase 4 assumes Linux is the target.
- **G3 — Scope of "platform" features** (tags, editorials, acceptance rate,
  companies): how far toward a full LeetCode clone vs. a focused contest judge?

---

## Phase 0 — Integrity & security ✅ DONE (2026) — verified end-to-end

Small fixes, high stakes. A participant could previously cheat or DoS the grader.

- [x] **P0.1 Stop leaking hidden tests.** `handleGetSubmission` now strips
      stdout/stderr on hidden testcases for non-admins (query joins the `hidden`
      flag). Verified: secret hidden input absent from participant response,
      present for admin.
- [x] **P0.2 Cap program output.** `head -c 65536` on stdout/stderr in `RunBatch`
      and `Measure`.
- [x] **P0.3 Submission size limit.** Reject code > 256 KB → 413. Verified.
- [x] **P0.4 Run sandbox as non-root.** `--user 65534:65534` (+ TMPDIR/HOME on
      the tmpfs) in `RunBatch`/`Measure`. Verified: `getuid()` = 65534 (py & C).
- [x] **P0.5 Rate-limit auth.** Per-**email** login lockout (5 fails → 60s;
      per-IP is useless through the proxy). Verified: 6th bad login → 429.
- [x] **P0.6 Don't burn attempts on infra errors.** Attempt count excludes
      `ERROR` submissions.
- [x] **P0.7 Time-bound the build.** Compile wrapped in `timeout` (command passed
      via env so quoting is safe). Verified: C still compiles/runs.

**Done:** participants can't read hidden inputs, can't OOM/DoS the grader, can't
brute-force logins, and untrusted code runs as `nobody`.

---

## Phase 1 — LeetCode-feel core ✅ DONE (2026) — backend verified e2e, frontend builds

- [x] **P1.1 Real "Run" on sample cases.** `POST /api/problems/{id}/run` runs
      visible testcases (or custom input) synchronously, **no attempt / no
      submission** — bounded by `RUN_CONCURRENCY` (default 4). The `api` service
      now mounts the Docker socket. Verified: attempts stay 0 after runs; only
      visible tests run.
- [x] **P1.2 Expected-vs-got diff.** `components/run-output.tsx` `TestDiff` (input /
      your output / expected), shown in Run output AND for failed **sample** tests
      in the graded verdict (hidden tests never show expected).
- [x] **P1.3 Custom input box.** Collapsible textarea; when filled, Run uses it.
- [x] **P1.4 Editor niceties.** Cmd/Ctrl+Enter → Run, reset-to-starter, and draft
      autosave to `localStorage` keyed by problem+language.

**Remaining:** the frontend UI is verified only by build — a live browser pass is
blocked by the `:3000` port clash with the user's `steward-backend` project.

---

## Phase 2 — I/O model (only if G1 = LeetCode-style) — L (project)

The big one. Turns "contest judge" into "LeetCode clone."

- [ ] **P2.1 Function-harness runner.** Per problem+language, a driver that
      deserializes JSON args → calls the user's function → serializes the return.
- [ ] **P2.2 Per-problem, per-language starter code** (signature stubs).
- [ ] **P2.3 Typed test cases** (args + expected return, not stdin/stdout text).
- [ ] **P2.4 Authoring UI** for signatures + typed cases.

**Note:** if G1 stays Codeforces-style, skip this phase entirely — the stdin model
is legitimate and simpler.

---

## Phase 3 — Problem content & metadata — ~3–5 days

The "cheap 80%" of platform completeness.

- [ ] **P3.1 Real `difficulty` column** (S) — currently derived from point totals.
- [ ] **P3.2 Tags / topics** ("Array", "DP", …) with filtering (M).
- [ ] **P3.3 Per-problem submission history** for participants (M).
- [ ] **P3.4 Acceptance rate** per problem (S, derivable from submissions).
- [ ] **P3.5 Editorial / solution reveal** after solving or event end (M).
- [ ] **P3.6 Scaling-case input generator** (M) — admins can't hand-type 100k-row
      inputs; needed to make complexity scoring usable on real problems.

---

## Phase 4 — Scale & reliability (for 100 concurrent) — ~3–5 days

- [ ] **P4.1 Materialized leaderboard** (M). A `problem_score(user, problem)`
      table updated on grade-completion → O(1) reads, exact tie-break. Replaces
      the full `DISTINCT ON` scan behind the 2s cache.
- [ ] **P4.2 SSE push** (M). Replace submission-status (800ms) and leaderboard
      (5s) polling with server-sent events. Instant + far fewer requests.
- [ ] **P4.3 Frontend production serving** (M). `next build --standalone` +
      multiple instances (or static export + browser→API direct with CORS). The
      single `next start` proxy is a SPOF/bottleneck at 100 pollers.
- [ ] **P4.4 Native Linux host** (M, G2). Move the stack; restore the normal
      multi-stage Docker build (the host-compile workaround is Mac-crash-specific).
- [ ] **P4.5 DB indexes + backup cadence** (S).

**Done when:** a deadline rush of 100 submissions drains fast, the leaderboard is
O(1), and the host isn't Docker-Desktop-on-Mac.

---

## Phase 5 — Polish — ongoing

- [ ] **P5.1** Distinguish "complexity abstained" from "not measured" in the UI.
- [ ] **P5.2** Cap solve-page polling (~60s) then "check back" instead of forever.
- [ ] **P5.3** Mobile/responsive pass (participants on phones).
- [ ] **P5.4** Onboarding: a one-screen "how scoring works" (complexity is unusual).
- [ ] **P5.5** Admin: stuck/errored-submission surfacing beyond the queue strip.
- [ ] **P5.6** Restore full multi-stage Dockerfile once off the broken Mac Docker.

---

## Suggested sequencing

1. **Phase 0** (now — it's a day, and it's the stuff that can ruin the event).
2. **Phase 1** (biggest felt improvement; do before inviting more testers).
3. **Decide G1.** If LeetCode-style → **Phase 2**. If not → skip to Phase 3.
4. **Phase 4** in parallel once G2 (Linux) is decided.
5. **Phase 3 / Phase 5** as capacity allows.

## Definition of "event-ready"

Phase 0 complete + Phase 1 complete + P4.1/P4.4 (leaderboard + Linux host) + a
full device-to-device dry run on the venue network.
