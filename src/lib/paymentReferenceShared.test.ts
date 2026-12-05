import { describe, expect, it } from "vitest";
import { comparableReference, escapeRegex, isCheckableReference } from "./paymentReferenceShared";

describe("payment reference reuse check", () => {
  it("compares references without spaces or case", () => {
    expect(comparableReference(" 6306 5028 4669 ")).toBe("630650284669");
    expect(comparableReference("axis12ab")).toBe("AXIS12AB");
  });

  it("skips placeholders that many payments share", () => {
    expect(isCheckableReference(comparableReference("cash"))).toBe(false);
    expect(isCheckableReference(comparableReference("12"))).toBe(false);
    expect(isCheckableReference(comparableReference("RECORDED"))).toBe(false);
    expect(isCheckableReference(comparableReference("630650284669"))).toBe(true);
  });

  it("escapes references used inside a regex", () => {
    expect(new RegExp(`^${escapeRegex("UTR(1).2")}$`).test("UTR(1).2")).toBe(true);
  });
});
