import { NextResponse } from "next/server";
import { errorMessage, forbidden, getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { deleteTournament, getTournamentForAdmin, listRegistrations, updateTournament } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("view"))) return forbidden();
  const tournament = await getTournamentForAdmin(params.id);
  if (!tournament) return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
  return NextResponse.json({ tournament, registrations: await listRegistrations(params.id) });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("edit"))) return forbidden();
  try {
    return NextResponse.json({ tournament: await updateTournament(params.id, await req.json()) });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Could not save the tournament.") }, { status: 400 });
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("delete"))) return forbidden();
  try {
    await deleteTournament(params.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Could not delete the tournament.") }, { status: 400 });
  }
}
