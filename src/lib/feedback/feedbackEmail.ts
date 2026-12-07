/**
 * The monthly progress report email a family receives.
 *
 * Built only from the parent view of a report (`serializeFeedback` for a
 * student viewer), so the academy-only internal note is not even in scope
 * here. Table layout with inline styles because that is what mail clients
 * render reliably; no <html>/<body> shell so it also sits cleanly inside the
 * email webhook's own wrapper.
 *
 * Personal touches come in through `input`: the student's (and coach's) photo
 * as an absolute URL, or their avatar colour for an initials badge when there
 * is no photo. Mail clients fetch images themselves, so a relative /uploads
 * path would never load - the caller makes it absolute.
 *
 * Pure - unit-tested in feedbackEmail.test.ts.
 */

import { ACADEMY_DEFAULTS, ACADEMY_LOGO_URL, ACADEMY_PHONE_DISPLAY } from "@/lib/branding";
import { EFFORT_SKILL, RATING_SCALE, questionSetFor, ratingLabel } from "@/lib/feedback/feedbackQuestions";
import { monthLabel } from "@/lib/feedback/feedbackCycleDates";

const BRAND = "#5a1372";
const BRAND_DARK = "#3d0c4e";
const BRAND_SOFT = "#7d22a3";
const ACCENT = "#fde75a";
const GOLD = "#f5b301";
const INK = "#1f1330";
const MUTED = "#6b5a78";
const LINE = "#ece3f2";
const SOFT = "#faf6fd";
const FONT = "Inter,Segoe UI,Helvetica,Arial,sans-serif";

export type FeedbackEmailView = {
  month: string;
  tier: string;
  studentName: string;
  coachName: string;
  courseName: string;
  levelName: string;
  stats: { classesScheduled: number; classesAttended: number; topicsCovered: string[] };
  ratings: Record<string, number>;
  highlights: string[];
  focusAreas: string[];
  parentNote: string;
};

export type FeedbackEmailInput = {
  parentName?: string;
  portalUrl?: string;
  /** Absolute http(s) URL of the student's profile photo. */
  studentPhotoUrl?: string;
  /** The student's avatar colour (hex), for the initials badge when there is no photo. */
  studentColor?: string;
  coachPhotoUrl?: string;
  coachColor?: string;
};

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function firstName(name: string) {
  return String(name || "").trim().split(/\s+/)[0] || "your child";
}

function initials(name: string) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  const letters = (parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "");
  return letters.toUpperCase() || "?";
}

function safeImageUrl(value: unknown) {
  const url = String(value || "").trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(url) ? url : "";
}

function safeColor(value: unknown, fallback: string) {
  const color = String(value || "").trim();
  return /^#[0-9a-f]{6}$/i.test(color) || /^#[0-9a-f]{3}$/i.test(color) ? color : fallback;
}

/** A round photo, or a coloured circle with initials when there is none. */
function avatar(options: { name: string; photoUrl?: string; color?: string; size: number; ring: string; ringWidth: number }) {
  const { name, size, ring, ringWidth } = options;
  const photo = safeImageUrl(options.photoUrl);
  if (photo) {
    return `<img src="${escapeHtml(photo)}" alt="${escapeHtml(name)}" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;border-radius:50%;border:${ringWidth}px solid ${ring};object-fit:cover;background:${SOFT}" />`;
  }
  const color = safeColor(options.color, BRAND_SOFT);
  const fontSize = Math.round(size * 0.38);
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td align="center" valign="middle" width="${size}" height="${size}" style="width:${size}px;height:${size}px;border-radius:50%;border:${ringWidth}px solid ${ring};background:${color};color:#ffffff;font-family:${FONT};font-size:${fontSize}px;font-weight:800;line-height:${size}px;text-align:center">${escapeHtml(initials(name))}</td></tr></table>`;
}

function skillRows(view: FeedbackEmailView) {
  const set = questionSetFor(view.tier);
  return [...set.skills, EFFORT_SKILL]
    .filter((skill) => view.ratings?.[skill.key])
    .map((skill) => ({ label: skill.label, value: Number(view.ratings[skill.key]) }));
}

function stars(value: number, size = 16) {
  const max = RATING_SCALE.length;
  const filled = Math.max(0, Math.min(max, Math.round(value)));
  return `<span style="font-size:${size}px;letter-spacing:1px;line-height:1"><span style="color:${GOLD}">${"&#9733;".repeat(filled)}</span><span style="color:#dccfe6">${"&#9733;".repeat(max - filled)}</span></span>`;
}

/** One warm line that sums the month up, from the average rating. */
function verdict(average: number, student: string) {
  if (!average) return `${student}'s month at the board`;
  if (average >= 4.5) return `An outstanding month for ${student}!`;
  if (average >= 3.5) return `A strong month for ${student}`;
  if (average >= 2.5) return `${student} is making steady progress`;
  return `${student} is building the foundations`;
}

