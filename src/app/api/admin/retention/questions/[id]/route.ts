import { NextResponse } from "next/server";
import { updateQuestion } from "@/lib/retention/familyQuestions";
import { requireRetentionAccess, retentionActor } from "@/lib/retention/retentionAccess";
import { errorMessage } from "@/lib/retention/routeErrors";
import { recordStaffActivity } from "@/lib/staffActivity";

export const dynamic = "force-dynamic";

/** Edit a question, switch it off (`active: false`) or move it (`order`). Questions are never deleted: old calls quote them. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await requireRetentionAccess("manage");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const actorId = retentionActor(session).id;
    const question: any = await updateQuestion(params.id, await req.json().catch(() => ({})), actorId);
    await recordStaffActivity({ actorId, type: "retention.question.updated", label: `Retention: edited call question "${String(question?.text || "").slice(0, 80)}"`, entityType: "FamilyCallQuestion", entityId: params.id });
    return NextResponse.json(question);
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Could not save the question.") }, { status: 400 });
  }
}
