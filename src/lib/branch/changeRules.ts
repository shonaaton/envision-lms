/**
 * Pure rules for class-time changes at a branch: a student moving one week's
 * class to another slot, or moving to a different slot for good. No database,
 * so changeRules.test.ts covers them.
 */
import { dayOfDateKey, shiftDateKey } from "./rules";

export type ChangeType = "week" | "permanent";
export const CHANGE_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

/** Monday of the centre's week (Monday to Sunday) that holds `date`. */
export function weekStart(date: string) {
  return shiftDateKey(date, -((dayOfDateKey(date) + 6) % 7));
}

/**
 * The date a slot meets in the same Monday-to-Sunday week as `date`. A one-week
 * move goes to this week or, through `moveDates`, the week either side.
 */
export function sameWeekDate(date: string, dayOfWeek: number) {
  return shiftDateKey(weekStart(date), (dayOfWeek + 6) % 7);
}

/**
 * How many weeks either side of the missed class a one-week move may land in:
 * families sometimes make the class up the week before or the week after.
 */
export const MOVE_WEEKS_EITHER_SIDE = 1;

/** Whole Monday-to-Sunday weeks from `from`'s week to `to`'s week (negative = earlier). */
export function weeksBetween(from: string, to: string) {
  const days = (Date.parse(`${weekStart(to)}T00:00:00Z`) - Date.parse(`${weekStart(from)}T00:00:00Z`)) / 86_400_000;
  return Math.round(days / 7);
}

/**
 * The dates a slot meets that a one-week move from `date` can go to: that
 * slot's day in the week before, the same week and the week after.
 */
export function moveDates(date: string, dayOfWeek: number) {
  const dates: { date: string; week: number }[] = [];
  for (let week = -MOVE_WEEKS_EITHER_SIDE; week <= MOVE_WEEKS_EITHER_SIDE; week++) {
    dates.push({ date: sameWeekDate(shiftDateKey(date, week * 7), dayOfWeek), week });
  }
  return dates;
}

/**
 * Seats taken in a slot on one date: its members, less those moved out of it
 * that day, plus those moved into it that day.
 */
export function seatsTakenOn(members: number, movedAway: number, visiting: number) {
  return Math.max(0, members - movedAway) + visiting;
}

/** The student's slots after a permanent change: `from` given up (if any), `to` taken. */
export function slotsAfterChange(current: string[], from: string | null, to: string) {
  const kept = current.filter((slot) => slot !== from && slot !== to);
  return [...kept, to];
}

/** Why a one-week move can't be asked for, or "" when it can. */
export function weekMoveProblem(input: {
  today: string;
  fromDate: string;
  toDate: string;
  fromDay: number;
  /** The day the class moved to meets; left out, the date is taken as right. */
  toDay?: number;
  memberOfFrom: boolean;
  memberOfTo: boolean;
  sameSlot: boolean;
  /**
   * Staff may record a make-up for a class already missed: the missed class can
   * be in the past, as long as the class instead is still to come.
   */
  missedMayBePast?: boolean;
}) {
  if (input.sameSlot) return "Pick a different class time.";
  if (!input.memberOfFrom) return "Pick one of your own class times to move.";
  if (dayOfDateKey(input.fromDate) !== input.fromDay) return "That date isn't a day this class meets.";
  if (input.toDay != null && dayOfDateKey(input.toDate) !== input.toDay) return "That date isn't a day the other class meets.";
  if (Math.abs(weeksBetween(input.fromDate, input.toDate)) > MOVE_WEEKS_EITHER_SIDE) return "Pick a class in the same week, the week before or the week after.";
  if (input.fromDate < input.today && !input.missedMayBePast) return "That class has already happened.";
  if (input.toDate < input.today) return "The other class has already happened. Pick a later one.";
  if (input.memberOfTo) return "You already come to that class.";
  return "";
}
