import { NextResponse } from "next/server";
import { resolveAuthorizedChessStudent } from "@/lib/chess/access";
import { loadReviewGame, saveReviewEvals } from "@/lib/chess/reviewStore";

export const dynamic = "force-dynamic";

/** The game, plus its stored engine review if one has been run. */
export async function GET(req: Request, { params }: { params: { gameId: string } }) {
  const url = new URL(req.url);
  const access = await resolveAuthorizedChessStudent(url.searchParams.get("studentId"), "games");
  if (!access) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const game = await loadReviewGame(access.studentId, params.gameId);
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });
  return NextResponse.json({ game });
}

/**
 * Saves a finished Game Review. The engine runs in the viewer's browser (the
 * VPS has two cores and no room for full-game analysis); the server re-derives
 * every number it stores from the raw evals and the game's own PGN.
 */
export async function POST(req: Request, { params }: { params: { gameId: string } }) {
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const access = await resolveAuthorizedChessStudent(body.studentId || url.searchParams.get("studentId"), "games");
  if (!access) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const userId = String((access.session.user as any)?.id || "");
  const result = await saveReviewEvals({ studentId: access.studentId, gameId: params.gameId, evals: body.evals, depth: body.depth, userId });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
