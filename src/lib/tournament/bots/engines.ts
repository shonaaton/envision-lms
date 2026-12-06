import { Chess } from "chess.js";
import { safestFallbackMove, type VerboseMove } from "@/lib/chess/fallbackMove";
import { texelBestMove, texelInstalled } from "@/lib/engine/texel";
import { maiaServerMove } from "@/lib/maia/maiaServer";
import type { BotProfile } from "@/lib/tournament/bots/roster";

/**
 * How each house player chooses a move.
 *
 * - Rookie: the in-app Rookie's character, a 36% chance of any legal move,
 *   otherwise Texel at the bottom of its scale.
 * - Texel 600 / 1000: Texel with UCI_Elo.
 * - Maia 1100: the human-like net, played at low temperature.
 *
 * Every engine falls back down a chain (Maia -> Texel 1100 -> one-ply material
 * heuristic), so a bot always moves: a missing Texel binary makes the bots
 * weaker, never stuck.
 */

export const ROOKIE_BLUNDER_CHANCE = 0.36;
const ROOKIE_TEXEL_ELO = 300;
const MAIA_TEMPERATURE = 0.25;

export type BotMove = { from: string; to: string; promotion?: string; via: string };

export type BotMoveInput = {
  bot: BotProfile;
  startFen?: string | null;
  moveHistorySAN: string[];
  /** The bot's remaining clock, to keep thinking short in time trouble. */
  clockMs: number;
  /** Set by the health guard: think less, prefer the cheap paths. */
  fast?: boolean;
  random?: () => number;
};

function replay(startFen: string | null | undefined, sans: string[]) {
  const chess = startFen ? new Chess(startFen) : new Chess();
  const fens = [chess.fen()];
  for (const san of sans) {
    chess.move(san);
    fens.push(chess.fen());
  }
  return { chess, fens };
}

function toMove(move: { from: string; to: string; promotion?: string }, via: string): BotMove {
  return { from: move.from, to: move.to, promotion: move.promotion || undefined, via };
}

function parseUci(uci: string, legal: VerboseMove[]) {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.slice(4, 5) || undefined;
  return legal.find((move) => move.from === from && move.to === to && (move.promotion || undefined) === promotion) || null;
}

/** Texel's think time for a bot: short, and shorter still in time trouble or under load. */
export function texelMovetime(clockMs: number, fast?: boolean) {
  if (fast) return 80;
  if (clockMs < 10_000) return 50;
  if (clockMs < 20_000) return 100;
  if (clockMs < 60_000) return 150;
  return 250;
}

async function viaTexel(fen: string, elo: number, clockMs: number, fast: boolean | undefined, legal: VerboseMove[]) {
  if (!texelInstalled()) return null;
  try {
    const uci = await texelBestMove({ fen, elo, movetimeMs: texelMovetime(clockMs, fast), pool: "bots" });
    return parseUci(uci, legal);
  } catch (error) {
    console.warn("[bots] texel failed", (error as Error)?.message);
    return null;
  }
}

export async function chooseBotMove(input: BotMoveInput): Promise<BotMove | null> {
  const random = input.random || Math.random;
  const { chess, fens } = replay(input.startFen, input.moveHistorySAN || []);
  const legal = chess.moves({ verbose: true }) as VerboseMove[];
  if (!legal.length) return null;
  const fen = chess.fen();
  const fallback = () => {
    const move = safestFallbackMove(chess);
    return move ? toMove(move, "heuristic") : toMove(legal[0], "first-legal");
  };

  if (input.bot.engine === "rookie") {
    if (random() < ROOKIE_BLUNDER_CHANCE) return toMove(legal[Math.floor(random() * legal.length)], "random");
    if (input.fast) return fallback();
    const move = await viaTexel(fen, ROOKIE_TEXEL_ELO, input.clockMs, false, legal);
    return move ? toMove(move, "texel") : fallback();
  }

  if (input.bot.engine === "maia") {
    try {
      const move = await maiaServerMove({
        model: `maia-${input.bot.elo}`,
        fens: fens.slice(-8),
        legalMoves: legal,
        turn: chess.turn(),
        temperature: MAIA_TEMPERATURE,
      });
      if (move) return toMove(move, "maia");
    } catch (error) {
      console.warn("[bots] maia failed", (error as Error)?.message);
    }
    const move = await viaTexel(fen, input.bot.elo, input.clockMs, input.fast, legal);
    return move ? toMove(move, "texel") : fallback();
  }

  const move = await viaTexel(fen, input.bot.elo, input.clockMs, input.fast, legal);
  return move ? toMove(move, "texel") : fallback();
}
