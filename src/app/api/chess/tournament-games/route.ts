import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { resolveAuthorizedChessStudent } from "@/lib/chess/access";
import { tournamentGameQuery, tournamentTimeCategory } from "@/lib/chess/gameListFilter";
import { reviewAccuracyByGame } from "@/lib/chess/reviewStore";
import { dbConnect } from "@/lib/db";
import { Tournament } from "@/models/Tournament";
import { TournamentGame } from "@/models/TournamentGame";

export const dynamic = "force-dynamic";

/**
 * A student's games in Envision's own tournaments, for the chess profile's
 * Tournament Games section: the same filters and paging as the platform list.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const access = await resolveAuthorizedChessStudent(url.searchParams.get("studentId"), "games");
  if (!access) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await dbConnect();
  const studentId = new Types.ObjectId(access.studentId);
  const page = Math.max(1, Number(url.searchParams.get("page") || 1) || 1);
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") || 25) || 25));
  const filters = {
    range: url.searchParams.get("range") || "all",
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    timeControl: url.searchParams.get("timeControl"),
    color: url.searchParams.get("color"),
    opponent: url.searchParams.get("opponent"),
    tournamentId: url.searchParams.get("tournamentId"),
  };
  const result = url.searchParams.get("result");
  const filter = tournamentGameQuery(studentId, { ...filters, result });
  const tallyFor = (value: string) => TournamentGame.countDocuments(tournamentGameQuery(studentId, { ...filters, result: value }));

  const [games, total, win, draw, loss, playedIn] = await Promise.all([
    TournamentGame.find(filter, { moveHistoryUCI: 0, pgn: 0, fen: 0 }).sort({ startedAt: -1 }).skip((page - 1) * limit).limit(limit).lean() as Promise<any[]>,
    TournamentGame.countDocuments(filter),
    tallyFor("win"),
    tallyFor("draw"),
    tallyFor("loss"),
    TournamentGame.distinct("tournament", tournamentGameQuery(studentId, { range: "all" })),
  ]);
  const tournaments: any[] = await Tournament.find({ _id: { $in: playedIn } }, { name: 1, startsAt: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean();
  const names = new Map(tournaments.map((item) => [String(item._id), item.name]));
  const reviewAccuracy = await reviewAccuracyByGame(games.map((game) => String(game._id)));

  return NextResponse.json({
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    tally: { win, draw, loss },
    tournaments: tournaments.map((item) => ({ id: String(item._id), name: item.name })),
    games: games.map((game) => {
      const white = String(game.whiteUser || "") === access.studentId;
      const outcome = game.result === "1/2-1/2" ? "draw" : (game.result === "1-0") === white ? "win" : "loss";
      const clockMs = Number(game.initialClockMs || 0);
      const incrementSec = Math.round(Number(game.incrementMs || 0) / 1000);
      return {
        id: String(game._id),
        tournamentId: String(game.tournament),
        tournamentName: names.get(String(game.tournament)) || "Tournament",
        source: game.source,
        roundNumber: game.roundNumber || null,
        result: outcome,
        studentColor: white ? "white" : "black",
        opponentUsername: (white ? game.blackName : game.whiteName) || "?",
        studentRating: (white ? game.whiteRating : game.blackRating) || null,
        opponentRating: (white ? game.blackRating : game.whiteRating) || null,
        ratingChange: (white ? game.whiteRatingDiff : game.blackRatingDiff) ?? null,
        termination: game.termination,
        moveCount: Math.ceil((game.moveHistorySAN?.length || 0) / 2),
        timeControl: `${Math.round(clockMs / 60000)}+${incrementSec}`,
        timeControlCategory: tournamentTimeCategory(clockMs),
        playedAt: new Date(game.startedAt || game.createdAt).toISOString(),
        reviewAccuracy: reviewAccuracy.get(String(game._id)) ?? null,
      };
    }),
  });
}
