import { NextResponse } from "next/server";
import { resolveLeaveViewer } from "@/lib/leave/leaveAccess";
import { forbidden, leaveErrorResponse } from "@/lib/leave/leaveHttp";
import { applyLeaveAction } from "@/lib/leave/leaveService";
import { recordStaffActivity, subjectOf } from "@/lib/staffActivity";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const viewer = await resolveLeaveViewer();
  if (!viewer) return forbidden();
  try {
    const body = await req.json();
    const leave: any = await applyLeaveAction(params.id, body, viewer);
    const verb: Record<string, string> = { approve: "Approved", reject: "Rejected", cancel: "Cancelled" };
    const who = subjectOf(leave) || leave?.userName || "";
    await recordStaffActivity({
      actorId: viewer.id,
      type: `leave.${String(body?.action || "updated")}`,
      label: `${verb[String(body?.action)] || "Updated"} leave${who ? ` for ${who}` : ""}`,
      targetUserId: leave?.user?._id || leave?.user,
      entityType: "StaffLeave",
      entityId: params.id,
      metadata: { status: leave?.status, ...(body?.reason ? { reason: String(body.reason).slice(0, 300) } : {}) },
    });
    return NextResponse.json({ leave });
  } catch (error) {
    return leaveErrorResponse(error);
  }
}
