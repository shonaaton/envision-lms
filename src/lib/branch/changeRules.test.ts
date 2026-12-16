import { describe, expect, it } from "vitest";
import { moveDates, sameWeekDate, seatsTakenOn, slotsAfterChange, weekMoveProblem, weeksBetween, weekStart } from "@/lib/branch/changeRules";

describe("weeks", () => {
  it("starts the centre's week on Monday and ends it on Sunday", () => {
    expect(weekStart("2026-10-28")).toBe("2026-10-26"); // Wednesday -> Monday
    expect(weekStart("2026-11-01")).toBe("2026-10-26"); // Sunday closes the same week
    expect(weekStart("2026-10-26")).toBe("2026-10-26");
  });

  it("finds the other slot's date in the same week", () => {
    expect(sameWeekDate("2026-10-28", 6)).toBe("2026-10-31"); // Wed -> that Saturday
    expect(sameWeekDate("2026-10-28", 0)).toBe("2026-11-01"); // Wed -> that Sunday
    expect(sameWeekDate("2026-11-01", 2)).toBe("2026-10-27"); // Sun -> the Tuesday before
    expect(sameWeekDate("2026-12-30", 4)).toBe("2026-12-31"); // across the year end
  });
});

describe("week before and week after", () => {
  it("offers the slot's day in the week before, the same week and the week after", () => {
    // Missing Wed 28 Oct: Saturdays 24 Oct, 31 Oct and 7 Nov.
    expect(moveDates("2026-10-28", 6)).toEqual([
      { date: "2026-10-24", week: -1 },
      { date: "2026-10-31", week: 0 },
      { date: "2026-11-07", week: 1 },
    ]);
    expect(moveDates("2026-12-30", 4).map((choice) => choice.date)).toEqual(["2026-12-24", "2026-12-31", "2027-01-07"]);
  });

  it("counts whole weeks between two dates", () => {
    expect(weeksBetween("2026-10-28", "2026-11-01")).toBe(0); // same week, Sunday
    expect(weeksBetween("2026-10-28", "2026-11-02")).toBe(1); // next Monday
    expect(weeksBetween("2026-10-28", "2026-10-25")).toBe(-1); // Sunday before
    expect(weeksBetween("2026-10-28", "2026-11-09")).toBe(2);
  });
});

describe("seats on a date", () => {
  it("counts members, less those away, plus visitors", () => {
    expect(seatsTakenOn(7, 1, 0)).toBe(6);
    expect(seatsTakenOn(6, 0, 1)).toBe(7);
    expect(seatsTakenOn(0, 2, 1)).toBe(1);
  });
});

describe("permanent change", () => {
  it("swaps one slot for another and keeps the rest", () => {
    expect(slotsAfterChange(["a", "b"], "a", "c")).toEqual(["b", "c"]);
    expect(slotsAfterChange([], null, "c")).toEqual(["c"]);
    expect(slotsAfterChange(["a"], null, "a")).toEqual(["a"]);
  });
});

describe("weekMoveProblem", () => {
  const ok = { today: "2026-10-28", fromDate: "2026-10-28", toDate: "2026-10-31", fromDay: 3, memberOfFrom: true, memberOfTo: false, sameSlot: false };

  it("allows a move later in the same week", () => {
    expect(weekMoveProblem(ok)).toBe("");
  });

  it("allows the week before and the week after, but no further", () => {
    const early = { ...ok, today: "2026-10-20", toDay: 6 };
    expect(weekMoveProblem({ ...early, toDate: "2026-10-24" })).toBe(""); // Saturday before
    expect(weekMoveProblem({ ...early, toDate: "2026-11-07" })).toBe(""); // Saturday after
    expect(weekMoveProblem({ ...early, toDate: "2026-11-14" })).toMatch(/week before or the week after/);
    expect(weekMoveProblem({ ...early, toDate: "2026-10-17" })).toMatch(/week before or the week after/);
    expect(weekMoveProblem({ ...early, toDate: "2026-11-06" })).toMatch(/other class meets/);
  });

  it("lets staff record a make-up for a class already missed, but not into the past", () => {
    // Missed Wed 28 Oct; today is Mon 2 Nov; make up Sat 7 Nov (the week after).
    const missed = { ...ok, today: "2026-11-02", toDate: "2026-11-07", toDay: 6 };
    expect(weekMoveProblem(missed)).toMatch(/already happened/);
    expect(weekMoveProblem({ ...missed, missedMayBePast: true })).toBe("");
    expect(weekMoveProblem({ ...missed, missedMayBePast: true, toDate: "2026-10-31" })).toMatch(/later one/);
  });

  it("names what is wrong", () => {
    expect(weekMoveProblem({ ...ok, sameSlot: true })).toMatch(/different/);
    expect(weekMoveProblem({ ...ok, memberOfFrom: false })).toMatch(/your own/);
    expect(weekMoveProblem({ ...ok, fromDate: "2026-10-29" })).toMatch(/isn't a day/);
    expect(weekMoveProblem({ ...ok, fromDate: "2026-10-21", toDate: "2026-10-24" })).toMatch(/already happened/);
    expect(weekMoveProblem({ ...ok, toDate: "2026-10-27" })).toMatch(/later one/);
    expect(weekMoveProblem({ ...ok, memberOfTo: true })).toMatch(/already come/);
  });
});
