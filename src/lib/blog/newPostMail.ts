/**
 * The decisions behind the "new blog post" email, kept free of the database
 * so they can be tested on their own. The job that sends it is
 * `newPostMailJob.ts`.
 */

/** A post published longer ago than this is not news, even if its slug is new to the job. */
export const NEW_POST_MAX_AGE_DAYS = 14;

import { ACADEMY_DEFAULTS, ACADEMY_PHONE_DISPLAY, academyLogoUrl } from "@/lib/branding";

export type MailablePost = {
  slug: string;
  h1: string;
  excerpt: string;
  publishedAt: string;
  /** The post's lead photo (a path under public/). Posts without one use their drawn social card. */
  featuredImage?: { src: string; alt: string };
};

export type NewPostPlan =
  /** First run ever: remember every live post, mail nothing. */
  | { kind: "seed"; slugs: string[] }
  | { kind: "update"; queue: string[]; skip: string[] };

/**
 * Which live posts to mail about.
 *
 * `known` is every slug the job has already recorded. On the very first run
 * it is empty, and every live post is recorded as already announced: without
 * that, switching the automation on would mail the whole archive at once.
 */
export function planNewPostMailing(posts: MailablePost[], known: Set<string>, now: Date): NewPostPlan {
  if (known.size === 0) return { kind: "seed", slugs: posts.map((post) => post.slug) };
  const cutoff = now.getTime() - NEW_POST_MAX_AGE_DAYS * 24 * 60 * 60_000;
  const queue: string[] = [];
  const skip: string[] = [];
  for (const post of posts) {
    if (known.has(post.slug)) continue;
    const published = Date.parse(`${post.publishedAt}T00:00:00Z`);
    if (Number.isFinite(published) && published < cutoff) skip.push(post.slug);
    else queue.push(post.slug);
  }
  return { kind: "update", queue, skip };
}

/** One email for everything a deploy added, so seven new posts are one email, not seven. */
export function newPostMailCopy(posts: MailablePost[], baseUrl: string, name?: string) {
  const link = (post: MailablePost) => `${baseUrl.replace(/\/+$/, "")}/blog/${post.slug}`;
  const single = posts.length === 1;
  const subject = single ? `New on the Envision blog: ${posts[0].h1}` : `${posts.length} new articles on the Envision blog`;
  const intro = single ? "We have just published a new article on the Envision Chess Academy blog:" : "We have just published new articles on the Envision Chess Academy blog:";
  const items = posts.flatMap((post) => [`${post.h1}`, post.excerpt, link(post), ""]);
  const message = [`Hello ${name?.trim() || "there"},`, "", intro, "", ...items, "Happy reading,", "Team Envision Chess Academy"].join("\n");
  const notice = single ? posts[0].excerpt : posts.map((post) => post.h1).join(" · ");
  return { subject, message, actionUrl: link(posts[0]), notificationTitle: subject, notificationMessage: notice, href: `/blog/${posts[0].slug}` };
}

