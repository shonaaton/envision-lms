"use client";

import { formatClock } from "@/lib/useLiveClock";

/**
 * The clock is the loudest thing on the screen after the board, because in a
 * blitz game it is the thing a player checks most often. It grows, gains
 * contrast and turns red as the time runs out.
 */
export function GameClock({
  ms,
  active,
  running,
  label,
  compact = false,
  size,
  firstMove,
}: {
  ms: number;
  /** This side is to move. */
  active: boolean;
  /** The game is still in progress, so the clock means something. */
  running: boolean;
  label: string;
  compact?: boolean;
  /** "lg" is the desktop game panel's clock, full width above or below the moves. */
  size?: "sm" | "md" | "lg";
  /**
   * This side still owes its first move: the clock shows that timer running
   * down instead of the main clock, which has not started yet.
   */
  firstMove?: { msLeft: number; totalMs: number } | null;
}) {
  const scale = size || (compact ? "sm" : "md");
  if (firstMove && running) {
    const left = Math.max(0, Math.ceil(firstMove.msLeft / 1000));
    const fraction = firstMove.totalMs > 0 ? Math.max(0, Math.min(1, firstMove.msLeft / firstMove.totalMs)) : 0;
    const urgent = left <= 10;
    return (
      <div
        aria-live="off"
        aria-label={`${label}: ${left} seconds to make the first move`}
        className={[
          "relative flex flex-col items-center justify-center overflow-hidden rounded-lg border font-semibold tabular-nums",
          scale === "sm"
            ? "min-w-[76px] px-2.5 py-0.5"
            : scale === "lg"
              ? "w-full items-start px-4 py-1.5"
              : "min-w-[84px] px-2.5 py-0.5 sm:min-w-[100px] sm:px-3",
          urgent ? "border-red-300 bg-red-50 text-red-700" : "border-amber-300 bg-amber-50 text-amber-800",
        ].join(" ")}
      >
        <span className="text-[9px] font-bold uppercase leading-tight tracking-[0.12em] opacity-80">1st move</span>
        <span className={scale === "lg" ? "text-3xl leading-tight tracking-tight" : scale === "sm" ? "text-base leading-tight" : "text-lg leading-tight sm:text-xl"}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/5">
          <span className={`block h-full ${urgent ? "bg-red-500" : "bg-amber-500"} transition-[width] duration-200 ease-linear`} style={{ width: `${fraction * 100}%` }} />
        </span>
      </div>
    );
  }
  const critical = running && ms < 10_000;
  const low = running && ms < 30_000;

  return (
    <div
      // Announced only when it matters: a clock read out every second would
      // make a screen reader unusable.
      aria-live={critical && active ? "assertive" : "off"}
      aria-label={`${label}: ${formatClock(ms)}`}
      className={[
        "flex items-center justify-center rounded-lg border tabular-nums font-semibold transition-colors duration-200",
        scale === "sm"
          ? "min-w-[76px] px-2.5 py-1 text-lg"
          : scale === "lg"
            ? "w-full justify-start px-4 py-2 text-4xl tracking-tight"
            : "min-w-[84px] px-2.5 py-1 text-xl sm:min-w-[100px] sm:px-3 sm:text-2xl",
        active && critical
          ? "border-red-300 bg-red-50 text-red-700"
          : active
            ? "border-brand/30 bg-brand-50 text-brand-600 shadow-sm shadow-brand-900/10"
            : low
              ? "border-red-200 bg-white text-red-600"
              : "border-slate-200 bg-white text-slate-500",
      ].join(" ")}
    >
      <span className="sr-only">{label}: </span>
      {formatClock(ms)}
    </div>
  );
}
