import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { adjustCredits, creditLog, savePacks, sellPack } from "@/lib/branch/privateClasses";
import { deliverReceipt } from "@/lib/branch/receipts";

export const dynamic = "force-dynamic";

/** The branch-wide credit log for a month: ?month=YYYY-MM&kind=&student=. Same access as one student's history. */
export async function GET(req: Request) {
  const access = await requireBranchAccess("attendance");
  if (!access) return forbidden();
  try {
    const url = new URL(req.url);
    const log = await creditLog(access.branch, {
      month: url.searchParams.get("month"),
      kind: url.searchParams.get("kind"),
      student: url.searchParams.get("student"),
    });
    return NextResponse.json(log);
  } catch (error) {
    return branchErrorResponse(error);
  }
}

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
