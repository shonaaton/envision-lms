import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { createPrivateClasses, privateClassesView } from "@/lib/branch/privateClasses";

export const dynamic = "force-dynamic";

/** One-to-one classes and credit balances. Anyone who takes registers sees them; booking needs "students", selling needs "fees". */
export async function GET(req: Request) {
  const access = await requireBranchAccess("attendance");
  if (!access) return forbidden();
  try {
    const url = new URL(req.url);
    const view = await privateClassesView(access.branch, { from: url.searchParams.get("from") || undefined, to: url.searchParams.get("to") || undefined });
    return NextResponse.json({ ...view, canBook: access.can.has("students"), canSell: access.can.has("fees") });
  } catch (error) {
    return branchErrorResponse(error);
  }
}

export async function POST(req: Request) {
  const access = await requireBranchAccess("students");
  if (!access) return forbidden();
  try {
    return NextResponse.json(await createPrivateClasses(access.branch, await req.json(), { id: access.actorId, name: String(access.user.name || "") }));
  } catch (error) {
    return branchErrorResponse(error);
  }
}
