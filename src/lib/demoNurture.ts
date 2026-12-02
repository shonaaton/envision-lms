import "server-only";

import { resolvePublicAppUrl } from "@/lib/appUrl";
import { contactDisplayPhone, whatsappDigits } from "@/lib/contactEnquiries";
import { dbConnect } from "@/lib/db";
import { DEMO_REQUEST_KIND, SUBMITTED_DEMO_REQUEST, demoLeadStageLabel } from "@/lib/demoRequest";
import {
  NURTURE_MEDIA_BASE_PATH,
  NURTURE_START_EXPIRES_MS,
  NURTURE_STEPS,
  nurtureButtonPayloads,
  nurtureDueAt,
  nurtureGreeting,
  nurtureStopsAtStage,
  parseNurturePayload,
  type NurtureStep,
} from "@/lib/demoNurtureRules";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { isPromotionallyOptedOut, optOutPageUrl, setPromotionalOptOut } from "@/lib/messagingOptOut";
import { raiseNurtureBookTask } from "@/lib/tasks/taskTriggers";
import { normalizeWhatsAppNumber, sanitizeWhatsAppParameter } from "@/lib/whatsappAutomation";
import { isWhatsAppAutomationTemplateEnabled } from "@/lib/whatsappAutomationSettings";
import { sendGraphMessage } from "@/lib/whatsappMeta";
import { renderWhatsAppTemplatePreview } from "@/lib/whatsappTemplateRegistry";
import { ContactMessage } from "@/models/ContactMessage";
import { DemoNurtureSetting } from "@/models/DemoNurtureSetting";
import { Notification } from "@/models/Fee";
import { User } from "@/models/User";
import { WhatsAppMessage } from "@/models/WhatsApp";

/**
 * Sends the WhatsApp nurture sequence (rules and timing: demoNurtureRules.ts).
 *
 * - `enrolDemoLeadInNurture` starts it: automatically for form leads routed as
 *   nurture / long nurture when they are announced, or by hand from the CRM.
 * - the minute job (`processDueDemoNurture`) sends each due step, claimed
 *   first so a step goes once, and only while the campaign switch is on.
 * - it stops by itself when the lead reaches Demo taken / Converted / Lost /
 *   Offline, when the parent taps Book assessment or Stop updates, replies
 *   STOP, or when Meta refuses a send. A step whose template is switched off is
 *   skipped (noted), so one unapproved template does not hold up the rest.
 *
 * Every send is written to the WhatsApp inbox and the lead's history.
 */

const CANONICAL_SITE = "https://envisionchessacademy.com";

function siteUrl() {
  const url = resolvePublicAppUrl(undefined, { allowRequestHeaders: false });
  return url && !url.includes("localhost") ? url : CANONICAL_SITE;
}

export type NurtureSettings = {
  enabled: boolean;
  includePriority: boolean;
  media: Record<string, { url: string; filename: string; uploadedAt: string; byName: string }>;
  updatedByName: string;
};

export async function getNurtureSettings(): Promise<NurtureSettings> {
  await dbConnect();
  const row: any = await DemoNurtureSetting.findOne({ key: "default" }).lean();
  const media: NurtureSettings["media"] = {};
  const entries = row?.media instanceof Map ? Array.from(row.media.entries()) : Object.entries(row?.media || {});
  for (const [key, value] of entries as Array<[string, any]>) {
    if (value?.url) media[key] = { url: String(value.url), filename: String(value.filename || ""), uploadedAt: value.uploadedAt ? new Date(value.uploadedAt).toISOString() : "", byName: String(value.byName || "") };
  }
  return { enabled: Boolean(row?.enabled), includePriority: Boolean(row?.includePriority), media, updatedByName: String(row?.updatedByName || "") };
}

export async function updateNurtureSettings(change: { enabled?: boolean; includePriority?: boolean }, byName: string) {
  await dbConnect();
  await DemoNurtureSetting.updateOne({ key: "default" }, { $set: { ...change, updatedByName: byName } }, { upsert: true });
}

