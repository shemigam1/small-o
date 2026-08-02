"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, Problem } from "@/lib/api";
import { difficultyFor, DifficultyBadge, Spinner } from "@/components/ui";
import { PlusIcon } from "@/components/icons";

export default function AdminProblemsPage() {
  const router = useRouter();
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listAllProblems().then(setProblems).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="h-full overflow-y-auto bg-surface px-8 py-7">
      <div className="mx-auto max-w-[980px]">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">
              Problems
            </h1>
            <p className="m-0 mt-1 text-[14px] text-muted">
              Author challenges, attach test cases, publish to the event.
            </p>
          </div>
          <Link
            href="/admin/problems/new"
            className="flex h-[34px] items-center gap-1.5 rounded-md bg-orange px-4 text-[13px] font-semibold text-white hover:bg-orange-strong"
          >
            <PlusIcon />
            New problem
          </Link>
        </div>

        {error && <p className="text-failed">{error}</p>}
        {!problems && !error && <Spinner />}

        {problems && problems.length === 0 && (
          <div className="rounded-lg border border-dashed border-border bg-bg px-4 py-16 text-center">
            <p className="m-0 text-[15px] font-medium">No problems yet</p>
            <p className="mt-1.5 text-[13px] text-muted">
              Create your first problem to open the event.
            </p>
          </div>
        )}

        {problems && problems.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-border bg-bg">
            <div className="grid grid-cols-[1fr_120px_110px_120px] border-b border-border bg-surface-2 px-[18px] py-[11px] text-[12px] font-semibold uppercase tracking-[0.04em] text-muted">
              <span>Problem</span>
              <span>Difficulty</span>
              <span className="text-right">Points</span>
              <span className="text-right">Status</span>
            </div>
            {problems.map((p) => (
              <button
                key={p.id}
                onClick={() => router.push(`/problems/${p.id}`)}
                className="grid w-full grid-cols-[1fr_120px_110px_120px] items-center border-b border-border px-[18px] py-[14px] text-left text-[14px] last:border-b-0 hover:bg-surface"
              >
                <span className="font-semibold">{p.title}</span>
                <span>
                  <DifficultyBadge
                    d={difficultyFor(p.correctness_points + p.complexity_points)}
                  />
                </span>
                <span className="text-right font-mono">
                  {p.correctness_points + p.complexity_points}
                </span>
                <span className="text-right text-[13px] font-medium">
                  {p.is_open ? (
                    <span className="text-accepted">Published</span>
                  ) : (
                    <span className="text-muted">Draft</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
