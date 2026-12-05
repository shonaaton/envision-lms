"use client";

import { useEffect, useRef } from "react";
import { plyIndex, toMoveRows } from "@/lib/tournament/boardLayout";

/**
 * A numbered move table.
 *
 * This replaces joining every move into one run-on string, which was
 * unreadable past a dozen plies. The latest move is marked and scrolled into
 * view, so a player returning to the board can see where the game got to.
 *
 * Only the list's own scroll box moves. `scrollIntoView` scrolled every
 * ancestor too — on a phone, where the list sits under the board, each move
 * dragged the whole page down and away from the board.
 */
export function MoveList({
  moves,
  className = "",
  selectedPly,
  onSelect,
}: {
  moves: string[];
  className?: string;
  /** Replay: the ply shown on the board (0-based); defaults to the latest. -1 = start position. */
  selectedPly?: number;
  /** Replay: makes every move a button that jumps the board there. */
  onSelect?: (ply: number) => void;
}) {
  const rows = toMoveRows(moves);
  const latest = typeof selectedPly === "number" ? selectedPly : moves.length - 1;
  const followLatest = typeof selectedPly !== "number" || selectedPly === moves.length - 1;
  const listRef = useRef<HTMLOListElement | null>(null);

  useEffect(() => {
    const box = listRef.current?.parentElement;
    if (!box || box.scrollHeight <= box.clientHeight) return;
    if (followLatest) {
      box.scrollTop = box.scrollHeight;
      return;
    }
    // Replaying: keep the selected move in view without moving the page.
    const current = box.querySelector<HTMLElement>("[data-current='true']");
    if (!current) return;
    const top = current.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 32) box.scrollTop = Math.max(0, top - box.clientHeight / 2);
  }, [moves.length, latest, followLatest]);

  if (!rows.length) {
    return <div className={`px-3 py-6 text-center text-sm text-slate-400 ${className}`}>No moves yet.</div>;
  }

  const cell = (san: string, ply: number) =>
    san ? (
      onSelect ? (
        <button
          type="button"
          onClick={() => onSelect(ply)}
          data-current={ply === latest ? "true" : undefined}
          aria-current={ply === latest ? "step" : undefined}
          className={[
            "w-fit rounded px-1.5 py-0.5 text-left tabular-nums transition",
            ply === latest ? "bg-brand font-semibold text-white" : "text-slate-700 hover:bg-brand-50 hover:text-brand",
          ].join(" ")}
        >
          {san}
        </button>
      ) : (
        <span
          className={[
            "inline-block rounded px-1.5 py-0.5 tabular-nums",
            ply === latest ? "bg-accent-100 font-semibold text-brand-700" : "text-slate-700",
          ].join(" ")}
        >
          {san}
        </span>
      )
    ) : (
      <span className="text-slate-300">&mdash;</span>
    );

  return (
    <ol ref={listRef} className={`divide-y divide-slate-100 text-sm ${className}`} aria-label="Move list">
      {rows.map((row) => (
        <li key={row.number} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 px-2 py-1">
          <span className="text-right text-xs font-semibold tabular-nums text-slate-400">{row.number}.</span>
          {cell(row.white, plyIndex(row.number, "white"))}
          {cell(row.black, plyIndex(row.number, "black"))}
        </li>
      ))}
    </ol>
  );
}