export async function setNurtureStepMedia(stepKey: string, media: { url: string; filename: string } | null, byName: string) {
  await dbConnect();
  const path = `media.${stepKey}`;
  await DemoNurtureSetting.updateOne(
    { key: "default" },
    media ? { $set: { [path]: { ...media, uploadedAt: new Date(), byName }, updatedByName: byName } } : { $unset: { [path]: 1 }, $set: { updatedByName: byName } },
    { upsert: true },
  );
}

/** The public link Meta fetches for a step's image or PDF: the uploaded one, else the default file. */
export function nurtureMediaLink(step: NurtureStep, settings: Pick<NurtureSettings, "media">) {
  const uploaded = settings.media[step.key]?.url;
  const path = uploaded || `${NURTURE_MEDIA_BASE_PATH}/${step.defaultFile}`;
  return /^https?:\/\//.test(path) ? path : `${siteUrl()}${path}`;
}

function log(text: string, byName: string, by?: string) {
  return { kind: "nurture", text, by, byName, at: new Date() };
}

/**
 * Starts the sequence for a lead. Never restarts one that is running or has
 * finished, unless `restart` (the CRM's "Restart"), and never for a parent who
 * asked to stop. Returns a reason when it did not start. Never throws.
 */
export async function enrolDemoLeadInNurture(leadId: unknown, byName: string, options: { restart?: boolean; by?: string } = {}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await dbConnect();
    const lead: any = await ContactMessage.findOne({ _id: leadId, kind: DEMO_REQUEST_KIND }).select("leadStage leadTier nurture nurtureOptOutAt phone countryCode").lean();
    if (!lead) return { ok: false, error: "Lead not found." };
    if (lead.nurtureOptOutAt) return { ok: false, error: "The parent asked to stop these messages." };
    // A new enquiry from a number that opted out earlier: remember it on this lead too.
    if (await isPromotionallyOptedOut(whatsappDigits(lead.countryCode, lead.phone))) {
      await ContactMessage.updateOne({ _id: lead._id }, { $set: { nurtureOptOutAt: new Date() } });
      return { ok: false, error: "This number opted out of promotional WhatsApp messages." };
    }
    if (nurtureStopsAtStage(lead.leadStage)) return { ok: false, error: `The lead is at ${demoLeadStageLabel(lead.leadStage)}.` };
    if (lead.nurture?.status === "active" && !options.restart) return { ok: false, error: "The sequence is already running." };
    if (lead.nurture?.status && !options.restart) return { ok: false, error: "The sequence has already run for this lead." };
    const now = new Date();
    const nextDueAt = nurtureDueAt(0, now, lead.leadTier, null, now);
    await ContactMessage.updateOne(
      { _id: lead._id },
      {
        $set: { nurture: { status: "active", startedAt: now, startedByName: byName, nextStep: 0, nextDueAt, sent: [] } },
        $push: { leadLog: log(`${options.restart ? "Nurture WhatsApp sequence restarted" : "Nurture WhatsApp sequence started"} (${NURTURE_STEPS.length} messages).`, byName, options.by) },
      },
    );
    return { ok: true };
  } catch (error) {
    console.error("[demo-nurture] could not start", String(leadId), error);
    return { ok: false, error: "Could not start the sequence." };
  }
}

export async function stopDemoLeadNurture(leadId: unknown, reason: string, byName: string, by?: string) {
  await dbConnect();
  const now = new Date();
  const result = await ContactMessage.updateOne(
    { _id: leadId, "nurture.status": "active" },
    {
      $set: { "nurture.status": "stopped", "nurture.stoppedAt": now, "nurture.stopReason": reason.slice(0, 200) },
      $unset: { "nurture.nextDueAt": 1, "nurture.claimedAt": 1 },
      $push: { leadLog: log(`Nurture WhatsApp sequence stopped: ${reason}`, byName, by) },
    },
  );
  return result.modifiedCount > 0;
}