/** A thin chessboard strip - the academy's signature, and it renders everywhere. */
function boardStrip() {
  const cells = Array.from({ length: 24 }, (_, index) => `<td style="height:10px;background:${index % 2 ? BRAND_DARK : ACCENT};font-size:0;line-height:0">&nbsp;</td>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;table-layout:fixed"><tr>${cells}</tr></table>`;
}

function sectionTitle(icon: string, title: string) {
  return `<div style="font-size:12px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED};padding-bottom:10px"><span style="color:${BRAND};font-size:15px">${icon}</span>&nbsp; ${escapeHtml(title)}</div>`;
}

function listCard(options: { title: string; icon: string; items: string[]; bg: string; border: string; bullet: string; bulletColor: string }) {
  if (!options.items.length) return "";
  const rows = options.items
    .map(
      (item) =>
        `<tr><td style="padding:5px 0;vertical-align:top;width:24px;color:${options.bulletColor};font-size:15px;line-height:21px">${options.bullet}</td><td style="padding:5px 0;font-size:14px;line-height:21px;color:${INK}">${escapeHtml(item)}</td></tr>`
    )
    .join("");
  return `
  <tr><td style="padding:16px 28px 0">
    <div style="background:${options.bg};border:1px solid ${options.border};border-radius:16px;padding:16px 18px">
      ${sectionTitle(options.icon, options.title)}
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows}</table>
    </div>
  </td></tr>`;
}

function statTile(value: string, label: string, sub = "") {
  return `<div style="background:#ffffff;border:1px solid ${LINE};border-radius:16px;padding:14px 8px;text-align:center">
    <div style="font-size:24px;line-height:30px;font-weight:800;color:${BRAND}">${value}</div>
    <div style="padding-top:2px;font-size:11px;line-height:15px">${sub || "&nbsp;"}</div>
    <div style="font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${MUTED};padding-top:4px">${escapeHtml(label)}</div>
  </div>`;
}

export function feedbackEmailSubject(view: Pick<FeedbackEmailView, "month" | "studentName">) {
  return `${firstName(view.studentName)}'s chess progress report - ${monthLabel(view.month)}`;
}

/** Plain-text twin of the HTML, for clients that will not render it. */
export function feedbackEmailText(view: FeedbackEmailView, input: FeedbackEmailInput) {
  const lines = [
    `Dear ${input.parentName || "Parent"},`,
    "",
    `Here is ${firstName(view.studentName)}'s progress report for ${monthLabel(view.month)} from coach ${view.coachName || "the academy"}.`,
    "",
    `Course: ${[view.courseName, view.levelName].filter(Boolean).join(" - ") || questionSetFor(view.tier).tierLabel}`,
    `Classes attended: ${view.stats.classesAttended} of ${view.stats.classesScheduled}`,
    "",
    ...skillRows(view).map((row) => `${row.label}: ${ratingLabel(row.value)}`),
  ];
  if (view.highlights.length) lines.push("", "Highlights this month:", ...view.highlights.map((item) => `- ${item}`));
  if (view.focusAreas.length) lines.push("", "What we will work on next:", ...view.focusAreas.map((item) => `- ${item}`));
  if (view.parentNote) lines.push("", `A note from the coach: ${view.parentNote}`);
  lines.push("", "Warm regards,", ACADEMY_DEFAULTS.academyName);
  if (input.portalUrl) lines.push("", `View the full report: ${input.portalUrl}`);
  return lines.join("\n");
}

export function feedbackEmailHtml(view: FeedbackEmailView, input: FeedbackEmailInput) {
  const set = questionSetFor(view.tier);
  const studentName = view.studentName || "Your child";
  const student = escapeHtml(studentName);
  const studentFirst = escapeHtml(firstName(studentName));
  const coach = escapeHtml(view.coachName || "your coach");
  const month = escapeHtml(monthLabel(view.month));
  const course = escapeHtml([view.courseName, view.levelName].filter(Boolean).join(" · ") || set.tierLabel);
  const attended = Number(view.stats.classesAttended || 0);
  const scheduled = Number(view.stats.classesScheduled || 0);
  const attendancePct = scheduled ? Math.round((attended / scheduled) * 100) : 0;
  const topics = view.stats.topicsCovered || [];
  const rows = skillRows(view);
  const average = rows.length ? rows.reduce((sum, row) => sum + row.value, 0) / rows.length : 0;
  const headline = escapeHtml(verdict(average, firstName(studentName)));

  const skills = rows
    .map(
      (row, index) => `
      <tr><td style="padding:11px 0;${index < rows.length - 1 ? `border-bottom:1px solid ${LINE}` : ""}">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
          <td style="font-size:14px;line-height:20px;color:${INK};font-weight:600">${escapeHtml(row.label)}</td>
          <td align="right" style="white-space:nowrap">${stars(row.value)}</td>
        </tr><tr>
          <td></td>
          <td align="right" style="padding-top:3px;font-size:11px;font-weight:700;color:${BRAND};white-space:nowrap">${escapeHtml(ratingLabel(row.value))}</td>
        </tr></table>
      </td></tr>`
    )
    .join("");

  const topicsBlock = topics.length
    ? `<tr><td style="padding:22px 28px 0">
        ${sectionTitle("&#9822;", "Topics covered")}
        <div>${topics
          .slice(0, 12)
          .map((topic) => `<span style="display:inline-block;margin:0 6px 7px 0;padding:6px 12px;border-radius:999px;background:${SOFT};border:1px solid ${LINE};font-size:12px;font-weight:600;color:${BRAND_DARK}">${escapeHtml(topic)}</span>`)
          .join("")}</div>
      </td></tr>`
    : "";

  const noteBlock = view.parentNote
    ? `<tr><td style="padding:22px 28px 0">
        <div style="background:${BRAND};background-image:linear-gradient(135deg,${BRAND} 0%,${BRAND_DARK} 100%);border-radius:18px;padding:20px 22px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
            <td width="56" valign="top" style="width:56px;padding-right:14px">${avatar({ name: view.coachName || "Coach", photoUrl: input.coachPhotoUrl, color: input.coachColor, size: 48, ring: ACCENT, ringWidth: 2 })}</td>
            <td valign="middle">
              <div style="font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:${ACCENT}">A note from your coach</div>
              <div style="font-size:16px;font-weight:800;color:#ffffff;padding-top:2px">Coach ${escapeHtml(firstName(view.coachName || "Coach"))}</div>
            </td>
          </tr></table>
          <div style="padding-top:14px;font-size:15px;line-height:24px;color:#ffffff;font-style:italic"><span style="color:${ACCENT};font-size:26px;line-height:10px;font-style:normal;font-family:Georgia,serif">&ldquo;</span>${escapeHtml(view.parentNote)}<span style="color:${ACCENT};font-size:26px;line-height:10px;font-style:normal;font-family:Georgia,serif">&rdquo;</span></div>
        </div>
      </td></tr>`
    : "";

  const button = input.portalUrl
    ? `<tr><td align="center" style="padding:28px 28px 4px">
        <a href="${escapeHtml(input.portalUrl)}" style="display:inline-block;background:${ACCENT};color:${BRAND_DARK};text-decoration:none;padding:14px 30px;border-radius:999px;font-weight:800;font-size:15px;border:2px solid ${BRAND}">View ${studentFirst}'s full report &rarr;</a>
      </td></tr>`
    : "";

  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f4eef8;font-family:${FONT}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;max-width:600px;background:#ffffff;border-radius:22px;overflow:hidden;border:1px solid ${LINE};box-shadow:0 14px 40px rgba(61,12,78,0.10)">

  <tr><td align="center" style="background:${BRAND};background-image:radial-gradient(circle at 50% 0%,${BRAND_SOFT} 0%,${BRAND} 45%,${BRAND_DARK} 100%);padding:24px 28px 26px">
    <img src="${ACADEMY_LOGO_URL}" alt="${escapeHtml(ACADEMY_DEFAULTS.academyName)}" height="30" style="display:block;height:30px;border:0;margin:0 auto" />
    <div style="padding-top:16px;font-size:11px;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;color:${ACCENT}">Monthly progress report &middot; ${month}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:18px auto 0"><tr><td align="center">
      ${avatar({ name: studentName, photoUrl: input.studentPhotoUrl, color: input.studentColor, size: 104, ring: ACCENT, ringWidth: 4 })}
    </td></tr></table>
    <div style="padding-top:14px;font-size:26px;line-height:32px;font-weight:800;color:#ffffff">${student}</div>
    <div style="padding-top:10px"><span style="display:inline-block;padding:5px 14px;border-radius:999px;background:rgba(255,255,255,0.14);border:1px solid rgba(253,231,90,0.6);color:#ffffff;font-size:12px;font-weight:700">&#9819;&nbsp; ${course}</span></div>
  </td></tr>
  <tr><td style="padding:0">${boardStrip()}</td></tr>

  <tr><td align="center" style="padding:24px 28px 0">
    <div style="font-size:21px;line-height:28px;font-weight:800;color:${BRAND_DARK}">${headline}</div>
    ${average ? `<div style="padding-top:8px">${stars(average, 22)}</div>` : ""}
  </td></tr>

  <tr><td style="padding:20px 28px 0">
    <div style="font-size:15px;line-height:24px;color:${INK}">Dear ${escapeHtml(input.parentName || "Parent")},</div>
    <div style="padding-top:8px;font-size:15px;line-height:24px;color:${INK}">Here is how <strong>${studentFirst}</strong> did at the board in ${month}, from their coach <strong>${coach}</strong>.</div>
  </td></tr>

  <tr><td style="padding:20px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0;background:${SOFT};border-radius:18px"><tr>
      <td width="33%" style="padding:10px 4px 10px 10px">${statTile(`${attended}<span style="font-size:14px;color:${MUTED};font-weight:600"> / ${scheduled}</span>`, "Classes attended", scheduled ? `<span style="font-size:11px;font-weight:700;color:#1d8a4e">${attendancePct}% attendance</span>` : "")}</td>
      <td width="33%" style="padding:10px 4px">${statTile(String(topics.length), "Topics covered")}</td>
      <td width="33%" style="padding:10px 10px 10px 4px">${statTile(average ? average.toFixed(1) + `<span style="font-size:14px;color:${MUTED};font-weight:600"> / 5</span>` : "&ndash;", "Average rating")}</td>
    </tr></table>
  </td></tr>

  ${rows.length ? `<tr><td style="padding:24px 28px 0">
    ${sectionTitle("&#9816;", "Skills this month")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${skills}</table>
  </td></tr>` : ""}
  ${topicsBlock}
  ${listCard({ title: "Highlights this month", icon: "&#9733;", items: view.highlights, bg: "#f0faf4", border: "#cdeed9", bullet: "&#10003;", bulletColor: "#1d8a4e" })}
  ${listCard({ title: "What we'll work on next", icon: "&#9814;", items: view.focusAreas, bg: "#fffaeb", border: "#fbe7a6", bullet: "&#10140;", bulletColor: "#b7791f" })}
  ${noteBlock}
  ${button}

  <tr><td style="padding:24px 28px 26px">
    <div style="font-size:14px;line-height:22px;color:${INK}">Warm regards,<br /><strong>${coach}</strong> &amp; the team at ${escapeHtml(ACADEMY_DEFAULTS.academyName)}</div>
  </td></tr>

  <tr><td style="padding:0">${boardStrip()}</td></tr>
  <tr><td style="background:${SOFT};padding:18px 28px;text-align:center">
    <div style="font-size:12px;line-height:19px;color:${MUTED}">
      <strong style="color:${BRAND}">${escapeHtml(ACADEMY_DEFAULTS.academyName)}</strong><br />
      ${escapeHtml(ACADEMY_DEFAULTS.affiliationLine)}<br />
      ${escapeHtml(ACADEMY_PHONE_DISPLAY)} &middot; ${escapeHtml(ACADEMY_DEFAULTS.email)} &middot; ${escapeHtml(ACADEMY_DEFAULTS.website)}
    </div>
  </td></tr>
</table>
</td></tr>
</table>`.trim();
}
