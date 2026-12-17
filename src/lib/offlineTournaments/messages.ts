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

export function participantEmailHtml(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  const group = event.whatsappGroupLink
    ? `<tr><td align="center" style="padding:20px 28px 0">
        <a href="${escapeHtml(event.whatsappGroupLink)}" style="display:inline-block;background:#1f8f4e;color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:800;font-size:14px">Join the tournament WhatsApp group</a>
        <div style="padding-top:6px;font-size:12px;color:${MUTED}">All updates, pairings and announcements are shared there.</div>
      </td></tr>`
    : "";
  const custom = event.confirmationMessage
    ? `<tr><td style="padding:20px 28px 0"><div style="background:${SOFT};border:1px solid ${LINE};border-left:4px solid ${BRAND};border-radius:12px;padding:16px 18px;font-size:14px;line-height:22px;color:${INK}">${notesHtml(event.confirmationMessage)}</div></td></tr>`
    : "";
  const notes = event.description
    ? `<tr><td style="padding:20px 28px 0"><div style="font-size:15px;font-weight:800;color:${BRAND};padding-bottom:8px">Tournament details</div><div style="font-size:14px;line-height:22px;color:${INK}">${notesHtml(event.description)}</div></td></tr>`
    : "";
  const payment =
    event.entryFee > 0
      ? reg.screenshot
        ? `Your payment screenshot has been received. Our team will check it, and we will contact you if anything is missing.`
        : `Please keep the entry fee of Rs. ${event.entryFee} ready, or send your payment screenshot on WhatsApp.`
      : "";
  const body = `
  <tr><td style="padding:24px 28px 0">
    <div style="font-size:15px;line-height:23px;color:${INK}">Dear ${escapeHtml(firstName(reg.name))},</div>
    <div style="padding-top:8px;font-size:15px;line-height:23px;color:${INK}">Thank you for registering for the <b>${escapeHtml(event.title)}</b>. Your registration is confirmed. ${escapeHtml(payment)}</div>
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
    We look forward to a wonderful day of chess.<br/><b style="color:${BRAND}">${escapeHtml(ACADEMY_DEFAULTS.academyName)}</b>
  </td></tr>`;
  return shell({ label: event.tagline, title: event.title, subtitle: whenLine(event), body });
}

export function adminEmailHtml(event: OfflineTournamentView, reg: OfflineRegistrationView, adminUrl: string, screenshotUrl: string) {
  const full = event.seatsLeft <= 0;
  const body = `
  <tr><td style="padding:22px 28px 0">
    <div style="font-size:18px;font-weight:800;color:${BRAND}">New registration received</div>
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
  ${full ? `<tr><td style="padding:12px 28px 0"><div style="background:#fde8e8;border:1px solid #f5c2c2;border-radius:10px;padding:10px 14px;font-size:13px;font-weight:700;color:#b42318">All ${event.seats} seats are filled - the form has been closed automatically.</div></td></tr>` : ""}
  <tr><td style="padding:16px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border:1px solid ${LINE};border-radius:12px;overflow:hidden">
      ${detailRows(playerRows(event, reg, screenshotUrl))}
    </table>
  </td></tr>
  <tr><td align="center" style="padding:20px 28px 24px">
    <a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:800;font-size:14px">Open participants list</a>
  </td></tr>`;
  return shell({ label: event.tagline, title: event.title, subtitle: whenLine(event), body });
}