async function logOutbound(lead: any, recipient: string, step: NurtureStep, values: string[], mediaLink: string, result: { metaMessageId?: string; error?: string }) {
  try {
    await WhatsAppMessage.create({
      phoneNumber: normalizeWhatsAppNumber(recipient),
      contactName: String(lead.name || ""),
      direction: "outbound",
      messageType: "template",
      text: renderWhatsAppTemplatePreview(step.template, values),
      templateName: step.template,
      templateLanguage: "en",
      status: result.metaMessageId ? "accepted" : "failed",
      metaMessageId: result.metaMessageId || undefined,
      error: result.error || "",
      rawPayload: { sender: "meta", metadata: { automation: "demo_nurture", leadId: String(lead._id), step: step.key, media: mediaLink }, templateVariables: values },
      sentAt: new Date(),
    });
  } catch (error) {
    console.error("[demo-nurture] inbox log failed", String(lead._id), error);
  }
}

/** Sends one step to a lead with Meta. Throws Meta's error. */
async function deliverStep(lead: any, step: NurtureStep, settings: NurtureSettings) {
  const recipient = whatsappDigits(lead.countryCode, lead.phone);
  if (!recipient) throw new Error("This lead has no WhatsApp number.");
  const values = nurtureGreeting(lead).map((value) => sanitizeWhatsAppParameter(value) || "there");
  const link = nurtureMediaLink(step, settings);
  const payloads = nurtureButtonPayloads(String(lead._id));
  const header =
    step.media === "document"
      ? { type: "document", document: { link, filename: settings.media[step.key]?.filename || step.documentName || "Envision Chess Academy.pdf" } }
      : { type: "image", image: { link } };
  try {
    const { metaMessageId } = await sendGraphMessage({
      to: recipient,
      type: "template",
      template: {
        name: step.template,
        language: { code: "en" },
        components: [
          { type: "header", parameters: [header] },
          { type: "body", parameters: values.map((text) => ({ type: "text", text })) },
          { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: payloads.book }] },
          { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: payloads.stop }] },
        ],
      },
    });
    await logOutbound(lead, recipient, step, values, link, { metaMessageId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "WhatsApp send failed");
    await logOutbound(lead, recipient, step, values, link, { error: message });
    throw new Error(message);
  }
}

/**
 * Sends the lead's due step, if it is still due and nobody else has claimed it.
 * Returns what happened, for the job's summary.
 */
