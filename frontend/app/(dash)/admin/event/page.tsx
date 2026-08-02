"use client";

import { useEffect, useState } from "react";
import { api, ApiError, EventState } from "@/lib/api";
import { Spinner, LiveDot } from "@/components/ui";

export default function AdminEventPage() {
  const [event, setEvent] = useState<EventState | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getEvent()
      .then((e) => {
        setEvent(e);
        setName(e.name);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function save(isOpen: boolean) {
    setBusy(true);
    setError(null);
    try {
      const e = await api.setEvent(name.trim() || "smallo Event", isOpen);
      setEvent(e);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not update event");
    } finally {
      setBusy(false);
    }
  }

  if (!event && !error) return <Spinner />;

  return (
    <div className="h-full overflow-y-auto bg-surface px-8 py-7">
      <div className="mx-auto max-w-[620px]">
        <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em]">Event</h1>
        <p className="mb-6 mt-1 text-[14px] text-muted">
          Open or close the event for all participants.
        </p>

        {error && (
          <div className="mb-4 rounded-md border border-[#FBD5D2] bg-failed-tint px-3 py-2 text-[13px] text-failed">
            {error}
          </div>
        )}

        {event && (
          <div className="rounded-lg border border-border bg-bg p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <div className="text-[13px] font-medium text-muted">Status</div>
                <div className="mt-1">
                  {event.is_open ? (
                    <LiveDot />
                  ) : (
                    <span className="rounded-full bg-surface-2 px-[9px] py-[3px] text-[12px] font-semibold text-muted">
                      Closed
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => save(!event.is_open)}
                disabled={busy}
                className={`h-[38px] rounded-md px-5 text-[13px] font-semibold text-white disabled:opacity-60 ${
                  event.is_open
                    ? "bg-failed hover:opacity-90"
                    : "bg-accepted hover:opacity-90"
                }`}
              >
                {event.is_open ? "Close event" : "Open event"}
              </button>
            </div>

            <label className="mb-1.5 block text-[13px] font-medium">Event name</label>
            <div className="flex gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-[38px] flex-1 rounded-[4px] border border-border bg-bg px-[11px] text-[14px] outline-none focus:border-blue"
              />
              <button
                onClick={() => save(event.is_open)}
                disabled={busy}
                className="h-[38px] rounded-md border border-border bg-bg px-4 text-[13px] font-medium hover:bg-surface disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
