import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/db";
import { requireFeesAccess } from "@/lib/feesAccess";
import { findReusedReferences } from "@/lib/paymentReferenceReuse";

export const dynamic = "force-dynamic";

/**
 * Advisory check for the payment forms: has this UTR / UPI reference already
 * been recorded on another paid invoice? The server actions repeat the check,
 * so skipping this call cannot record a reused reference unconfirmed.
 */
export async function GET(request: Request) {
  const session = await requireFeesAccess("payment", "invoices");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(request.url);
  const references = url.searchParams.getAll("ref").slice(0, 10);
  const excludeInvoiceId = url.searchParams.get("invoice") || undefined;
  await dbConnect();
  const matches = await findReusedReferences(references, { excludeInvoiceId });
  return NextResponse.json({ matches });
}
