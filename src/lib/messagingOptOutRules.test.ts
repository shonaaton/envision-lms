import { describe, expect, it } from "vitest";
import {
  digitsFromOptOutToken,
  isPromotionalTemplate,
  maskOptOutNumber,
  optOutCommand,
  optOutDigits,
  optOutPagePath,
  optOutToken,
} from "@/lib/messagingOptOutRules";
import { NURTURE_STEPS } from "@/lib/demoNurtureRules";

describe("customer opt-out rules", () => {
  it("reads stop and start replies, and nothing else", () => {
    for (const text of ["STOP", "stop", " Stop. ", "Stop updates", "UNSUBSCRIBE", "opt-out", "Stop all!"]) expect(optOutCommand(text)).toBe("stop");
    for (const text of ["START", "start", "Subscribe", "opt in"]) expect(optOutCommand(text)).toBe("start");
    for (const text of ["please stop the class tomorrow", "Book assessment", "", "stopped"]) expect(optOutCommand(text)).toBeNull();
  });

  it("blocks only promotional templates", () => {
    for (const step of NURTURE_STEPS) expect(isPromotionalTemplate(step.template)).toBe(true);
    expect(isPromotionalTemplate("review_request_farewell")).toBe(true);
    expect(isPromotionalTemplate("whatsapp_verification_code")).toBe(false);
    expect(isPromotionalTemplate("unknown_template")).toBe(false);
    expect(isPromotionalTemplate("unknown_template", "MARKETING")).toBe(true);
  });

  it("keys numbers by full international digits", () => {
    expect(optOutDigits("+91 98312 48613")).toBe("919831248613");
    expect(optOutDigits("0091 9831248613")).toBe("919831248613");
    expect(optOutDigits("12345")).toBe("");
    expect(maskOptOutNumber("919831248613")).toBe("+91 ••••••8613");
  });

  it("signs the self-service link so other numbers cannot be walked", () => {
    const token = optOutToken("919831248613");
    expect(digitsFromOptOutToken(token)).toBe("919831248613");
    expect(optOutPagePath("919831248613")).toBe(`/unsubscribe/whatsapp/${token}`);
    const [, sig] = token.split(".");
    expect(digitsFromOptOutToken(`919831248614.${sig}`)).toBe("");
    expect(digitsFromOptOutToken("919831248613")).toBe("");
    expect(digitsFromOptOutToken("not-a-token")).toBe("");
  });
});