export async function sendDueNurtureStep(leadId: unknown, settings: NurtureSettings, now = new Date()): Promise<"sent" | "skipped" | "stopped" | "failed" | "none"> {
  const stale = new Date(now.getTime() - 10 * 60_000);
  const lead: any = await ContactMessage.findOneAndUpdate(
    { _id: leadId, "nurture.status": "active", "nurture.nextDueAt": { $lte: now }, $or: [{ "nurture.claimedAt": null }, { "nurture.claimedAt": { $lt: stale } }] },
    { $set: { "nurture.claimedAt": now } },
    { new: true },
  ).lean();
  if (!lead) return "none";

  if (nurtureStopsAtStage(lead.leadStage)) {
    await stopDemoLeadNurture(lead._id, `lead moved to ${demoLeadStageLabel(lead.leadStage)}`, "System");
    return "stopped";
  }
  if (lead.nurtureOptOutAt || (await isPromotionallyOptedOut(whatsappDigits(lead.countryCode, lead.phone)))) {
    await stopDemoLeadNurture(lead._id, "the parent asked to stop these messages", "System");
    return "stopped";
  }
  const index = Number(lead.nurture.nextStep) || 0;
  const step = NURTURE_STEPS[index];
  if (!step) {
    await ContactMessage.updateOne({ _id: lead._id }, { $set: { "nurture.status": "completed" }, $unset: { "nurture.nextDueAt": 1, "nurture.claimedAt": 1 } });
    return "none";
  }
  const startedAt = new Date(lead.nurture.startedAt || lead.createdAt);
  if (index === 0 && now.getTime() - startedAt.getTime() > NURTURE_START_EXPIRES_MS) {
    await stopDemoLeadNurture(lead._id, "it waited more than 3 weeks for the campaign to be switched on", "System");
    return "stopped";
  }

  const sentList: any[] = lead.nurture.sent || [];
  const lastSent = [...sentList].reverse().find((entry) => entry.ok);
  const advance = async (entry: Record<string, unknown>, text: string) => {
    const next = index + 1;
    const lastSentAt = entry.ok ? now : lastSent?.at ? new Date(lastSent.at) : null;
    const nextDueAt = nurtureDueAt(next, startedAt, lead.leadTier, lastSentAt, now);
    await ContactMessage.updateOne(
      { _id: lead._id },
      {
        $set: nextDueAt ? { "nurture.nextStep": next, "nurture.nextDueAt": nextDueAt } : { "nurture.nextStep": next, "nurture.status": "completed" },
        $unset: { "nurture.claimedAt": 1, ...(nextDueAt ? {} : { "nurture.nextDueAt": 1 }) },
        $push: { "nurture.sent": entry, leadLog: log(text, "System") },
      },
    );
  };

  if (!(await isWhatsAppAutomationTemplateEnabled(step.template))) {
    await advance({ step: step.key, at: now, ok: false, skipped: true, byName: "System" }, `Nurture message ${index + 1} (${step.title}) skipped: its template is switched off.`);
    return "skipped";
  }
  try {
    await deliverStep(lead, step, settings);
    await advance({ step: step.key, at: now, ok: true, byName: "System" }, `Nurture WhatsApp ${index + 1} of ${NURTURE_STEPS.length} sent: ${step.title}.`);
    return "sent";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[demo-nurture] step not sent", String(lead._id), step.key, message);
    await ContactMessage.updateOne({ _id: lead._id }, { $push: { "nurture.sent": { step: step.key, at: now, ok: false, error: message.slice(0, 300), byName: "System" } } });
    // A refused number stays refused: stop rather than retry every minute. The CRM can restart it.
    await stopDemoLeadNurture(lead._id, `WhatsApp refused message ${index + 1}: ${message.slice(0, 120)}`, "System");
    return "failed";
  }
}

/** Every minute: send whichever steps are due, while the campaign is switched on. */
export async function processDueDemoNurture(now = new Date()) {
  await dbConnect();
  const settings = await getNurtureSettings();
  const summary = { sent: 0, skipped: 0, stopped: 0, failed: 0 };
  if (!settings.enabled) return { ...summary, off: true };
  const due: any[] = await ContactMessage.find({ kind: DEMO_REQUEST_KIND, ...SUBMITTED_DEMO_REQUEST, "nurture.status": "active", "nurture.nextDueAt": { $lte: now } })
    .sort({ "nurture.nextDueAt": 1 })
    .limit(25)
    .select("_id")
    .lean();
  for (const lead of due) {
    const result = await sendDueNurtureStep(lead._id, settings, now).catch(() => "failed" as const);
    if (result !== "none") summary[result] += 1;
  }
  return summary;
}

/** The CRM's "Send next now": the next step at once, whatever its timing, if the campaign switch is on. */
export async function sendNextNurtureStepNow(leadId: unknown, byName: string) {
  await dbConnect();
  const settings = await getNurtureSettings();
  if (!settings.enabled) return { ok: false as const, error: "The nurture campaign is switched off. An admin can switch it on under Nurture campaign." };
  const lead: any = await ContactMessage.findOne({ _id: leadId }).select("nurture").lean();
  if (lead?.nurture?.status !== "active") return { ok: false as const, error: "The sequence is not running for this lead. Start it first." };
  const now = new Date();
  await ContactMessage.updateOne({ _id: leadId }, { $set: { "nurture.nextDueAt": now }, $push: { leadLog: log("Next nurture message sent by hand.", byName) } });
  const result = await sendDueNurtureStep(leadId, settings, now);
  if (result === "sent") return { ok: true as const };
  if (result === "skipped") return { ok: false as const, error: "That message's template is switched off in the WhatsApp workspace, so it was skipped." };
  if (result === "failed") return { ok: false as const, error: "WhatsApp refused the message. See the lead's history." };
  return { ok: false as const, error: "Nothing was sent: the sequence stopped (see the lead's history)." };
}

