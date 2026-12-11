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

/** The Mongo filter for one student's platform games, minus the student/account part. */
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

/** Base clock (ms) ranges matching the platform categories in pgn.ts normalizeTimeControl. */
const CLOCK_RANGES: Record<string, { $gte?: number; $lt?: number }> = {
  bullet: { $lt: 180_000 },
  blitz: { $gte: 180_000, $lt: 600_000 },
  rapid: { $gte: 600_000, $lt: 1_800_000 },
  classical: { $gte: 1_800_000 },
};

export function tournamentTimeCategory(initialClockMs: number) {
  if (initialClockMs < 180_000) return "bullet";
  if (initialClockMs < 600_000) return "blitz";
  if (initialClockMs < 1_800_000) return "rapid";
  return "classical";
}

/**
 * The Mongo filter for a student's finished games in our own tournaments
 * (the profile's separate Tournament Games section). Byes and boards nobody
 * moved on are never listed.
 */
export function tournamentGameQuery(studentId: unknown, filters: GameListFilters & { tournamentId?: string | null }, now = new Date()) {
  const query: Record<string, any> = { status: "completed", termination: { $nin: ["bye", "abandoned"] }, "moveHistorySAN.0": { $exists: true } };
  const bounds = gameDateBounds(filters.range, now, filters);
  if (bounds.from || bounds.to) {
    query.startedAt = {};
    if (bounds.from) query.startedAt.$gte = bounds.from;
    if (bounds.to) query.startedAt.$lt = bounds.to;
  }
  if (filters.timeControl && CLOCK_RANGES[filters.timeControl]) query.initialClockMs = CLOCK_RANGES[filters.timeControl];
  if (filters.tournamentId && /^[a-f0-9]{24}$/i.test(filters.tournamentId)) query.tournament = filters.tournamentId;

  const result = filters.result && ["win", "draw", "loss"].includes(filters.result) ? filters.result : null;
  const opponent = (filters.opponent || "").trim().slice(0, 40);
  const opponentRegex = opponent ? { $regex: opponent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } : null;
  const sides = (["white", "black"] as const).filter((side) => !filters.color || filters.color === "all" || filters.color === side);
  query.$or = sides.map((side) => {
    const branch: Record<string, any> = { [side === "white" ? "whiteUser" : "blackUser"]: studentId };
    if (result === "draw") branch.result = "1/2-1/2";
    if (result === "win") branch.result = side === "white" ? "1-0" : "0-1";
    if (result === "loss") branch.result = side === "white" ? "0-1" : "1-0";
    if (opponentRegex) branch[side === "white" ? "blackName" : "whiteName"] = opponentRegex;
    return branch;
  });
  return query;
}
