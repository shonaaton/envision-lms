import { academyDateKey, academyDateTime, academyTimeOfDay } from "@/lib/academyTime";

/**
 * Recurring tournaments (a "series"): only the next event exists ahead of
 * time. Each later one is created SERIES_LEAD_DAYS before it starts, copying
 * the latest event in the series. All dates are read in academy time (IST), so
 * a Monday 18:00 series is Monday 18:00 in India whatever the host clock is.
 */
export const SERIES_LEAD_DAYS = 3;
const DAY_MS = 24 * 3600_000;

export type SeriesRule = {
  /** Every day. Otherwise `days`. */
  daily: boolean;
  /** Weekdays in academy time, 0 = Sunday ... 6 = Saturday. */
  days: number[];
  /** Academy wall clock "HH:mm" each event starts at. */
  timeOfDay: string;
  /** Last academy date ("YYYY-MM-DD") an event may fall on. */
  untilDateKey?: string | null;
  /** Total events in the series, the first included. 0 or absent = no limit. */
  maxCount?: number | null;
};

export function parseRepeatDays(value: unknown): number[] {
  const raw = Array.isArray(value) ? value : String(value ?? "").split(",");
  const days = raw.map((day) => Number(String(day).trim())).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

function shiftKey(key: string, days: number) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** The academy weekday (0 = Sunday) of an instant. */
export function academyWeekday(value: Date) {
  const [y, m, d] = academyDateKey(value).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function seriesRuleIsValid(rule: Pick<SeriesRule, "daily" | "days">) {
  return rule.daily || rule.days.length > 0;
}

/**
 * The first event after `after` on the rule, or null when the rule allows no
 * more (past the until date, or the count is used up).
 */
export function nextSeriesStart(after: Date, rule: SeriesRule, createdCount: number): Date | null {
  if (!seriesRuleIsValid(rule)) return null;
  if (rule.maxCount && rule.maxCount > 0 && createdCount >= rule.maxCount) return null;
  const fromKey = academyDateKey(after);
  for (let offset = 1; offset <= 7; offset += 1) {
    const key = shiftKey(fromKey, offset);
    const [y, m, d] = key.split("-").map(Number);
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (!rule.daily && !rule.days.includes(weekday)) continue;
    if (rule.untilDateKey && key > rule.untilDateKey) return null;
    return academyDateTime(key, rule.timeOfDay);
  }
  return null;
}

/** True once the event is within the lead window and should exist. */
export function seriesEventIsDue(startAt: Date, now: Date, leadDays = SERIES_LEAD_DAYS) {
  return startAt.getTime() - leadDays * DAY_MS <= now.getTime();
}

/** When the event starting at `startAt` will be created. */
export function seriesCreateAt(startAt: Date, leadDays = SERIES_LEAD_DAYS) {
  return new Date(startAt.getTime() - leadDays * DAY_MS);
}

export function seriesRuleFromStart(start: Date, input: { daily: boolean; days: number[]; untilDateKey?: string | null; maxCount?: number | null }): SeriesRule {
  return {
    daily: input.daily,
    days: input.daily ? [] : input.days,
    timeOfDay: academyTimeOfDay(start),
    untilDateKey: input.untilDateKey || null,
    maxCount: input.maxCount && input.maxCount > 0 ? Math.floor(input.maxCount) : null,
  };
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeSeriesRule(rule: SeriesRule) {
  const days = rule.daily ? "Every day" : `Every ${rule.days.map((day) => DAY_NAMES[day]).join(", ")}`;
  const limits = [
    rule.untilDateKey ? `until ${rule.untilDateKey}` : "",
    rule.maxCount ? `${rule.maxCount} events in all` : "",
  ].filter(Boolean).join(", ");
  return `${days} at ${rule.timeOfDay} IST${limits ? ` (${limits})` : ""}`;
}
