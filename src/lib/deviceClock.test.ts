import { describe, expect, it } from "vitest";
import { describeSkew, resolveViewerClock, zoneOffsetMinutes } from "@/lib/deviceClock";

const HOUR = 3_600_000;
// 7 Dec 2026, 7:03 pm IST.
const realNow = new Date("2026-12-07T13:33:00Z");

describe("zoneOffsetMinutes", () => {
  it("reads IST and US Eastern in winter", () => {
    expect(zoneOffsetMinutes("Asia/Kolkata", realNow)).toBe(330);
    expect(zoneOffsetMinutes("America/New_York", realNow)).toBe(-300);
  });
  it("returns null for a zone that does not exist", () => {
    expect(zoneOffsetMinutes("Not/AZone", realNow)).toBeNull();
  });
});

describe("resolveViewerClock", () => {
  it("keeps the device zone when the clock is right", () => {
    const clock = resolveViewerClock({ deviceZone: "America/New_York", skewMs: 20_000, candidates: ["Asia/Kolkata"], realNow });
    expect(clock).toMatchObject({ timeZone: "America/New_York", clockWrong: false, zoneCorrected: false });
  });

  it("finds IST for a US-zone PC whose clock was moved to Indian time (the Ayaansh case)", () => {
    const clock = resolveViewerClock({ deviceZone: "America/New_York", skewMs: 10.5 * HOUR, candidates: ["Asia/Kolkata"], realNow });
    expect(clock).toMatchObject({ timeZone: "Asia/Kolkata", clockWrong: true, zoneCorrected: true });
  });

  it("prefers the account's zone when the wall clock matches it", () => {
    // A Dubai family on an IST-zoned laptop, clock moved back 1.5 h to Dubai time.
    const clock = resolveViewerClock({ deviceZone: "Asia/Kolkata", skewMs: -1.5 * HOUR, candidates: ["Asia/Dubai", "Asia/Kolkata"], realNow });
    expect(clock.timeZone).toBe("Asia/Dubai");
  });

  it("falls back to the account's zone when nothing matches the wall clock", () => {
    const clock = resolveViewerClock({ deviceZone: "Asia/Kolkata", skewMs: 3 * HOUR + 7 * 60_000, candidates: ["Asia/Kolkata"], realNow });
    expect(clock).toMatchObject({ timeZone: "Asia/Kolkata", clockWrong: true, zoneCorrected: false });
  });

  it("tolerates a wall clock a few minutes off", () => {
    const clock = resolveViewerClock({ deviceZone: "America/New_York", skewMs: 10.5 * HOUR + 4 * 60_000, candidates: ["Asia/Kolkata"], realNow });
    expect(clock.timeZone).toBe("Asia/Kolkata");
  });
});

describe("describeSkew", () => {
  it("formats hours and minutes", () => {
    expect(describeSkew(10.5 * HOUR)).toBe("10 h 30 min");
    expect(describeSkew(-7 * 60_000)).toBe("7 min");
    expect(describeSkew(26 * HOUR)).toBe("1 day 2 h");
  });
});
