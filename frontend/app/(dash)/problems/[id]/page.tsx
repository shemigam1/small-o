"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  api,
  ApiError,
  Problem,
  RunResponse,
  Submission,
  Testcase,
  TestResult,
} from "@/lib/api";
import { CodeEditor } from "@/components/code-editor";
import { Verdict } from "@/components/verdict";
import { RunOutput } from "@/components/run-output";
import { difficultyFor, DifficultyBadge, Spinner } from "@/components/ui";
import { ChevronRight, PlayIcon } from "@/components/icons";

const STARTER: Record<string, string> = {
  python: `import sys

def main():
    data = sys.stdin.read().split()
    # TODO: read input, compute, print the answer
    print()

main()
`,
  c: `#include <stdio.h>

int main(void) {
    // TODO: read from stdin, print the answer
    return 0;
}
`,
  cpp: `#include <bits/stdc++.h>
using namespace std;

int main() {
    // TODO: read from stdin, print the answer
    return 0;
}
`,
  javascript: `const input = require("fs").readFileSync(0, "utf8").trim();

// TODO: parse input, compute, print the answer
console.log();
`,
  typescript: `const input: string = require("fs").readFileSync(0, "utf8").trim();

// TODO: parse input, compute, print the answer
console.log();
`,
};

const LANG_LABEL: Record<string, string> = {
  python: "Python 3",
  c: "C",
  cpp: "C++",
  javascript: "JavaScript",
  typescript: "TypeScript",
};
const LANG_FILE: Record<string, string> = {
  python: "solution.py",
  c: "solution.c",
  cpp: "solution.cpp",
  javascript: "solution.js",
  typescript: "solution.ts",
};

// Draft autosave — persist per problem + language so a refresh (or a language
// round-trip) doesn't lose in-progress work.
const draftKey = (pid: string, lang: string) => `smallo:draft:${pid}:${lang}`;
function loadDraft(pid: string, lang: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(draftKey(pid, lang));
  } catch {
    return null;
  }
}
function saveDraft(pid: string, lang: string, code: string) {
  try {
    window.localStorage.setItem(draftKey(pid, lang), code);
  } catch {
    /* storage full/unavailable — drafts are best-effort */
  }
}

