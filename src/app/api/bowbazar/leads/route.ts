import { NextResponse } from "next/server";
import { branchErrorResponse, forbidden, requireBranchAccess } from "@/lib/branch/http";
import { createLeadByHand, listLeads } from "@/lib/branch/leads";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await requireBranchAccess("students");
  if (!access) return forbidden();
  try {
    return NextResponse.json({ leads: await listLeads(access.branch) });
  } catch (error) {
    return branchErrorResponse(error);
  }
}

/** Staff add a lead by hand: `{ name, phone, countryCode?, email?, address?, message?, note?, status?, sendDetails? }`. */
export async function POST(req: Request) {
  const access = await requireBranchAccess("students");
  if (!access) return forbidden();
  try {
    return NextResponse.json(await createLeadByHand(access.branch, await req.json(), { id: access.actorId, name: String(access.user.name || "") }));
  } catch (error) {
    return branchErrorResponse(error);
  }
}
