"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { PlusIcon, TrashIcon } from "@/components/icons";

const ALL_LANGS = [
  { id: "python", label: "Python" },
  { id: "javascript", label: "JavaScript" },
  { id: "typescript", label: "TypeScript" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
];

type TC = { stdin: string; expected: string; weight: number; hidden: boolean };
type SC = { n: string; stdin: string; expected: string };

// Accepts "1000", "1k", "10k", "100k", "1m".
function parseN(s: string): number {
  const t = s.trim().toLowerCase();
  const m = t.match(/^(\d+(?:\.\d+)?)\s*([km])?$/);
  if (!m) return parseInt(t, 10) || 0;
  let v = parseFloat(m[1]);
  if (m[2] === "k") v *= 1000;
  if (m[2] === "m") v *= 1_000_000;
  return Math.round(v);
}

export default function NewProblemPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [statement, setStatement] = useState("");
  const [constraints, setConstraints] = useState("");
  const [correctness, setCorrectness] = useState(100);
  const [complexity, setComplexity] = useState(40);
  const [langs, setLangs] = useState<Set<string>>(new Set(["python"]));
  const [testcases, setTestcases] = useState<TC[]>([
    { stdin: "", expected: "", weight: 1, hidden: false },
  ]);
  const [scaling, setScaling] = useState<SC[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleLang = (id: string) =>
    setLangs((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const setTC = (i: number, patch: Partial<TC>) =>
    setTestcases((t) => t.map((tc, k) => (k === i ? { ...tc, ...patch } : tc)));
  const setSC = (i: number, patch: Partial<SC>) =>
    setScaling((s) => s.map((sc, k) => (k === i ? { ...sc, ...patch } : sc)));

  async function save(publish: boolean) {
    setError(null);
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setBusy(true);
    try {
      const problem = await api.createProblem({
        title: title.trim(),
        statement,
        constraints,
        allowed_languages: [...langs],
        correctness_points: correctness,
        complexity_points: complexity,
        is_open: publish,
      });
      for (let i = 0; i < testcases.length; i++) {
        const tc = testcases[i];
        if (!tc.expected.trim() && !tc.stdin.trim()) continue;
        await api.addTestcase(problem.id, {
          stdin: tc.stdin,
          expected_stdout: tc.expected,
          weight: tc.weight,
          hidden: tc.hidden,
          ord: i,
        });
      }
      for (let i = 0; i < scaling.length; i++) {
        const sc = scaling[i];
        const n = parseN(sc.n);
        if (!n) continue;
        await api.addScalingCase(problem.id, {
          n,
          stdin: sc.stdin,
          expected_stdout: sc.expected,
          ord: i,
        });
      }
      router.push("/admin/problems");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save problem");
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-surface px-8 py-7">
      <div className="mx-auto max-w-[740px]">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">
              New problem
            </h1>
            <p className="m-0 mt-1 text-[14px] text-muted">
              Compose the statement, attach test cases, then publish to the event.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => save(false)}
              disabled={busy}
              className="flex h-[34px] items-center rounded-md border border-border bg-bg px-3.5 text-[13px] font-medium hover:bg-surface disabled:opacity-50"
            >
              Save draft
            </button>
            <button
              onClick={() => save(true)}
              disabled={busy}
              className="flex h-[34px] items-center rounded-md bg-orange px-4 text-[13px] font-semibold text-white hover:bg-orange-strong disabled:opacity-60"
            >
              {busy ? "Saving…" : "Publish"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-md border border-[#FBD5D2] bg-failed-tint px-3 py-2 text-[13px] text-failed">
            {error}
          </div>
        )}

        {/* Details */}
        <Card title="Details">
          <Label>Title</Label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Two Sum"
            className="mb-4 h-[38px] w-full rounded-[4px] border border-border bg-bg px-[11px] text-[14px] outline-none focus:border-blue"
          />
          <Label>
            Statement <span className="font-normal text-muted">· markdown</span>
          </Label>
          <textarea
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            rows={4}
            placeholder="Given an array of integers…"
            className="mb-4 w-full resize-y rounded-[4px] border border-border bg-surface p-[11px] font-mono text-[13px] leading-[1.6] outline-none focus:border-blue"
          />
          <Label>
            Constraints <span className="font-normal text-muted">· optional</span>
          </Label>
          <textarea
            value={constraints}
            onChange={(e) => setConstraints(e.target.value)}
            rows={2}
            placeholder="2 ≤ n ≤ 10^5"
            className="mb-4 w-full resize-y rounded-[4px] border border-border bg-surface p-[11px] font-mono text-[13px] leading-[1.6] outline-none focus:border-blue"
          />

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Correctness pool</Label>
              <input
                type="number"
                value={correctness}
                onChange={(e) => setCorrectness(+e.target.value)}
                className="h-[38px] w-full rounded-[4px] border border-border bg-bg px-[11px] font-mono text-[14px] outline-none focus:border-blue"
              />
            </div>
            <div>
              <Label>
                Complexity pool{" "}
                <span className="font-normal text-muted">
                  · bonus, capped at {Math.floor(correctness / 4)} (25% of correctness)
                </span>
              </Label>
              <input
                type="number"
                value={complexity}
                onChange={(e) => setComplexity(+e.target.value)}
                className="h-[38px] w-full rounded-[4px] border border-border bg-bg px-[11px] font-mono text-[14px] text-orange-strong outline-none focus:border-blue"
              />
            </div>
          </div>

          <Label className="mt-4">Allowed languages</Label>
          <div className="flex flex-wrap gap-2">
            {ALL_LANGS.map((l) => {
              const on = langs.has(l.id);
              return (
                <button
                  key={l.id}
                  onClick={() => toggleLang(l.id)}
                  className={`rounded-md border px-[11px] py-[5px] text-[13px] font-medium ${
                    on
                      ? "border-[#cfe0ff] bg-blue-tint text-blue-strong"
                      : "border-dashed border-border text-muted hover:bg-surface"
                  }`}
                >
                  {l.label}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Test cases */}
        <Card
          title="Test cases"
          aside={`${testcases.length} case${testcases.length === 1 ? "" : "s"} · ${
            testcases.filter((t) => !t.hidden).length
          } visible`}
        >
          <div className="grid grid-cols-[1fr_1fr_64px_64px_28px] gap-2.5 px-0.5 pb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
            <span>stdin</span>
            <span>expected_stdout</span>
            <span className="text-center">weight</span>
            <span className="text-center">hidden</span>
            <span />
          </div>
          {testcases.map((tc, i) => (
            <div
              key={i}
              className="mb-2 grid grid-cols-[1fr_1fr_64px_64px_28px] items-center gap-2.5"
            >
              <input
                value={tc.stdin}
                onChange={(e) => setTC(i, { stdin: e.target.value })}
                placeholder="3"
                className="h-[34px] rounded-[4px] border border-border bg-surface px-[9px] font-mono text-[12px] outline-none focus:border-blue"
              />
              <input
                value={tc.expected}
                onChange={(e) => setTC(i, { expected: e.target.value })}
                placeholder="6"
                className="h-[34px] rounded-[4px] border border-border bg-surface px-[9px] font-mono text-[12px] outline-none focus:border-blue"
              />
              <input
                type="number"
                value={tc.weight}
                onChange={(e) => setTC(i, { weight: +e.target.value })}
                className="h-[34px] rounded-[4px] border border-border text-center font-mono text-[13px] outline-none focus:border-blue"
              />
              <div className="flex h-[34px] items-center justify-center">
                <Toggle on={tc.hidden} onClick={() => setTC(i, { hidden: !tc.hidden })} />
              </div>
              <button
                onClick={() =>
                  setTestcases((t) => t.filter((_, k) => k !== i))
                }
                className="flex h-[34px] items-center justify-center text-muted hover:text-failed"
              >
                <TrashIcon />
              </button>
            </div>
          ))}
          <DashedAdd
            label="Add test case"
            onClick={() =>
              setTestcases((t) => [
                ...t,
                { stdin: "", expected: "", weight: 1, hidden: true },
              ])
            }
          />
        </Card>

        {/* Scaling cases */}
        <div className="mb-[18px] rounded-lg border border-border bg-bg p-5 [border-top:3px_solid_var(--orange)]">
          <div className="mb-1.5">
            <h2 className="m-0 flex items-center gap-2 text-[15px] font-semibold">
              Scaling cases
              <span className="rounded-[4px] bg-orange-tint px-[7px] py-0.5 font-mono text-[11px] font-semibold text-orange-strong">
                measures complexity
              </span>
            </h2>
            <p className="m-0 mt-1 max-w-[540px] text-[13px] text-muted">
              The same logical test at increasing input sizes. The grader runs each
              n and fits the instruction-count growth to infer Big-O — these don’t
              affect correctness, only the bonus pool.
            </p>
          </div>

          <div className="grid grid-cols-[64px_1fr_1fr_28px] gap-2.5 px-0.5 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
            <span>n</span>
            <span>stdin</span>
            <span>expected_stdout</span>
            <span />
          </div>
          {scaling.map((sc, i) => (
            <div
              key={i}
              className="mb-2 grid grid-cols-[64px_1fr_1fr_28px] items-center gap-2.5"
            >
              <input
                value={sc.n}
                onChange={(e) => setSC(i, { n: e.target.value })}
                placeholder="1000"
                className="h-[34px] rounded-[4px] border border-border text-center font-mono text-[13px] outline-none focus:border-blue"
              />
              <input
                value={sc.stdin}
                onChange={(e) => setSC(i, { stdin: e.target.value })}
                placeholder="stdin at this n"
                className="h-[34px] rounded-[4px] border border-border bg-surface px-[9px] font-mono text-[12px] outline-none focus:border-blue"
              />
              <input
                value={sc.expected}
                onChange={(e) => setSC(i, { expected: e.target.value })}
                placeholder="expected output"
                className="h-[34px] rounded-[4px] border border-border bg-surface px-[9px] font-mono text-[12px] outline-none focus:border-blue"
              />
              <button
                onClick={() => setScaling((s) => s.filter((_, k) => k !== i))}
                className="flex h-[34px] items-center justify-center text-muted hover:text-failed"
              >
                <TrashIcon />
              </button>
            </div>
          ))}
          <DashedAdd
            label="Add scaling case"
            onClick={() =>
              setScaling((s) => [...s, { n: "", stdin: "", expected: "" }])
            }
          />
          <p className="mt-3 font-mono text-[11px] text-muted">
            measured deterministically (callgrind) for Python / C / C++ · 4+ cases needed
          </p>
        </div>
      </div>
    </div>
  );
}

function Card({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-[18px] rounded-lg border border-border bg-bg p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="m-0 text-[15px] font-semibold">{title}</h2>
        {aside && <span className="text-[12px] text-muted">{aside}</span>}
      </div>
      {children}
    </div>
  );
}

function Label({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`mb-1.5 block text-[13px] font-medium ${className}`}>
      {children}
    </label>
  );
}

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`relative h-[18px] w-8 rounded-full transition-colors ${
        on ? "bg-blue" : "bg-surface-2"
      }`}
    >
      <span
        className="absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all"
        style={{ left: on ? "14px" : "2px", boxShadow: "0 1px 2px rgba(0,0,0,.2)" }}
      />
    </button>
  );
}

function DashedAdd({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="mt-1 inline-flex h-[34px] items-center gap-1.5 rounded-md border border-dashed border-border px-3 text-[13px] font-medium text-muted hover:bg-surface"
    >
      <PlusIcon />
      {label}
    </button>
  );
}
