import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isValidObjectId } from "mongoose";
import { requireAdminApiAccess } from "@/lib/adminApiAccess";
import { dbConnect } from "@/lib/db";
import { recordActivity } from "@/lib/activity";
import { GoogleReview } from "@/models/GoogleReview";

export const dynamic = "force-dynamic";

/** Hide a Google review from the public pages, or show it again. It stays on Google either way. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await requireAdminApiAccess(req, "edit");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!isValidObjectId(params.id)) return NextResponse.json({ error: "Unknown review." }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  if (typeof body?.isPublished !== "boolean") {
    return NextResponse.json({ error: "isPublished must be true or false." }, { status: 400 });
  }

  await dbConnect();
  const review: any = await GoogleReview.findByIdAndUpdate(
    params.id,
    { $set: { isPublished: body.isPublished } },
    { new: true }
  ).lean();
  if (!review) return NextResponse.json({ error: "Unknown review." }, { status: 404 });

  await recordActivity({
    actor: (session.user as any).id,
    type: body.isPublished ? "google_review.shown" : "google_review.hidden",
    label: `${body.isPublished ? "Showed" : "Hid"} ${review.reviewerName}'s Google review on the website`,
    entityType: "GoogleReview",
    entityId: String(review._id),
  }).catch(() => undefined);

  revalidatePath("/");
  revalidatePath("/book-free-demo-class");
  return NextResponse.json({ ok: true, isPublished: review.isPublished });
}