// ---------------------------------------------------------------------------
// Replies from the parent
// ---------------------------------------------------------------------------

async function replyText(lead: any, body: string) {
  const to = whatsappDigits(lead.countryCode, lead.phone);
  await sendGraphMessage({ to, type: "text", text: { preview_url: false, body } })
    .then(({ metaMessageId }) =>
      WhatsAppMessage.create({
        phoneNumber: normalizeWhatsAppNumber(to),
        contactName: String(lead.name || ""),
        direction: "outbound",
        messageType: "text",
        text: body,
        status: "accepted",
        metaMessageId,
        rawPayload: { sender: "meta", metadata: { automation: "demo_nurture", leadId: String(lead._id) } },
        sentAt: new Date(),
      }),
    )
    .catch((error) => console.error("[demo-nurture] reply not sent", String(lead._id), error));
}

/** Tells the owner (bell + email) and gives them a call task: the parent wants the assessment. */
async function notifyOwnerOfBooking(lead: any) {
  await raiseNurtureBookTask(lead).catch((error) => console.error("[demo-nurture] task not raised", String(lead._id), error));
  const owner: any = lead.salesOwner ? await User.findById(lead.salesOwner).select("_id name email isActive").lean() : null;
  if (!owner || owner.isActive === false) return;
  const leadId = String(lead._id);
  const href = `/sales/leads?lead=${leadId}`;
  const name = String(lead.name || "A parent");
  const title = `${name} tapped Book assessment on WhatsApp`;
  const lines = [
    `${name} wants to book ${lead.childName ? `${lead.childName}'s` : "their child's"} chess assessment. Please call them to fix a time.`,
    "",
    `Number: ${contactDisplayPhone(lead.countryCode, lead.phone)}`,
    lead.preferredTime ? `Time they gave to call: ${lead.preferredTime}` : "",
  ].filter((line, index) => line || index === 1);
  const dedupKey = `demo_nurture_book:${leadId}`;
  const inserted = await Notification.updateOne(
    { user: owner._id, "metadata.dedupKey": dedupKey },
    { $setOnInsert: { user: owner._id, type: "demo_nurture_book", title: title.slice(0, 200), message: lines.join("\n").slice(0, 1000), metadata: { href, dedupKey, leadId } } },
    { upsert: true },
  ).catch(() => null);
  if (!inserted?.upsertedCount || !owner.email) return;
  await sendAutomationEmail({
    to: owner.email,
    subject: title.slice(0, 200),
    message: [`Hello ${owner.name || "there"},`, "", ...lines].join("\n"),
    actionLabel: "Open the lead",
    metadata: { kind: "demo_nurture_book", href, dedupKey, leadId },
  }).catch((error) => console.error("[demo-nurture] owner email failed", leadId, error));
}

/** A quick-reply tap from the webhook. Returns true when it was a nurture button. First delivery only. */
export async function handleNurtureButtonReply(message: any) {
  const payload = message?.type === "button" ? message.button?.payload : message?.type === "interactive" ? message.interactive?.button_reply?.id : "";
  const parsed = parseNurturePayload(payload);
  if (!parsed) return false;
  await dbConnect();
  const now = new Date();
  const lead: any = await ContactMessage.findOne({ _id: parsed.leadId, kind: DEMO_REQUEST_KIND }).lean();
  if (!lead) return true;
  const [parent] = nurtureGreeting(lead);

  if (parsed.action === "stop") {
    await ContactMessage.updateOne({ _id: lead._id }, { $set: { nurtureOptOutAt: now } });
    await stopDemoLeadNurture(lead._id, "the parent tapped Stop updates", "WhatsApp");
    // The button stops every promotional message to this number, not just this sequence.
    const optOut = await setPromotionalOptOut({ phone: lead.phone, countryCode: lead.countryCode, optedOut: true, via: "whatsapp_button", byName: "WhatsApp", contactName: lead.name });
    const manage = optOut ? `\n\nReply START if you change your mind, or manage this here: ${optOutPageUrl(optOut.digits)}` : "";
    await replyText(lead, `Thank you, ${parent}. You will not receive any more programme updates or offers from us. If you have a question, just reply here.${manage}`);
    return true;
  }

  const first = await ContactMessage.updateOne(
    { _id: lead._id, "nurture.bookTappedAt": null },
    { $set: { "nurture.bookTappedAt": now }, $push: { leadLog: log("Parent tapped Book assessment on a nurture WhatsApp.", "WhatsApp") } },
  );
  if (!first.modifiedCount) return true;
  await stopDemoLeadNurture(lead._id, "the parent tapped Book assessment", "WhatsApp");
  await notifyOwnerOfBooking(lead);
  const who = String(lead.salesOwnerName || "").trim().split(/\s+/)[0];
  await replyText(lead, `Thank you, ${parent}! ${who ? `${who} from our team` : "Our team"} will call you shortly to fix a time for the assessment. ♟️`);
  return true;
}

