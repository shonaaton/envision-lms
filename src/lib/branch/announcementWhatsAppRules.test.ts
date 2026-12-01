import { describe, expect, it } from "vitest";
import { validateTemplateDraft } from "@/lib/whatsappTemplateRules";
import {
  ANNOUNCEMENT_BODY_LIMIT,
  announcementTemplateBody,
  announcementTemplateFooter,
  announcementTemplateName,
  announcementWhatsAppProblem,
  rejectionText,
  tallySends,
  whatsappStatusFromTemplate,
} from "./announcementWhatsAppRules";

describe("announcement templates", () => {
  it("names each announcement uniquely in Meta's alphabet", () => {
    const name = announcementTemplateName("bowbazar", new Date("2026-12-01T05:00:00Z"), "665f1c2e9b1d4a0012ABCDEF");
    expect(name).toBe("bowbazar_announcement_20261201_665f1c2e9b1d4a0012abcdef");
    expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it("builds a body and footer the library's own validator accepts", () => {
    const body = announcementTemplateBody("Centre closed Friday", "No class on Friday.\r\n\r\n\r\n\r\nSee you\tMonday.");
    expect(body).toBe("*Centre closed Friday*\n\nNo class on Friday.\n\nSee you Monday.");
    const draft = validateTemplateDraft({ name: "bowbazar_announcement_20261201_abcdef", language: "en", category: "UTILITY", body, footer: announcementTemplateFooter("Bowbazar") });
    expect(draft.error).toBeUndefined();
    expect(draft.draft?.variables).toEqual([]);
  });

  it("refuses braces and over-long messages for WhatsApp", () => {
    expect(announcementWhatsAppProblem("Fees", "Pay {{1}} now")).toMatch(/\{/);
    expect(announcementWhatsAppProblem("Fees", "x".repeat(ANNOUNCEMENT_BODY_LIMIT))).toMatch(/1024/);
    expect(announcementWhatsAppProblem("Fees", "Pay by the 10th.")).toBe("");
  });
});

describe("status from Meta", () => {
  it("maps Meta template states onto the announcement", () => {
    expect(whatsappStatusFromTemplate("APPROVED")).toBe("approved");
    expect(whatsappStatusFromTemplate("PENDING")).toBe("pending");
    expect(whatsappStatusFromTemplate("SUBMISSION_UNKNOWN")).toBe("pending");
    expect(whatsappStatusFromTemplate("REJECTED")).toBe("rejected");
    expect(whatsappStatusFromTemplate("PAUSED")).toBe("rejected");
    expect(whatsappStatusFromTemplate("SUBMISSION_FAILED")).toBe("not_submitted");
  });

  it("says why in plain words", () => {
    expect(rejectionText("REJECTED", "INVALID_FORMAT")).toBe("invalid format");
    expect(rejectionText("REJECTED", "NONE")).toBe("Meta did not give a reason.");
    expect(rejectionText("PAUSED", "")).toMatch(/paused/);
  });

  it("tallies family results, counting a stuck claim as unconfirmed", () => {
    expect(tallySends(["sent", "sent", "failed", "no_phone", "same_family", "processing", "unconfirmed"])).toEqual({ sent: 2, failed: 1, unconfirmed: 2, noPhone: 1, sameFamily: 1 });
  });
});
