import { whatsappDigits } from "@/lib/contactEnquiries";
import { dbConnect } from "@/lib/db";
import { DEMO_REQUEST_KIND } from "@/lib/demoRequest";
import { optOutCommand, optOutDigits, optOutPagePath } from "@/lib/messagingOptOutRules";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import { normalizeWhatsAppNumber, normalizeWhatsAppRecipient, whatsAppPhoneVariants } from "@/lib/whatsappAutomation";
import { sendGraphMessage } from "@/lib/whatsappMeta";
import { ContactMessage } from "@/models/ContactMessage";
import { MessagingOptOut, type MessagingOptOutSource } from "@/models/MessagingOptOut";
import { User } from "@/models/User";
import { WhatsAppMessage } from "@/models/WhatsApp";

/**
 * The customer opt-out list (2026-12-02): one answer per WhatsApp number for
 * "no more promotional messages". Every promotional sender asks
 * `isPromotionallyOptedOut` (or `promotionallyOptedOut` for a batch) before
 * sending; the template sender and the Graph sender also refuse a MARKETING
 * template to a number on the list, as a backstop.
 *
 * Setting it also keeps the two older per-record flags in step, so screens
 * that read them stay right: `User.engagementOptOut` (weekly progress update)
 * on every student account behind the number, and `ContactMessage.nurtureOptOutAt`
 * on every demo lead, whose running nurture sequence stops.
 */

function digitsOf(phone?: string, countryCode?: string) {
  return optOutDigits(countryCode ? normalizeWhatsAppRecipient(phone, countryCode) : normalizeWhatsAppNumber(phone));
}

export async function isPromotionallyOptedOut(phone?: string, countryCode?: string) {
  const digits = digitsOf(phone, countryCode);
  if (!digits) return false;
  await dbConnect();
  return Boolean(await MessagingOptOut.exists({ digits, optedOut: true }));
}

/** The numbers in `numbers` (full international digits) that are on the list. */
export async function promotionallyOptedOut(numbers: string[]) {
  const digits = [...new Set(numbers.map((value) => optOutDigits(value)).filter(Boolean))];
  if (!digits.length) return new Set<string>();
  await dbConnect();
  const rows: any[] = await MessagingOptOut.find({ digits: { $in: digits }, optedOut: true }).select("digits").lean();
  return new Set(rows.map((row) => String(row.digits)));
}

export async function optOutRecord(phone?: string, countryCode?: string) {
  const digits = digitsOf(phone, countryCode);
  if (!digits) return null;
  await dbConnect();
  return (await MessagingOptOut.findOne({ digits }).lean()) as any;
}

/**
 * Student accounts behind a number. Siblings share the parent's phone, so all
 * of them count; only accounts whose own dialling code reproduces the exact
 * number, unless a loose match is the one and only account.
 */
async function studentsForDigits(digits: string) {
  const variants = whatsAppPhoneVariants(digits);
  if (!variants.length) return [];
  const candidates: any[] = await User.find({ phone: { $in: variants }, role: "student" }).select("_id name parentName phone countryCode").lean();
  const exact = candidates.filter((user) => normalizeWhatsAppRecipient(user.phone, user.countryCode) === digits);
  return exact.length ? exact : candidates.length === 1 ? candidates : [];
}

async function leadsForDigits(digits: string) {
  const variants = whatsAppPhoneVariants(digits).filter((value) => !value.startsWith("+"));
  if (!variants.length) return [];
  const candidates: any[] = await ContactMessage.find({ kind: DEMO_REQUEST_KIND, phone: { $in: variants } }).select("_id name countryCode phone nurture.status").lean();
  return candidates.filter((lead) => whatsappDigits(lead.countryCode, lead.phone) === digits);
}

export type SetOptOutInput = {
  phone: string;
  countryCode?: string;
  optedOut: boolean;
  via: MessagingOptOutSource;
  byName?: string;
  by?: string;
  note?: string;
  contactName?: string;
};

/**
 * Puts a number on the list or takes it off, and brings the student accounts
 * and demo leads on that number into line. Returns null for a number that is
 * not a valid international number.
 */
