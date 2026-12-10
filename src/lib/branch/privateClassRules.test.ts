import { describe, expect, it } from "vitest";
import { creditChange, creditsLabel, creditTone, isDateKey, packLabel, usesCredit, weeklyDates } from "./privateClassRules";

describe("one-to-one credits", () => {
  it("uses a credit only for present or late", () => {
    expect(usesCredit("present")).toBe(true);
    expect(usesCredit("late")).toBe(true);
    expect(usesCredit("absent")).toBe(false);
    expect(usesCredit("excused")).toBe(false);
    expect(usesCredit(undefined)).toBe(false);
    expect(usesCredit("present", "cancelled")).toBe(false);
  });

  it("changes credits only when the class starts or stops using one", () => {
    expect(creditChange({ creditUsed: false }, { attendance: "present" })).toBe(-1);
    expect(creditChange({ creditUsed: true }, { attendance: "late" })).toBe(0);
    expect(creditChange({ creditUsed: true }, { attendance: "absent" })).toBe(1);
    expect(creditChange({ creditUsed: true }, { attendance: "present", status: "cancelled" })).toBe(1);
    expect(creditChange({ creditUsed: false }, { attendance: "excused" })).toBe(0);
  });

  it("lays out weekly dates across months and years", () => {
    expect(weeklyDates("2026-12-24", 3)).toEqual(["2026-12-24", "2026-12-31", "2027-01-07"]);
    expect(weeklyDates("2026-12-24", 0)).toEqual(["2026-12-24"]);
    expect(weeklyDates("2026-01-01", 99)).toHaveLength(26);
  });

  it("checks date keys", () => {
    expect(isDateKey("2026-02-28")).toBe(true);
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("26-2-1")).toBe(false);
  });

  it("labels balances and packs", () => {
    expect(creditsLabel(1)).toBe("1 credit");
    expect(creditsLabel(-2)).toBe("2 classes owed");
    expect(creditTone(-1)).toBe("bad");
    expect(creditTone(2)).toBe("warn");
    expect(creditTone(5)).toBe("good");
    expect(packLabel({ classes: 8, price: 400000 })).toBe("8 classes for ₹4,000, ₹500 a class");
  });
});
