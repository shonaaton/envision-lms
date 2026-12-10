import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { adjustCredits, savePacks, sellPack } from "@/lib/branch/privateClasses";
import { deliverReceipt } from "@/lib/branch/receipts";

export const dynamic = "force-dynamic";

/** Selling packs, adjusting credits by hand and setting the packs on offer: all need "fees". */
export async function POST(req: Request) {
  const access = await requireBranchAccess("fees");
  if (!access) return forbidden();
  try {
    const body = await req.json();
    const actor = { id: access.actorId, name: String(access.user.name || "") };
    if (body?.action === "sell") {
      const sold = await sellPack(access.branch, body, actor);
      if (!sold.receipt) return NextResponse.json(sold);
      const delivery = await deliverReceipt(access.branch, sold.receipt.paymentId, req);
      return NextResponse.json({ ...sold, receipt: { ...sold.receipt, ...delivery } });
    }
    if (body?.action === "adjust") return NextResponse.json(await adjustCredits(access.branch, body, actor));
    if (body?.action === "packs") return NextResponse.json(await savePacks(access.branch, body));
    return NextResponse.json({ error: "Choose what to do." }, { status: 400 });
  } catch (error) {
    return branchErrorResponse(error);
  }
}