/** The addresses one user's copy goes to: their own, and a student's parent if different. */
export function addressesFor(user: { role?: string; email?: string | null; parentEmail?: string | null }) {
  const out = new Set<string>();
  for (const value of [user.email, user.role === "student" ? user.parentEmail : null]) {
    const email = String(value || "").trim().toLowerCase();
    if (email.includes("@") && !email.endsWith(".invalid")) out.add(email);
  }
  return [...out];
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BRAND = "#5a1372";
const BRAND_DARK = "#3d0c4e";
const ACCENT = "#fde75a";
const INK = "#1f1330";
const MUTED = "#6b5a78";
const LINE = "#ece3f2";
const SOFT = "#faf6fd";
const FONT = "Inter,Segoe UI,Helvetica,Arial,sans-serif";

/**
 * The picture shown on a post's card, as an absolute URL: its lead photo, or
 * for a post without one the drawn social card from `opengraph-image.tsx`.
 */
export function postImageUrl(post: MailablePost, baseUrl: string) {
  const base = baseUrl.replace(/\/+$/, "");
  if (post.featuredImage?.src) return /^https?:\/\//i.test(post.featuredImage.src) ? post.featuredImage.src : `${base}${post.featuredImage.src.startsWith("/") ? "" : "/"}${post.featuredImage.src}`;
  return `${base}/blog/${post.slug}/opengraph-image/card`;
}

function readableDate(isoDay: string) {
  const date = new Date(`${isoDay}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return "";
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/**
 * The email as a finished, branded HTML document: academy logo header, each
 * post as a card with its cover photo, and the academy footer with the
 * unsubscribe link. It is sent with `htmlIsFinal`, so the email workflow
 * passes it through instead of rebuilding the generic layout (which kept one
 * link and dropped the photos, the later posts and the unsubscribe link).
 *
 * Tables and inline styles only: Gmail and Outlook drop `<style>` blocks and
 * flex/grid layouts.
 */
export function newPostMailHtml(posts: MailablePost[], baseUrl: string, name: string | undefined, unsubscribeUrl: string) {
  const base = baseUrl.replace(/\/+$/, "");
  const link = (post: MailablePost) => `${base}/blog/${post.slug}`;
  const single = posts.length === 1;
  const intro = single
    ? "We have just published a new article on the Envision Chess Academy blog. Here is what it covers:"
    : `We have just published ${posts.length} new articles on the Envision Chess Academy blog:`;
  const preheader = single ? posts[0].excerpt : posts.map((post) => post.h1).join(" · ");

  const card = (post: MailablePost, index: number) => {
    const href = escapeHtml(link(post));
    const lead = index === 0;
    const date = readableDate(post.publishedAt);
    return `<tr><td style="padding:${index === 0 ? 22 : 18}px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border:1px solid ${LINE};border-radius:16px;overflow:hidden;background:#ffffff">
      <tr><td style="padding:0;font-size:0;line-height:0">
        <a href="${href}" style="text-decoration:none"><img src="${escapeHtml(postImageUrl(post, base))}" alt="${escapeHtml(post.featuredImage?.alt || post.h1)}" width="542" style="display:block;width:100%;max-width:542px;height:auto;border:0;border-radius:16px 16px 0 0" /></a>
      </td></tr>
      <tr><td style="padding:18px 20px 20px">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${BRAND}">${lead ? "New article" : "Also new"}${date ? `<span style="color:${MUTED};font-weight:600;letter-spacing:0.5px"> &nbsp;&middot;&nbsp; ${escapeHtml(date)}</span>` : ""}</div>
        <div style="padding-top:8px;font-size:${lead ? 22 : 18}px;line-height:${lead ? 29 : 25}px;font-weight:800;color:${INK}"><a href="${href}" style="color:${INK};text-decoration:none">${escapeHtml(post.h1)}</a></div>
        <div style="padding-top:10px;font-size:15px;line-height:23px;color:${MUTED}">${escapeHtml(post.excerpt)}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin-top:18px"><tr>
          <td style="background:${BRAND};border-radius:10px"><a href="${href}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:14px;font-weight:700;color:#ffffff;text-decoration:none">Read the article &rarr;</a></td>
        </tr></table>
      </td></tr>
    </table>
  </td></tr>`;
  };

  const unsubscribe = unsubscribeUrl
    ? `<div style="padding-top:12px;font-size:11px;line-height:17px;color:${MUTED}">You get this email because you have an account with ${escapeHtml(ACADEMY_DEFAULTS.academyName)}. Don't want emails about new blog articles? <a href="${escapeHtml(unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline">Unsubscribe</a>. Class, homework and fee emails are not affected.</div>`
    : "";

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><meta name="color-scheme" content="light" /><title>${escapeHtml(single ? posts[0].h1 : "New on the Envision blog")}</title></head>
<body style="margin:0;padding:0;background:#f4eef8">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f4eef8;font-family:${FONT}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid ${LINE}">
  <tr><td style="background:${BRAND};background-image:linear-gradient(135deg,${BRAND} 0%,${BRAND_DARK} 100%);padding:24px 28px 22px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
      <td valign="middle"><a href="${escapeHtml(base)}" style="text-decoration:none"><img src="${escapeHtml(academyLogoUrl(480))}" alt="${escapeHtml(ACADEMY_DEFAULTS.academyName)}" height="34" style="display:block;height:34px;border:0" /></a></td>
      <td valign="middle" align="right" style="font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${ACCENT}">Chess Blog</td>
    </tr></table>
  </td></tr>
  <tr><td style="height:5px;background:${ACCENT};font-size:0;line-height:0">&nbsp;</td></tr>

  <tr><td style="padding:26px 28px 0">
    <div style="font-size:16px;line-height:24px;color:${INK};font-weight:700">Hello ${escapeHtml(name?.trim() || "there")},</div>
    <div style="padding-top:6px;font-size:15px;line-height:23px;color:${INK}">${escapeHtml(intro)}</div>
  </td></tr>

  ${posts.map(card).join("\n  ")}

  <tr><td style="padding:24px 28px 0">
    <div style="font-size:15px;line-height:23px;color:${INK}">Happy reading,<br /><strong>Team ${escapeHtml(ACADEMY_DEFAULTS.academyName)}</strong></div>
    <div style="padding-top:10px;font-size:14px;line-height:22px"><a href="${escapeHtml(`${base}/blog`)}" style="color:${BRAND};font-weight:700;text-decoration:none">Browse all articles on the blog &rarr;</a></div>
  </td></tr>

  <tr><td style="padding:26px 0 0"><div style="border-top:1px solid ${LINE};font-size:0;line-height:0">&nbsp;</div></td></tr>
  <tr><td style="background:${SOFT};padding:18px 28px 22px;text-align:center">
    <div style="font-size:12px;line-height:19px;color:${MUTED}">
      <strong style="color:${BRAND}">${escapeHtml(ACADEMY_DEFAULTS.academyName)}</strong><br />
      ${escapeHtml(ACADEMY_DEFAULTS.affiliationLine)}<br />
      ${escapeHtml(ACADEMY_PHONE_DISPLAY)} &middot; ${escapeHtml(ACADEMY_DEFAULTS.email)} &middot; ${escapeHtml(ACADEMY_DEFAULTS.website)}
    </div>
    ${unsubscribe}
  </td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}
