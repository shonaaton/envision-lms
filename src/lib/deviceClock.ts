/**
 * Working out the family's real timezone when their device clock is wrong.
 *
 * 2026-12-07: a student's Windows PC was set to a US Eastern timezone, and
 * someone had then moved the clock forward by hand until it read the right
 * time in India. The wall clock looked right to the family, but the device
 * thought it was 10.5 hours later than it really was. Every class time
 * showed in US time (a 7:00 pm IST class read "8:30 am"), and Join stayed grey.
 *
 * The family sets the wall clock to the time they see around them, so the
 * device's wall clock is the trustworthy part: its real UTC offset is the
 * device zone's offset plus how far the device runs ahead of the server.
 * Pure functions, so the rule is tested without a browser.
 */

/** A device clock further than this from the server's counts as wrong. */
export const CLOCK_WRONG_AFTER_MS = 5 * 60_000;

/** The UTC offset of an IANA zone at an instant, in minutes (IST = 330). */
export function zoneOffsetMinutes(timeZone: string, at: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    // Some engines print midnight as hour 24 (see prod-icu notes); Date.UTC rolls it over correctly.
    const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    if (!Number.isFinite(wall)) return null;
    const instant = Math.floor(at.getTime() / 1000) * 1000;
    return Math.round((wall - instant) / 60_000);
  } catch {
    return null;
  }
}

export type ViewerClock = {
  /** The zone to show times in. */
  timeZone: string;
  /** The device clock is more than CLOCK_WRONG_AFTER_MS from the server's. */
  clockWrong: boolean;
  /** Device time minus real time, in ms (positive = device runs ahead). */
  skewMs: number;
  /** The device's own zone is not the one the family is really in. */
  zoneCorrected: boolean;
};

/**
 * Which zone to show a student or coach their times in.
 *
 * - Clock right: the device's own zone, as before.
 * - Clock wrong: the zone whose offset matches the device's wall clock,
 *   chosen from `candidates` (the account's own zone first, then IST).
 *   With no match, the first candidate, so times read in the account's
 *   zone rather than the device's broken one.
 */
export function resolveViewerClock({
  deviceZone,
  skewMs,
  candidates,
  realNow,
}: {
  deviceZone: string;
  skewMs: number;
  candidates: string[];
  realNow: Date;
}): ViewerClock {
  if (!Number.isFinite(skewMs) || Math.abs(skewMs) < CLOCK_WRONG_AFTER_MS) {
    return { timeZone: deviceZone, clockWrong: false, skewMs: Number.isFinite(skewMs) ? skewMs : 0, zoneCorrected: false };
  }
  const deviceNow = new Date(realNow.getTime() + skewMs);
  const deviceOffset = zoneOffsetMinutes(deviceZone, deviceNow);
  const usable = candidates.filter((zone, index) => zone && candidates.indexOf(zone) === index && zoneOffsetMinutes(zone, realNow) !== null);
  let match: string | null = null;
  if (deviceOffset !== null) {
    // Wall clocks are set to the minute, offsets come in quarter hours.
    const wallOffset = Math.round((deviceOffset + skewMs / 60_000) / 15) * 15;
    match = usable.find((zone) => zoneOffsetMinutes(zone, realNow) === wallOffset) || null;
  }
  const timeZone = match || usable[0] || deviceZone;
  return { timeZone, clockWrong: true, skewMs, zoneCorrected: timeZone !== deviceZone };
}

/** "10 h 30 min", "7 min" — how far off a clock is, for the warning. */
export function describeSkew(skewMs: number) {
  const totalMinutes = Math.round(Math.abs(skewMs) / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} day${days === 1 ? "" : "s"}`);
  if (hours) parts.push(`${hours} h`);
  if (minutes || !parts.length) parts.push(`${minutes} min`);
  return parts.join(" ");
}
