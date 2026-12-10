import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { changePrivateClass, deletePrivateClass } from "@/lib/branch/privateClasses";

export const dynamic = "force-dynamic";

/** Marking a class needs "attendance"; moving, cancelling or restoring it needs "students". */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const marking = body?.action === "mark" || body?.action === "unmark";
    const access = await requireBranchAccess(marking ? "attendance" : "students");
    if (!access) return forbidden();
    return NextResponse.json(await changePrivateClass(access.branch, params.id, body, { id: access.actorId, name: String(access.user.name || "") }));
  } catch (error) {
    return branchErrorResponse(error);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const access = await requireBranchAccess("students");
  if (!access) return forbidden();
  try {
    return NextResponse.json(await deletePrivateClass(access.branch, params.id, { id: access.actorId, name: String(access.user.name || "") }));
  } catch (error) {
    return branchErrorResponse(error);
  }
}
