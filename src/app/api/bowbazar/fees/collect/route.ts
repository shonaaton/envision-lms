import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { deliverReceipt } from "@/lib/branch/receipts";
import { recordGroupPayment } from "@/lib/branch/service";

export const dynamic = "force-dynamic";

/** Pays several of a family's months at once on one receipt: `{ studentId, billIds, mode, paidAt, reference, note }`. */
export async function POST(req: Request) {
  const access = await requireBranchAccess("fees");
  if (!access) return forbidden();
  try {
    const body = await req.json();
    const result = await recordGroupPayment(access.branch, String(body?.studentId || ""), body, { id: access.actorId, name: access.user.name });
    const delivery = await deliverReceipt(access.branch, result.receipt.paymentId, req);
    return NextResponse.json({ ...result, receipt: { ...result.receipt, ...delivery } });
  } catch (error) {
    return branchErrorResponse(error);
  }
}
