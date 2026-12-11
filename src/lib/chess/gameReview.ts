import { Chess } from "chess.js";

/**
 * Chess.com-style Game Review, built from raw Stockfish evaluations.
 *
 * The browser runs the engine once per position (ply 0 = start, ply N = after
 * the last move) and stores only those raw numbers. Everything a student sees
 * - move labels, accuracy, commentary - is derived here from the PGN and the
 * raw evals, on the client and the server alike. So improving a label or a
 * sentence later never needs the game re-analysed.
 */

export type RawEval = {
  /** Score from WHITE's point of view, in centipawns. Absent when `mate` is set. */
  cp?: number | null;
  /** Mate in N from WHITE's point of view: positive = White mates. */
  mate?: number | null;
  /** Engine's best move in this position, UCI ("e2e4"). Absent at game end. */
  best?: string | null;
  /** Principal variation in UCI, best move first. */
  pv?: string[];
  /** Second-best line's score (White POV) - used to spot "only move" great moves. */
  cp2?: number | null;
  mate2?: number | null;
  depth?: number;
};

export type MoveClass =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "forced"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder";

export type ReviewedMove = {
  ply: number; // 1-based
  moveNumber: number;
  color: "w" | "b";
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  /** Win chance (0-100) for the side that moved, before and after the move. */
  winBefore: number;
  winAfter: number;
  /** White-POV eval after the move, for the eval bar and graph. */
  evalAfter: { cp: number | null; mate: number | null };
  classification: MoveClass;
  accuracy: number;
  bestSan: string | null;
  bestUci: string | null;
  bestLine: string[]; // SAN
  /** Opponent's strongest reply after this move (the refutation), SAN. */
  replyLine: string[];
  comment: string;
};

export type SideSummary = {
  accuracy: number;
  acpl: number;
  counts: Record<MoveClass, number>;
};

export type GameReview = {
  startFen: string;
  startEval: { cp: number | null; mate: number | null };
  moves: ReviewedMove[];
  white: SideSummary;
  black: SideSummary;
};

export const MOVE_CLASS_ORDER: MoveClass[] = ["brilliant", "great", "best", "excellent", "good", "book", "forced", "inaccuracy", "mistake", "miss", "blunder"];

// Envision colours: purple for good moves, the yellow accent for brilliant,
// warm reds/oranges for errors. No green anywhere.
export const MOVE_CLASS_META: Record<MoveClass, { label: string; symbol: string; color: string; text?: string }> = {
  brilliant: { label: "Brilliant", symbol: "!!", color: "#fde75a", text: "#5a1372" },
  great: { label: "Great", symbol: "!", color: "#4f6fd1" },
  best: { label: "Best", symbol: "★", color: "#9d4edd" },
  excellent: { label: "Excellent", symbol: "✦", color: "#b27cd2" },
  good: { label: "Good", symbol: "✓", color: "#d0a8e1", text: "#5a1372" },
  book: { label: "Book", symbol: "≡", color: "#a88865" },
  forced: { label: "Forced", symbol: "→", color: "#8b8299" },
  inaccuracy: { label: "Inaccuracy", symbol: "?!", color: "#f5a524" },
  mistake: { label: "Mistake", symbol: "?", color: "#f97316" },
  miss: { label: "Miss", symbol: "✕", color: "#e5484d" },
  blunder: { label: "Blunder", symbol: "??", color: "#c81e1e" },
};

