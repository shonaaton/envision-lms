/**
 * Filters for the full games list on the chess profile. Days are India days
 * (IST): "Today" for a student in Kolkata starts at their midnight, not UTC's.
 */

export const GAME_DATE_RANGES = [
  ["all", "All time"],
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["3m", "Last 3 months"],
  ["6m", "Last 6 months"],
  ["1y", "Last year"],
  ["custom", "Pick dates"],
] as const;

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS: Record<string, number> = { "7d": 7, "30d": 30, "3m": 90, "6m": 180, "1y": 365 };

/** UTC instant of IST midnight for the IST day containing `at`, shifted by `dayOffset` days. */
function istMidnight(at: Date, dayOffset = 0) {
  const shifted = new Date(at.getTime() + IST_OFFSET_MS);
  const midnightShifted = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  return new Date(midnightShifted - IST_OFFSET_MS + dayOffset * DAY_MS);
}

/** "2026-12-05" as the IST midnight that starts that day. */
function istDay(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  return Number.isFinite(utc) ? new Date(utc - IST_OFFSET_MS) : null;
}

/** playedAt bounds for a range: from is inclusive, to is exclusive. */
export function gameDateBounds(range: string, now: Date, custom?: { from?: string | null; to?: string | null }) {
  if (range === "today") return { from: istMidnight(now), to: null };
  if (range === "yesterday") return { from: istMidnight(now, -1), to: istMidnight(now) };
  if (RANGE_DAYS[range]) return { from: istMidnight(now, -(RANGE_DAYS[range] - 1)), to: null };
  if (range === "custom") {
    const from = istDay(custom?.from);
    const toDay = istDay(custom?.to);
    return { from, to: toDay ? new Date(toDay.getTime() + DAY_MS) : null };
  }
  return { from: null, to: null };
}

export type GameListFilters = {
  range: string;
  from?: string | null;
  to?: string | null;
  platform?: string | null;
  timeControl?: string | null;
  result?: string | null;
  color?: string | null;
  opponent?: string | null;
};

/** The Mongo filter for one student's games, minus the student/account part. */
export function gameListQuery(filters: GameListFilters, now = new Date()) {
  const query: Record<string, any> = {};
  const bounds = gameDateBounds(filters.range, now, filters);
  if (bounds.from || bounds.to) {
    query.playedAt = {};
    if (bounds.from) query.playedAt.$gte = bounds.from;
    if (bounds.to) query.playedAt.$lt = bounds.to;
  }
  if (filters.platform === "CHESS_COM" || filters.platform === "LICHESS") query.platform = filters.platform;
  if (filters.timeControl && ["rapid", "blitz", "bullet", "classical", "correspondence"].includes(filters.timeControl)) query.timeControlCategory = filters.timeControl;
  if (filters.result && ["win", "draw", "loss"].includes(filters.result)) query.result = filters.result;
  if (filters.color === "white" || filters.color === "black") query.studentColor = filters.color;
  const opponent = (filters.opponent || "").trim().slice(0, 40);
  if (opponent) query.opponentUsername = { $regex: opponent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  return query;
}
