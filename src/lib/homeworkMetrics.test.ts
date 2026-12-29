import { describe, expect, it } from "vitest";
import { boardAttemptTotals, boardIsSolved } from "@/lib/homeworkMetrics";

const activities = [
  { _id: "a1", type: "study_pgn", source: { kind: "pgn_quiz" }, items: [{ id: "i1" }, { id: "i2" }, { id: "i3" }] },
  { _id: "a2", type: "play_computer" },
  { _id: "a3", type: "quiz", items: [{ id: "q1" }] },
];

describe("boardAttemptTotals", () => {
  it("counts each puzzle's mistakes and hints once", () => {
    expect(boardAttemptTotals(activities, {
      "a1:i1": { mistakes: 1, hintsUsed: 1 },
      "a1:i2": { mistakes: 2, hintsUsed: 0 },
    })).toEqual({ mistakes: 3, hintsUsed: 1 });
  });

  it("includes wrong attempts against the computer", () => {
    expect(boardAttemptTotals(activities, {
      "a1:i1": { mistakes: 1, hintsUsed: 0 },
      "a2:play_computer": { mistakes: 4, hintsUsed: 0 },
    })).toEqual({ mistakes: 5, hintsUsed: 0 });
  });

  it("is zero when no board was attempted, and ignores results for unknown boards", () => {
    expect(boardAttemptTotals(activities, {})).toEqual({ mistakes: 0, hintsUsed: 0 });
    expect(boardAttemptTotals(activities, { "zz:1": { mistakes: 9, hintsUsed: 9 } })).toEqual({ mistakes: 0, hintsUsed: 0 });
  });
});

describe("boardIsSolved", () => {
  const pgn = "1. e4 e5 2. Nf3 *";
  const full = [
    { by: "student", san: "d4", note: "Incorrect attempt" },
    { by: "student", san: "e4", note: "Correct move" },
    { by: "auto", san: "e5", note: "Automatic reply" },
    { by: "hint", san: "Nf3", note: "Hint used" },
    { by: "student", san: "Nf3", note: "Correct move" },
  ];

  it("accepts the full line, with wrong tries and hints along the way", () => {
    expect(boardIsSolved(pgn, { solved: true, moveHistory: full })).toBe(true);
  });

  it("refuses a claim without the moves, with part of them, or with the wrong ones", () => {
    expect(boardIsSolved(pgn, { solved: true })).toBe(false);
    expect(boardIsSolved(pgn, { solved: true, moveHistory: full.slice(0, 3) })).toBe(false);
    expect(boardIsSolved(pgn, { solved: true, moveHistory: full.map((entry) => ({ ...entry, san: "a3" })) })).toBe(false);
  });

  it("is not solved unless the board said so, and an empty PGN needs no moves", () => {
    expect(boardIsSolved(pgn, { solved: false, moveHistory: full })).toBe(false);
    expect(boardIsSolved("", { solved: true, moveHistory: [] })).toBe(true);
  });
});
