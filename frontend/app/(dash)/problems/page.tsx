"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, MyProblem } from "@/lib/api";
import {
  ClosedBanner,
  difficultyFor,
  DifficultyBadge,
  Spinner,
} from "@/components/ui";
import { CheckIcon, SearchIcon } from "@/components/icons";

export default function ProblemsPage() {
  const router = useRouter();
  const [problems, setProblems] = useState<MyProblem[] | null>(null);
  const [eventOpen, setEventOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api.myProblems().then(setProblems).catch((e) => setError(e.message));
    api.getEvent().then((e) => setEventOpen(e.is_open)).catch(() => {});
  }, []);

  if (error) return <Shell><p className="text-failed">{error}</p></Shell>;
  if (!problems) return <Shell><Spinner /></Shell>;

  const filtered = problems.filter((p) =>
    p.problem.title.toLowerCase().includes(query.toLowerCase())
  );
  const solvedCount = problems.filter(
    (p) => p.your_correctness >= p.problem.correctness_points && p.attempts > 0
  ).length;

  return (
    <Shell>
      {!eventOpen && <ClosedBanner />}
      <div className="mb-1.5 flex items-end justify-between">
        <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">Problems</h1>
        <div className="flex h-[34px] w-[240px] items-center gap-2 rounded-md border border-border bg-bg px-[11px] text-[13px] text-muted">
          <SearchIcon />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search problems"
            className="w-full bg-transparent text-ink outline-none placeholder:text-muted"
          />
        </div>
      </div>
      <p className="mb-[22px] text-[14px] text-muted">
        {problems.length} problem{problems.length === 1 ? "" : "s"} open · you’ve
        solved <span className="font-mono font-semibold text-ink">{solvedCount}</span>.
      </p>

      <div className="overflow-hidden rounded-lg border border-border bg-bg">
        <div className="grid grid-cols-[1fr_120px_110px_120px_140px] border-b border-border bg-surface-2 px-[18px] py-[11px] text-[12px] font-semibold uppercase tracking-[0.04em] text-muted">
          <span>Problem</span>
          <span>Difficulty</span>
          <span className="text-right">Points</span>
          <span className="text-right">Your best</span>
          <span className="text-right">Status</span>
        </div>

        {filtered.length === 0 && (
          <div className="px-[18px] py-10 text-center text-[14px] text-muted">
            No problems match “{query}”.
          </div>
        )}

        {filtered.map((mp) => {
          const p = mp.problem;
          const total = p.correctness_points + p.complexity_points;
          const solved =
            mp.attempts > 0 && mp.your_correctness >= p.correctness_points;
          const attempted = mp.attempts > 0;
          return (
            <button
              key={p.id}
              onClick={() => router.push(`/problems/${p.id}`)}
              className="grid w-full grid-cols-[1fr_120px_110px_120px_140px] items-center border-b border-border px-[18px] py-[14px] text-left text-[14px] last:border-b-0 hover:bg-surface"
            >
              <span className="font-semibold">{p.title}</span>
              <span>
                <DifficultyBadge d={difficultyFor(total)} />
              </span>
              <span className="text-right font-mono">{total}</span>
              <span
                className={`text-right font-mono ${
                  attempted ? "font-semibold" : "text-muted"
                } ${solved ? "text-accepted" : attempted ? "text-orange-strong" : ""}`}
              >
                {attempted ? Math.round(mp.your_best) : "—"}
              </span>
              <span className="flex items-center justify-end gap-1.5 text-right text-[13px] font-medium">
                {solved ? (
                  <span className="flex items-center gap-1.5 text-accepted">
                    <CheckIcon size={15} /> Solved
                  </span>
                ) : attempted ? (
                  <span className="text-muted">Attempted</span>
                ) : (
                  <span className="text-muted">Unattempted</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-full overflow-y-auto bg-surface px-8 py-7">
      <div className="mx-auto max-w-[980px]">{children}</div>
    </div>
  );
}
