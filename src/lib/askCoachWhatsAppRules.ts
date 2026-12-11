import { attachmentSummary } from "@/lib/askCoachAttachmentRules";

const ROLES_NEEDING_COACH_ACTION = ["instructor", "admin", "sub-admin"];

/** Meta caps a whole template body at 1024 characters; long messages continue in the portal. */
export const ASK_COACH_WHATSAPP_MESSAGE_MAX = 500;

/**
 * `withMessage` names the sender and quotes the message. `fallback` is the older
 * approved template, used until the new one is switched on in the WhatsApp workspace.
 */
export function askCoachTemplates(recipientRole: unknown) {
  return ROLES_NEEDING_COACH_ACTION.includes(String(recipientRole || "").toLowerCase())
    ? { withMessage: "ask_coach_message_coach", fallback: "ask_coach_action_required" }
    : { withMessage: "ask_coach_message_student", fallback: "ask_coach_unread" };
}

/** The message as one WhatsApp value: attachments described, long text cut, other unread ones counted. */
export function askCoachMessageText(
  message: { body?: string; attachments?: any[] },
  otherUnread = 0
) {
  const summary = message.attachments?.length ? attachmentSummary(message.attachments) : "";
  const text = [String(message.body || "").trim(), summary && `(${summary})`].filter(Boolean).join(" ");
  // By code point, so an emoji at the cut is never split in half.
  const characters = Array.from(text);
  const cut = characters.length > ASK_COACH_WHATSAPP_MESSAGE_MAX
    ? `${characters.slice(0, ASK_COACH_WHATSAPP_MESSAGE_MAX).join("").trimEnd()}...`
    : text;
  return otherUnread > 0 ? `${cut} (+${otherUnread} more unread)` : cut;
}
