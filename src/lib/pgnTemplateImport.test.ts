import { describe, expect, it } from "vitest";
import { fullTemplateForTopic } from "@/lib/pgnTemplateImport";

const course = { _id: "c1", name: "Masters Plus" };

describe("fullTemplateForTopic", () => {
  it("finds an uploaded template that names the course but carries no id", () => {
    const uploaded = { _id: "t1", title: "Good Bishop vs Bad Bishop - HW", courseName: "Masters Plus", source: { kind: "manual" } };
    expect(fullTemplateForTopic([uploaded], course)).toBe(uploaded);
  });

  it("matches on the course id when both sides have one", () => {
    const sameId = { _id: "t1", course: "c1", courseName: "Old name", source: { kind: "manual" } };
    const otherId = { _id: "t2", course: "c2", courseName: "Masters Plus", source: { kind: "manual" } };
    expect(fullTemplateForTopic([sameId], course)).toBe(sameId);
    expect(fullTemplateForTopic([otherId], course)).toBeUndefined();
  });

  it("ignores templates built from PGNs and templates of other courses", () => {
    const fromPgns = { _id: "t1", course: "c1", courseName: "Masters Plus", source: { kind: "pgn_import" } };
    const otherCourse = { _id: "t2", courseName: "Masters Course", source: { kind: "manual" } };
    expect(fullTemplateForTopic([fromPgns, otherCourse], course)).toBeUndefined();
  });

  it("needs a linked course", () => {
    expect(fullTemplateForTopic([{ courseName: "Masters Plus" }], null)).toBeUndefined();
  });
});
