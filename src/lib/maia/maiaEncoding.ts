// Maia-1 (lc0-format) neural-net encoding, shared by the browser bot and its test.
//
// Input: lc0 "classical 112-plane" format, [1, 112, 8, 8] float32.
//   For each of the last 8 positions (newest first), 13 planes: our P N B R Q K, their
//   P N B R Q K, and a repetition plane. "Our" is always the side to move NOW, and the board
//   is mirrored top-to-bottom when that side is black. Missing history stays zero.
//   Planes 104-107: we can O-O-O, we can O-O, they can O-O-O, they can O-O.
//   108: black to move. 109: half-move (rule 50) clock, raw. 110: zero. 111: all ones.
// Output: policy logits [1, 1858] in lc0's move-table order, in the mover's (mirrored) frame.
//   Knight promotion is the plain move (a7a8); q/r/b promotions carry the suffix.

const FILES = "abcdefgh";

function squareName(index: number) {
  return `${FILES[index % 8]}${Math.floor(index / 8) + 1}`;
}

let policyTable: { moves: string[]; index: Map<string, number> } | null = null;

export function maiaPolicyTable() {
  if (policyTable) return policyTable;
  const moves: string[] = [];
  const knight = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  for (let from = 0; from < 64; from += 1) {
    const fr = Math.floor(from / 8);
    const ff = from % 8;
    const targets: number[] = [];
    for (let to = 0; to < 64; to += 1) {
      if (to === from) continue;
      const tr = Math.floor(to / 8);
      const tf = to % 8;
      const dr = tr - fr;
      const df = tf - ff;
      const queenLike = dr === 0 || df === 0 || Math.abs(dr) === Math.abs(df);
      const knightLike = knight.some(([r, f]) => r === dr && f === df);
      if (queenLike || knightLike) targets.push(to);
    }
    for (const to of targets) moves.push(`${squareName(from)}${squareName(to)}`);
  }
  for (let ff = 0; ff < 8; ff += 1) {
    for (let tf = Math.max(0, ff - 1); tf <= Math.min(7, ff + 1); tf += 1) {
      for (const piece of ["q", "r", "b"]) moves.push(`${FILES[ff]}7${FILES[tf]}8${piece}`);
    }
  }
  const index = new Map<string, number>();
  moves.forEach((move, i) => index.set(move, i));
  policyTable = { moves, index };
  return policyTable;
}

type ParsedFen = {
  board: Array<string | null>; // index = rank*8 + file, a1 = 0
  turn: "w" | "b";
  castling: string;
  halfmove: number;
  key: string;
};

function parseFen(fen: string): ParsedFen {
  const [placement, turn = "w", castling = "-", ep = "-", halfmove = "0"] = fen.trim().split(/\s+/);
  const board: Array<string | null> = new Array(64).fill(null);
  placement.split("/").forEach((row, rowIndex) => {
    const rank = 7 - rowIndex;
    let file = 0;
    for (const char of row) {
      if (/\d/.test(char)) file += Number(char);
      else {
        board[rank * 8 + file] = char;
        file += 1;
      }
    }
  });
  return { board, turn: turn === "b" ? "b" : "w", castling, halfmove: Number(halfmove) || 0, key: `${placement} ${turn} ${castling} ${ep}` };
}

const PIECE_ORDER = "pnbrqk";

/** fens: every position of the game from the start up to and including the current one. */
export function encodeMaiaInput(fens: string[]) {
  const planes = new Float32Array(112 * 64);
  if (!fens.length) return planes;
  const parsed = fens.map(parseFen);
  const current = parsed[parsed.length - 1];
  const weAreBlack = current.turn === "b";
  const fill = (plane: number, value: number) => planes.fill(value, plane * 64, plane * 64 + 64);

  for (let h = 0; h < 8; h += 1) {
    const at = parsed.length - 1 - h;
    if (at < 0) break;
    const position = parsed[at];
    const base = h * 13;
    for (let sq = 0; sq < 64; sq += 1) {
      const piece = position.board[sq];
      if (!piece) continue;
      const isWhitePiece = piece === piece.toUpperCase();
      const ours = isWhitePiece !== weAreBlack;
      const type = PIECE_ORDER.indexOf(piece.toLowerCase());
      const rank = Math.floor(sq / 8);
      const file = sq % 8;
      const target = (weAreBlack ? 7 - rank : rank) * 8 + file;
      planes[(base + (ours ? 0 : 6) + type) * 64 + target] = 1;
    }
    let seenBefore = false;
    for (let i = 0; i < at; i += 1) {
      if (parsed[i].key === position.key) {
        seenBefore = true;
        break;
      }
    }
    if (seenBefore) fill(base + 12, 1);
  }

  const castling = current.castling;
  const [ourLong, ourShort, theirLong, theirShort] = weAreBlack ? ["q", "k", "Q", "K"] : ["Q", "K", "q", "k"];
  if (castling.includes(ourLong)) fill(104, 1);
  if (castling.includes(ourShort)) fill(105, 1);
  if (castling.includes(theirLong)) fill(106, 1);
  if (castling.includes(theirShort)) fill(107, 1);
  if (weAreBlack) fill(108, 1);
  fill(109, current.halfmove);
  fill(111, 1);
  return planes;
}

function mirrorSquare(square: string) {
  return `${square[0]}${9 - Number(square[1])}`;
}

/** Policy index of a legal move (from/to in real board squares), or -1. */
export function maiaPolicyIndex(move: { from: string; to: string; promotion?: string; piece?: string }, turn: "w" | "b") {
  const { index } = maiaPolicyTable();
  let from = move.from;
  let to = move.to;
  if (turn === "b") {
    from = mirrorSquare(from);
    to = mirrorSquare(to);
  }
  // lc0 trains castling as "king takes rook": e1g1 -> e1h1, e1c1 -> e1a1.
  if (move.piece === "k" && from === "e1" && (to === "g1" || to === "c1")) to = to === "g1" ? "h1" : "a1";
  const promotion = move.promotion && move.promotion !== "n" ? move.promotion : "";
  return index.get(`${from}${to}${promotion}`) ?? -1;
}

/**
 * Pick Maia's move among the legal ones. temperature 0 = the single most human-likely move
 * (how Maia is meant to be played); above 0 samples from the softmax for variety.
 */
export function pickMaiaMove<T extends { from: string; to: string; promotion?: string; piece?: string }>(
  logits: ArrayLike<number>,
  legalMoves: T[],
  turn: "w" | "b",
  temperature = 0,
) {
  const scored = legalMoves
    .map((move) => ({ move, logit: logits[maiaPolicyIndex(move, turn)] ?? -Infinity }))
    .filter((entry) => Number.isFinite(entry.logit));
  if (!scored.length) return null;
  scored.sort((a, b) => b.logit - a.logit);
  if (temperature <= 0) return scored[0].move;
  const top = scored[0].logit;
  const weights = scored.map((entry) => Math.exp((entry.logit - top) / temperature));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < scored.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return scored[i].move;
  }
  return scored[0].move;
}
