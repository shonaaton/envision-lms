import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Tournament } from "@/models/Tournament";
import { TournamentGame } from "@/models/TournamentGame";
import { playerKeyForExternal, playerKeyForUser } from "@/lib/tournamentEngine";
import { isExportableGame, slugForFile, tournamentGamePgn } from "@/lib/tournament/gamePgn";
import { canReviewAllGames, memberCanViewTournament } from "@/lib/tournament/reviewAccess";
import { getTournamentGuestUsername } from "@/lib/tournamentGuests";
import { inactiveStudentMessage, isCurrentStudent } from "@/lib/studentAccess";

export const dynamic = "force-dynamic";

/**
 * PGN download for a tournament.
 *
 *   ?game=<id>      one game - anyone who can watch the event
 *   ?player=<key>   one player's games - staff for anyone, a player for themself
 *   (neither)       every game of the event - staff only
 *
 * Byes and boards where nobody moved are left out: they hold no game.
 */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const session = await auth();
  await dbConnect();
  const tournament: any = await Tournament.findById(params.id).select("name type participants externalParticipants access externalInvite initialClockSeconds timeControlMinutes incrementSeconds").lean();
  if (!tournament) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });

  const url = new URL(request.url);
  const gameId = url.searchParams.get("game") || "";
  const playerParam = url.searchParams.get("player") || "";

  const role = String((session?.user as any)?.role || "");
  const userId = String((session?.user as any)?.id || "");
  if (role === "student" && !(await isCurrentStudent(userId))) {
    return NextResponse.json({ error: inactiveStudentMessage }, { status: 403 });
  }
  const staff = canReviewAllGames(role);

  const cookieStore = await cookies();
  const guestToken = String(tournament.externalInvite?.token || "");
  const guestUsername = !session && guestToken ? getTournamentGuestUsername(cookieStore, guestToken) : "";
  const guestJoined = guestUsername
    ? (tournament.externalParticipants || []).some((player: any) => String(player.username || "").toLowerCase() === guestUsername.toLowerCase())
    : false;
  const myKey = guestJoined ? playerKeyForExternal(guestUsername) : userId ? playerKeyForUser(userId) : "";
  const canView = guestJoined || (session ? memberCanViewTournament(role, userId, tournament) : false);
  if (!canView) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const base = slugForFile(tournament.name);
  let filter: Record<string, unknown>;
  let fileName: string;

  if (gameId) {
    filter = { _id: gameId, tournament: params.id };
    fileName = `${base}-game.pgn`;
  } else if (playerParam) {
    if (!staff && playerParam !== myKey) return NextResponse.json({ error: "You can download only your own games." }, { status: 403 });
    filter = { tournament: params.id, $or: [{ whiteKey: playerParam }, { blackKey: playerParam }] };
    fileName = `${base}-player.pgn`;
  } else {
    if (!staff) return NextResponse.json({ error: "Only staff can download every game." }, { status: 403 });
    filter = { tournament: params.id };
    fileName = `${base}-all-games.pgn`;
  }

  const games = (
    await TournamentGame.find(filter)
      .select("source roundNumber tableNumber whiteName blackName whiteKey blackKey result termination startFen moveHistorySAN startedAt createdAt")
      .sort({ roundNumber: 1, startedAt: 1, tableNumber: 1 })
      .lean()
  ).filter(isExportableGame);

  if (gameId && !games.length) return NextResponse.json({ error: "That game has no moves to export." }, { status: 404 });

  if (playerParam && games.length) {
    const sample: any = games[0];
    const name = sample.whiteKey === playerParam ? sample.whiteName : sample.blackName;
    if (name) fileName = `${base}-${slugForFile(name)}.pgn`;
  }

  const body = games.map((game: any) => tournamentGamePgn(game, tournament)).join("\n\n") + "\n";
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/x-chess-pgn; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
