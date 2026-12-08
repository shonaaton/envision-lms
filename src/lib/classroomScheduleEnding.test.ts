import { describe, expect, it } from "vitest";
import {
  topicsNotCovered,
  isNextClassroomFor,
  scheduleEndingState,
  suggestedNextStartDate,
  upcomingClassesLeft,
} from "@/lib/classroomScheduleEnding";

const DAY = 24 * 3600_000;
const now = new Date("2026-12-08T10:00:00Z");
const at = (days: number) => new Date(now.getTime() + days * DAY);

function series(sessions: Array<{ days: number; status?: string }>, extra: Record<string, unknown> = {}) {
  return {
    _id: "c1",
    classroomType: "series",
    status: "scheduled",
    isActive: true,
    batches: [{ _id: "b1" }],
    students: [{ _id: "s1" }],
    generatedSessions: sessions.map((s) => ({ scheduledFor: at(s.days), status: s.status || "scheduled", durationMinutes: 60 })),
    ...extra,
  };
}

const taught = (days: number) => ({ days, status: "completed" });

describe("scheduleEndingState", () => {
  it("is quiet with more than 3 classes left", () => {
    expect(scheduleEndingState(series([taught(-7), { days: 1 }, { days: 8 }, { days: 15 }, { days: 22 }]), now)).toBeNull();
  });

  it("warns at 3 classes left, with the last class date", () => {
    const state = scheduleEndingState(series([taught(-14), taught(-7), { days: 1 }, { days: 8 }, { days: 15 }]), now);
    expect(state).toEqual({ classesLeft: 3, lastClassAt: at(15), topicsUncovered: null });
  });

  it("does not count taught or cancelled classes as left, and ignores a cancelled last date", () => {
    const state = scheduleEndingState(series([taught(-14), taught(-7), { days: 1, status: "cancelled" }, { days: 8 }, { days: 20, status: "cancelled" }]), now);
    expect(state).toEqual({ classesLeft: 1, lastClassAt: at(8), topicsUncovered: null });
  });

  it("still warns for a week after the schedule ran out, then stops", () => {
    expect(scheduleEndingState(series([taught(-30), taught(-20), taught(-10), taught(-3)]), now)?.classesLeft).toBe(0);
    expect(scheduleEndingState(series([taught(-40), taught(-30), taught(-20), taught(-10)]), now)).toBeNull();
  });

  it("skips single, completed, paused, test and short series", () => {
    const ending = [taught(-7), { days: 1 }, { days: 8 }, { days: 15 }];
    expect(scheduleEndingState(series(ending, { classroomType: "single" }), now)).toBeNull();
    expect(scheduleEndingState(series(ending, { status: "completed" }), now)).toBeNull();
    expect(scheduleEndingState(series(ending, { isPaused: true }), now)).toBeNull();
    expect(scheduleEndingState(series(ending, { isTestClassroom: true }), now)).toBeNull();
    expect(scheduleEndingState(series([{ days: 1 }, { days: 8 }]), now)).toBeNull();
  });
});

describe("upcomingClassesLeft", () => {
  it("counts a class that is on right now but not an unmarked one from last week", () => {
    const classroom = series([{ days: -7 }, { days: -0.01 }, { days: 2 }]);
    expect(upcomingClassesLeft(classroom, now)).toBe(2);
  });
});

describe("isNextClassroomFor", () => {
  const ending = series([taught(-7), { days: 1 }, { days: 8 }, { days: 15 }]);
  const last = at(15);

  it("finds a later classroom for the same batch", () => {
    expect(isNextClassroomFor(ending, series([{ days: 22 }], { _id: "c2", batches: ["b1"] }), last)).toBe(true);
  });

  it("ignores another batch, an earlier classroom, itself and a completed one", () => {
    expect(isNextClassroomFor(ending, series([{ days: 22 }], { _id: "c2", batches: ["b2"] }), last)).toBe(false);
    expect(isNextClassroomFor(ending, series([{ days: 10 }], { _id: "c2", batches: ["b1"] }), last)).toBe(false);
    expect(isNextClassroomFor(ending, ending, last)).toBe(false);
    expect(isNextClassroomFor(ending, series([{ days: 22 }], { _id: "c2", status: "completed" }), last)).toBe(false);
  });

  it("matches by student when the classroom has no batch", () => {
    const solo = { ...ending, batches: [] };
    expect(isNextClassroomFor(solo, series([{ days: 22 }], { _id: "c2", batches: [], students: ["s1"] }), last)).toBe(true);
    expect(isNextClassroomFor(solo, series([{ days: 22 }], { _id: "c2", batches: [], students: ["s9"] }), last)).toBe(false);
  });

  it("accepts a single class or a start date after the last class", () => {
    expect(isNextClassroomFor(ending, { _id: "c3", classroomType: "single", batches: ["b1"], classDate: at(20) }, last)).toBe(true);
    expect(isNextClassroomFor(ending, { _id: "c4", classroomType: "series", batches: ["b1"], startDate: at(20), generatedSessions: [] }, last)).toBe(true);
  });
});

it("suggests starting the day after the last class", () => {
  expect(suggestedNextStartDate(at(15))).toEqual(at(16));
});

describe("topicsNotCovered", () => {
  const plan = ["A", "B", "C", "D", "E"].map((topicName, topicOrder) => ({ sessionNumber: topicOrder + 1, topicName, topicOrder }));
  const cls = (topicName: string, days: number, status = "scheduled", summary: any = {}) => ({ topicName, scheduledFor: at(days), status, summary });

  it("is null without a topic plan", () => {
    expect(topicsNotCovered(series([{ days: 1 }]))).toBeNull();
  });

  it("is 0 when the classes left cover the rest of the plan", () => {
    const classroom = { sessionPlan: plan, generatedSessions: [cls("A", -14, "completed"), cls("B", -7, "completed"), cls("C", 1), cls("D", 8), cls("E", 15)] };
    expect(topicsNotCovered(classroom)).toBe(0);
  });

  it("counts topics lost to missed classes and 'continue next class'", () => {
    const classroom = {
      sessionPlan: plan,
      generatedSessions: [
        cls("A", -21, "completed"),
        cls("B", -14, "completed", { topicCompleted: false }), // continued, not finished
        cls("B", -7, "missed"),
        cls("C", 1),
      ],
    };
    // B, D and E are neither taught nor booked.
    expect(topicsNotCovered(classroom)).toBe(3);
  });

  it("flows into the schedule-ending state", () => {
    const classroom = series([taught(-14), taught(-7), { days: 1 }, { days: 8 }], { sessionPlan: plan });
    // Sessions here carry no topic names, so all 5 plan topics are uncovered.
    expect(scheduleEndingState(classroom, now)?.topicsUncovered).toBe(5);
  });
});
