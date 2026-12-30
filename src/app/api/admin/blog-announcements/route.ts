import { NextResponse } from "next/server";
import { recordActivity } from "@/lib/activity";
import { requireAdminApiAccess } from "@/lib/adminApiAccess";
import {
  blogAnnouncementOverview,
  blogNewPostEmailsEnabled,
  deliverStartedMailings,
  skipBlogPosts,
  startBlogMailing,
} from "@/lib/blog/newPostMailJob";

export const dynamic = "force-dynamic";

/** Emailing the whole academy is for admins only, whatever a sub-admin's feature access says. */
async function requireAdmin(req: Request, permission: string) {
  const session = await requireAdminApiAccess(req, permission);
  return session && (session.user as any).role === "admin" ? session : null;
}

export async function GET(req: Request) {
  if (!(await requireAdmin(req, "view"))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json(await blogAnnouncementOverview());
}

/** `{ action: "send" | "skip", slugs }` for posts that are waiting. */
export async function POST(req: Request) {
  const session = await requireAdmin(req, "create");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const slugs = Array.isArray(body?.slugs) ? body.slugs.filter((slug: unknown): slug is string => typeof slug === "string").slice(0, 50) : [];
  if (!slugs.length) return NextResponse.json({ error: "Choose at least one article." }, { status: 400 });
  const actor = session.user as any;

  if (body.action === "skip") {
    const skipped = await skipBlogPosts(slugs);
    if (skipped.length) await recordActivity({ actor: actor.id, type: "blog.announcement_skipped", label: `Chose not to announce blog posts: ${skipped.join(", ")}`, entityType: "BlogMailing" });
    return NextResponse.json(await blogAnnouncementOverview());
  }
  if (body.action !== "send") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  if (!blogNewPostEmailsEnabled()) {
    return NextResponse.json({ error: "Blog emails are switched off on the server (BLOG_NEW_POST_EMAILS=off)." }, { status: 409 });
  }

  const mailing = await startBlogMailing(slugs, { id: actor.id, name: actor.name });
  if (!mailing) return NextResponse.json({ error: "These articles have already been sent or skipped." }, { status: 409 });
  await recordActivity({
    actor: actor.id,
    type: "blog.announcement_sent",
    label: `Sent the email and notifications for ${mailing.slugs.length} blog post${mailing.slugs.length === 1 ? "" : "s"}`,
    entityType: "BlogMailing",
    entityId: mailing.id,
    metadata: { slugs: mailing.slugs },
  });
  // Sending takes minutes, so it carries on after the reply. If the server
  // restarts, the scheduled job picks the mailing up from its cursor.
  void deliverStartedMailings().catch((error) => console.error("[blog-mail] send failed", error));
  return NextResponse.json(await blogAnnouncementOverview());
}