/** Leads on this WhatsApp number, matched exactly (country code + national number). */
// ---------------------------------------------------------------------------
// The campaign page's numbers
// ---------------------------------------------------------------------------

export async function nurtureCampaignStats() {
  await dbConnect();
  const base = { kind: DEMO_REQUEST_KIND, ...SUBMITTED_DEMO_REQUEST };
  const [byStatus, perStep, booked, optedOut] = await Promise.all([
    ContactMessage.aggregate([{ $match: { ...base, "nurture.status": { $ne: null } } }, { $group: { _id: "$nurture.status", count: { $sum: 1 } } }]),
    ContactMessage.aggregate([
      { $match: { ...base, "nurture.sent.0": { $exists: true } } },
      { $unwind: "$nurture.sent" },
      { $group: { _id: { step: "$nurture.sent.step", ok: "$nurture.sent.ok", skipped: "$nurture.sent.skipped" }, count: { $sum: 1 } } },
    ]),
    ContactMessage.countDocuments({ ...base, "nurture.bookTappedAt": { $ne: null } }),
    ContactMessage.countDocuments({ ...base, nurtureOptOutAt: { $ne: null } }),
  ]);
  const status = Object.fromEntries((byStatus as any[]).map((row) => [row._id, row.count])) as Record<string, number>;
  const steps = Object.fromEntries(NURTURE_STEPS.map((step) => [step.key, { sent: 0, skipped: 0, failed: 0 }])) as Record<string, { sent: number; skipped: number; failed: number }>;
  for (const row of perStep as any[]) {
    const target = steps[row._id.step];
    if (!target) continue;
    if (row._id.ok) target.sent += row.count;
    else if (row._id.skipped) target.skipped += row.count;
    else target.failed += row.count;
  }
  return { active: status.active || 0, completed: status.completed || 0, stopped: status.stopped || 0, booked, optedOut, steps };
}

/**
 * The guide's funnel (section 7), for form leads that answered the new
 * questions: verified parent, price-qualified, slot chosen, demo taken, paid.
 */
export async function assessmentFormFunnel() {
  await dbConnect();
  const base = { kind: DEMO_REQUEST_KIND, ...SUBMITTED_DEMO_REQUEST, feeComfort: { $ne: null } };
  const [total, verified, priceQualified, slot, attended, converted, tiers] = await Promise.all([
    ContactMessage.countDocuments(base),
    ContactMessage.countDocuments({ ...base, whatsappVerifiedAt: { $ne: null } }),
    ContactMessage.countDocuments({ ...base, feeComfort: "comfortable" }),
    ContactMessage.countDocuments({ ...base, demoSlotAt: { $ne: null } }),
    ContactMessage.countDocuments({ ...base, leadStage: { $in: ["demo_taken", "converted"] } }),
    ContactMessage.countDocuments({ ...base, leadStage: "converted" }),
    ContactMessage.aggregate([{ $match: base }, { $group: { _id: "$leadTier", count: { $sum: 1 } } }]),
  ]);
  return { total, verified, priceQualified, slot, attended, converted, tiers: Object.fromEntries((tiers as any[]).map((row) => [row._id || "none", row.count])) as Record<string, number> };
}
