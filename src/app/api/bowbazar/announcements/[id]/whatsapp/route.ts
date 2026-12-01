import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { announcementWhatsAppResults, submitAnnouncementTemplate } from "@/lib/branch/announcementWhatsApp";
import { BranchError } from "@/lib/branch/errors";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";

export const dynamic = "force-dynamic";

/** Each family's WhatsApp result for this announcement. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const access = await requireBranchAccess("messages");
  if (!access) return forbidden();
  try {
    if (!Types.ObjectId.isValid(params.id)) throw new BranchError("Not found.", 404);
    return NextResponse.json({ results: await announcementWhatsAppResults(access.branch, params.id) });
  } catch (error) {
    return branchErrorResponse(error);
  }
}

/** Submits (or re-submits, after a failed submission) the announcement's template to Meta. */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const access = await requireBranchAccess("messages");
  if (!access) return forbidden();
  try {
    if (!Types.ObjectId.isValid(params.id)) throw new BranchError("Not found.", 404);
    return NextResponse.json(await submitAnnouncementTemplate(access.branch, params.id, { id: access.actorId, name: access.user.name }));
  } catch (error) {
    return branchErrorResponse(error);
  }
}
