import { describe, expect, it } from "vitest";
import { feedbackEmailHtml, feedbackEmailSubject, feedbackEmailText } from "@/lib/feedback/feedbackEmail";

const view = {
  month: "2026-09",
  tier: "intermediate",
  studentName: "Aarav <script>",
  coachName: "Priya Sen",
  courseName: "Intermediate Tactics",
  levelName: "Level 2",
  stats: { classesScheduled: 8, classesAttended: 7, topicsCovered: ["Forks & pins"] },
  ratings: { tactics: 4, calculation: 3, endgames: 2, planning: 3, effort: 5 },
  highlights: ["Spots forks and pins in games"],
  focusAreas: ["King and pawn endgames"],
  parentNote: "Keep solving puzzles daily",
};

describe("parent feedback email", () => {
  it("escapes values and greets the parent", () => {
    const html = feedbackEmailHtml(view, { parentName: "Mrs Rao", portalUrl: "https://envisionchessacademy.com/feedback?month=2026-09" });
    expect(html).not.toContain("<script>");
    expect(html).toContain("Aarav &lt;script&gt;");
    expect(html).toContain("Dear Mrs Rao");
    expect(html).toContain("September 2026");
    expect(html).toContain("Forks &amp; pins");
    expect(html).toContain("Very good");
  });

  it("shows the student's photo, or an initials badge in their colour", () => {
    const withPhoto = feedbackEmailHtml(view, { studentPhotoUrl: "https://envisionchessacademy.com/uploads/profiles/avatar-1.jpg" });
    expect(withPhoto).toContain('src="https://envisionchessacademy.com/uploads/profiles/avatar-1.jpg"');
    const withoutPhoto = feedbackEmailHtml({ ...view, studentName: "Riya Das" }, { studentColor: "#2563eb" });
    expect(withoutPhoto).toContain("background:#2563eb");
    expect(withoutPhoto).toContain(">RD<");
    // Only https photos: a crafted value never becomes an image source.
    const crafted = feedbackEmailHtml(view, { studentPhotoUrl: 'javascript:alert(1)" onerror="x' });
    expect(crafted).not.toContain("javascript:");
  });

  it("sums the month up from the average rating", () => {
    const html = feedbackEmailHtml({ ...view, ratings: { tactics: 5, calculation: 5, endgames: 5, planning: 4, effort: 5 } }, {});
    expect(html).toContain("An outstanding month for Aarav");
    expect(html).toContain("4.8");
  });

  it("has a readable subject and plain-text version", () => {
    expect(feedbackEmailSubject(view)).toBe("Aarav's chess progress report - September 2026");
    const text = feedbackEmailText(view, { parentName: "Mrs Rao" });
    expect(text).toContain("Classes attended: 7 of 8");
    expect(text).toContain("Tactics: Very good");
  });
});
