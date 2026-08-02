"use client";

import { useEffect, useState } from "react";
import { api, AdminSubmission, QueueStat } from "@/lib/api";
import { LiveDot, relativeTime, Spinner, StatusBadge } from "@/components/ui";

export default function AdminSubmissionsPage() {
  const [rows, setRows] = useState<AdminSubmission[] | null>(null);
  const [queues, setQueues] = useState<QueueStat[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      api
        .adminSubmissions()
        .then((r) => alive && setRows(r))
        .catch((e) => alive && setError(e.message));
      api.adminQueues().then((q) => alive && setQueues(q)).catch(() => {});
    };
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div className="h-full overflow-y-auto bg-surface px-8 py-7">
      <div className="mx-auto max-w-[1040px]">
        <div className="mb-1.5 flex items-center gap-2.5">
          <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">
            Submissions
          </h1>
          <LiveDot />
        </div>
        <p className="mb-4 text-[14px] text-muted">
          {rows ? `${rows.length} most recent · ` : ""}updates as grading finishes.
        </p>

        {queues.length > 0 && (
          <div className="mb-5 grid grid-cols-2 gap-3">
            {queues.map((q) => (
              <div
                key={q.queue}
                className="rounded-lg border border-border bg-bg px-4 py-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[13px] font-semibold capitalize">
                    {q.queue} queue
                  </span>
                  {q.active > 0 && (
                    <span className="font-mono text-[11px] font-medium text-blue-strong">
                      {q.active} running
                    </span>
                  )}
                </div>
                <div className="flex gap-5 font-mono text-[13px]">
                  <Stat label="queued" value={q.pending} accent={q.pending > 0} />
                  <Stat label="done" value={q.processed} />
                  <Stat label="failed" value={q.failed} danger={q.failed > 0} />
                </div>
              </div>
            ))}
          </div>
        )}

        {error && <p className="text-failed">{error}</p>}
        {!rows && !error && <Spinner />}

        {rows && (
          <div className="overflow-hidden rounded-lg border border-border bg-bg">
            <div className="grid grid-cols-[1fr_1fr_110px_100px_90px_120px] border-b border-border bg-surface-2 px-[18px] py-[11px] text-[12px] font-semibold uppercase tracking-[0.04em] text-muted">
              <span>Participant</span>
              <span>Problem</span>
              <span>Language</span>
              <span className="text-right">Score</span>
              <span className="text-center">Status</span>
              <span className="text-right">When</span>
            </div>

            {rows.length === 0 ? (
              <div className="px-[18px] py-16 text-center text-[14px] text-muted">
                No submissions yet.
              </div>
            ) : (
              rows.map((s) => (
                <div
                  key={s.id}
                  className="grid grid-cols-[1fr_1fr_110px_100px_90px_120px] items-center border-b border-border px-[18px] py-[13px] text-[14px] last:border-b-0"
                >
                  <span className="font-semibold">{s.user_name}</span>
                  <span className="truncate pr-2">{s.problem_title}</span>
                  <span className="font-mono text-[13px] text-muted">{s.language}</span>
                  <span className="text-right font-mono">
                    {s.status === "DONE" ? Math.round(s.total_score) : "—"}
                  </span>
                  <span className="flex justify-center">
                    <StatusBadge status={s.status} />
                  </span>
                  <span className="text-right font-mono text-[13px] text-muted">
                    {relativeTime(s.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
  danger,
}: {
  label: string;
  value: number;
  accent?: boolean;
  danger?: boolean;
}) {
  return (
    <div>
      <span
        className={`text-[16px] font-semibold ${
          danger ? "text-failed" : accent ? "text-orange-strong" : "text-ink"
        }`}
      >
        {value}
      </span>
      <span className="ml-1.5 text-[11px] text-muted">{label}</span>
    </div>
  );
}
