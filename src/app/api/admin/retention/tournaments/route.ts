import { NextResponse } from "next/server";
import { requireRetentionAccess, retentionActor } from "@/lib/retention/retentionAccess";
import { errorMessage } from "@/lib/retention/routeErrors";
import { applyTournamentAction, tournamentBoard } from "@/lib/retention/tournamentDetailsService";
import { recordStaffActivity, userNameOf } from "@/lib/staffActivity";

export const dynamic = "force-dynamic";

/** The Tournament details tab: `?month=YYYY-MM` (defaults to this month). */
export async function GET(req: Request) {
  const session = await requireRetentionAccess("view");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const month = new URL(req.url).searchParams.get("month");
  return NextResponse.json(await tournamentBoard(month, retentionActor(session).id));
}

/** Mark sent / not sent, fix a student's place, ask Saptarshi for a place's tournaments, answer or withdraw a request. */
export async function POST(req: Request) {
  const session = await requireRetentionAccess("manage");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  try {
    const actor = retentionActor(session);
    const result = await applyTournamentAction(body, actor);
    const action = String(body?.action || "");
    const studentIds: string[] = Array.isArray(body?.studentIds) ? body.studentIds : body?.studentId ? [body.studentId] : [];
    const single = studentIds.length === 1 ? await userNameOf(studentIds[0]) : "";
    await recordStaffActivity({
      actorId: actor.id,
      type: `retention.tournament_details.${action || "updated"}`,
      label: `Tournament details: ${result.message}${single ? ` (${single})` : ""}`,
      targetUserId: studentIds.length === 1 ? studentIds[0] : undefined,
      entityType: action.includes("request") ? "TournamentDetailsRequest" : "TournamentDetailsSend",
      entityId: body?.requestId,
      metadata: { action, monthKey: body?.monthKey, students: studentIds.length || undefined },
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Could not save.") }, { status: 400 });
  }
}