const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE_NAME: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
/** Win-chance drop (points) an opening move may show and still count as book. */
const OPENING_TOLERANCE = 12;
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Lichess's win-chance curve: centipawns (side to move POV) → 0..100. */
export function winChance(score: { cp?: number | null; mate?: number | null }) {
  if (score.mate !== undefined && score.mate !== null) {
    if (score.mate === 0) return 0; // checkmated side; caller fixes POV
    return score.mate > 0 ? 100 : 0;
  }
  const cp = Math.max(-1000, Math.min(1000, Number(score.cp || 0)));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Lichess per-move accuracy from the mover's win-chance drop. */
export function moveAccuracy(winBefore: number, winAfter: number) {
  const drop = Math.max(0, winBefore - winAfter);
  const raw = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function whiteWin(raw: RawEval | undefined, fen: string) {
  if (!raw) return 50;
  // Game over with no engine score: checkmate or stalemate.
  if ((raw.cp === null || raw.cp === undefined) && (raw.mate === null || raw.mate === undefined)) {
    const game = new Chess(fen);
    if (game.isCheckmate()) return game.turn() === "w" ? 0 : 100;
    return 50;
  }
  if (raw.mate === 0) {
    const game = new Chess(fen);
    return game.turn() === "w" ? 0 : 100;
  }
  return winChance(raw);
}

function whiteCp(raw: RawEval | undefined) {
  if (!raw) return 0;
  if (raw.mate !== null && raw.mate !== undefined) return raw.mate > 0 ? 1000 : -1000;
  return Math.max(-1000, Math.min(1000, Number(raw.cp || 0)));
}

function uciToSanLine(fen: string, uciMoves: string[] | undefined, limit = 8) {
  const out: string[] = [];
  if (!uciMoves?.length) return out;
  try {
    const game = new Chess(fen);
    for (const uci of uciMoves.slice(0, limit)) {
      const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
      if (!move) break;
      out.push(move.san);
    }
  } catch {
    // Illegal PV move (engine/position mismatch) - show what was legal.
  }
  return out;
}

function materialFor(game: Chess, color: "w" | "b") {
  let total = 0;
  for (const row of game.board()) for (const square of row) if (square && square.color === color) total += PIECE_VALUE[square.type];
  return total;
}

/** Plays a SAN/UCI line and reports how much material `color` ends up down. */
function materialSwing(fen: string, uciMoves: string[], color: "w" | "b") {
  try {
    const game = new Chess(fen);
    const start = materialFor(game, color) - materialFor(game, color === "w" ? "b" : "w");
    for (const uci of uciMoves) {
      const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
      if (!move) break;
    }
    const end = materialFor(game, color) - materialFor(game, color === "w" ? "b" : "w");
    return end - start;
  } catch {
    return 0;
  }
}

function isPieceSacrifice(fenBefore: string, uci: string, pvAfter: string[] | undefined, color: "w" | "b") {
  // A sacrifice: after the engine's best continuation (a few plies), the mover
  // is down at least a minor piece versus before the move, yet the move was best.
  if (!pvAfter?.length) return false;
  const line = [uci, ...pvAfter.slice(0, 5)];
  return materialSwing(fenBefore, line, color) <= -2;
}

function mateText(mate: number) {
  const n = Math.abs(mate);
  return `mate in ${n}`;
}

function capturedPieceName(fen: string, uci: string | null | undefined) {
  if (!uci) return null;
  try {
    const game = new Chess(fen);
    const target = game.get(uci.slice(2, 4) as any);
    const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
    if (!move) return null;
    if (move.captured) return PIECE_NAME[move.captured];
    return target ? PIECE_NAME[target.type] : null;
  } catch {
    return null;
  }
}

function describeWin(win: number) {
  if (win >= 90) return "winning";
  if (win >= 70) return "clearly better";
  if (win >= 57) return "slightly better";
  if (win > 43) return "about equal";
  if (win > 30) return "slightly worse";
  if (win > 10) return "clearly worse";
  return "losing";
}

function moverMate(raw: RawEval | undefined, color: "w" | "b") {
  if (!raw || raw.mate === null || raw.mate === undefined || raw.mate === 0) return null;
  return color === "w" ? raw.mate : -raw.mate;
}

function buildComment(input: {
  cls: MoveClass;
  san: string;
  color: "w" | "b";
  bestSan: string | null;
  bestUci: string | null;
  fenBefore: string;
  fenAfter: string;
  before: RawEval | undefined;
  after: RawEval | undefined;
  winBefore: number;
  winAfter: number;
  replyLine: string[];
  replyUci: string | null;
  bestCaptures: string | null;
}) {
  const { cls, san, bestSan, color } = input;
  const mateBefore = moverMate(input.before, color);
  const mateAfter = moverMate(input.after, color);
  const parts: string[] = [];

  switch (cls) {
    case "brilliant":
      parts.push(`${san} is brilliant! You give up material, but the engine confirms it is the best move.`);
      break;
    case "great":
      parts.push(`${san} is a great move - the only move that keeps your advantage. Everything else was clearly worse.`);
      break;
    case "best":
      parts.push(`${san} is the best move.`);
      break;
    case "excellent":
      parts.push(`${san} is excellent - almost as strong as the engine's choice${bestSan ? `, ${bestSan}` : ""}.`);
      break;
    case "good":
      parts.push(`${san} is a good move${bestSan ? `, but ${bestSan} was a little stronger` : ""}.`);
      break;
    case "book":
      parts.push(`${san} is a standard opening move.`);
      break;
    case "forced":
      parts.push(`${san} was the only legal move.`);
      break;
    case "inaccuracy":
      parts.push(`${san} is an inaccuracy.${bestSan ? ` ${bestSan} was better.` : ""}`);
      break;
    case "mistake":
      parts.push(`${san} is a mistake.${bestSan ? ` ${bestSan} was the right idea.` : ""}`);
      break;
    case "miss":
      parts.push(`${san} misses your chance. Your opponent had just gone wrong${bestSan ? `, and ${bestSan} would have punished it` : ""}.`);
      break;
    case "blunder":
      parts.push(`${san} is a blunder.${bestSan ? ` ${bestSan} was best.` : ""}`);
      break;
  }

  const isBad = cls === "inaccuracy" || cls === "mistake" || cls === "miss" || cls === "blunder";
  if (isBad) {
    // Why was it bad? Most specific reason first.
    if (mateBefore && mateBefore > 0 && !(mateAfter && mateAfter > 0)) {
      parts.push(`You had ${mateText(mateBefore)}${bestSan ? ` starting with ${bestSan}` : ""}.`);
    } else if (mateAfter && mateAfter < 0) {
      parts.push(`It allows your opponent ${mateText(mateAfter)}${input.replyLine[0] ? `, starting with ${input.replyLine[0]}` : ""}.`);
    } else {
      const lost = input.replyUci ? capturedPieceName(input.fenAfter, input.replyUci) : null;
      if (lost && lost !== "pawn" && input.replyLine[0]) {
        parts.push(`It leaves your ${lost} to be taken after ${input.replyLine[0]}.`);
      } else if (input.bestCaptures && input.bestCaptures !== "pawn") {
        parts.push(`You could have won a ${input.bestCaptures} with ${bestSan}.`);
      }
    }
    const from = describeWin(input.winBefore);
    const to = describeWin(input.winAfter);
    if (from !== to) parts.push(`The position goes from ${from} to ${to}.`);
  } else if (mateAfter && mateAfter > 0 && cls !== "book") {
    parts.push(`You have ${mateText(mateAfter)}.`);
  }

  return parts.join(" ");
}

function emptyCounts(): Record<MoveClass, number> {
  return Object.fromEntries(MOVE_CLASS_ORDER.map((key) => [key, 0])) as Record<MoveClass, number>;
}

function harmonicMean(values: number[]) {
  const safe = values.map((value) => Math.max(1, value));
  return safe.length ? safe.length / safe.reduce((sum, value) => sum + 1 / value, 0) : 0;
}

function sideSummary(moves: ReviewedMove[], color: "w" | "b", cpLosses: number[]): SideSummary {
  const mine = moves.filter((move) => move.color === color);
  const counts = emptyCounts();
  for (const move of mine) counts[move.classification] += 1;
  const accuracies = mine.map((move) => move.accuracy);
  const mean = accuracies.length ? accuracies.reduce((a, b) => a + b, 0) / accuracies.length : 0;
  const accuracy = accuracies.length ? (mean + harmonicMean(accuracies)) / 2 : 0;
  const acpl = cpLosses.length ? cpLosses.reduce((a, b) => a + b, 0) / cpLosses.length : 0;
  return { accuracy: Math.round(accuracy * 10) / 10, acpl: Math.round(acpl), counts };
}

/** Reads a PGN into the start FEN and the list of moves played. */
export function parseReviewPgn(pgn: string) {
  const game = new Chess();
  game.loadPgn(pgn);
  const header = game.header() as Record<string, string>;
  const startFen = header.SetUp === "1" && header.FEN ? header.FEN : START_FEN;
  const history = game.history({ verbose: true }) as Array<{ from: string; to: string; promotion?: string; san: string; before?: string; after?: string }>;
  const replay = new Chess(startFen);
  const moves = history.map((move) => {
    const fenBefore = replay.fen();
    const played = replay.move({ from: move.from, to: move.to, promotion: move.promotion });
    return { san: played.san, uci: `${move.from}${move.to}${move.promotion || ""}`, fenBefore, fenAfter: replay.fen() };
  });
  return { startFen, moves, headers: header };
}

/** Every position the engine must look at: start + after each move. */
export function positionsToAnalyse(pgn: string) {
  const { startFen, moves } = parseReviewPgn(pgn);
  return [startFen, ...moves.map((move) => move.fenAfter)];
}

/**
 * `evals[i]` is the engine's look at position i (0 = start, i = after move i).
 * Length must be moves + 1.
 */
export function buildGameReview(pgn: string, evals: RawEval[]): GameReview {
  const { startFen, moves } = parseReviewPgn(pgn);
  const reviewed: ReviewedMove[] = [];
  const cpLoss: Record<"w" | "b", number[]> = { w: [], b: [] };

  moves.forEach((move, index) => {
    const ply = index + 1;
    const color = new Chess(move.fenBefore).turn();
    const before = evals[index];
    const after = evals[index + 1];
    const whiteBefore = whiteWin(before, move.fenBefore);
    const whiteAfter = whiteWin(after, move.fenAfter);
    const winBefore = color === "w" ? whiteBefore : 100 - whiteBefore;
    const winAfter = color === "w" ? whiteAfter : 100 - whiteAfter;
    const drop = Math.max(0, winBefore - winAfter);
    const accuracy = moveAccuracy(winBefore, winAfter);
    const cpDrop = Math.max(0, (whiteCp(before) - whiteCp(after)) * (color === "w" ? 1 : -1));
    cpLoss[color].push(Math.min(cpDrop, 1000));

    const bestUci = before?.best || null;
    const bestLine = uciToSanLine(move.fenBefore, before?.pv?.length ? before.pv : bestUci ? [bestUci] : []);
    const bestSan = bestLine[0] || null;
    const replyLine = uciToSanLine(move.fenAfter, after?.pv?.length ? after.pv : after?.best ? [after.best] : [], 6);
    const isBest = Boolean(bestUci) && bestUci === move.uci;
    const legalCount = new Chess(move.fenBefore).moves().length;

    let cls: MoveClass;
    if (legalCount === 1) cls = "forced";
    else if (isBest || drop < 0.5) cls = "best";
    else if (drop < 2) cls = "excellent";
    else if (drop < 5) cls = "good";
    else if (drop < 10) cls = "inaccuracy";
    else if (drop < 20) cls = "mistake";
    else cls = "blunder";

    // Opening moves that stay sound read as "book". There is no opening tree,
    // and the browser engine's shallow search swings by half a pawn in the
    // opening (it scores the start position +0.6), so a normal first move like
    // 1.c4 would otherwise come out as an inaccuracy or mistake. In the first
    // six moves each, anything short of a real slip that keeps the game level
    // counts as book.
    if (ply <= 12 && drop < OPENING_TOLERANCE && Math.abs(whiteAfter - 50) < 15) cls = "book";

    if (cls === "best" && ply > 6) {
      // Only move: the second-best line was far worse for the mover.
      if (before && (before.cp2 !== undefined && before.cp2 !== null || before.mate2 !== undefined && before.mate2 !== null)) {
        const second = winChance({ cp: before.cp2, mate: before.mate2 });
        const secondForMover = color === "w" ? second : 100 - second;
        if (winBefore - secondForMover >= 20 && winAfter >= 40) cls = "great";
      }
      if (winAfter >= 50 && winBefore < 98 && isPieceSacrifice(move.fenBefore, move.uci, after?.pv, color)) cls = "brilliant";
    }

    // A miss: the opponent just erred and you let it slip.
    const previous = reviewed[reviewed.length - 1];
    if ((cls === "mistake" || cls === "blunder" || cls === "inaccuracy") && previous && (previous.classification === "mistake" || previous.classification === "blunder") && winBefore >= 65 && winAfter < winBefore - 10) {
      cls = "miss";
    }

    const bestCaptures = !isBest && bestUci ? capturedPieceName(move.fenBefore, bestUci) : null;
    const comment = buildComment({
      cls,
      san: move.san,
      color,
      bestSan: isBest ? null : bestSan,
      bestUci,
      fenBefore: move.fenBefore,
      fenAfter: move.fenAfter,
      before,
      after,
      winBefore,
      winAfter,
      replyLine,
      replyUci: after?.pv?.[0] || after?.best || null,
      bestCaptures,
    });

    reviewed.push({
      ply,
      moveNumber: 0, // set below from the start FEN
      color,
      san: move.san,
      uci: move.uci,
      fenBefore: move.fenBefore,
      fenAfter: move.fenAfter,
      winBefore: Math.round(winBefore * 10) / 10,
      winAfter: Math.round(winAfter * 10) / 10,
      evalAfter: { cp: after?.cp ?? null, mate: after?.mate ?? null },
      classification: cls,
      accuracy: Math.round(accuracy * 10) / 10,
      bestSan,
      bestUci,
      bestLine,
      replyLine,
      comment,
    });
  });

  // Move numbers from the FEN, so games from a set-up position number right.
  const startNumber = Number(startFen.split(" ")[5] || 1);
  const blackFirst = startFen.split(" ")[1] === "b";
  for (const move of reviewed) {
    const offset = move.ply - 1 + (blackFirst ? 1 : 0);
    move.moveNumber = startNumber + Math.floor(offset / 2);
  }

  return {
    startFen,
    startEval: { cp: evals[0]?.cp ?? null, mate: evals[0]?.mate ?? null },
    moves: reviewed,
    white: sideSummary(reviewed, "w", cpLoss.w),
    black: sideSummary(reviewed, "b", cpLoss.b),
  };
}

/** Clean + bound what a browser sends before it is stored. */
export function sanitizeRawEvals(input: unknown, expectedLength: number): RawEval[] | null {
  if (!Array.isArray(input) || input.length !== expectedLength) return null;
  const num = (value: unknown, limit: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(-limit, Math.min(limit, Math.round(n))) : null;
  };
  const uci = (value: unknown) => (typeof value === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(value) ? value : null);
  return input.map((item: any) => {
    const clean: RawEval = {};
    if (item?.mate !== undefined && item?.mate !== null) clean.mate = num(item.mate, 500);
    else if (item?.cp !== undefined && item?.cp !== null) clean.cp = num(item.cp, 100000);
    if (item?.mate2 !== undefined && item?.mate2 !== null) clean.mate2 = num(item.mate2, 500);
    else if (item?.cp2 !== undefined && item?.cp2 !== null) clean.cp2 = num(item.cp2, 100000);
    const best = uci(item?.best);
    if (best) clean.best = best;
    if (Array.isArray(item?.pv)) clean.pv = item.pv.map(uci).filter(Boolean).slice(0, 10) as string[];
    const depth = num(item?.depth, 99);
    if (depth !== null) clean.depth = depth;
    return clean;
  });
}

export const REVIEW_ANALYSIS_VERSION = "review-v1";
