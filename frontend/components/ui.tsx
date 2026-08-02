// Shared presentational bits.

export type Difficulty = "Easy" | "Medium" | "Hard";

// The backend has no explicit difficulty field; derive a label from the total
// point pool so the list reads like the design. (A real `difficulty` column is
// a cheap future backend addition.)
export function difficultyFor(totalPoints: number): Difficulty {
  if (totalPoints < 160) return "Easy";
  if (totalPoints < 260) return "Medium";
  return "Hard";
}

export function DifficultyBadge({ d }: { d: Difficulty }) {
  const styles: Record<Difficulty, string> = {
    Easy: "bg-blue-tint text-blue-strong",
    Medium: "bg-orange-tint text-orange-strong",
    Hard: "bg-[#FBE0D2] text-[#B23A0B]",
  };
  return (
    <span
      className={`inline-block rounded-full px-[9px] py-[3px] text-[12px] font-semibold ${styles[d]}`}
    >
      {d}
    </span>
  );
}

export function Spinner({ label = "loading…" }: { label?: string }) {
  return (
    <div className="flex h-full items-center justify-center py-20 text-muted">
      <span className="font-mono text-[13px]">{label}</span>
    </div>
  );
}

export function relativeTime(iso: string | null): string {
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

const STATUS_STYLE: Record<string, string> = {
  DONE: "bg-accepted-tint text-accepted",
  RUNNING: "bg-blue-tint text-blue-strong",
  PENDING: "bg-surface-2 text-muted",
  ERROR: "bg-failed-tint text-failed",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-[9px] py-[3px] text-[12px] font-semibold ${
        STATUS_STYLE[status] ?? "bg-surface-2 text-muted"
      }`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export function ClosedBanner() {
  return (
    <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-[#FBD5D2] bg-failed-tint px-4 py-3 text-[13px] text-failed">
      <span className="h-2 w-2 rounded-full bg-failed" />
      The event is closed — submissions are disabled.
    </div>
  );
}

export function LiveDot() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-accepted-tint px-[9px] py-[3px] text-[12px] font-semibold text-accepted">
      <span className="animate-pulse-dot h-[7px] w-[7px] rounded-full bg-accepted" />
      Live
    </span>
  );
}
