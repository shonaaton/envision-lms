"use client";

import { cn } from "@/lib/utils";
import { ModeBadge } from "./shared";

/** One class a student could move to. `week` is -1, 0 or 1 for a one-week move; absent for a permanent change. */
export type MoveOption = { slotId: string; label: string; mode: string; date: string; week?: number; free: number; past: boolean; holiday?: string };

export const moveKey = (option: { slotId: string; date: string }) => `${option.slotId}|${option.date}`;

const WEEK_HEADING: Record<number, string> = { [-1]: "Week before", 0: "Same week", 1: "Week after" };

const shortDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function OptionButton({ option, selected, onPick }: { option: MoveOption; selected: boolean; onPick: () => void }) {
  const blocked = option.free < 1 || option.past;
  return (
    <button
      type="button"
      disabled={blocked}
      onClick={onPick}
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm",
        selected ? "border-brand bg-brand-50" : "border-slate-200",
        blocked ? "cursor-not-allowed opacity-50" : "hover:border-brand/40"
      )}
    >
      <span>
        <span className="font-bold text-slate-900">{option.label}</span>
        {option.date && <span className="block text-xs text-slate-500">{shortDate(option.date)}</span>}
      </span>
      <span className="flex items-center gap-1.5">
        {option.mode === "online" && <ModeBadge mode="online" />}
        <span className={cn("text-xs font-bold", option.past ? "text-slate-400" : option.free ? "text-emerald-700" : "text-red-700")}>
          {option.past ? "Already over" : option.holiday ? "Closed" : option.free ? `${option.free} free` : "Full"}
        </span>
      </span>
    </button>
  );
}

/**
 * The classes to move to. One-week moves come grouped into the week before,
 * the same week and the week after the class being missed.
 */
export function MoveOptions({ options, selected, onPick }: { options: MoveOption[]; selected: string; onPick: (option: MoveOption) => void }) {
  const weekly = options.some((option) => option.week != null);
  if (!weekly) {
    return (
      <div className="grid gap-1.5 sm:grid-cols-2">
        {options.map((option) => (
          <OptionButton key={moveKey(option)} option={option} selected={selected === moveKey(option)} onPick={() => onPick(option)} />
        ))}
      </div>
    );
  }
  const weeks = [-1, 0, 1].map((week) => ({ week, list: options.filter((option) => option.week === week) })).filter((group) => group.list.length);
  return (
    <div className="space-y-3">
      {weeks.map(({ week, list }) => (
        <div key={week} className="space-y-1.5">
          <div className="text-[11px] font-black uppercase tracking-wide text-slate-500">{WEEK_HEADING[week]}</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {list.map((option) => (
              <OptionButton key={moveKey(option)} option={option} selected={selected === moveKey(option)} onPick={() => onPick(option)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
