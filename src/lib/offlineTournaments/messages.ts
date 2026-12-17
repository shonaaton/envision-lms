import "server-only";

import { ACADEMY_DEFAULTS, ACADEMY_LOGO_URL } from "@/lib/branding";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { sendWhatsAppAutomationTemplate } from "@/lib/whatsappAutomationEvents";
import { formatDob, formatEventDate } from "@/lib/offlineTournaments/config";
import { publicBaseUrl, type OfflineRegistrationView, type OfflineTournamentView } from "@/lib/offlineTournaments/service";
import { OfflineTournament, OfflineTournamentRegistration } from "@/models/OfflineTournament";

/**
 * What one offline tournament registration sends:
 *  - the player: a branded confirmation email (details, the organisers' notes,
 *    the WhatsApp group button) and the `offline_tournament_registered`
 *    WhatsApp template (off until Meta approves it and it is switched on);
 *  - the organisers (the event's notify emails): the "New registration
 *    received" email with the seat count and a link to the screenshot.
 * All best-effort: a failed message never undoes the registration.
 */

export const OFFLINE_TOURNAMENT_WHATSAPP_TEMPLATE = "offline_tournament_registered";

const BRAND = "#5a1372";
const BRAND_DARK = "#3d0c4e";
const ACCENT = "#fde75a";
const INK = "#1f1330";
const MUTED = "#6b5a78";
const LINE = "#ece3f2";
const SOFT = "#faf6fd";

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function firstName(name: string) {
  return String(name || "").trim().split(/\s+/)[0] || "there";
}

function whenLine(event: OfflineTournamentView) {
  return [formatEventDate(event.date), event.venue, event.reportingTime ? `Reporting ${event.reportingTime}` : ""].filter(Boolean).join(" - ");
}

/** The organisers' notes as paragraphs; lines starting with "-" or "*" become bullets. */
function notesHtml(text: string) {
  const blocks: string[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) blocks.push(`<ul style="margin:0 0 12px;padding-left:20px">${bullets.join("")}</ul>`);
    bullets = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) bullets.push(`<li style="margin:0 0 6px">${escapeHtml(bullet[1])}</li>`);
    else {
      flush();
      blocks.push(`<p style="margin:0 0 10px">${escapeHtml(line)}</p>`);
    }
  }
  flush();
  return blocks.join("");
}

