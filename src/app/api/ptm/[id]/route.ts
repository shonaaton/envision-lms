import { NextResponse } from "next/server";
import { requirePtmViewer } from "@/lib/ptm/ptmAccess";
import { ptmErrorResponse } from "@/lib/ptm/ptmHttp";
import { applyPtmAction } from "@/lib/ptm/ptmService";
import { recordStaffActivity, subjectOf } from "@/lib/staffActivity";
export const dynamic = "force-dynamic";
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const viewer = await requirePtmViewer();
  if (!viewer) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = await req.json();
    const ptm: any = await applyPtmAction(params.id, body, viewer);
    const who = subjectOf(ptm);
    await recordStaffActivity({ actorId: (viewer as any).id, type: `ptm.${String(body?.action || "updated")}`, label: `PTM ${String(body?.action || "updated").replace(/_/g, " ")}${who ? ` for ${who}` : ""}`, targetUserId: ptm?.student?._id || ptm?.student, entityType: "Ptm", entityId: params.id, metadata: { status: ptm?.status } });
    return NextResponse.json({ ptm });
  }
  catch (error) { return ptmErrorResponse(error); }
}
