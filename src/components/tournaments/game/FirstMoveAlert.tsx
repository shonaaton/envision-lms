"use client";

import { AlertTriangle, Hourglass, WifiOff } from "lucide-react";

function seconds(ms: number) {
  return Math.max(0, Math.ceil(ms / 1000));
}

function formatOffline(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  return minutes ? `${minutes}m ${String(total % 60).padStart(2, "0")}s` : `${total}s`;
}

/**
 * The first-move countdown, shown where the status line sits while a side
 * still owes its first move. Lichess rule (lila Finisher.noStart): the player
 * who does not move in time loses the game and is paused from pairings, in
 * Arena and Swiss alike. The bar drains with the time left so the warning is
 * read at a glance, not just as a number.
 */
export function FirstMoveAlert({
  mine,
  msLeft,
  totalMs,
  opponentName,
}: {
  /** True when it is this player who has to move. */
  mine: boolean;
  msLeft: number;
  totalMs: number;
  opponentName: string;
}) {
  const left = seconds(msLeft);
  const fraction = totalMs > 0 ? Math.max(0, Math.min(1, msLeft / totalMs)) : 0;
  const urgent = left <= 10;

  const tone = mine
    ? urgent
      ? "border-red-300 bg-red-50 text-red-800"
      : "border-amber-300 bg-amber-50 text-amber-900"
    : "border-brand/20 bg-brand-50 text-brand-800";
  const bar = mine ? (urgent ? "bg-red-500" : "bg-amber-500") : "bg-brand";

  return (
    <div
      role={mine ? "alert" : "status"}
      aria-live={mine ? "assertive" : "polite"}
      className={`overflow-hidden rounded-lg border ${tone} ${mine && urgent ? "motion-safe:animate-pulse" : ""}`}
    >
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="shrink-0" aria-hidden>
          {mine ? <AlertTriangle size={18} /> : <Hourglass size={18} />}
        </span>
        <div className="min-w-0 flex-1 text-sm leading-snug">
          <p className="font-semibold">{mine ? "Make your first move now" : `Waiting for ${opponentName}'s first move`}</p>
          <p className="text-xs opacity-80">
            {mine
              ? "If you do not move before the timer ends, you lose this game by forfeit and are paused from pairings."
              : "If they do not move before the timer ends, you win this game by forfeit."}
          </p>
        </div>
        <span className="shrink-0 text-2xl font-bold tabular-nums" aria-label={`${left} seconds left`}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
      </div>
      <div className="h-1.5 w-full bg-black/5" aria-hidden>
        <div className={`h-full ${bar} transition-[width] duration-200 ease-linear`} style={{ width: `${fraction * 100}%` }} />
      </div>
    </div>
  );
}

/**
 * The opponent has left the tournament room (no open page and no sign of life
 * for the presence grace period). Nothing is decided by this: only the clock
 * or the first-move timer can end the game, so the notice says which one runs.
 */
export function OpponentOfflineNotice({
  opponentName,
  offlineMs,
  theirTurn,
  owesFirstMove,
}: {
  opponentName: string;
  offlineMs: number;
  theirTurn: boolean;
  owesFirstMove: boolean;
}) {
  return (
    <div role="status" aria-live="polite" className="flex items-start gap-2.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-700">
      <WifiOff size={16} className="mt-0.5 shrink-0 text-slate-500" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-slate-800">
          {opponentName} is offline <span className="font-normal text-slate-500">· {formatOffline(offlineMs)}</span>
        </p>
        <p className="text-xs text-slate-500">
          {owesFirstMove
            ? "If they do not come back and move before the first-move timer ends, you win by forfeit."
            : theirTurn
              ? "Their clock keeps running. If it runs out before they return, you win on time."
              : "Make your move. Their clock starts as soon as you do."}
        </p>
      </div>
    </div>
  );
}
