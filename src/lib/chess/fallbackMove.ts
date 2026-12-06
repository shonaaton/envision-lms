import { Chess } from "chess.js";

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export type VerboseMove = { from: string; to: string; promotion?: string; captured?: string; san: string };

/**
 * Last-resort move when no engine answered: never a random move. Takes the
 * best material swing one ply deep (what we capture minus the most the reply
 * can take), and always plays mate in one. Shared by Play vs Computer and the
 * tournament bots.
 */
export function safestFallbackMove(game: Chess): VerboseMove | null {
  const moves = game.moves({ verbose: true }) as VerboseMove[];
  let best: VerboseMove | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    const probe = new Chess(game.fen());
    probe.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
    if (probe.isCheckmate()) return move;
    let worstReply = 0;
    for (const reply of probe.moves({ verbose: true }) as Array<{ captured?: string; promotion?: string }>) {
      worstReply = Math.max(worstReply, (reply.captured ? PIECE_VALUES[reply.captured] : 0) + (reply.promotion ? 8 : 0));
    }
    const score = (move.captured ? PIECE_VALUES[move.captured] : 0) + (move.promotion ? 8 : 0) - worstReply + Math.random() * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}
