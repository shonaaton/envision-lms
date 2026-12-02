import { describe, expect, it } from "vitest";
import { DEMO_FEE_COMFORT, demoLeadTier } from "@/lib/demoRequest";
import { demoRequestSchema } from "@/lib/validation";
import {
  NURTURE_MIN_GAP_MS,
  NURTURE_STEPS,
  nurtureButtonPayloads,
  nurtureDueAt,
  nurtureGreeting,
  nurtureStopsAtStage,
  parseNurturePayload,
  withinSendingWindow,
} from "@/lib/demoNurtureRules";
import { WHATSAPP_TEMPLATE_DEFINITIONS } from "@/lib/whatsappTemplateRegistry";
import { OFF_UNTIL_ENABLED_TEMPLATES } from "@/lib/whatsappAutomationSettings";

const ID = "6560f1a2b3c4d5e6f7a8b9c0";
// 2026-12-02 is a Wednesday; IST is UTC+5:30.
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);

describe("assessment form routing", () => {
  it("offers only two fee answers (the lower-priced option was removed)", () => {
    expect(DEMO_FEE_COMFORT.map((item) => item.value)).toEqual(["comfortable", "understand_first"]);
  });

  it("routes by fee comfort and start timeline", () => {
    expect(demoLeadTier({ feeComfort: "comfortable", startTimeline: "within_30_days" })).toEqual({ tier: "priority", urgent: false });
    expect(demoLeadTier({ feeComfort: "comfortable", startTimeline: "asap" })).toEqual({ tier: "priority", urgent: true });
    expect(demoLeadTier({ feeComfort: "understand_first", startTimeline: "within_7_days" })).toEqual({ tier: "nurture", urgent: true });
    expect(demoLeadTier({ feeComfort: "comfortable", startTimeline: "exploring" })).toEqual({ tier: "long_nurture", urgent: false });
    expect(demoLeadTier({})).toEqual({ tier: "", urgent: false });
  });

  it("requires every qualification answer and the parent confirmation", () => {
    const valid = {
      parentName: "Priya Sharma",
      countryCode: "+91",
      phone: "9000000001",
      childName: "Aarav",
      ageGroup: "16-17",
      childLevel: "full_game",
      goal: "tournaments",
      coachingFormat: "group",
      feeComfort: "understand_first",
      startTimeline: "within_30_days",
      parentConfirmed: true,
    };
    expect(demoRequestSchema.safeParse(valid).success).toBe(true);
    expect(demoRequestSchema.safeParse({ ...valid, parentConfirmed: false }).success).toBe(false);
    expect(demoRequestSchema.safeParse({ ...valid, feeComfort: "lower_price" }).success).toBe(false);
    expect(demoRequestSchema.safeParse({ ...valid, startTimeline: undefined }).success).toBe(false);
  });
});

describe("nurture sequence", () => {
  it("has six messages, each with a registered MARKETING template that starts switched off", () => {
    expect(NURTURE_STEPS).toHaveLength(6);
    for (const step of NURTURE_STEPS) {
      const template: any = WHATSAPP_TEMPLATE_DEFINITIONS.find((item: any) => item.name === step.template);
      expect(template?.category).toBe("MARKETING");
      expect(template?.header?.format).toBe(step.media === "image" ? "IMAGE" : "DOCUMENT");
      expect(template?.variables).toHaveLength(2);
      expect(template?.buttons?.map((button: any) => button.text)).toEqual(["Book assessment", "Stop updates"]);
      expect(OFF_UNTIL_ENABLED_TEMPLATES.has(step.template)).toBe(true);
    }
  });

  it("sends only in the IST daytime window", () => {
    expect(withinSendingWindow(ist("2026-12-02", "07:00")).toISOString()).toBe(ist("2026-12-02", "10:00").toISOString());
    expect(withinSendingWindow(ist("2026-12-02", "15:30")).toISOString()).toBe(ist("2026-12-02", "15:30").toISOString());
    expect(withinSendingWindow(ist("2026-12-02", "21:15")).toISOString()).toBe(ist("2026-12-03", "10:00").toISOString());
  });

  it("times steps from the start, doubles them for long nurture, and keeps a gap after the last send", () => {
    const start = ist("2026-12-02", "11:00");
    expect(nurtureDueAt(0, start, "nurture", null, start)?.toISOString()).toBe(ist("2026-12-02", "14:00").toISOString());
    expect(nurtureDueAt(1, start, "nurture", null, start)?.toISOString()).toBe(ist("2026-12-03", "11:00").toISOString());
    expect(nurtureDueAt(1, start, "long_nurture", null, start)?.toISOString()).toBe(ist("2026-12-04", "11:00").toISOString());
    const lastSent = ist("2026-12-03", "18:00");
    expect(nurtureDueAt(1, start, "nurture", lastSent, start)!.getTime()).toBe(lastSent.getTime() + NURTURE_MIN_GAP_MS);
    expect(nurtureDueAt(6, start, "nurture", null, start)).toBeNull();
  });

  it("sends an overdue step now, not in the past", () => {
    const start = ist("2026-11-20", "11:00");
    const now = ist("2026-12-02", "12:00");
    expect(nurtureDueAt(2, start, "nurture", null, now)?.toISOString()).toBe(now.toISOString());
  });

  it("stops at the later stages", () => {
    expect(nurtureStopsAtStage("demo_taken")).toBe(true);
    expect(nurtureStopsAtStage("offline")).toBe(true);
    expect(nurtureStopsAtStage("qualified")).toBe(false);
    expect(nurtureStopsAtStage(null)).toBe(false);
  });

  it("round-trips its quick-reply payloads and ignores others", () => {
    const payloads = nurtureButtonPayloads(ID);
    expect(parseNurturePayload(payloads.book)).toEqual({ action: "book", leadId: ID });
    expect(parseNurturePayload(payloads.stop)).toEqual({ action: "stop", leadId: ID });
    expect(parseNurturePayload(`demo_cb:${ID}`)).toBeNull();
    expect(parseNurturePayload("nurture_book:not-an-id")).toBeNull();
  });

  it("never greets with an empty value", () => {
    expect(nurtureGreeting({ name: "Priya Sharma", childName: "Aarav Sharma" })).toEqual(["Priya", "Aarav"]);
    expect(nurtureGreeting({})).toEqual(["there", "your child"]);
  });
});
