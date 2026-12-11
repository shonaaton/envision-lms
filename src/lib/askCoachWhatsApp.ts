import { askCoachMessageText, askCoachTemplates } from "@/lib/askCoachWhatsAppRules";
import { sendWhatsAppAutomationTemplate, type WhatsAppAutomationRecipient } from "@/lib/whatsappAutomationEvents";
import { AskCoachMessage } from "@/models/AskCoach";
import { User } from "@/models/User";

/** Tells a coach or student about a chat message, with who wrote it and what it says. */
export async function sendAskCoachWhatsApp(input: {
  user: WhatsAppAutomationRecipient;
  recipientRole?: unknown;
  senderName?: string;
  messageText?: string;
  metadata?: Record<string, unknown>;
}) {
  const templates = askCoachTemplates(input.recipientRole);
  const names = [input.user.name || "there", input.senderName || "the academy"];
  if (input.messageText) {
    const result = await sendWhatsAppAutomationTemplate({
      user: input.user,
      templateName: templates.withMessage,
      bodyParameters: [...names, input.messageText],
      metadata: input.metadata,
    });
    if (result.debug?.reason !== "whatsapp_template_automation_disabled") return result;
  }
  return sendWhatsAppAutomationTemplate({
    user: input.user,
    templateName: templates.fallback,
    bodyParameters: names,
    metadata: input.metadata,
  });
}

/**
 * The newest of these messages the recipient has not read, ready for WhatsApp,
 * or null when all are read. Read from the message itself at send time, so
 * reminder rows keep holding no message text or sender name.
 */
export async function latestUnreadAskCoachMessage(messageIds: unknown[], recipientId: unknown) {
  const filter = {
    _id: { $in: messageIds },
    status: "sent",
    readBy: { $not: { $elemMatch: { user: recipientId } } },
  } as any;
  const unread = await AskCoachMessage.countDocuments(filter);
  if (!unread) return null;
  const message: any = await AskCoachMessage.findOne(filter)
    .sort({ createdAt: -1 })
    .select("body attachments sender")
    .lean();
  if (!message) return null;
  const sender: any = await User.findById(message.sender).select("name username").lean();
  return {
    unread,
    senderName: String(sender?.name || sender?.username || ""),
    messageText: askCoachMessageText(message, unread - 1),
  };
}
