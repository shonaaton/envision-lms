import { describe, expect, it } from "vitest";
import { buildGameReview, moveAccuracy, positionsToAnalyse, sanitizeRawEvals, winChance, type RawEval } from "./gameReview";

// Scholar's-mate trap: Black blunders with 3...Nf6?? and is mated.
const SCHOLARS = `[Event "Live Chess"]
[Site "Chess.com"]
[White "kid"]
[Black "opp"]
[Result "1-0"]

1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:57]} 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

function evalsFor(pgn: string, overrides: Record<number, RawEval>) {
  return positionsToAnalyse(pgn).map((_, index) => overrides[index] || { cp: 20, best: undefined, pv: [] });
}

describe("game review", () => {
  it("reads chess.com PGNs with clock comments", () => {
    expect(positionsToAnalyse(SCHOLARS)).toHaveLength(8); // start + 7 moves
  });

  it("win chance and accuracy follow the lichess curves", () => {
    expect(winChance({ cp: 0 })).toBeCloseTo(50);
    expect(winChance({ mate: 3 })).toBe(100);
    expect(winChance({ mate: -2 })).toBe(0);
    expect(moveAccuracy(60, 60)).toBeGreaterThan(99);
    expect(moveAccuracy(80, 20)).toBeLessThan(10);
  });

  it("labels a mate-allowing move a blunder and explains why", () => {
    const evals = evalsFor(SCHOLARS, {
      0: { cp: 30, best: "e2e4", pv: ["e2e4"] },
      1: { cp: 30, best: "e7e5", pv: ["e7e5"] },
      2: { cp: 30, best: "g1f3", pv: ["g1f3"] },
      3: { cp: -30, best: "b8c6", pv: ["b8c6"] },
      4: { cp: 20, best: "f1c4", pv: ["f1c4"] },
      // Before 3...Nf6: Black is fine, best is ...g6.
      5: { cp: 0, best: "g7g6", pv: ["g7g6", "h5f3"] },
      // After 3...Nf6: White mates in 1.
      6: { mate: 1, best: "h5f7", pv: ["h5f7"] },
      7: {}, // checkmate, no engine score
    });
    const review = buildGameReview(SCHOLARS, evals);
    const nf6 = review.moves[5];
    expect(nf6.san).toBe("Nf6");
    expect(nf6.classification).toBe("blunder");
    expect(nf6.bestSan).toBe("g6");
    expect(nf6.comment).toContain("mate in 1");
    expect(nf6.comment).toContain("Qxf7#");
    const qxf7 = review.moves[6];
    expect(qxf7.classification === "best" || qxf7.classification === "great").toBe(true);
    expect(review.black.counts.blunder).toBe(1);
    expect(review.white.accuracy).toBeGreaterThan(review.black.accuracy);
    expect(nf6.moveNumber).toBe(3);
    expect(nf6.color).toBe("b");
  });

  it("names the better move when a move throws the position away", () => {
    const pgn = "1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 a6 5. Nxe5 *";
    const positions = positionsToAnalyse(pgn);
    const evals: RawEval[] = positions.map(() => ({ cp: 20 }));
    // Before 4...a6 Black is equal (best Nc6); after it White wins with Bxf7+.
    evals[7] = { cp: 10, best: "b8c6", pv: ["b8c6"] };
    evals[8] = { cp: 450, best: "c4f7", pv: ["c4f7", "e8f7", "f3g5"] };
    const review = buildGameReview(pgn, evals);
    const a6 = review.moves[7];
    expect(a6.san).toBe("a6");
    expect(["mistake", "blunder"]).toContain(a6.classification);
    expect(a6.comment).toContain("Nc6");
  });

  it("only stores well-formed engine output of the right length", () => {
    expect(sanitizeRawEvals([{ cp: 10 }], 2)).toBeNull();
    const clean = sanitizeRawEvals([{ cp: "12.7", best: "e2e4", pv: ["e2e4", "bad", "e7e5"] }, { mate: -3, best: "<script>" }], 2)!;
    expect(clean[0]).toEqual({ cp: 13, best: "e2e4", pv: ["e2e4", "e7e5"] });
    expect(clean[1]).toEqual({ mate: -3 });
  });

  it("does not flag a normal opening move from engine noise", () => {
    const pgn = "1. c4 e5 2. Nc3 Nf6 *";
    // The shallow engine scores the start +0.60 and 1.c4 about -0.05.
    const evals: RawEval[] = [{ cp: 60, best: "e2e4", pv: ["e2e4"] }, { cp: -5, best: "e7e5" }, { cp: 30 }, { cp: 20 }, { cp: 25 }];
    const review = buildGameReview(pgn, evals);
    expect(review.moves[0].classification).toBe("book");
    // A real early blunder is still called out.
    const blunder = buildGameReview("1. e4 e5 2. Qh5 Ke7 *", [{ cp: 30 }, { cp: 30 }, { cp: 30 }, { cp: 10, best: "b8c6" }, { cp: 900 }]);
    expect(blunder.moves[3].classification).toBe("blunder");
  });
});
