"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import { formatAcademyDateTime } from "@/lib/academyTime";

type Summary = {
  active: boolean;
  rule: string;
  createdCount: number;
  nextStartAt: string | null;
  nextCreateAt: string | null;
  stoppedAt: string | null;
  lastError: string;
};

/** The "repeats" box an admin sees on an event that belongs to a recurring series. */
export function TournamentSeriesCard({ tournamentId, summary }: { tournamentId: string; summary: Summary }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function stop() {
    if (!window.confirm("Stop repeating this tournament? No more events will be created. Events already created stay.")) return;
    setBusy(true);
    setError("");
    const response = await fetch(`/api/tournaments/${tournamentId}/series`, { method: "POST" });
    setBusy(false);
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      setError(payload?.error || "Could not stop the series.");
      return;
    }
    router.refresh();
  }

  const at = (value: string) => `${formatAcademyDateTime(value)} IST`;
  return (
    <div className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Repeat size={15} aria-hidden /> Repeating tournament
          </h2>
          <p className="mt-1 text-sm text-slate-600">{summary.rule}</p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.active && summary.nextStartAt && summary.nextCreateAt
              ? `Next event: ${at(summary.nextStartAt)}. It is created automatically on ${at(summary.nextCreateAt)}, 3 days before.`
              : summary.stoppedAt
                ? `Stopped on ${at(summary.stoppedAt)}. ${summary.createdCount} event(s) were scheduled.`
                : `Finished: all ${summary.createdCount} event(s) are scheduled.`}
          </p>
          {summary.lastError ? <p className="mt-1 text-xs text-red-600">Last attempt failed: {summary.lastError}</p> : null}
          {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
        </div>
        {summary.active ? (
          <button type="button" onClick={stop} disabled={busy} className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-700 disabled:opacity-60">
            {busy ? "Stopping…" : "Stop repeating"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
