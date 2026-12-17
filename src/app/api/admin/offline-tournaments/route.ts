import { NextResponse } from "next/server";
import { errorMessage, forbidden, getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { createTournament, listTournamentsForAdmin } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getOfflineTournamentActor("view"))) return forbidden();
  return NextResponse.json({ tournaments: await listTournamentsForAdmin() });
}

export async function POST(req: Request) {
  const actor = await getOfflineTournamentActor("create");
  if (!actor) return forbidden();
  try {
    const tournament = await createTournament(await req.json(), actor);
    return NextResponse.json({ tournament });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Could not create the tournament.") }, { status: 400 });
  }
}
