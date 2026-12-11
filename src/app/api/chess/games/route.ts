import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { resolveAuthorizedChessStudent } from "@/lib/chess/access";
import { gameListQuery } from "@/lib/chess/gameListFilter";
import { reviewAccuracyByGame } from "@/lib/chess/reviewStore";
import { dbConnect } from "@/lib/db";
import { ChessAccount, ChessGame } from "@/models/Chess";

export const dynamic = "force-dynamic";

/** Every imported game of a student from their linked accounts, filtered and paged. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const access = await resolveAuthorizedChessStudent(url.searchParams.get("studentId"), "games");
  if (!access) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await dbConnect();
  const page = Math.max(1, Number(url.searchParams.get("page") || 1) || 1);
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") || 25) || 25));
  const accounts: any[] = await ChessAccount.find({ student: access.studentId, isActive: true }, { _id: 1 }).lean();
  const filter = {
    student: new Types.ObjectId(access.studentId),
    chessAccount: { $in: accounts.map((account) => account._id) },
    ...gameListQuery({
      range: url.searchParams.get("range") || "all",
      from: url.searchParams.get("from"),
      to: url.searchParams.get("to"),
      platform: url.searchParams.get("platform"),
      timeControl: url.searchParams.get("timeControl"),
      result: url.searchParams.get("result"),
      color: url.searchParams.get("color"),
      opponent: url.searchParams.get("opponent"),
    }),
  };
  const [games, total, results] = await Promise.all([
    ChessGame.find(filter, { pgn: 0 }).sort({ playedAt: -1 }).skip((page - 1) * limit).limit(limit).lean() as Promise<any[]>,
    ChessGame.countDocuments(filter),
    ChessGame.aggregate([{ $match: filter }, { $group: { _id: "$result", count: { $sum: 1 } } }]),
  ]);
  const reviewAccuracy = await reviewAccuracyByGame(games.map((game) => String(game._id)));
  const tally = Object.fromEntries(results.map((row: any) => [row._id, row.count]));
  return NextResponse.json({
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    tally: { win: tally.win || 0, draw: tally.draw || 0, loss: tally.loss || 0 },
    games: games.map((game) => ({
      id: game._id.toString(),
      result: game.result,
      studentColor: game.studentColor,
      opponentUsername: game.opponentUsername,
      studentRating: game.studentRating || null,
      opponentRating: game.opponentRating || null,
      ratingChange: game.ratingChange || null,
      opening: game.opening || "Unknown",
      eco: game.eco || "",
      timeControl: game.timeControl || "",
      timeControlCategory: game.timeControlCategory,
      platform: game.platform,
      playedAt: game.playedAt.toISOString(),
      gameUrl: game.gameUrl || "",
      moveCount: game.moveCount || null,
      reviewAccuracy: reviewAccuracy.get(String(game._id)) ?? null,
    })),
  });
}
