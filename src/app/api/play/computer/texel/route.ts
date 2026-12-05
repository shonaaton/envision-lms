import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { NextResponse } from "next/server";
import { Chess } from "chess.js";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Texel (GPL-3, github.com/peterosterlund2/texel) has no browser build, so it runs here: the
// Dockerfile compiles it into /opt/texel. One short-lived process per move keeps nothing
// resident on the 2-vCPU VPS; the cap stops a crowd of games from starving the app.
const TEXEL_PATH = process.env.TEXEL_PATH || "/opt/texel/texel";
const MAX_CONCURRENT = 3;
let running = 0;

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function searchTexel(fen: string, elo: number | null, movetimeMs: number) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(TEXEL_PATH, [], { stdio: ["pipe", "pipe", "ignore"] });
    let buffer = "";
    let settled = false;
    const finish = (error: Error | null, move?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.stdin.write("quit\n");
      } catch {
        // already gone
      }
      child.kill();
      if (error) reject(error);
      else resolve(move || "");
    };
    const timer = setTimeout(() => finish(new Error("Texel timed out")), movetimeMs + 5_000);
    child.on("error", (error) => finish(error));
    child.on("exit", () => finish(new Error("Texel exited without a move")));
    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const match = buffer.match(/^bestmove\s+(\S+)/m);
      if (match) finish(null, match[1]);
    });
    const commands = [
      "uci",
      "setoption name Threads value 1",
      "setoption name Hash value 16",
      elo === null ? "setoption name UCI_LimitStrength value false" : "setoption name UCI_LimitStrength value true",
      ...(elo === null ? [] : [`setoption name UCI_Elo value ${elo}`]),
      "isready",
      "ucinewgame",
      `position fen ${fen}`,
      `go movetime ${movetimeMs}`,
    ];
    child.stdin.write(`${commands.join("\n")}\n`);
  });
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

  if (!existsSync(TEXEL_PATH)) {
    return NextResponse.json({ error: "Texel is not installed on this server" }, { status: 503 });
  }
  if (running >= MAX_CONCURRENT) {
    return NextResponse.json({ error: "Texel is busy" }, { status: 503 });
  }

  running += 1;
  try {
    const move = await searchTexel(fen, elo, movetimeMs);
    if (!legalMoves.includes(move)) {
      return NextResponse.json({ error: "Texel returned no legal move" }, { status: 502 });
    }
    return NextResponse.json({ move });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Texel failed" }, { status: 502 });
  } finally {
    running -= 1;
  }
}
