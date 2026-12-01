import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { setUpcomingFee } from "@/lib/branch/service";

export const dynamic = "force-dynamic";

/** Change or waive a month that is not billed yet. Body: { student, month, action, amount?, reason? }. */
export async function POST(req: Request) {
  const access = await requireBranchAccess("fees");
  if (!access) return forbidden();
  try {
    return NextResponse.json(await setUpcomingFee(access.branch, await req.json(), { name: access.user.name }));
  } catch (error) {
    return branchErrorResponse(error);
  }
}
