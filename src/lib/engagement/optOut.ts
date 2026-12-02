import { handlePromotionalOptOutText } from "@/lib/messagingOptOut";

/**
 * STOP / START handling moved to lib/messagingOptOut.ts (2026-12-02), which
 * keeps one opt-out per WhatsApp number for every promotional message and
 * still switches the weekly progress update off on the student accounts.
 */
export { optOutCommand } from "@/lib/messagingOptOutRules";

export async function handleOptOutReply(phoneNumber: string, text: string) {
  return handlePromotionalOptOutText(phoneNumber, text);
}
