import "server-only";

import { resolvePublicAppUrl } from "@/lib/appUrl";
import { blogPosts } from "@/lib/blog";
import { blogUnsubscribeUrl } from "@/lib/blog/blogMailUnsubscribe";
import { addressesFor, newPostMailCopy, newPostMailHtml, planNewPostMailing, type MailablePost } from "@/lib/blog/newPostMail";
import { dbConnect } from "@/lib/db";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { BlogEmailOptOut, BlogMailing, BlogMailRecipient, BlogPostMailState } from "@/models/BlogMailing";
import { Notification } from "@/models/Fee";
import { User } from "@/models/User";

const CHUNK = 20;
/** A send that hasn't reported progress for this long is assumed dead and picked up again. */
const STALE_CLAIM_MS = 10 * 60_000;

/** Every active account, the same audience as the "All Users" announcement. */
const AUDIENCE = { isActive: { $ne: false } };

export function blogNewPostEmailsEnabled() {
  return String(process.env.BLOG_NEW_POST_EMAILS || "on").trim().toLowerCase() !== "off";
}

/** Record slugs the job hasn't seen. Nothing is sent from here. */
async function recordNewPosts(now: Date) {
  const known = new Set<string>((await BlogPostMailState.find({}, { slug: 1 }).lean()).map((row: any) => row.slug));
  const plan = planNewPostMailing(blogPosts, known, now);

  if (plan.kind === "seed") {
    if (plan.slugs.length) {
      await BlogPostMailState.bulkWrite(
        plan.slugs.map((slug) => ({ updateOne: { filter: { slug }, update: { $setOnInsert: { slug, state: "seeded" } }, upsert: true } })),
        { ordered: false }
      );
    }
    return { seeded: plan.slugs.length, waiting: 0 };
  }

  for (const slug of plan.skip) {
    await BlogPostMailState.updateOne({ slug }, { $setOnInsert: { slug, state: "skipped" } }, { upsert: true });
  }
  // New posts wait here until an admin presses "Send" on the dashboard.
  let waiting = 0;
  for (const slug of plan.queue) {
    const result = await BlogPostMailState.updateOne({ slug }, { $setOnInsert: { slug, state: "waiting" } }, { upsert: true });
    if (result.upsertedCount) waiting += 1;
  }
  return { seeded: 0, waiting };
}

async function claimMailing() {
  const now = new Date();
  return BlogMailing.findOneAndUpdate(
    {
      $or: [
        { status: "pending" },
        { status: "sending", claimedAt: { $lt: new Date(now.getTime() - STALE_CLAIM_MS) } },
      ],
    },
    { $set: { status: "sending", claimedAt: now } },
    { new: true, sort: { createdAt: 1 } }
  );
}

async function deliverTo(user: any, mailing: any, posts: MailablePost[], baseUrl: string, optedOut: Set<string>) {
  const own = newPostMailCopy(posts, baseUrl, user.name);
  const dedupKey = `blog_new_post:${mailing._id}:${user._id}`;
  await Notification.updateOne(
    { user: user._id, "metadata.dedupKey": dedupKey },
    {
      $setOnInsert: {
        user: user._id,
        type: "announcement",
        title: own.notificationTitle,
        message: own.notificationMessage,
        metadata: { kind: "blog_new_post", href: own.href, slugs: mailing.slugs, mailing: mailing._id, dedupKey },
      },
    },
    { upsert: true }
  );

  let sent = 0;
  let failed = 0;
  for (const email of addressesFor(user)) {
    if (optedOut.has(email)) continue;
    // One copy per address per mailing: siblings share a parent's inbox.
    let recipient: any;
    try {
      recipient = await BlogMailRecipient.create({ mailing: mailing._id, email });
    } catch (error: any) {
      if (error?.code === 11000) continue;
      throw error;
    }
    const isParent = user.role === "student" && email === String(user.parentEmail || "").toLowerCase() && email !== String(user.email || "").toLowerCase();
    const greetName = isParent ? user.parentName : user.name;
    const copy = isParent ? newPostMailCopy(posts, baseUrl, greetName) : own;
    const unsubscribeUrl = await blogUnsubscribeUrl(baseUrl, String(recipient._id));
    try {
      const result: any = await sendAutomationEmail({
        to: email,
        subject: copy.subject,
        message: unsubscribeUrl ? `${copy.message}\n\nUnsubscribe from blog emails: ${unsubscribeUrl}` : copy.message,
        htmlBody: newPostMailHtml(posts, baseUrl, greetName, unsubscribeUrl),
        htmlIsFinal: true,
        actionUrl: copy.actionUrl,
        actionLabel: "Read the article",
        metadata: { kind: "blog_new_post", dedupKey: `${dedupKey}:${email}`, userId: String(user._id), mailing: String(mailing._id) },
      });
      if (result?.ok === false && !result?.skipped) failed += 1;
      else sent += 1;
    } catch (error) {
      failed += 1;
      console.error("[blog-mail] email failed", { user: String(user._id), error });
    }
  }
  return { sent, failed };
}

