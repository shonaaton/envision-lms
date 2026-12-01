import { describe, expect, it } from "vitest";
import { moduleLabel, moduleMatches, roleMatches } from "./activityTrackerShared";

describe("activity tracker modules", () => {
  it.each([
    ["classroom.session.rescheduled", "Rescheduling"],
    ["classroom.series.rescheduled", "Rescheduling"],
    ["demo.booking.time_changed", "Rescheduling"],
    ["classroom.coach.reassigned", "Substitution"],
    ["demo.booking.coach_changed", "Substitution"],
    ["retention.family_call.logged", "Retention"],
    ["retention.flag.resolved", "Retention"],
    ["retention.tournament_details.mark_sent", "Tournament Details"],
    ["task.complete", "Tasks"],
    ["leave.approve", "Leave"],
    ["feedback.approve", "Monthly Feedback"],
    ["class_monitor.submitted", "Class Monitor"],
    ["ptm.approve", "PTM"],
    ["tournament.edited", "Tournaments"],
    ["tournament.game.berserk", "Chess Practice"],
    ["tournament.joined", "Chess Practice"],
    ["classroom.session.cancelled", "Classrooms"],
    ["fees.invoice.created", "Fees"],
  ])("%s -> %s", (type, label) => {
    expect(moduleLabel(type)).toBe(label);
  });

  it("module filter is first-match, so Retention excludes tournament details", () => {
    expect(moduleMatches("retention", "retention.tournament_details.mark_sent")).toBe(false);
    expect(moduleMatches("tournament_details", "retention.tournament_details.mark_sent")).toBe(true);
  });

  it("staff role filter covers admins and sub-admins", () => {
    expect(roleMatches("staff", ["sub-admin"])).toBe(true);
    expect(roleMatches("sub-admin", ["admin"])).toBe(false);
    expect(roleMatches("", ["student"])).toBe(true);
  });
});
