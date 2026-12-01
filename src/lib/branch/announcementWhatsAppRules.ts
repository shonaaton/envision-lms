/**
 * How a branch announcement becomes a WhatsApp template, and how Meta's
 * template status reads on the Messages screen. Pure: tested in
 * announcementWhatsAppRules.test.ts.
 *
 * Each announcement is its own template with fixed text (no variables), so
 * Meta reviews exactly what families will read. Body limit is Meta's 1,024.
 */

export const ANNOUNCEMENT_BODY_LIMIT = 1024;

export type AnnouncementWhatsAppStatus = "not_submitted" | "pending" | "approved" | "rejected" | "sending" | "sent";

/** `bowbazar_announcement_20261201_<announcement id>`: Meta names are lowercase, digits and underscores, unique per account. */
export function announcementTemplateName(branch: string, date: Date, announcementId: string) {
  const day = date.toISOString().slice(0, 10).replace(/-/g, "");
  const tail = String(announcementId).toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${branch}_announcement_${day}_${tail}`;
}

export function announcementTemplateBody(title: string, message: string) {
  const tidy = (value: string) =>
    value
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, " ")
      .replace(/[  ]{5,}/g, "    ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  return `*${tidy(title)}*\n\n${tidy(message)}`;
}

export function announcementTemplateFooter(branchLabel: string) {
  return `Envision Chess Academy, ${branchLabel} centre`.slice(0, 60);
}

/** What stops this announcement going out as a template, or "" when it can. */
export function announcementWhatsAppProblem(title: string, message: string) {
  const body = announcementTemplateBody(title, message);
  if (/[{}]/.test(body)) return "WhatsApp messages can't contain { or }. Remove them, or untick Send on WhatsApp.";
  if (body.length > ANNOUNCEMENT_BODY_LIMIT) {
    return `For WhatsApp, the title and message together must fit in ${ANNOUNCEMENT_BODY_LIMIT} characters (now ${body.length}). Shorten it, or untick Send on WhatsApp.`;
  }
  return "";
}

/**
 * Meta's template status as the announcement shows it. Sending and sent are
 * the announcement's own steps after approval, so they are never derived here.
 */
export function whatsappStatusFromTemplate(templateStatus: unknown): Exclude<AnnouncementWhatsAppStatus, "sending" | "sent"> {
  const status = String(templateStatus || "").toUpperCase();
  if (status === "APPROVED") return "approved";
  if (["REJECTED", "DISABLED", "PAUSED", "DELETED", "PENDING_DELETION"].includes(status)) return "rejected";
  if (status === "SUBMISSION_FAILED" || status === "DRAFT" || !status) return "not_submitted";
  return "pending"; // PENDING, IN_APPEAL, SUBMITTING, SUBMISSION_UNKNOWN, LIMIT_EXCEEDED...
}

/** Plain-words reason for a template Meta won't let us send. */
export function rejectionText(templateStatus: unknown, reason: unknown) {
  const status = String(templateStatus || "").toUpperCase();
  const given = String(reason || "").trim();
  const readable = given && given !== "NONE" ? given.replace(/_/g, " ").toLowerCase() : "";
  if (status === "PAUSED") return readable || "Meta paused this template (low quality rating).";
  if (status === "DISABLED") return readable || "Meta disabled this template.";
  if (status === "DELETED" || status === "PENDING_DELETION") return "The template was deleted in WhatsApp Manager.";
  return readable || "Meta did not give a reason.";
}

export type SendCounts = { sent: number; failed: number; unconfirmed: number; noPhone: number; sameFamily: number };

export function tallySends(states: string[]): SendCounts {
  const counts: SendCounts = { sent: 0, failed: 0, unconfirmed: 0, noPhone: 0, sameFamily: 0 };
  for (const state of states) {
    if (state === "sent") counts.sent += 1;
    else if (state === "failed") counts.failed += 1;
    else if (state === "no_phone") counts.noPhone += 1;
    else if (state === "same_family") counts.sameFamily += 1;
    else counts.unconfirmed += 1; // unconfirmed, or a claim a crash left in processing
  }
  return counts;
}
