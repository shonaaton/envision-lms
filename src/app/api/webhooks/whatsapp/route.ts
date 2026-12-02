import crypto from "crypto";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/db";
import { findWhatsAppUserByPhone, normalizeWhatsAppNumber } from "@/lib/whatsappAutomation";
import { handlePromotionalOptOutText } from "@/lib/messagingOptOut";
import { handleDemoLeadButtonReply } from "@/lib/demoLeadWhatsApp";
import { handleNurtureButtonReply } from "@/lib/demoNurture";
import { handleOfflineLeadButtonReply } from "@/lib/offlineLeads";
import { WhatsAppMessage } from "@/models/WhatsApp";
import { whatsAppDeliveryUpdate } from "@/lib/whatsappDeliveryStatus";
import { recordTemplateStatusWebhook } from "@/lib/whatsappTemplateLibrary";
import { syncCampaignDelivery } from "@/lib/whatsappCampaignDelivery";

export const dynamic = "force-dynamic";

function verifySignature(rawBody: string, signature: string | null) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return true;
  if (!signature?.startsWith("sha256=")) return false;
  const expected = `sha256=${crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

const MEDIA_TYPES = ["image", "video", "audio", "voice", "document", "sticker"] as const;

// Media arrives as `{ type: "image", image: { id, mime_type, caption } }`. Keep the id and the
// caption so the inbox can stream the file back from Meta instead of printing "[image]".
function mediaPart(message: any) {
  for (const type of MEDIA_TYPES) {
    const part = message?.[type];
    if (part && typeof part === "object" && (part.id || part.link)) return { type, part };
  }
  return null;
}

function messageText(message: any) {
  if (message.type === "text") return typeof message.text === "string" ? message.text : String(message.text?.body || "");
  if (message.type === "button") return String(message.button?.text || message.button?.payload || "");
  if (message.type === "interactive") return String(message.interactive?.button_reply?.title || message.interactive?.list_reply?.title || "");
  if (message.type === "reaction") return String(message.reaction?.emoji || "");
  if (message.type === "location") {
    const location = message.location || {};
    return String(location.name || location.address || `${location.latitude ?? ""}, ${location.longitude ?? ""}`);
  }
  if (message.type === "contacts") {
    return (message.contacts || []).map((contact: any) => String(contact?.name?.formatted_name || "")).filter(Boolean).join(", ");
  }
  const media = mediaPart(message);
  if (media) return String(media.part.caption || media.part.filename || "");
  return `[${message.type || "message"}]`;
}

function parseWhatsAppTimestamp(value: unknown) {
  if (!value) return new Date();
  if (typeof value === "number") return new Date(value < 10_000_000_000 ? value * 1000 : value);
  const raw = String(value || "").trim();
  if (/^\d+$/.test(raw)) {
    const numeric = Number(raw);
    return new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric);
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function normalizeWebhookPayload(payload: any) {
  if (Array.isArray(payload?.entry)) return payload;
  if (Array.isArray(payload?.messages) || Array.isArray(payload?.statuses)) {
    return {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: payload.contacts || [],
                messages: payload.messages || [],
                statuses: payload.statuses || [],
              },
            },
          ],
        },
      ],
    };
  }
  if (payload?.direction === "inbound" && payload?.from && (payload?.waMessageId || payload?.providerMessageId || payload?.id)) {
    const text = typeof payload.text === "string" ? { body: payload.text } : payload.text;
    const waId = String(payload.waId || payload.from || "");
    return {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: {
                  phone_number_id: payload.phoneNumberId || payload.phone_number_id || "",
                },
                contacts: payload.contacts || [{ wa_id: waId, profile: { name: payload.profileName || payload.contactName || "" } }],
                messages: [
                  {
                    from: waId,
                    id: String(payload.waMessageId || payload.providerMessageId || payload.id || ""),
                    timestamp: payload.timestamp,
                    text,
                    type: payload.type || "text",
                    ...payload,
                  },
                ],
                statuses: [],
              },
            },
          ],
        },
      ],
    };
  }
  if (payload?.from && payload?.id && payload?.type) {
    return {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: payload.contacts || [],
                messages: [payload],
                statuses: [],
              },
            },
          ],
        },
      ],
    };
  }
  if (payload?.status && payload?.id) {
    return {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: payload.contacts || [],
                messages: [],
                statuses: [payload],
              },
            },
          ],
        },
      ],
    };
  }
  return payload;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && token && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    return new Response(challenge || "", { status: 200 });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const forwardSecret = process.env.WHATSAPP_N8N_FORWARD_SECRET;
  if (forwardSecret && req.headers.get("x-lms-whatsapp-secret") !== forwardSecret) {
    return NextResponse.json({ error: "Invalid forwarding secret" }, { status: 401 });
  }
  if (!verifySignature(rawBody, req.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const payload = normalizeWebhookPayload(JSON.parse(rawBody || "{}"));
  await dbConnect();

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      await recordTemplateStatusWebhook(entry, change);
      const value = change.value || {};
      const contacts = new Map((value.contacts || []).map((contact: any) => [String(contact.wa_id || ""), contact]));

      for (const status of value.statuses || []) {
        const change = whatsAppDeliveryUpdate(status);
        if (change) { await WhatsAppMessage.updateOne(change.filter, change.update); await syncCampaignDelivery(String(status.id)); }
      }

      for (const message of value.messages || []) {
        const metaMessageId = String(message.id || message.waMessageId || message.providerMessageId || "");
        if (!metaMessageId) continue;
        const waId = String(message.from || "");
        const phoneNumber = normalizeWhatsAppNumber(waId);
        const contact: any = contacts.get(waId) || {};
        const profileName = String(contact.profile?.name || "");
        const matchedUser: any = await findWhatsAppUserByPhone(phoneNumber);
        const media = mediaPart(message);
        const stored = await WhatsAppMessage.updateOne(
          { metaMessageId },
          {
            $setOnInsert: {
              phoneNumber,
              waId,
              contactName: matchedUser?.name || profileName,
              profileName,
              matchedUser: matchedUser?._id,
              direction: "inbound",
              messageType: String(message.type || "text"),
              text: messageText(message),
              status: "received",
              metaMessageId,
              rawPayload: message,
              mediaId: String(media?.part?.id || ""),
              mediaMimeType: String(media?.part?.mime_type || ""),
              mediaFilename: String(media?.part?.filename || ""),
              reactionTargetMessageId: message.type === "reaction" ? String(message.reaction?.message_id || "") : "",
              reactionEmoji: message.type === "reaction" ? String(message.reaction?.emoji || "") : "",
              receivedAt: parseWhatsAppTimestamp(message.timestamp),
            },
          },
          { upsert: true }
        );
        // Only on first delivery: Meta and n8n retry webhooks, and a retried STOP
        // must not send the family a second confirmation.
        // "Confirm call-back" on the new-lead welcome (src/lib/demoLeadWhatsApp.ts). First delivery only.
        let nurtureButton = false;
        if (stored.upsertedCount && (message.type === "button" || message.type === "interactive")) {
          await handleOfflineLeadButtonReply(message).catch((error) => {
            console.error("WhatsApp offline lead button handling failed", { error, phoneNumber });
          });
          await handleDemoLeadButtonReply(message).catch((error) => {
            console.error("WhatsApp demo lead button handling failed", { error, phoneNumber });
          });
          // "Book assessment" / "Stop updates" on the nurture sequence (src/lib/demoNurture.ts).
          nurtureButton = await handleNurtureButtonReply(message).catch((error) => {
            console.error("WhatsApp nurture button handling failed", { error, phoneNumber });
            return false;
          });
        }
        // STOP / START from anyone: one opt-out list per number for every promotional
        // message (src/lib/messagingOptOut.ts). The nurture "Stop updates" tap has
        // already done this and replied, so its button text is not read again.
        if (stored.upsertedCount && !nurtureButton && (message.type === "text" || message.type === "button")) {
          await handlePromotionalOptOutText(phoneNumber, messageText(message)).catch((error) => {
            console.error("WhatsApp opt-out handling failed", { error, phoneNumber });
          });
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
