import { describe, expect, it } from "vitest";
import { ASK_COACH_WHATSAPP_MESSAGE_MAX, askCoachMessageText, askCoachTemplates } from "./askCoachWhatsAppRules";
import { getWhatsAppTemplateDefinition, renderWhatsAppTemplatePreview } from "./whatsappTemplateRegistry";
import { defaultTemplateEnabled } from "./whatsappAutomationSettings";

describe("Ask Coach WhatsApp", () => {
  it.each(["instructor", "student"])("names the sender and quotes the message for a %s", (role) => {
    const { withMessage, fallback } = askCoachTemplates(role);
    const preview = renderWhatsAppTemplatePreview(withMessage, ["Shanthosh", "Aarav", "Can I castle here?"]);
    expect(preview).toContain("Aarav");
    expect(preview).toContain("Can I castle here?");
    expect(preview).not.toMatch(/\{\{/);
    expect(getWhatsAppTemplateDefinition(withMessage)?.variables).toHaveLength(3);
    expect(getWhatsAppTemplateDefinition(fallback)?.variables).toHaveLength(2);
    expect(defaultTemplateEnabled(withMessage)).toBe(false);
  });
  it("stays inside Meta's 1024 limit for a long message", () => {
    const text = askCoachMessageText({ body: "x".repeat(3000) }, 4);
    expect(text).toContain("... (+4 more unread)");
    for (const role of ["instructor", "student"]) {
      expect(renderWhatsAppTemplatePreview(askCoachTemplates(role).withMessage, ["n".repeat(80), "s".repeat(80), text]).length).toBeLessThan(1024);
    }
    expect(text.length).toBeLessThan(ASK_COACH_WHATSAPP_MESSAGE_MAX + 40);
  });
  it("describes attachments", () => {
    expect(askCoachMessageText({ body: "", attachments: [{ kind: "image", name: "a.png" }] })).toBe("(Shared an image)");
    expect(askCoachMessageText({ body: "Look", attachments: [{ kind: "image", name: "a.png" }] })).toBe("Look (Shared an image)");
  });
});
