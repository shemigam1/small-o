"use client";

import { Problem, Submission, TestResult, Testcase } from "@/lib/api";
import { CheckIcon } from "./icons";
import { TestDiff } from "./run-output";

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

export function Verdict({
  submission,
  results,
  sampleIds,
  samples,
  problem,
  complexityPending = false,
}: {
  submission: Submission;
  results: TestResult[];
  sampleIds: Set<string>;
  samples: Testcase[];
  problem: Problem;
  complexityPending?: boolean;
}) {
  const sampleById = new Map(samples.map((s) => [s.id, s]));
  const grading =
    submission.status === "PENDING" || submission.status === "RUNNING";

  if (grading) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-border bg-bg px-4 py-3.5">
        <span className="h-[18px] w-[18px] flex-shrink-0 animate-spin rounded-full border-2 border-border border-t-blue" />
        <div className="text-[14px]">
          <span className="font-semibold">Grading…</span>{" "}
          <span className="text-muted">
            running your code against every test case in the sandbox.
          </span>
        </div>
      </div>
    );
  }

  if (submission.status === "ERROR") {
    return (
      <div className="rounded-lg border border-[#FBD5D2] bg-failed-tint px-4 py-3.5">
        <div className="text-[15px] font-semibold text-failed">Grading error</div>
        <div className="mt-0.5 font-mono text-[12px] text-failed/80">
          {submission.error_message || "the grader could not finish this submission"}
        </div>
      </div>
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  // Compile/runtime errors land in stderr — surface it so "Wrong answer" isn't a
  // dead end. The same compile error repeats across tests, so the first is enough.
  const errorOutput = results.find((r) => !r.passed && r.stderr.trim())?.stderr;
  const total = results.length;
  const accepted = total > 0 && passedCount === total;
  const gained = submission.total_score;

  return (
    <div>
      {/* banner */}
      {accepted ? (
        <div className="animate-vin mb-3.5 flex items-center gap-3 rounded-lg border border-[#FFD9C2] bg-orange-tint px-[15px] py-[13px]">
          <div className="flex h-[30px] w-[30px] flex-shrink-0 items-center justify-center rounded-[7px] bg-orange">
            <CheckIcon size={17} className="text-white" />
          </div>
          <div className="flex-1">
            <div className="text-[16px] font-semibold tracking-[-0.01em] text-orange-strong">
              Accepted
            </div>
            <div className="text-[13px] text-[#9a5a2e]">
              All {total} test case{total === 1 ? "" : "s"} passed
            </div>
          </div>
          <div className="font-mono text-[13px] font-semibold text-orange-strong">
            +{Math.round(gained)} pts
          </div>
        </div>
      ) : (
        <div className="animate-vin mb-3.5 flex items-center gap-3 rounded-lg border border-[#FBD5D2] bg-failed-tint px-[15px] py-[13px]">
          <div className="flex h-[30px] w-[30px] flex-shrink-0 items-center justify-center rounded-[7px] bg-failed">
            <XIcon size={17} />
          </div>
          <div className="flex-1">
            <div className="text-[16px] font-semibold tracking-[-0.01em] text-failed">
              {passedCount === 0 ? "Wrong answer" : "Partially correct"}
            </div>
            <div className="text-[13px] text-failed/80">
              {passedCount} of {total} test cases passed
            </div>
          </div>
          <div className="font-mono text-[13px] font-semibold text-failed">
            +{Math.round(gained)} pts
          </div>
        </div>
      )}

      {/* compile / runtime error output */}
      {!accepted && errorOutput && (
        <div className="animate-vin mb-3.5 overflow-hidden rounded-lg border border-border bg-ink">
          <div className="border-b border-white/10 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-white/50">
            Error output
          </div>
          <pre className="max-h-[180px] overflow-auto whitespace-pre-wrap px-3.5 py-3 font-mono text-[12px] leading-[1.6] text-[#ff9d8a]">
            {errorOutput.trim()}
          </pre>
        </div>
      )}

      {/* per-test rows */}
      <div className="mb-[18px] flex flex-col gap-1.5">
        {results.map((r, i) => {
          const isSample = sampleIds.has(r.testcase_id);
          const sample = sampleById.get(r.testcase_id);
          // Only sample (non-hidden) tests carry expected output we're allowed
          // to reveal; hidden results come back with empty stdout by design.
          const showDiff = !r.passed && isSample && sample;
          return (
            <div
              key={r.id}
              className="animate-vin rounded-md border border-border bg-bg px-3 py-[9px] text-[13px]"
              style={{ animationDelay: `${0.04 + i * 0.05}s` }}
            >
              <div className="grid grid-cols-[20px_1fr_auto_auto] items-center gap-3">
                {r.passed ? <CheckIcon className="text-accepted" /> : <XIcon />}
                <span>
                  Test {i + 1}{" "}
                  <span className="text-[12px] text-muted">
                    · {isSample ? "sample" : "hidden"}
                  </span>
                </span>
                <span className="font-mono text-muted">{r.cpu_time_ms} ms</span>
                <span className="min-w-[62px] text-right font-mono text-muted">
                  {r.memory_kb ? `${(r.memory_kb / 1024).toFixed(1)} MB` : "—"}
                </span>
              </div>
              {showDiff && (
                <TestDiff
                  stdin={sample.stdin}
                  stdout={r.stdout}
                  expected={sample.expected_stdout}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* measured complexity */}
      <ComplexityCard
        submission={submission}
        problem={problem}
        pending={complexityPending}
      />
    </div>
  );
}

function ComplexityCard({
  submission,
  problem,
  pending,
}: {
  submission: Submission;
  problem: Problem;
  pending: boolean;
}) {
  const hasComplexity = submission.inferred_time_complexity !== "";

  if (pending && !hasComplexity) {
    return (
      <div className="animate-vin flex items-center gap-3 rounded-lg border border-border bg-bg p-4">
        <span className="h-[16px] w-[16px] flex-shrink-0 animate-spin rounded-full border-2 border-border border-t-orange" />
        <div className="text-[13px]">
          <span className="font-semibold">Measuring complexity…</span>{" "}
          <span className="text-muted">
            running your solution across scaling inputs (up to{" "}
            {problem.complexity_points} bonus pts).
          </span>
        </div>
      </div>
    );
  }

  if (!hasComplexity) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-bg p-4">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold">Measured complexity</span>
          <span className="font-mono text-[11px] text-muted">no bonus</span>
        </div>
        <p className="mt-1.5 text-[13px] text-muted">
          Not measured — complexity scoring covers Python, C, and C++ on problems
          with scaling cases defined.
        </p>
      </div>
    );
  }

  return (
    <div className="animate-vin rounded-lg border border-border bg-bg p-4">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[13px] font-semibold">Measured complexity</span>
        <span className="font-mono text-[11px] text-muted">
          deterministic · callgrind / massif
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3.5">
        <ComplexityTile
          label="Time"
          value={submission.inferred_time_complexity}
          pts={submission.time_points}
          accent="var(--blue)"
        />
        <ComplexityTile
          label="Space"
          value={submission.inferred_space_complexity}
          pts={submission.space_points}
          accent="var(--orange)"
        />
      </div>
    </div>
  );
}

function ComplexityTile({
  label,
  value,
  pts,
  accent,
}: {
  label: string;
  value: string;
  pts: number;
  accent: string;
}) {
  return (
    <div
      className="rounded-md border border-border px-3 py-2.5"
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <div className="mb-1 text-[11px] uppercase tracking-[0.04em] text-muted">
        {label}
      </div>
      <div className="font-mono text-[18px] font-semibold">{value || "—"}</div>
      <div className="mt-0.5 text-[12px] font-medium text-accepted">
        +{Math.round(pts)} pts
      </div>
    </div>
  );
}
