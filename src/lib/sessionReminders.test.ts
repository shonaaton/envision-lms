import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { syncDemoSession } from "@/lib/demoClassroom";
import { trackMovedSessions } from "@/lib/sessionReminders";
import { Classroom } from "@/models/Classroom";

const sent = ["starting_t30", "starting_t10", "coach_missing"];
const at = (day: string) => new Date(`${day}T02:30:00Z`);

describe("reminders of a class that moves", () => {
  it("clears only the classes whose start changed, on real Mongoose sessions", () => {
    const classroom: any = new Classroom({
      title: "PIC-1",
      generatedSessions: [
        { _id: new mongoose.Types.ObjectId(), sessionNumber: 1, topicName: "Taught", scheduledFor: at("2026-12-23"), notifiedKinds: sent },
        { _id: new mongoose.Types.ObjectId(), sessionNumber: 2, topicName: "Missed", scheduledFor: at("2026-12-30"), notifiedKinds: sent },
      ],
    });
    const clear = trackMovedSessions(classroom.generatedSessions);
    classroom.generatedSessions[1].scheduledFor = at("2027-01-06");
    clear(classroom.generatedSessions);
    expect([...classroom.generatedSessions[0].notifiedKinds]).toEqual(sent);
    expect([...classroom.generatedSessions[1].notifiedKinds]).toEqual([]);
  });

  it("keeps the flags when a class is saved with the same time", () => {
    const sessions = [{ _id: "a", scheduledFor: at("2026-12-30"), notifiedKinds: sent }];
    const clear = trackMovedSessions(sessions);
    sessions[0].scheduledFor = at("2026-12-30");
    clear(sessions);
    expect(sessions[0].notifiedKinds).toEqual(sent);
  });

  it("gives a rescheduled demo its own reminders", () => {
    const classroom = { generatedSessions: [{ _id: "d", status: "scheduled", scheduledFor: at("2026-12-30"), notifiedKinds: sent }] };
    syncDemoSession(classroom, { start: at("2027-01-02"), startTimeLabel: "08:00", durationMinutes: 45 });
    expect(classroom.generatedSessions).toHaveLength(1);
    expect(classroom.generatedSessions[0].notifiedKinds).toEqual([]);
  });
});
