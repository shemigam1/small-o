"use client";

import { useEffect, useState } from "react";
import { api, Participant } from "@/lib/api";
import { Spinner } from "@/components/ui";

export default function AdminParticipantsPage() {
  const [rows, setRows] = useState<Participant[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.adminParticipants().then(setRows).catch((e) => setError(e.message));
  }, []);

  const participants = rows?.filter((r) => !r.is_admin) ?? [];

  return (
    <div className="h-full overflow-y-auto bg-surface px-8 py-7">
      <div className="mx-auto max-w-[980px]">
        <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">
          Participants
        </h1>
        <p className="mb-[22px] mt-1 text-[14px] text-muted">
          {rows ? `${participants.length} registered` : " "}
        </p>

        {error && <p className="text-failed">{error}</p>}
        {!rows && !error && <Spinner />}

        {rows && (
          <div className="overflow-hidden rounded-lg border border-border bg-bg">
            <div className="grid grid-cols-[1fr_1fr_100px_100px_120px] border-b border-border bg-surface-2 px-[18px] py-[11px] text-[12px] font-semibold uppercase tracking-[0.04em] text-muted">
              <span>Name</span>
              <span>Email</span>
              <span className="text-right">Solved</span>
              <span className="text-right">Score</span>
              <span className="text-right">Submissions</span>
            </div>

            {participants.length === 0 ? (
              <div className="px-[18px] py-16 text-center text-[14px] text-muted">
                No participants yet — share the URL to get people registering.
              </div>
            ) : (
              participants.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-[1fr_1fr_100px_100px_120px] items-center border-b border-border px-[18px] py-[13px] text-[14px] last:border-b-0"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#64748B] text-[11px] font-semibold text-white">
                      {p.name
                        .split(" ")
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </span>
                    <span className="font-semibold">{p.name}</span>
                  </span>
                  <span className="truncate pr-2 text-muted">{p.email}</span>
                  <span className="text-right font-mono">{p.solved}</span>
                  <span className="text-right font-mono font-semibold">
                    {Math.round(p.score)}
                  </span>
                  <span className="text-right font-mono text-muted">
                    {p.submission_count}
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
