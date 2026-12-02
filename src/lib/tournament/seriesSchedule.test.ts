import { describe, expect, it } from "vitest";
import { academyWeekday, nextSeriesStart, parseRepeatDays, seriesEventIsDue, seriesRuleFromStart } from "./seriesSchedule";

// 2026-12-07 is a Monday. 18:00 IST = 12:30 UTC.
const MON_6PM = new Date("2026-12-07T12:30:00.000Z");

describe("series schedule", () => {
  it("reads weekdays in academy time, not host time", () => {
    // 23:00 IST Monday is still Monday in India though it is 17:30 UTC.
    expect(academyWeekday(new Date("2026-12-07T17:30:00.000Z"))).toBe(1);
    // 01:00 IST Tuesday is Monday 19:30 UTC.
    expect(academyWeekday(new Date("2026-12-07T19:30:00.000Z"))).toBe(2);
  });

  it("finds the next selected weekday at the same IST time", () => {
    const rule = seriesRuleFromStart(MON_6PM, { daily: false, days: [1, 4] });
    expect(rule.timeOfDay).toBe("18:00");
    expect(nextSeriesStart(MON_6PM, rule, 1)?.toISOString()).toBe("2026-12-10T12:30:00.000Z"); // Thu
    expect(nextSeriesStart(new Date("2026-12-10T12:30:00.000Z"), rule, 2)?.toISOString()).toBe("2026-12-14T12:30:00.000Z"); // Mon
  });

  it("weekly on the same day jumps a week", () => {
    const rule = seriesRuleFromStart(MON_6PM, { daily: false, days: [1] });
    expect(nextSeriesStart(MON_6PM, rule, 1)?.toISOString()).toBe("2026-12-14T12:30:00.000Z");
  });

  it("daily repeats the next day", () => {
    const rule = seriesRuleFromStart(MON_6PM, { daily: true, days: [] });
    expect(nextSeriesStart(MON_6PM, rule, 1)?.toISOString()).toBe("2026-12-08T12:30:00.000Z");
  });

  it("stops at the until date and at the count", () => {
    const until = seriesRuleFromStart(MON_6PM, { daily: false, days: [1], untilDateKey: "2026-12-13" });
    expect(nextSeriesStart(MON_6PM, until, 1)).toBeNull();
    const counted = seriesRuleFromStart(MON_6PM, { daily: true, days: [], maxCount: 2 });
    expect(nextSeriesStart(MON_6PM, counted, 1)).not.toBeNull();
    expect(nextSeriesStart(MON_6PM, counted, 2)).toBeNull();
  });

  it("no days and not daily has no next event", () => {
    expect(nextSeriesStart(MON_6PM, seriesRuleFromStart(MON_6PM, { daily: false, days: [] }), 1)).toBeNull();
  });

  it("is due three days before the start", () => {
    const start = new Date("2026-12-14T12:30:00.000Z");
    expect(seriesEventIsDue(start, new Date("2026-12-11T12:29:00.000Z"))).toBe(false);
    expect(seriesEventIsDue(start, new Date("2026-12-11T12:30:00.000Z"))).toBe(true);
  });

  it("parses day lists", () => {
    expect(parseRepeatDays("5, 1,1, 9, x")).toEqual([1, 5]);
    expect(parseRepeatDays(["0", 6])).toEqual([0, 6]);
  });
});
