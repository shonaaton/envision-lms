import { NextResponse } from "next/server";
import { Chess } from "chess.js";
import { auth } from "@/lib/auth";
import { TexelBusyError, texelBestMove, texelInstalled } from "@/lib/engine/texel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Texel runs on the server (lib/engine/texel.ts). Play vs Computer gets its own pool of 3; a
// full pool answers 503 and the browser lets Stockfish play the move instead.

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const fen = String(body?.fen || "").trim();
  let legalMoves: string[] = [];
  try {
    const game = new Chess(fen);
    legalMoves = (game.moves({ verbose: true }) as Array<{ from: string; to: string; promotion?: string }>).map(
      (move) => `${move.from}${move.to}${move.promotion || ""}`,
    );
  } catch {
    return NextResponse.json({ error: "Invalid position" }, { status: 400 });
  }
  if (!legalMoves.length) return NextResponse.json({ error: "No legal moves" }, { status: 400 });

  // null = full strength; otherwise Texel's UCI_Elo (it accepts roughly -625 to 2540).
  const elo = body?.elo === null || body?.elo === undefined ? null : clampNumber(body.elo, -600, 2500, 1200);
  const movetimeMs = clampNumber(body?.movetimeMs, 100, 5_000, 800);

  if (!texelInstalled()) {
    return NextResponse.json({ error: "Texel is not installed on this server" }, { status: 503 });
  }

  try {
    const move = await texelBestMove({ fen, elo, movetimeMs, pool: "play" });
    if (!legalMoves.includes(move)) {
      return NextResponse.json({ error: "Texel returned no legal move" }, { status: 502 });
    }
    return NextResponse.json({ move });
  } catch (error: any) {
    if (error instanceof TexelBusyError) return NextResponse.json({ error: "Texel is busy" }, { status: 503 });
    return NextResponse.json({ error: error?.message || "Texel failed" }, { status: 502 });
  }
}