function shell(input: { label: string; title: string; subtitle: string; body: string }) {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f4eef8;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid ${LINE}">
  <tr><td align="center" style="background:${BRAND};background-image:linear-gradient(135deg,${BRAND} 0%,${BRAND_DARK} 100%);padding:24px 28px 22px">
    <img src="${ACADEMY_LOGO_URL}" alt="${escapeHtml(ACADEMY_DEFAULTS.academyName)}" height="34" style="display:block;height:34px;border:0;margin:0 auto" />
    ${input.label ? `<div style="display:inline-block;margin-top:14px;padding:4px 12px;border-radius:999px;background:${ACCENT};color:${BRAND_DARK};font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase">${escapeHtml(input.label)}</div>` : ""}
    <div style="padding-top:12px;font-size:24px;line-height:30px;font-weight:800;color:#ffffff">${escapeHtml(input.title)}</div>
    <div style="padding-top:6px;font-size:13px;color:#e9d9f2">${escapeHtml(input.subtitle)}</div>
  </td></tr>
  <tr><td style="height:5px;background:${ACCENT};font-size:0;line-height:0">&nbsp;</td></tr>
  ${input.body}
  <tr><td align="center" style="background:${BRAND_DARK};padding:20px 28px;color:#e9d9f2;font-size:12px;line-height:19px">
    <div style="color:${ACCENT};font-weight:800;font-size:14px">${escapeHtml(ACADEMY_DEFAULTS.academyName)}</div>
    Empower Your Chess Vision<br/>
    <a href="${escapeHtml(publicBaseUrl())}" style="color:#e9d9f2">${escapeHtml(publicBaseUrl().replace(/^https?:\/\//, ""))}</a>
  </td></tr>
</table>
</td></tr>
</table>`;
}

function detailRows(rows: { label: string; value: string; href?: string }[]) {
  return rows
    .filter((row) => row.value)
    .map(
      (row) => `<tr>
        <td style="padding:10px 14px;border-bottom:1px solid ${LINE};font-size:11px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:${BRAND};width:38%;vertical-align:top">${escapeHtml(row.label)}</td>
        <td style="padding:10px 14px;border-bottom:1px solid ${LINE};font-size:14px;color:${INK}">${row.href ? `<a href="${escapeHtml(row.href)}" style="color:${BRAND};font-weight:700">${escapeHtml(row.value)}</a>` : escapeHtml(row.value)}</td>
      </tr>`
    )
    .join("");
}

function playerRows(event: OfflineTournamentView, reg: OfflineRegistrationView, screenshotUrl?: string) {
  return [
    { label: "Player name", value: reg.name },
    { label: "Email", value: reg.email, href: `mailto:${reg.email}` },
    { label: "WhatsApp", value: `${reg.countryCode} ${reg.phone}`, href: `https://wa.me/${reg.countryCode.replace(/\D/g, "")}${reg.phone}` },
    { label: "Date of birth", value: formatDob(reg.dob) },
    { label: "Category", value: reg.category },
    { label: "FIDE ID", value: reg.fideId, href: reg.fideId ? `https://ratings.fide.com/profile/${reg.fideId}` : undefined },
    { label: "FIDE rating", value: reg.fideRating == null ? "" : String(reg.fideRating) },
    { label: "Lunch", value: reg.lunch },
    { label: "Branch", value: reg.branch },
    ...reg.answers.map((item) => ({ label: item.question, value: item.type === "date" ? formatDob(item.answer) : item.answer })),
    { label: "Entry fee", value: event.entryFee > 0 ? `Rs. ${event.entryFee}` : "" },
    { label: "Payment screenshot", value: screenshotUrl ? "View screenshot" : "", href: screenshotUrl },
  ];
}

/** A highlighted box for a staff message (a resend note or a rejection reason). */
function messageBox(title: string, text: string, tone: "brand" | "red" = "brand") {
  if (!text.trim()) return "";
  const colours = tone === "red" ? { bg: "#fdf0f0", border: "#f5c2c2", bar: "#b42318", head: "#b42318" } : { bg: SOFT, border: LINE, bar: BRAND, head: BRAND };
  return `<tr><td style="padding:22px 28px 0"><div style="background:${colours.bg};border:1px solid ${colours.border};border-left:4px solid ${colours.bar};border-radius:12px;padding:14px 18px">
    <div style="font-size:12px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:${colours.head};padding-bottom:6px">${escapeHtml(title)}</div>
    <div style="font-size:15px;line-height:23px;color:${INK}">${notesHtml(text)}</div>
  </div></td></tr>`;
}

export type PlayerStage = "received" | "confirmed";

/** Paid entries are confirmed only once staff verify the payment; free ones at once. */
export function playerStage(reg: OfflineRegistrationView): PlayerStage {
  return reg.paymentStatus === "verified" || reg.paymentStatus === "not_needed" ? "confirmed" : "received";
}

export function participantEmailHtml(event: OfflineTournamentView, reg: OfflineRegistrationView, note = "", stage: PlayerStage = playerStage(reg)) {
  const confirmed = stage === "confirmed";
  const group = confirmed && event.whatsappGroupLink
    ? `<tr><td align="center" style="padding:20px 28px 0">
        <a href="${escapeHtml(event.whatsappGroupLink)}" style="display:inline-block;background:#1f8f4e;color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:800;font-size:14px">Join the tournament WhatsApp group</a>
        <div style="padding-top:6px;font-size:12px;color:${MUTED}">All updates, pairings and announcements are shared there.</div>
      </td></tr>`
    : "";
  const custom = confirmed && event.confirmationMessage
    ? `<tr><td style="padding:20px 28px 0"><div style="background:${SOFT};border:1px solid ${LINE};border-left:4px solid ${BRAND};border-radius:12px;padding:16px 18px;font-size:14px;line-height:22px;color:${INK}">${notesHtml(event.confirmationMessage)}</div></td></tr>`
    : "";
  const notes = event.description
    ? `<tr><td style="padding:20px 28px 0"><div style="font-size:15px;font-weight:800;color:${BRAND};padding-bottom:8px">Tournament details</div><div style="font-size:14px;line-height:22px;color:${INK}">${notesHtml(event.description)}</div></td></tr>`
    : "";
  const intro = confirmed
    ? `Your registration for the <b>${escapeHtml(event.title)}</b> is confirmed.${event.entryFee > 0 ? " Your payment has been verified." : ""}`
    : `Thank you for registering for the <b>${escapeHtml(event.title)}</b>. ${
        reg.screenshot ? "We have received your form and payment screenshot." : `We have received your form. Please keep the entry fee of Rs. ${event.entryFee} ready.`
      } The organisers will check your payment, and <b>you will get your confirmation email, with the tournament WhatsApp group link, once it is verified.</b>`;
  const body = `
  <tr><td style="padding:24px 28px 0">
    <div style="font-size:15px;line-height:23px;color:${INK}">Dear ${escapeHtml(firstName(reg.name))},</div>
    <div style="padding-top:8px;font-size:15px;line-height:23px;color:${INK}">${intro}</div>
  </td></tr>
  <tr><td align="center" style="padding:18px 28px 0">
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${SOFT};border:1px solid ${LINE};border-radius:14px"><tr><td align="center" style="padding:12px 28px">
      <div style="font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:${MUTED}">Registration number</div>
      <div style="font-size:30px;font-weight:900;color:${BRAND}">#${reg.regNo}</div>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:18px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border:1px solid ${LINE};border-radius:12px;overflow:hidden">
      ${detailRows([{ label: "When", value: whenLine(event) }, ...(event.venueMapUrl ? [{ label: "Location", value: "Open in Google Maps", href: event.venueMapUrl }] : []), ...playerRows(event, reg)])}
    </table>
  </td></tr>
  ${group}
  ${custom}
  ${notes}
  <tr><td style="padding:22px 28px 24px;font-size:14px;line-height:22px;color:${INK}">
    ${confirmed ? "We look forward to a wonderful day of chess." : "Thank you for your patience."}<br/><b style="color:${BRAND}">${escapeHtml(ACADEMY_DEFAULTS.academyName)}</b>
  </td></tr>`;
  return shell({ label: confirmed ? "Registration confirmed" : "Registration received", title: event.title, subtitle: whenLine(event), body: messageBox("Message from the organisers", note) + body });
}

/** To the player when staff reject their payment, with the reason they wrote. */
export function paymentRejectedEmailHtml(event: OfflineTournamentView, reg: OfflineRegistrationView, reason: string, editUrl: string, note = "") {
  const pay = event.entryFee > 0 && event.upiId
    ? `If you need to pay again, the entry fee is <b>Rs. ${event.entryFee}</b> to UPI ID <b>${escapeHtml(event.upiId)}</b>${event.upiName ? ` (${escapeHtml(event.upiName)})` : ""}. Then open your form below, correct anything needed, upload the new payment screenshot and submit it again.`
    : "Open your form below, correct anything needed and submit it again.";
  const body = `
  <tr><td style="padding:24px 28px 0">
    <div style="font-size:15px;line-height:23px;color:${INK}">Dear ${escapeHtml(firstName(reg.name))},</div>
    <div style="padding-top:8px;font-size:15px;line-height:23px;color:${INK}">We could not accept the payment for your registration <b>#${reg.regNo}</b> for the <b>${escapeHtml(event.title)}</b>.</div>
  </td></tr>
  ${messageBox("Reason", reason, "red")}
  <tr><td style="padding:18px 28px 0;font-size:15px;line-height:23px;color:${INK}">
    ${pay} Your registration stays on our list while you do this, but it may be cancelled if the payment is not sorted out before the event.
  </td></tr>
  <tr><td align="center" style="padding:20px 28px 0">
    <a href="${escapeHtml(editUrl)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:800;font-size:14px">Edit my form and submit again</a>
    <div style="padding-top:6px;font-size:12px;color:${MUTED}">This link is only for you. Please don't share it.</div>
  </td></tr>
  ${messageBox("Message from the organisers", note)}
  <tr><td style="padding:22px 28px 24px;font-size:14px;line-height:22px;color:${INK}">
    Thank you,<br/><b style="color:${BRAND}">${escapeHtml(ACADEMY_DEFAULTS.academyName)}</b>
  </td></tr>`;
  return shell({ label: "Payment not accepted", title: event.title, subtitle: whenLine(event), body });
}

/** The organisers' copy of a message staff sent to a player (rejection or resend). */
export function staffCopyEmailHtml(input: { event: OfflineTournamentView; reg: OfflineRegistrationView; heading: string; reasonTitle: string; reason: string; byName: string; adminUrl: string; screenshotUrl: string }) {
  const { event, reg } = input;
  const body = `
  <tr><td style="padding:22px 28px 0">
    <div style="font-size:18px;font-weight:800;color:${BRAND}">${escapeHtml(input.heading)}</div>
    <div style="padding-top:4px;font-size:13px;color:${MUTED}">#${reg.regNo} ${escapeHtml(reg.name)}${input.byName ? ` - by ${escapeHtml(input.byName)}` : ""}</div>
  </td></tr>
  ${input.reason.trim() ? messageBox(input.reasonTitle, input.reason, input.reasonTitle === "Reason" ? "red" : "brand") : `<tr><td style="padding:12px 28px 0;font-size:14px;color:${MUTED}">No note was added.</td></tr>`}
  <tr><td style="padding:18px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border:1px solid ${LINE};border-radius:12px;overflow:hidden">
      ${detailRows(playerRows(event, reg, input.screenshotUrl))}
    </table>
  </td></tr>
  <tr><td align="center" style="padding:20px 28px 26px">
    <a href="${escapeHtml(input.adminUrl)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:800;font-size:14px">Open participants list</a>
  </td></tr>`;
  return shell({ label: "Organisers' copy", title: event.title, subtitle: whenLine(event), body });
}

export function adminEmailHtml(event: OfflineTournamentView, reg: OfflineRegistrationView, adminUrl: string, screenshotUrl: string, heading = "New registration received") {
  const full = event.seatsLeft <= 0;
  const toVerify = reg.paymentStatus === "pending";
  const verifyBox = toVerify
    ? `<tr><td style="padding:16px 28px 0"><div style="background:#fff8e1;border:1px solid #f5dd8c;border-left:4px solid #d4a106;border-radius:12px;padding:14px 18px;font-size:14px;line-height:22px;color:${INK}">
        <b>Please verify this payment.</b> Check the payment screenshot${reg.screenshot ? "" : " (none was uploaded)"} and press <b>Verify</b> in the LMS, or <b>Reject</b> with a reason. The player gets their confirmation email and the WhatsApp group link only after you verify.
      </div></td></tr>`
    : "";
  const body = `
  <tr><td style="padding:22px 28px 0">
    <div style="font-size:18px;font-weight:800;color:${BRAND}">${escapeHtml(heading)}</div>
    <div style="padding-top:2px;font-size:12px;color:${MUTED}">${escapeHtml(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hourCycle: "h12" }).format(new Date(reg.createdAt || Date.now())))}</div>
  </td></tr>
  <tr><td style="padding:16px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr>
      <td width="50%" align="center" style="background:${SOFT};border:1px solid ${LINE};border-radius:12px;padding:12px">
        <div style="font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:${MUTED}">Registration</div>
        <div style="font-size:26px;font-weight:900;color:${BRAND}">#${reg.regNo} <span style="font-size:13px;font-weight:600;color:${MUTED}">(${event.seatsTaken} of ${event.seats} seats)</span></div>
      </td>
      <td width="12"></td>
      <td width="50%" align="center" style="background:${SOFT};border:1px solid ${LINE};border-radius:12px;padding:12px">
        <div style="font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:${MUTED}">Seats left</div>
        <div style="font-size:26px;font-weight:900;color:${full ? "#b42318" : BRAND}">${event.seatsLeft}</div>
      </td>
    </tr></table>
  </td></tr>
  ${verifyBox}
  ${full ? `<tr><td style="padding:12px 28px 0"><div style="background:#fde8e8;border:1px solid #f5c2c2;border-radius:10px;padding:10px 14px;font-size:13px;font-weight:700;color:#b42318">All ${event.seats} seats are filled - the form has been closed automatically.</div></td></tr>` : ""}
  <tr><td style="padding:16px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border:1px solid ${LINE};border-radius:12px;overflow:hidden">
      ${detailRows(playerRows(event, reg, screenshotUrl))}
    </table>
  </td></tr>
  <tr><td align="center" style="padding:20px 28px 24px">
    <a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:800;font-size:14px">${toVerify ? "Check payment &amp; verify" : "Open participants list"}</a>
  </td></tr>`;
  return shell({ label: event.tagline, title: event.title, subtitle: whenLine(event), body });
}

function participantText(event: OfflineTournamentView, reg: OfflineRegistrationView, stage: PlayerStage = playerStage(reg)) {
  const confirmed = stage === "confirmed";
  return [
    `Dear ${firstName(reg.name)},`,
    "",
    confirmed
      ? `Your registration for the ${event.title} is confirmed. Your registration number is #${reg.regNo}.`
      : `Thank you for registering for the ${event.title} (#${reg.regNo}). The organisers will check your payment; you will get your confirmation email once it is verified.`,
    `When: ${whenLine(event)}`,
    confirmed && event.whatsappGroupLink ? `Join the tournament WhatsApp group: ${event.whatsappGroupLink}` : "",
    "",
    confirmed ? event.confirmationMessage : "",
    "",
    ACADEMY_DEFAULTS.academyName,
  ]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function safe<T>(label: string, run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    console.error(`[offline-tournaments] ${label} failed`, error);
    return null;
  }
}

function staffLinks(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  const base = publicBaseUrl();
  return {
    adminUrl: `${base}/admin/offline-tournaments/${event.id}`,
    verifyUrl: `${base}/admin/offline-tournaments/${event.id}?show=pending`,
    screenshotUrl: reg.screenshot ? `${base}/api/admin/offline-tournaments/registrations/${reg.id}/screenshot` : "",
  };
}

type Delivery = { delivered?: boolean } | null;
const delivered = (value: unknown) => Boolean((value as Delivery)?.delivered);

/**
 * The player's email for where they stand now: "received" while the payment is
 * checked, "confirmed" (plus the WhatsApp template) once verified or free.
 */
async function sendPlayerUpdate(event: OfflineTournamentView, reg: OfflineRegistrationView, input: { note?: string; kind: string; repeat?: boolean }) {
  const stage = playerStage(reg);
  const metadata = { kind: input.kind, tournamentId: event.id, registrationId: reg.id, ...(input.repeat ? { sentAt: Date.now() } : {}) };
  const [email, wa] = await Promise.all([
    !reg.email ? Promise.resolve(null) : safe("player email", () =>
      sendAutomationEmail({
        to: reg.email,
        subject: stage === "confirmed" ? `Registration confirmed - ${event.title} (#${reg.regNo})` : `Registration received - ${event.title} (#${reg.regNo})`,
        message: [input.note ? `Message from the organisers: ${input.note}` : "", participantText(event, reg, stage)].filter(Boolean).join("\n\n"),
        htmlBody: participantEmailHtml(event, reg, input.note || "", stage),
        htmlIsFinal: true,
        metadata,
      })
    ),
    stage !== "confirmed" ? Promise.resolve(null) : safe("player WhatsApp", () =>
      sendWhatsAppAutomationTemplate({
        user: { name: reg.name, phone: reg.phone, countryCode: reg.countryCode },
        templateName: OFFLINE_TOURNAMENT_WHATSAPP_TEMPLATE,
        bodyParameters: [firstName(reg.name), event.title, whenLine(event), `#${reg.regNo}`, event.whatsappGroupLink || "the group link will be shared with you soon"],
        metadata: { ...metadata, dedupKey: input.repeat ? `offline-tournament:${reg.id}:${Date.now()}` : `offline-tournament:${reg.id}` },
      })
    ),
  ]);
  const result = { stage, participantEmail: delivered(email), participantWhatsApp: delivered(wa), noEmail: !reg.email };
  await safe("message record", () =>
    OfflineTournamentRegistration.updateOne({ _id: reg.id }, { $set: { "messages.participantEmail": result.participantEmail, "messages.participantWhatsApp": result.participantWhatsApp } })
  );
  return result;
}

/** The organisers' "please verify" email for a new or resubmitted registration. */
async function sendAdminNotice(event: OfflineTournamentView, reg: OfflineRegistrationView, resubmitted: boolean) {
  const { adminUrl, verifyUrl, screenshotUrl } = staffLinks(event, reg);
  const toVerify = reg.paymentStatus === "pending";
  const sent = await Promise.all(
    event.notifyEmails.map((to) =>
      safe(`admin email ${to}`, () =>
        sendAutomationEmail({
          to,
          subject: `${resubmitted ? "Updated registration" : "New registration"} #${reg.regNo}: ${reg.name} - ${event.title}${toVerify ? " (please verify)" : ""}`,
          // No link in the text: emailAutomation drops every line holding a URL (a one-line
          // message ending in the link arrived empty and n8n refused it, 2026-12-17).
          message: [
            `${reg.name} ${resubmitted ? "updated their registration" : "registered"} for ${event.title} (#${reg.regNo}).`,
            `${event.seatsLeft} of ${event.seats} seats left.`,
            toVerify ? "Please check the payment and press Verify so the player is confirmed." : "",
          ].filter(Boolean).join("\n"),
          actionUrl: toVerify ? verifyUrl : adminUrl,
          actionLabel: toVerify ? "Check payment & verify" : "Open in LMS",
          htmlBody: adminEmailHtml(event, reg, toVerify ? verifyUrl : adminUrl, screenshotUrl, resubmitted ? "Registration updated - payment to check again" : "New registration received"),
          htmlIsFinal: true,
          metadata: { kind: "offline_tournament_admin_notice", tournamentId: event.id, registrationId: reg.id, ...(resubmitted ? { sentAt: Date.now() } : {}) },
        })
      )
    )
  );
  const count = sent.filter(delivered).length;
  await safe("message record", () => OfflineTournamentRegistration.updateOne({ _id: reg.id }, { $set: { "messages.adminEmails": count } }));
  return count;
}

/** A new registration: the player's "received" (or, if free, "confirmed") email and the organisers' notice. */
export async function sendRegistrationMessages(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  const [player, adminEmails] = await Promise.all([
    sendPlayerUpdate(event, reg, { kind: "offline_tournament_registration" }),
    sendAdminNotice(event, reg, false),
  ]);
  if (event.seatsLeft <= 0) await safe("full mark", () => OfflineTournament.updateOne({ _id: event.id, fullNoticeSentAt: null }, { $set: { fullNoticeSentAt: new Date() } }));
  return { ...player, adminEmails };
}

/** Staff verified the payment: now the player gets the confirmation (email + WhatsApp). */
export async function sendConfirmationMessages(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  return sendPlayerUpdate(event, reg, { kind: "offline_tournament_confirmed" });
}

/** The player sent the form again after a rejection. */
export async function sendResubmittedMessages(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  const [player, adminEmails] = await Promise.all([
    sendPlayerUpdate(event, reg, { kind: "offline_tournament_resubmitted", repeat: true, note: "Thank you, we have received your updated form. The organisers will check it again." }),
    sendAdminNotice(event, reg, true),
  ]);
  return { ...player, adminEmails };
}

/** Sends the organisers (the event's notify emails) a copy of what a player was sent. */
async function sendStaffCopies(input: { event: OfflineTournamentView; reg: OfflineRegistrationView; subject: string; heading: string; reasonTitle: string; reason: string; byName: string; kind: string }) {
  const { adminUrl, screenshotUrl } = staffLinks(input.event, input.reg);
  const sent = await Promise.all(
    input.event.notifyEmails.map((to) =>
      safe(`staff copy ${to}`, () =>
        sendAutomationEmail({
          to,
          subject: input.subject,
          message: [`${input.heading}: #${input.reg.regNo} ${input.reg.name}${input.byName ? ` (by ${input.byName})` : ""}.`, input.reason ? `${input.reasonTitle}: ${input.reason}` : ""].filter(Boolean).join("\n"),
          actionUrl: adminUrl,
          actionLabel: "Open in LMS",
          htmlBody: staffCopyEmailHtml({ ...input, adminUrl, screenshotUrl }),
          htmlIsFinal: true,
          metadata: { kind: input.kind, tournamentId: input.event.id, registrationId: input.reg.id, sentAt: Date.now() },
        })
      )
    )
  );
  return sent.filter(delivered).length;
}

async function sendRejectionEmail(event: OfflineTournamentView, reg: OfflineRegistrationView, reason: string, editUrl: string, note: string, kind: string) {
  if (!reg.email) return null;
  return safe("rejection email", () =>
    sendAutomationEmail({
      to: reg.email,
      subject: `Payment not accepted - ${event.title} (#${reg.regNo})`,
      message: [
        `Dear ${firstName(reg.name)},`,
        "",
        `We could not accept the payment for your registration #${reg.regNo} for the ${event.title}.`,
        `Reason: ${reason}`,
        note ? `Message from the organisers: ${note}` : "",
        "Use the button in this email to edit your form and submit it again.",
        "",
        ACADEMY_DEFAULTS.academyName,
      ].filter((line, index, all) => line || all[index - 1]).join("\n"),
      htmlBody: paymentRejectedEmailHtml(event, reg, reason, editUrl, note),
      htmlIsFinal: true,
      metadata: { kind, tournamentId: event.id, registrationId: reg.id, sentAt: Date.now() },
    })
  );
}

/**
 * Staff rejected the payment: the player gets the reason and a private link to
 * edit the form and submit it again; the organisers get a copy. Email only: a
 * new WhatsApp template would need Meta approval.
 */
export async function sendPaymentRejectedMessages(event: OfflineTournamentView, reg: OfflineRegistrationView, reason: string, byName: string, editUrl: string) {
  const [email, adminEmails] = await Promise.all([
    sendRejectionEmail(event, reg, reason, editUrl, "", "offline_tournament_payment_rejected"),
    sendStaffCopies({ event, reg, subject: `Payment rejected #${reg.regNo}: ${reg.name} - ${event.title}`, heading: "Payment rejected", reasonTitle: "Reason", reason, byName, kind: "offline_tournament_payment_rejected_copy" }),
  ]);
  return { participantEmail: delivered(email), noEmail: !reg.email, adminEmails };
}

/**
 * "Send again" from the participants list, with the staff member's note: the
 * email for where the player stands now (received / confirmed / rejected with
 * a fresh edit link), and a copy to the organisers.
 */
export async function resendParticipantMessages(event: OfflineTournamentView, reg: OfflineRegistrationView, note = "", byName = "", editUrl = "") {
  const rejected = reg.paymentStatus === "rejected" && Boolean(editUrl);
  const [player, adminEmails] = await Promise.all([
    rejected
      ? sendRejectionEmail(event, reg, reg.paymentRejectReason || "The payment could not be matched.", editUrl, note, "offline_tournament_payment_rejected_resend").then((email) => ({
          stage: "rejected" as const,
          participantEmail: delivered(email),
          participantWhatsApp: false,
          noEmail: !reg.email,
        }))
      : sendPlayerUpdate(event, reg, { note, kind: "offline_tournament_registration_resend", repeat: true }),
    sendStaffCopies({
      event,
      reg,
      subject: `Email sent again #${reg.regNo}: ${reg.name} - ${event.title}`,
      heading: rejected ? "Rejection email sent again" : playerStage(reg) === "confirmed" ? "Confirmation sent again" : "Registration-received email sent again",
      reasonTitle: "Note to the player",
      reason: note,
      byName,
      kind: "offline_tournament_registration_resend_copy",
    }),
  ]);
  return { ...player, adminEmails };
}