function participantText(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  return [
    `Dear ${firstName(reg.name)},`,
    "",
    `Thank you for registering for the ${event.title}. Your registration number is #${reg.regNo}.`,
    `When: ${whenLine(event)}`,
    event.whatsappGroupLink ? `Join the tournament WhatsApp group: ${event.whatsappGroupLink}` : "",
    "",
    event.confirmationMessage,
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

/** Sends every message for a new registration and records what went out. */
export async function sendRegistrationMessages(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  const base = publicBaseUrl();
  const adminUrl = `${base}/admin/offline-tournaments/${event.id}`;
  const screenshotUrl = reg.screenshot ? `${base}/api/admin/offline-tournaments/registrations/${reg.id}/screenshot` : "";
  const metadata = { kind: "offline_tournament_registration", tournamentId: event.id, registrationId: reg.id };

  const participantEmail = !reg.email ? Promise.resolve(null) : safe("participant email", () =>
    sendAutomationEmail({
      to: reg.email,
      subject: `Registration confirmed - ${event.title} (#${reg.regNo})`,
      message: participantText(event, reg),
      htmlBody: participantEmailHtml(event, reg),
      htmlIsFinal: true,
      metadata,
    })
  );

  const participantWhatsApp = safe("participant WhatsApp", () =>
    sendWhatsAppAutomationTemplate({
      user: { name: reg.name, phone: reg.phone, countryCode: reg.countryCode },
      templateName: OFFLINE_TOURNAMENT_WHATSAPP_TEMPLATE,
      bodyParameters: [
        firstName(reg.name),
        event.title,
        whenLine(event),
        `#${reg.regNo}`,
        event.whatsappGroupLink || "the group link will be shared with you soon",
      ],
      metadata: { ...metadata, dedupKey: `offline-tournament:${reg.id}` },
    })
  );

  const recipients = event.notifyEmails.length ? event.notifyEmails : [];
  const adminEmails = Promise.all(
    recipients.map((to) =>
      safe(`admin email ${to}`, () =>
        sendAutomationEmail({
          to,
          subject: `New registration #${reg.regNo}: ${reg.name} - ${event.title}`,
          message: `${reg.name} registered for ${event.title} (#${reg.regNo}). ${event.seatsLeft} seats left. ${adminUrl}`,
          htmlBody: adminEmailHtml(event, reg, adminUrl, screenshotUrl),
          htmlIsFinal: true,
          metadata: { ...metadata, kind: "offline_tournament_admin_notice" },
        })
      )
    )
  );

  const [email, wa, admins] = await Promise.all([participantEmail, participantWhatsApp, adminEmails]);
  const result = {
    participantEmail: Boolean((email as any)?.delivered),
    participantWhatsApp: Boolean((wa as any)?.delivered),
    adminEmails: admins.filter((item: any) => item?.delivered).length,
  };
  await safe("message record", () => OfflineTournamentRegistration.updateOne({ _id: reg.id }, { $set: { messages: result } }));
  if (event.seatsLeft <= 0) await safe("full mark", () => OfflineTournament.updateOne({ _id: event.id, fullNoticeSentAt: null }, { $set: { fullNoticeSentAt: new Date() } }));
  return result;
}

/** "Send again" from the participants list: the player's email + WhatsApp only. */
export async function resendParticipantMessages(event: OfflineTournamentView, reg: OfflineRegistrationView) {
  const [email, wa] = await Promise.all([
    !reg.email ? Promise.resolve(null) : safe("participant email", () =>
      sendAutomationEmail({
        to: reg.email,
        subject: `Registration confirmed - ${event.title} (#${reg.regNo})`,
        message: `${participantText(event, reg)}\n\n(sent again ${new Date().toISOString()})`,
        htmlBody: participantEmailHtml(event, reg),
        htmlIsFinal: true,
        metadata: { kind: "offline_tournament_registration_resend", tournamentId: event.id, registrationId: reg.id, sentAt: Date.now() },
      })
    ),
    safe("participant WhatsApp", () =>
      sendWhatsAppAutomationTemplate({
        user: { name: reg.name, phone: reg.phone, countryCode: reg.countryCode },
        templateName: OFFLINE_TOURNAMENT_WHATSAPP_TEMPLATE,
        bodyParameters: [firstName(reg.name), event.title, whenLine(event), `#${reg.regNo}`, event.whatsappGroupLink || "the group link will be shared with you soon"],
        metadata: { kind: "offline_tournament_registration_resend", registrationId: reg.id, dedupKey: `offline-tournament:${reg.id}:${Date.now()}` },
      })
    ),
  ]);
  const result = { participantEmail: Boolean((email as any)?.delivered), participantWhatsApp: Boolean((wa as any)?.delivered) };
  await safe("message record", () =>
    OfflineTournamentRegistration.updateOne({ _id: reg.id }, { $set: { "messages.participantEmail": result.participantEmail, "messages.participantWhatsApp": result.participantWhatsApp } })
  );
  return result;
}
