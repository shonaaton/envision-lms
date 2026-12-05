import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { encodeMaiaInput, maiaPolicyIndex, maiaPolicyTable } from "./maiaEncoding";

// Checked against the real maia-1500.onnx on 2026-12-06: from the start it ranks e4 > d4 > c4
// (13.1 / 12.1 / 10.0, as its model card states) and castling only scores in the e1h1 slot.

describe("maia policy table", () => {
  it("has lc0's 1858 moves in lc0 order", () => {
    const { moves } = maiaPolicyTable();
    expect(moves).toHaveLength(1858);
    expect(moves.slice(0, 8)).toEqual(["a1b1", "a1c1", "a1d1", "a1e1", "a1f1", "a1g1", "a1h1", "a1a2"]);
    expect(moves[1792]).toBe("a7a8q");
    expect(moves.at(-1)).toBe("h7h8b");
  });

  it("mirrors black moves and encodes castling as king-takes-rook", () => {
    const { index } = maiaPolicyTable();
    expect(maiaPolicyIndex({ from: "e7", to: "e5", piece: "p" }, "b")).toBe(index.get("e2e4"));
    expect(maiaPolicyIndex({ from: "e1", to: "g1", piece: "k" }, "w")).toBe(index.get("e1h1"));
    expect(maiaPolicyIndex({ from: "e8", to: "c8", piece: "k" }, "b")).toBe(index.get("e1a1"));
    expect(maiaPolicyIndex({ from: "a7", to: "a8", promotion: "n", piece: "p" }, "w")).toBe(index.get("a7a8"));
    expect(maiaPolicyIndex({ from: "b2", to: "b1", promotion: "q", piece: "p" }, "b")).toBe(index.get("b7b8q"));
  });
});

describe("maia input planes", () => {
  const plane = (planes: Float32Array, p: number, square: string) => planes[p * 64 + (Number(square[1]) - 1) * 8 + "abcdefgh".indexOf(square[0])];

  it("puts the side to move first and at the bottom", () => {
    const game = new Chess();
    const fens = [game.fen()];
    game.move("e4");
    fens.push(game.fen());
    const planes = encodeMaiaInput(fens);
    // Black to move: black pawns are "ours" and mirrored onto rank 2.
    expect(plane(planes, 0, "e2")).toBe(1);
    // White's e4 pawn is "theirs", mirrored to e5.
    expect(plane(planes, 6, "e5")).toBe(1);
    // Previous position (h=1): white pawn still on e2, mirrored to e7.
    expect(plane(planes, 13 + 6, "e7")).toBe(1);
    expect(plane(planes, 108, "a1")).toBe(1); // black to move
    expect(plane(planes, 104, "a1")).toBe(1); // castling rights
    expect(plane(planes, 111, "h8")).toBe(1);
    expect(plane(planes, 2 * 13, "a1")).toBe(0); // no third position yet
  });
});