export async function setPromotionalOptOut(input: SetOptOutInput) {
  const digits = digitsOf(input.phone, input.countryCode);
  if (!digits) return null;
  await dbConnect();
  const now = new Date();
  const byName = String(input.byName || "").slice(0, 120);
  const note = String(input.note || "").trim().slice(0, 300);
  const [students, leads] = await Promise.all([studentsForDigits(digits), leadsForDigits(digits)]);
  const contactName = String(input.contactName || students[0]?.parentName || students[0]?.name || leads[0]?.name || "").slice(0, 120);
  const previous: any = await MessagingOptOut.findOne({ digits }).select("optedOut").lean();
  const changed = Boolean(previous?.optedOut) !== input.optedOut;

  await MessagingOptOut.updateOne(
    { digits },
    {
      $set: { optedOut: input.optedOut, at: now, via: input.via, byName, note, ...(contactName ? { contactName } : {}) },
      $push: { history: { $each: [{ optedOut: input.optedOut, at: now, via: input.via, byName, note }], $slice: -50 } },
    },
    { upsert: true },
  );

  if (students.length) {
    const ids = students.map((user) => user._id);
    const engagementVia = input.via === "staff" ? "admin" : "whatsapp_stop";
    await User.updateMany(
      { _id: { $in: ids } },
      input.optedOut
        ? { $set: { "engagementOptOut.optedOut": true, "engagementOptOut.at": now, "engagementOptOut.via": engagementVia } }
        : { $set: { "engagementOptOut.optedOut": false, "engagementOptOut.at": now }, $unset: { "engagementOptOut.via": 1 } },
    );
  }

  let nurtureStopped = 0;
  if (leads.length) {
    const ids = leads.map((lead) => lead._id);
    if (input.optedOut) {
      await ContactMessage.updateMany({ _id: { $in: ids }, nurtureOptOutAt: null }, { $set: { nurtureOptOutAt: now } });
      const reason = input.via === "staff" ? `${byName || "staff"} recorded that the parent opted out` : "the parent opted out of promotional messages";
      const stopped = await ContactMessage.updateMany(
        { _id: { $in: ids }, "nurture.status": "active" },
        {
          $set: { "nurture.status": "stopped", "nurture.stoppedAt": now, "nurture.stopReason": reason },
          $unset: { "nurture.nextDueAt": 1, "nurture.claimedAt": 1 },
          $push: { leadLog: { kind: "nurture", text: `Nurture WhatsApp sequence stopped: ${reason}`, by: input.by, byName: byName || "WhatsApp", at: now } },
        },
      );
      nurtureStopped = stopped.modifiedCount;
    } else {
      await ContactMessage.updateMany({ _id: { $in: ids }, nurtureOptOutAt: { $ne: null } }, { $unset: { nurtureOptOutAt: 1 } });
    }
    if (changed) {
      const text = input.optedOut
        ? `Opted out of promotional WhatsApp (${input.via === "staff" ? `set by ${byName || "staff"}` : input.via.replace("_", " ")})${note ? `: ${note}` : ""}.`
        : `Promotional WhatsApp allowed again (${input.via === "staff" ? `set by ${byName || "staff"}` : input.via.replace("_", " ")})${note ? `: ${note}` : ""}.`;
      await ContactMessage.updateMany({ _id: { $in: ids } }, { $push: { leadLog: { kind: "whatsapp", text, by: input.by, byName: byName || "WhatsApp", at: now } } });
    }
  }

  return { digits, optedOut: input.optedOut, changed, students: students.length, leads: leads.length, nurtureStopped };
}

/** The self-service page for this number, as a full link. */
export function optOutPageUrl(digits: string) {
  const base = resolvePublicAppUrl(undefined, { allowRequestHeaders: false }) || "https://envisionchessacademy.com";
  return `${base.replace(/\/$/, "")}${optOutPagePath(digits)}`;
}

/** A free-text WhatsApp reply. Only valid inside the 24-hour window the family's own message opened. */
export async function replyOnWhatsApp(digits: string, body: string, contactName = "", kind = "messaging_opt_out") {
  try {
    const { metaMessageId } = await sendGraphMessage({ to: digits, type: "text", text: { preview_url: false, body } });
    await WhatsAppMessage.create({
      phoneNumber: digits,
      contactName,
      direction: "outbound",
      messageType: "text",
      text: body,
      status: "accepted",
      metaMessageId,
      rawPayload: { sender: "meta", metadata: { automation: kind } },
      sentAt: new Date(),
    }).catch(() => undefined);
    return true;
  } catch (error) {
    console.error("opt-out confirmation failed", error);
    return false;
  }
}

export function optOutConfirmation(optedOut: boolean, digits: string) {
  const link = optOutPageUrl(digits);
  return optedOut
    ? "You will no longer receive promotional messages or weekly progress updates from Envision Chess Academy. Class reminders, schedule changes and fee messages will still come to this number.\n\nReply START at any time to get updates again, or manage this here: " + link
    : "Updates from Envision Chess Academy are switched back on for this number. Reply STOP at any time to turn them off, or manage this here: " + link;
}

/**
 * A "STOP" or "START" typed into WhatsApp, from anyone: a student family, a
 * demo lead or a number we only ever broadcast to. Updates the list (and the
 * accounts and leads behind it) and confirms once in free text, which the
 * family's own message allows.
 */
export async function handlePromotionalOptOutText(phoneNumber: string, text: string) {
  const command = optOutCommand(text);
  if (!command) return null;
  const digits = optOutDigits(normalizeWhatsAppNumber(phoneNumber));
  if (!digits) return { command, changed: false };
  const result = await setPromotionalOptOut({ phone: digits, optedOut: command === "stop", via: "whatsapp_stop", byName: "WhatsApp" });
  if (!result) return { command, changed: false };
  await replyOnWhatsApp(digits, optOutConfirmation(command === "stop", digits));
  return { command, ...result };
}

export type OptOutListFilters = { q?: string; state?: "out" | "in" | "all" };

export async function listMessagingOptOuts(filters: OptOutListFilters = {}) {
  await dbConnect();
  const query: Record<string, unknown> = {};
  if (filters.state !== "all") query.optedOut = filters.state !== "in";
  const q = String(filters.q || "").trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [{ contactName: { $regex: escaped, $options: "i" } }, ...(digits.length >= 4 ? [{ digits: { $regex: digits } }] : [])];
  }
  const [rows, counts] = await Promise.all([
    MessagingOptOut.find(query).sort({ at: -1 }).limit(300).lean(),
    MessagingOptOut.aggregate([{ $group: { _id: "$optedOut", count: { $sum: 1 } } }]),
  ]);
  const count = Object.fromEntries((counts as any[]).map((row) => [String(row._id), row.count]));
  return { rows: rows as any[], optedOut: count.true || 0, optedBackIn: count.false || 0 };
}
