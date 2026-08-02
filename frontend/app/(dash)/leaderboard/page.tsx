"use client";

import { useEffect, useState } from "react";
import { api, LeaderboardEntry } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LiveDot, Spinner } from "@/components/ui";
import { StarIcon } from "@/components/icons";

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [totalProblems, setTotalProblems] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Poll so the board updates as submissions finish grading (event scale).
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .leaderboard()
        .then((r) => {
          if (!alive) return;
          setEntries(r.entries);
          setTotalProblems(r.total_problems);
        })
        .catch((e) => alive && setError(e.message));
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div className="h-full overflow-y-auto bg-surface px-8 py-7">
      <div className="mx-auto max-w-[980px]">
        <div className="mb-1.5 flex items-center gap-2.5">
          <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">
            Leaderboard
          </h1>
          <LiveDot />
        </div>
        <p className="mb-[22px] text-[14px] text-muted">
          {entries ? `${entries.length} ranked · ` : ""}updates as submissions finish
          grading.
        </p>

        {error && <p className="text-failed">{error}</p>}
        {!entries && !error && <Spinner />}

        {entries && (
          <div className="overflow-hidden rounded-lg border border-border bg-bg">
            <div className="grid grid-cols-[64px_1fr_130px_130px_150px] border-b border-border bg-surface-2 px-[18px] py-[11px] text-[12px] font-semibold uppercase tracking-[0.04em] text-muted">
              <span>Rank</span>
              <span>Participant</span>
              <span className="text-right">Score</span>
              <span className="text-right">Solved</span>
              <span className="text-right">Last solve</span>
            </div>

            {entries.length === 0 ? (
              <div className="px-[18px] py-16 text-center">
                <p className="m-0 text-[15px] font-medium">No rankings yet</p>
                <p className="mx-auto mt-1.5 max-w-[420px] text-[13px] text-muted">
                  Scores appear here as participants submit and grading completes.
                </p>
              </div>
            ) : (
              entries.map((e) => (
                <Row
                  key={e.user_id}
                  e={e}
                  totalProblems={totalProblems}
                  you={e.user_id === user?.id}
                />
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({
  e,
  totalProblems,
  you,
}: {
  e: LeaderboardEntry;
  totalProblems: number;
  you: boolean;
}) {
  const first = e.rank === 1;
  const initials = e.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const rowBg = first ? "bg-orange-tint" : you ? "bg-blue-tint" : "";
  const avatarBg = first
    ? "bg-orange"
    : you
      ? "bg-blue"
      : "bg-[#64748B]";

  return (
    <div
      className={`grid grid-cols-[64px_1fr_130px_130px_150px] items-center border-b border-border px-[18px] py-[14px] last:border-b-0 ${rowBg}`}
    >
      <span
        className={`font-mono ${first ? "font-bold" : "font-semibold"} ${
          first
            ? "text-[20px] text-orange-strong"
            : you
              ? "text-[15px] text-blue-strong"
              : "text-[15px] text-muted"
        }`}
      >
        {e.rank}
      </span>
      <span className="flex items-center gap-2.5">
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold text-white ${avatarBg}`}
        >
          {initials}
        </span>
        <span className="font-semibold">{e.name}</span>
        {you && (
          <span className="text-[12px] font-medium text-blue-strong">· you</span>
        )}
        {first && <StarIcon className="text-orange-strong" />}
      </span>
      <span
        className={`text-right font-mono ${first ? "font-bold" : "font-semibold"} ${
          first ? "text-[15px] text-orange-strong" : ""
        }`}
      >
        {e.score.toLocaleString()}
      </span>
      <span className="text-right font-mono">
        {e.solved} / {totalProblems}
      </span>
      <span className="text-right font-mono text-[13px] text-muted">
        {relativeTime(e.last_solve_at)}
      </span>
    </div>
  );
}

function relativeTime(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 45) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
