import { NextResponse } from "next/server";
import { requireRetentionAccess, retentionActor } from "@/lib/retention/retentionAccess";
import { logContact, resolveFlag } from "@/lib/retention/retentionService";
import { recordStaffActivity, userNameOf } from "@/lib/staffActivity";

export const dynamic = "force-dynamic";

/** `{ action: "contact", channel, note }` logs a call; `{ action: "resolve", outcome, note }` settles the flag and its task. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await requireRetentionAccess("manage");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const actor = retentionActor(session);
  try {
    if (body.action === "contact" || body.action === "resolve") {
      const flag: any = body.action === "contact" ? await logContact(params.id, body, actor) : await resolveFlag(params.id, body, actor);
      const studentName = (await userNameOf(flag?.student)) || "a student";
      await recordStaffActivity({
        actorId: actor.id,
        type: body.action === "contact" ? "retention.flag.contacted" : "retention.flag.resolved",
        label: body.action === "contact"
          ? `Retention: contacted ${studentName}'s family (${String(body.channel || "call").replace(/_/g, " ")}) on an at-risk flag`
          : `Retention: closed ${studentName}'s at-risk flag as ${String(body.outcome || "").replace(/_/g, " ")}`,
        targetUserId: flag?.student,
        entityType: "RetentionFlag",
        entityId: params.id,
        metadata: body.action === "contact" ? { channel: body.channel || "call" } : { outcome: body.outcome },
      });
      return NextResponse.json(flag);
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Could not update this flag." }, { status: 400 });
  }
}