async function deliver(mailing: any, baseUrl: string) {
  const posts = mailing.slugs
    .map((slug: string) => blogPosts.find((post) => post.slug === slug))
    .filter(Boolean) as MailablePost[];
  if (!posts.length) {
    // Every post in it was unpublished again before the send started.
    await BlogMailing.updateOne({ _id: mailing._id }, { $set: { status: "sent", finishedAt: new Date() } });
    return;
  }

  let cursor = mailing.cursor || null;
  for (;;) {
    const users: any[] = await User.find({ ...AUDIENCE, ...(cursor ? { _id: { $gt: cursor } } : {}) })
      .select("_id name email role parentName parentEmail")
      .sort({ _id: 1 })
      .limit(CHUNK)
      .lean();
    if (!users.length) break;
    const addresses = users.flatMap((user) => addressesFor(user));
    const optedOut = new Set<string>(
      (await BlogEmailOptOut.find({ email: { $in: addresses } }, { email: 1 }).lean()).map((row: any) => row.email)
    );
    const results = await Promise.allSettled(users.map((user) => deliverTo(user, mailing, posts, baseUrl, optedOut)));
    let sent = 0;
    let failed = 0;
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        sent += result.value.sent;
        failed += result.value.failed;
      } else {
        failed += 1;
        console.error("[blog-mail] delivery failed", { user: String(users[index]._id), error: result.reason });
      }
    });
    cursor = users[users.length - 1]._id;
    await BlogMailing.updateOne(
      { _id: mailing._id },
      { $set: { cursor, claimedAt: new Date() }, $inc: { usersDone: users.length, emailsSent: sent, emailsFailed: failed } }
    );
  }
  await BlogMailing.updateOne({ _id: mailing._id }, { $set: { status: "sent", finishedAt: new Date() } });
}

/**
 * Send every mailing an admin has started.
 *
 * Mailings go out in chunks with a cursor, so a restart mid-send carries on
 * where it stopped. BLOG_NEW_POST_EMAILS=off pauses sending.
 */
export async function deliverStartedMailings() {
  if (!blogNewPostEmailsEnabled()) return 0;
  await dbConnect();
  const baseUrl = resolvePublicAppUrl() || "https://envisionchessacademy.com";
  let mailings = 0;
  for (let mailing = await claimMailing(); mailing; mailing = await claimMailing()) {
    await deliver(mailing, baseUrl);
    mailings += 1;
  }
  return mailings;
}

/**
 * The scheduled half: remember posts a deploy added (they wait for an admin)
 * and resume any send a restart interrupted. It never starts a send itself.
 */
export async function processNewBlogPostEmails(now = new Date()) {
  await dbConnect();
  const recorded = await recordNewPosts(now);
  return { ...recorded, mailings: await deliverStartedMailings() };
}

/** What the admin dashboard shows: posts waiting, who would get them, and the last send. */
export async function blogAnnouncementOverview(now = new Date()) {
  await dbConnect();
  // A post shows up right after a deploy, without waiting for the next scheduled run.
  await recordNewPosts(now);
  const [states, audience, last] = await Promise.all([
    BlogPostMailState.find({ state: "waiting" }, { slug: 1 }).lean(),
    User.countDocuments(AUDIENCE),
    BlogMailing.findOne({}).sort({ createdAt: -1 }).lean(),
  ]);
  const waiting = new Set((states as any[]).map((row) => row.slug));
  const mailing = last as any;
  return {
    enabled: blogNewPostEmailsEnabled(),
    audience,
    posts: blogPosts
      .filter((post) => waiting.has(post.slug))
      .map((post) => ({ slug: post.slug, title: post.h1, publishedAt: post.publishedAt })),
    last: mailing
      ? {
          titles: mailing.slugs.map((slug: string) => blogPosts.find((post) => post.slug === slug)?.h1 || slug),
          status: mailing.status as "pending" | "sending" | "sent",
          usersDone: mailing.usersDone || 0,
          emailsSent: mailing.emailsSent || 0,
          emailsFailed: mailing.emailsFailed || 0,
          startedByName: mailing.startedByName || "",
          startedAt: mailing.createdAt,
          finishedAt: mailing.finishedAt || null,
        }
      : null,
  };
}

/** Move posts out of "waiting" one by one; only the caller that moved a post owns it. */
async function takeWaiting(slugs: string[], state: "queued" | "skipped") {
  const live = new Set(blogPosts.map((post) => post.slug));
  const taken: string[] = [];
  for (const slug of new Set(slugs)) {
    if (!live.has(slug)) continue;
    const result = await BlogPostMailState.updateOne({ slug, state: "waiting" }, { $set: { state } });
    if (result.modifiedCount) taken.push(slug);
  }
  return taken;
}

/**
 * Start one mailing for the chosen waiting posts. Returns null when none of
 * them is still waiting, which is what a double click or a second admin gets.
 */
export async function startBlogMailing(slugs: string[], actor: { id: string; name?: string }) {
  await dbConnect();
  const taken = await takeWaiting(slugs, "queued");
  if (!taken.length) return null;
  try {
    const mailing: any = await BlogMailing.create({ slugs: taken, startedBy: actor.id, startedByName: actor.name || "" });
    await BlogPostMailState.updateMany({ slug: { $in: taken } }, { $set: { mailing: mailing._id } });
    return { id: String(mailing._id), slugs: taken };
  } catch (error) {
    await BlogPostMailState.updateMany({ slug: { $in: taken }, mailing: { $exists: false } }, { $set: { state: "waiting" } });
    throw error;
  }
}

/** Take posts off the waiting list without telling anyone. */
export async function skipBlogPosts(slugs: string[]) {
  await dbConnect();
  return takeWaiting(slugs, "skipped");
}
