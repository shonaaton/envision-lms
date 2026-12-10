import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { adjustBill, recordPayment, removeCharge, removePayment } from "@/lib/branch/service";
import { deliverReceipt } from "@/lib/branch/receipts";

export const dynamic = "force-dynamic";

/** `action`: "pay", "removePayment" (with `paymentId`), "removeCharge" (with `chargeId`) or "adjust". */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const access = await requireBranchAccess("fees");
  if (!access) return forbidden();
  try {
    const body = await req.json();
    if (body?.action === "pay") {
      const bill = await recordPayment(access.branch, params.id, body, { id: access.actorId, name: access.user.name });
      // Email and (once the template is on) WhatsApp go out by themselves; the drawer keeps a manual WhatsApp button.
      const delivery = await deliverReceipt(access.branch, bill.receipt.paymentId, req);
      return NextResponse.json({ ...bill, receipt: { ...bill.receipt, ...delivery } });
    }
    if (body?.action === "removePayment") return NextResponse.json(await removePayment(access.branch, params.id, String(body.paymentId || "")));
    if (body?.action === "removeCharge") return NextResponse.json(await removeCharge(access.branch, params.id, String(body.chargeId || ""), { id: access.actorId, name: String(access.user.name || "") }));
    return NextResponse.json(await adjustBill(access.branch, params.id, body));
  } catch (error) {
    return branchErrorResponse(error);
  }
}