export default function SolvePage() {
  const { id } = useParams<{ id: string }>();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [samples, setSamples] = useState<Testcase[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [language, setLanguage] = useState("python");
  const [code, setCode] = useState(STARTER.python);
  const [loaded, setLoaded] = useState(false);

  const [showCustom, setShowCustom] = useState(false);
  const [customInput, setCustomInput] = useState("");

  const [submission, setSubmission] = useState<Submission | null>(null);
  const [results, setResults] = useState<TestResult[]>([]);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [runResult, setRunResult] = useState<RunResponse | null>(null);
  const [runErr, setRunErr] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [eventOpen, setEventOpen] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [attemptLimit, setAttemptLimit] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    api.getEvent().then((e) => setEventOpen(e.is_open)).catch(() => {});
    api
      .getProblem(id)
      .then(({ problem, samples, attempts, attempt_limit }) => {
        setProblem(problem);
        setSamples(samples);
        setAttempts(attempts);
        setAttemptLimit(attempt_limit);
        const langs = problem.allowed_languages?.length
          ? problem.allowed_languages
          : ["python", "javascript", "typescript", "c", "cpp"];
        const first = langs.includes("python") ? "python" : langs[0];
        setLanguage(first);
        setCode(loadDraft(id, first) ?? STARTER[first] ?? "");
        setLoaded(true);
      })
      .catch((e) => setLoadError(e.message));
  }, [id]);

  // Autosave the current editor buffer for this problem + language.
  useEffect(() => {
    if (!loaded) return;
    saveDraft(id, language, code);
  }, [id, language, code, loaded]);

  useEffect(() => () => stopPolling(), []);
  function stopPolling() {
    if (pollRef.current) clearTimeout(pollRef.current);
    pollRef.current = null;
  }

  // Resubmission cooldown countdown (client mirror of the server's enforcement).
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const atLimit = attemptLimit > 0 && attempts >= attemptLimit;
  const canSubmit = !submitting && eventOpen && cooldown === 0 && !atLimit;
  // Run is free (no attempt / no cooldown), so it stays usable at the cap — only
  // a closed event or an in-flight run blocks it.
  const canRun = !running && eventOpen;

  const sampleIds = useMemo(() => new Set(samples.map((s) => s.id)), [samples]);

  const onLanguageChange = (lang: string) => {
    setLanguage(lang);
    // Restore this language's own draft, falling back to its starter. The
    // outgoing language's buffer is already persisted by the autosave effect.
    setCode(loadDraft(id, lang) ?? STARTER[lang] ?? "");
  };

  const resetToStarter = () => setCode(STARTER[language] ?? "");

  const submit = useCallback(async () => {
    if (!problem || submitting) return;
    setSubmitErr(null);
    setSubmitting(true);
    setResults([]);
    // A graded submit supersedes any free-run output on screen.
    setRunResult(null);
    setRunErr(null);
    try {
      const sub = await api.createSubmission(problem.id, language, code);
      setSubmission(sub);
      setAttempts((a) => a + 1);
      setCooldown(15);
      stopPolling();

      // Poll for the correctness verdict (fast), then keep polling slowly for the
      // complexity bonus, which is graded as a separate job and lands later.
      const startedAt = Date.now();
      const poll = async () => {
        try {
          const { submission, results } = await api.getSubmission(sub.id);
          setSubmission(submission);
          setResults(results);
          if (submission.status === "ERROR") {
            setSubmitting(false);
            return;
          }
          if (submission.status === "DONE") {
            setSubmitting(false);
            const pending =
              complexityPending(submission, problem, language) &&
              Date.now() - startedAt < 240_000;
            if (pending) pollRef.current = setTimeout(poll, 2500);
            return;
          }
          pollRef.current = setTimeout(poll, 800);
        } catch {
          pollRef.current = setTimeout(poll, 1500);
        }
      };
      poll();
    } catch (e) {
      setSubmitErr(e instanceof ApiError ? e.message : "Could not submit");
      setSubmitting(false);
    }
  }, [problem, language, code, submitting]);

  const run = useCallback(async () => {
    if (!problem || running || !eventOpen) return;
    setRunErr(null);
    setRunning(true);
    setRunResult(null);
    // A fresh run supersedes any stale graded verdict on screen.
    setSubmission(null);
    setResults([]);
    setSubmitErr(null);
    const custom = customInput.trim() ? customInput : undefined;
    try {
      const r = await api.runCode(problem.id, language, code, custom);
      setRunResult(r);
    } catch (e) {
      setRunErr(e instanceof ApiError ? e.message : "Could not run");
    } finally {
      setRunning(false);
    }
  }, [problem, language, code, customInput, running, eventOpen]);

  if (loadError)
    return (
      <div className="flex h-full items-center justify-center text-failed">
        {loadError}
      </div>
    );
  if (!problem) return <Spinner />;

  const langs = problem.allowed_languages?.length
    ? problem.allowed_languages
    : ["python", "javascript", "typescript", "c", "cpp"];

  return (
    <div className="grid h-full grid-cols-[minmax(360px,1fr)_8px_minmax(420px,1.1fr)] overflow-hidden bg-bg">
      {/* ── problem pane ── */}
      <section className="overflow-y-auto px-7 pb-10 pt-6">
        <div className="mb-4 flex items-center gap-2 text-[13px] text-muted">
          <Link href="/problems" className="hover:text-ink">
            Problems
          </Link>
          <ChevronRight />
          <span className="font-medium text-ink">{problem.title}</span>
        </div>

        <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
          <h1 className="m-0 whitespace-nowrap text-[24px] font-semibold tracking-[-0.02em]">
            {problem.title}
          </h1>
          <DifficultyBadge
            d={difficultyFor(problem.correctness_points + problem.complexity_points)}
          />
        </div>

        <div className="my-[18px] flex gap-[18px]">
          <PointPill color="var(--blue)" label="Correctness" value={problem.correctness_points} />
          <PointPill color="var(--orange)" label="Complexity bonus" value={problem.complexity_points} />
        </div>

        {problem.statement && (
          <div className="mb-5 whitespace-pre-wrap text-[15px] leading-[1.6] text-[#1c2533]">
            {problem.statement}
          </div>
        )}

        {samples.length > 0 && (
          <>
            {samples.map((s, i) => (
              <div key={s.id} className="mb-5">
                <h2 className="mb-2.5 text-[14px] font-semibold uppercase tracking-[0.04em] text-muted">
                  Example {i + 1}
                </h2>
                <div className="rounded-lg border border-border bg-surface p-4 font-mono text-[13px] leading-[1.9]">
                  <div>
                    <span className="text-muted">Input:&nbsp;&nbsp;</span>
                    {s.stdin.trim()}
                  </div>
                  <div>
                    <span className="text-muted">Output:&nbsp;</span>
                    <span className="font-semibold text-accepted">
                      {s.expected_stdout.trim()}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {problem.constraints && (
          <>
            <h2 className="mb-3 text-[14px] font-semibold uppercase tracking-[0.04em] text-muted">
              Constraints
            </h2>
            <div className="whitespace-pre-wrap font-mono text-[13px] leading-[1.7] text-[#1c2533]">
              {problem.constraints}
            </div>
          </>
        )}
      </section>

      {/* ── divider ── */}
      <div className="flex items-center justify-center bg-border">
        <div className="h-7 w-[3px] rounded-sm bg-[#cbd3dd]" />
      </div>

      {/* ── editor + verdict ── */}
      <section className="flex flex-col overflow-hidden bg-surface">
        <div className="flex h-11 flex-shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3">
          <div className="relative">
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="h-7 cursor-pointer rounded-md border border-border bg-bg pl-2.5 pr-7 text-[13px] font-medium outline-none"
            >
              {langs.map((l) => (
                <option key={l} value={l}>
                  {LANG_LABEL[l] ?? l}
                </option>
              ))}
            </select>
          </div>
          <span className="font-mono text-[12px] text-muted">
            {LANG_FILE[language] ?? "solution.txt"}
          </span>
          <button
            onClick={resetToStarter}
            className="h-7 rounded-md border border-border bg-bg px-2.5 text-[12px] font-medium text-muted hover:text-ink"
            title="Restore the starter template for this language"
          >
            Reset
          </button>
          <button
            onClick={() => setShowCustom((v) => !v)}
            aria-pressed={showCustom}
            className={`h-7 rounded-md border px-2.5 text-[12px] font-medium ${
              showCustom || customInput.trim()
                ? "border-blue bg-blue-tint text-blue-strong"
                : "border-border bg-bg text-muted hover:text-ink"
            }`}
          >
            Custom input
          </button>
          <div className="ml-auto flex items-center gap-2.5">
            {!eventOpen ? (
              <span className="text-[12px] font-medium text-failed">Event closed</span>
            ) : atLimit ? (
              <span className="text-[12px] font-medium text-failed">
                Attempt limit reached
              </span>
            ) : (
              attemptLimit > 0 && (
                <span className="font-mono text-[12px] text-muted">
                  {attemptLimit - attempts} / {attemptLimit} left
                </span>
              )
            )}
            <button
              onClick={run}
              disabled={!canRun}
              title="Run against the sample tests (⌘/Ctrl+Enter) — free, no attempt used"
              className="flex h-[30px] min-w-[74px] items-center justify-center gap-1.5 rounded-md border border-blue bg-bg px-3.5 text-[13px] font-semibold text-blue-strong hover:bg-blue-tint disabled:opacity-50"
            >
              {running ? (
                <>
                  <span className="h-[13px] w-[13px] animate-spin rounded-full border-2 border-blue-tint border-t-blue-strong" />
                  Running…
                </>
              ) : (
                <>
                  <PlayIcon />
                  Run
                </>
              )}
            </button>
            <button
              onClick={submit}
              disabled={!canSubmit}
              className="flex h-[30px] min-w-[84px] items-center justify-center gap-1.5 rounded-md bg-orange px-4 text-[13px] font-semibold text-white hover:bg-orange-strong disabled:opacity-60"
              style={{ boxShadow: "0 1px 2px rgba(232,93,16,.4)" }}
            >
              {submitting ? "Grading…" : cooldown > 0 ? `Wait ${cooldown}s` : "Submit"}
            </button>
          </div>
        </div>

        <div className="h-[44%] flex-shrink-0 bg-bg">
          <CodeEditor
            value={code}
            language={language}
            onChange={(v) => setCode(v)}
            onRun={run}
          />
        </div>

        {showCustom && (
          <div className="flex-shrink-0 border-t border-border bg-surface px-4 py-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Custom input
              </span>
              <span className="text-[11px] text-muted">
                {customInput.trim()
                  ? "Run uses this as stdin"
                  : "empty → Run uses sample tests"}
              </span>
            </div>
            <textarea
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              spellCheck={false}
              rows={3}
              placeholder="Type stdin here…"
              className="w-full resize-y rounded-md border border-border bg-bg px-3 py-2 font-mono text-[12px] leading-[1.6] outline-none focus:border-blue"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto border-t border-border bg-surface px-4 pb-6 pt-3.5">
          {(() => {
            const showRun = running || runResult !== null || runErr !== null;
            return (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                    {showRun ? "Run output" : "Verdict"}
                  </span>
                  {!showRun && submission && (
                    <span className="font-mono text-[11px] text-muted">
                      submission #{submission.id.slice(0, 8)}
                    </span>
                  )}
                </div>

                {showRun ? (
                  <RunOutput running={running} error={runErr} result={runResult} />
                ) : (
                  <>
                    {submitErr && (
                      <div className="mb-3 rounded-md border border-[#FBD5D2] bg-failed-tint px-3 py-2 text-[13px] text-failed">
                        {submitErr}
                      </div>
                    )}

                    {!submission && !submitErr && (
                      <div className="rounded-lg border border-dashed border-border bg-bg px-4 py-8 text-center text-[13px] text-muted">
                        <span className="font-semibold text-blue-strong">Run</span>{" "}
                        against the samples (free), or hit{" "}
                        <span className="font-semibold text-orange-strong">
                          Submit
                        </span>{" "}
                        to grade — the verdict streams in here.
                      </div>
                    )}

                    {submission && (
                      <Verdict
                        submission={submission}
                        results={results}
                        sampleIds={sampleIds}
                        samples={samples}
                        problem={problem}
                        complexityPending={complexityPending(
                          submission,
                          problem,
                          language
                        )}
                      />
                    )}
                  </>
                )}
              </>
            );
          })()}
        </div>
      </section>
    </div>
  );
}

// True while a fully-correct submission in a measurable language is DONE but its
// complexity bonus (a separate, slower job) hasn't landed yet.
function complexityPending(
  sub: Submission,
  prob: Problem,
  lang: string
): boolean {
  return (
    sub.status === "DONE" &&
    prob.complexity_points > 0 &&
    ["python", "c", "cpp"].includes(lang) &&
    sub.correctness_score >= prob.correctness_points &&
    sub.inferred_time_complexity === ""
  );
}

function PointPill({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-[7px] text-[13px]">
      <span className="h-[7px] w-[7px] rounded-full" style={{ background: color }} />
      <span className="text-muted">{label}</span>
      <span className="font-mono font-semibold">{value}</span>
    </div>
  );
}
