"use client";

import { RunResponse } from "@/lib/api";
import { CheckIcon } from "./icons";

function XIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--failed)"
      strokeWidth={2.6}
      strokeLinecap="round"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

// A single labelled monospace block (Input / Your output / Expected). Shared by
// the free-run panel and the graded verdict's per-sample diff.
export function IOBlock({
  label,
  value,
  tone = "plain",
}: {
  label: string;
  value: string;
  tone?: "plain" | "got" | "expected";
}) {
  const valueClass =
    tone === "expected"
      ? "text-accepted"
      : tone === "got"
      ? "text-failed"
      : "text-ink";
  return (
    <div>
      <div className="mb-1 text-[11px] uppercase tracking-[0.04em] text-muted">
        {label}
      </div>
      <pre
        className={`max-h-[160px] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-bg px-3 py-2 font-mono text-[12px] leading-[1.6] ${valueClass}`}
      >
        {value === "" ? " " : value}
      </pre>
    </div>
  );
}

// Expected-vs-got diff for a single test (input / your output / expected).
export function TestDiff({
  stdin,
  stdout,
  expected,
}: {
  stdin: string;
  stdout: string;
  expected: string;
}) {
  return (
    <div className="mt-2 flex flex-col gap-2.5">
      <IOBlock label="Input" value={stdin.trim()} />
      <div className="grid grid-cols-2 gap-2.5">
        <IOBlock label="Your output" value={stdout.trim()} tone="got" />
        <IOBlock label="Expected" value={expected.trim()} tone="expected" />
      </div>
    </div>
  );
}

// The free "Sample run" panel — visually distinct from a graded verdict so a
// free run is never mistaken for a scored submission.
export function RunOutput({
  running,
  error,
  result,
}: {
  running: boolean;
  error: string | null;
  result: RunResponse | null;
}) {
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-tint px-[9px] py-[3px] text-[12px] font-semibold text-blue-strong">
          Sample run
        </span>
        <span className="text-[12px] text-muted">
          free — no attempt used, not scored
        </span>
      </div>

      {running && (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-bg px-4 py-3.5">
          <span className="h-[18px] w-[18px] flex-shrink-0 animate-spin rounded-full border-2 border-border border-t-blue" />
          <div className="text-[14px]">
            <span className="font-semibold">Running…</span>{" "}
            <span className="text-muted">executing your code in the sandbox.</span>
          </div>
        </div>
      )}

      {!running && error && (
        <div className="rounded-md border border-[#FBD5D2] bg-failed-tint px-3 py-2 text-[13px] text-failed">
          {error}
        </div>
      )}

      {!running && !error && result && !result.custom && (
        <div className="flex flex-col gap-2">
          {result.results.map((r) => (
            <div
              key={r.ord}
              className="animate-vin rounded-lg border border-border bg-surface p-3.5"
            >
              <div className="flex items-center gap-2.5">
                {r.passed ? <CheckIcon className="text-accepted" /> : <XIcon />}
                <span className="text-[13px] font-semibold">
                  Sample {r.ord + 1}
                </span>
                <span
                  className={`text-[12px] font-medium ${
                    r.passed ? "text-accepted" : "text-failed"
                  }`}
                >
                  {r.timed_out ? "Timed out" : r.passed ? "Passed" : "Failed"}
                </span>
                <span className="ml-auto font-mono text-[12px] text-muted">
                  {r.time_ms} ms
                </span>
              </div>
              {!r.passed && (
                <TestDiff stdin={r.stdin} stdout={r.stdout} expected={r.expected} />
              )}
              {!r.passed && r.stderr.trim() && (
                <div className="mt-2">
                  <IOBlock label="Stderr" value={r.stderr.trim()} tone="got" />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!running && !error && result && result.custom && (
        <div className="animate-vin rounded-lg border border-border bg-surface p-3.5">
          <div className="mb-2 flex items-center gap-2.5">
            <span className="text-[13px] font-semibold">Custom input</span>
            {result.result.timed_out && (
              <span className="text-[12px] font-medium text-failed">
                Timed out
              </span>
            )}
            <span className="ml-auto font-mono text-[12px] text-muted">
              {result.result.time_ms} ms
            </span>
          </div>
          <div className="flex flex-col gap-2.5">
            <IOBlock label="Output" value={result.result.stdout.trimEnd()} />
            {result.result.stderr.trim() && (
              <IOBlock label="Stderr" value={result.result.stderr.trim()} tone="got" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
