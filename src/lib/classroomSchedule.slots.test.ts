import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import { nextSessionSlot } from "./classroomLifecycle";
import { scheduleDatesFrom } from "./classroomSchedule";
import { buildWeeklyOccurrences } from "./seriesTimingChange";

// PIC-99927: Monday + Friday at 05:30 IST (00:00 UTC), as stored by Mongoose.
const SlotDoc = mongoose.model(
  "ScheduleSlotTest",
  new mongoose.Schema({
    daysOfWeek: [{ day: Number, slots: [{ startTime: String, durationMinutes: Number }] }],
  })
);
const doc: any = new SlotDoc({
  daysOfWeek: [
    { day: 1, slots: [{ startTime: "05:30", durationMinutes: 45 }] },
    { day: 5, slots: [{ startTime: "05:30", durationMinutes: 45 }] },
  ],
});
const monday30Nov = new Date("2026-11-30T00:00:00.000Z");

describe("weekly slots read straight off a Mongoose document", () => {
  it("scheduleDatesFrom keeps the class time and lands on the next weekday of the pattern", () => {
    const [slot] = scheduleDatesFrom(doc.daysOfWeek, new Date(monday30Nov.getTime() + 86_400_000), 1, 60);
    expect(slot.startTime).toBe("05:30");
    expect(slot.durationMinutes).toBe(45);
    // Fri 4 Dec 05:30 IST - not Mon 7 Dec, a week after the last class.
    expect(slot.scheduledFor.toISOString()).toBe("2026-12-04T00:00:00.000Z");
  });

  it("buildWeeklyOccurrences alternates Monday and Friday", () => {
    const keys = buildWeeklyOccurrences(doc.daysOfWeek, "2026-12-01", 4, new Date("2026-11-01T00:00:00Z")).map((o) => o.dateKey);
    expect(keys).toEqual(["2026-12-04", "2026-12-07", "2026-12-11", "2026-12-14"]);
  });

  it("a topic-continuation extra goes on the next pattern slot, not a repeat of the last gap", () => {
    const classroom = {
      daysOfWeek: doc.daysOfWeek,
      generatedSessions: [
        { scheduledFor: new Date("2026-12-28T00:00:00Z"), startTime: "05:30", durationMinutes: 45 },
        { scheduledFor: new Date("2027-01-04T00:00:00Z"), startTime: "05:30", durationMinutes: 45 },
      ],
    };
    const next = nextSessionSlot(classroom);
    expect(next?.scheduledFor.toISOString()).toBe("2027-01-08T00:00:00.000Z");
    expect(next?.startTime).toBe("05:30");
  });

  it("with no weekly pattern a continuation extra repeats the last gap", () => {
    const next = nextSessionSlot({
      daysOfWeek: [],
      generatedSessions: [
        { scheduledFor: new Date("2026-12-01T12:30:00Z") },
        { scheduledFor: new Date("2026-12-04T12:30:00Z") },
      ],
    });
    expect(next?.scheduledFor.toISOString()).toBe("2026-12-07T12:30:00.000Z");
  });
});
