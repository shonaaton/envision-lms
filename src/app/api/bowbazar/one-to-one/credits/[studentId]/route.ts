import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { creditHistory } from "@/lib/branch/privateClasses";

export const dynamic = "force-dynamic";

/** A student's credit history and one-to-one classes. */
export async function GET(_req: Request, { params }: { params: { studentId: string } }) {
  const access = await requireBranchAccess("attendance");
  if (!access) return forbidden();
  try {
    return NextResponse.json(await creditHistory(access.branch, params.studentId));
  } catch (error) {
    return branchErrorResponse(error);
  }
}
