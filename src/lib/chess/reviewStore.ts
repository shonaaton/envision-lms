import "server-only";

import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import { ChessGame, ChessGameAnalysis } from "@/models/Chess";
import { buildGameReview, positionsToAnalyse, REVIEW_ANALYSIS_VERSION, sanitizeRawEvals } from "./gameReview";

export type ReviewGamePayload = {
  id: string;
  studentId: string;
  pgn: string;
  platform: string;
  playedAt: string;
  whiteUsername: string;
  blackUsername: string;
  whiteRating: number | null;
  blackRating: number | null;
  studentColor: "white" | "black";
  result: string;
  termination: string;
  opening: string;
  eco: string;
  timeControl: string;
  timeControlCategory: string;
  gameUrl: string;
  rawEvals: unknown[] | null;
  analysedAt: string | null;
};

/** One game of this student, with any stored review. Null if not theirs. */
export async function loadReviewGame(studentId: string, gameId: string): Promise<ReviewGamePayload | null> {
  if (!Types.ObjectId.isValid(gameId)) return null;
  await dbConnect();
  const game: any = await ChessGame.findOne({ _id: gameId, student: studentId }).lean();
  if (!game) return null;
  const analysis: any = await ChessGameAnalysis.findOne({ game: game._id }, { rawEvals: 1, analysisVersion: 1, updatedAt: 1 }).lean();
  const usable = analysis?.rawEvals && Array.isArray(analysis.rawEvals) ? analysis.rawEvals : null;
  return {
    id: String(game._id),
    studentId: String(game.student),
    pgn: game.pgn || "",
    platform: game.platform,
    playedAt: new Date(game.playedAt).toISOString(),
    whiteUsername: game.whiteUsername,
    blackUsername: game.blackUsername,
    whiteRating: game.whiteRating ?? null,
    blackRating: game.blackRating ?? null,
    studentColor: game.studentColor,
    result: game.result,
    termination: game.termination || "",
    opening: game.opening || "",
    eco: game.eco || "",
    timeControl: game.timeControl || "",
    timeControlCategory: game.timeControlCategory || "",
    gameUrl: game.gameUrl || "",
    rawEvals: usable,
    analysedAt: usable && analysis?.updatedAt ? new Date(analysis.updatedAt).toISOString() : null,
  };
}

/** Stores the browser's engine run and the summary numbers derived from it. */
export async function saveReviewEvals(input: { studentId: string; gameId: string; evals: unknown; depth?: number; userId?: string }) {
  if (!Types.ObjectId.isValid(input.gameId)) return { error: "Game not found", status: 404 } as const;
  await dbConnect();
  const game: any = await ChessGame.findOne({ _id: input.gameId, student: input.studentId }, { pgn: 1, studentColor: 1, student: 1 }).lean();
  if (!game?.pgn) return { error: "Game not found", status: 404 } as const;

  let positions: string[];
  try {
    positions = positionsToAnalyse(game.pgn);
  } catch {
    return { error: "This game's moves could not be read.", status: 422 } as const;
  }
  const evals = sanitizeRawEvals(input.evals, positions.length);
  if (!evals) return { error: "Analysis does not match this game.", status: 400 } as const;

  const review = buildGameReview(game.pgn, evals);
  const mine = game.studentColor === "black" ? review.black : review.white;
  await ChessGameAnalysis.updateOne(
    { game: game._id },
    {
      $set: {
        student: game.student,
        rawEvals: evals,
        accuracy: mine.accuracy,
        acpl: mine.acpl,
        inaccuracies: mine.counts.inaccuracy,
        mistakes: mine.counts.mistake,
        blunders: mine.counts.blunder,
        missedWins: mine.counts.miss,
        whiteAccuracy: review.white.accuracy,
        blackAccuracy: review.black.accuracy,
        classCounts: { white: review.white.counts, black: review.black.counts },
        analysisVersion: REVIEW_ANALYSIS_VERSION,
        engineDepth: Number(input.depth) || undefined,
        ...(input.userId && Types.ObjectId.isValid(input.userId) ? { analysedBy: input.userId } : {}),
      },
    },
    { upsert: true }
  );
  return { ok: true, accuracy: mine.accuracy } as const;
}

/** Student-side accuracy for games already reviewed, keyed by game id. */
export async function reviewAccuracyByGame(gameIds: string[]) {
  const ids = gameIds.filter((id) => Types.ObjectId.isValid(id));
  if (!ids.length) return new Map<string, number>();
  const rows: any[] = await ChessGameAnalysis.find({ game: { $in: ids }, accuracy: { $ne: null } }, { game: 1, accuracy: 1 }).lean();
  return new Map(rows.map((row) => [String(row.game), Number(row.accuracy)]));
}
