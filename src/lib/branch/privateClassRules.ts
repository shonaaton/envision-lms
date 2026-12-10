/**
 * Pure rules for one-to-one classes and their credits. No database here, so
 * all of it is unit tested in privateClassRules.test.ts.
 */

export const PRIVATE_ATTENDANCE = ["present", "late", "absent", "excused"] as const;
export type PrivateAttendance = (typeof PRIVATE_ATTENDANCE)[number];

/** Only a class the student actually sat uses a credit (the centre's rule, 2026-12-11). */
export function usesCredit(attendance: string | null | undefined, status?: string | null) {
  if (status === "cancelled") return false;
  return attendance === "present" || attendance === "late";
}

/**
 * The credit change when a class goes from `before` to `after`: -1 when it
 * starts using a credit, +1 when it gives one back, 0 otherwise.
 */
export function creditChange(before: { creditUsed?: boolean | null }, after: { attendance?: string | null; status?: string | null }) {
  const was = Boolean(before.creditUsed);
  const now = usesCredit(after.attendance, after.status);
  if (was === now) return 0;
  return now ? -1 : 1;
}

/** Dates for a weekly series: `first`, then every 7 days, `weeks` dates in all (1-26). */
export function weeklyDates(first: string, weeks: number) {
  const count = Math.max(1, Math.min(26, Math.floor(weeks) || 1));
  const [year, month, day] = first.split("-").map(Number);
  const dates: string[] = [];
  for (let index = 0; index < count; index++) {
    const date = new Date(Date.UTC(year, month - 1, day + index * 7));
    dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** How a balance reads to staff and families. */
export function creditTone(balance: number): "bad" | "warn" | "good" | "muted" {
  if (balance < 0) return "bad";
  if (balance === 0) return "muted";
  if (balance <= 2) return "warn";
  return "good";
}

export function creditsLabel(balance: number) {
  if (balance < 0) return `${-balance} class${balance === -1 ? "" : "es"} owed`;
  return `${balance} credit${balance === 1 ? "" : "s"}`;
}

/** "8 classes for ₹4,000 (₹500 a class)". */
export function packLabel(pack: { classes: number; price: number; label?: string | null }) {
  const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
  const each = pack.classes > 0 ? `, ${rupees(Math.round(pack.price / pack.classes))} a class` : "";
  return `${pack.label ? `${pack.label}: ` : ""}${pack.classes} class${pack.classes === 1 ? "" : "es"} for ${rupees(pack.price)}${each}`;
}
