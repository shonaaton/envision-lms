"use client";

import dynamic from "next/dynamic";
import {
  ArrowUpDown,
  Bot,
  Brain,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Cpu,
  Flag,
  History,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Chess } from "chess.js";
import { toast } from "sonner";
import { buildMoveHintStyles, legalTargetsFromGame, mergeSquareStyles } from "@/lib/chessboardUi";
import { maiaBestMove, preloadMaia } from "@/lib/maia/maiaBrowser";
import { isPromotionMove, promotionFromBoardPiece, type PendingPromotion, type PromotionPiece } from "@/lib/chessPromotion";

const Chessboard = dynamic(() => import("react-chessboard").then((m) => m.Chessboard), { ssr: false });

type PlayerColor = "white" | "black" | "random";
type GameStatus = "idle" | "playing" | "ended";
type GameResult = "Victory" | "Draw" | "Defeat" | "Abandoned" | "Resigned";

type MoveRow = {
  number: number;
  white: string;
  black: string;
};

type GameRecord = {
  id: number;
  date: string;
  color: "white" | "black";
  difficulty: string;
  botName: string;
  timeControl: string;
  result: GameResult;
  moves: number;
  durationSeconds: number;
  xp: number;
  coins: number;
};

type EngineKind = "stockfish" | "maia" | "texel";

type BotPreset = {
  id: string;
  kind: EngineKind;
  /** Academy level 1-9: rewards, and the Stockfish strength used if this bot's own engine fails. */
  level: number;
  name: string;
  subtitle: string;
  elo: number;
  depth: number;
  moveTimeMs: number;
  blunderChance: number;
  /** Maia: file name under public/maia. */
  maiaModel?: string;
  /** Texel: UCI_Elo, or null for full strength. */
  texelElo?: number | null;
};

const MAX_ENGINE_LEVEL = 9;
const SERVER_ENGINE_MIN_LEVEL = 6;

const levelPresets: BotPreset[] = [
  { kind: "stockfish", level: 1, id: "sprout", name: "Sprout", subtitle: "First-game friendly", elo: 50, depth: 1, moveTimeMs: 120, blunderChance: 0.72 },
  { kind: "stockfish", level: 2, id: "poppy", name: "Poppy", subtitle: "Gentle beginner", elo: 120, depth: 2, moveTimeMs: 180, blunderChance: 0.55 },
  { kind: "stockfish", level: 3, id: "rookie", name: "Rookie", subtitle: "Learning tactics", elo: 300, depth: 3, moveTimeMs: 260, blunderChance: 0.36 },
  { kind: "stockfish", level: 4, id: "scout", name: "Scout", subtitle: "Developing player", elo: 600, depth: 4, moveTimeMs: 400, blunderChance: 0.22 },
  { kind: "stockfish", level: 5, id: "maple", name: "Maple", subtitle: "Club practice", elo: 900, depth: 6, moveTimeMs: 650, blunderChance: 0.12 },
  { kind: "stockfish", level: 6, id: "ember", name: "Ember", subtitle: "Tactical pressure", elo: 1350, depth: 8, moveTimeMs: 850, blunderChance: 0 },
  { kind: "stockfish", level: 7, id: "noir", name: "Noir", subtitle: "Tournament sharp", elo: 1650, depth: 10, moveTimeMs: 1200, blunderChance: 0 },
  { kind: "stockfish", level: 8, id: "atlas", name: "Atlas", subtitle: "Deep calculation", elo: 2000, depth: 12, moveTimeMs: 1800, blunderChance: 0 },
  { kind: "stockfish", level: 9, id: "maestro", name: "Maestro", subtitle: "Serious engine test", elo: 2400, depth: 16, moveTimeMs: 2800, blunderChance: 0 },
];

// Maia-1: one net per rating band, trained to predict what a human at that rating plays.
const maiaPresets: BotPreset[] = [
  [1100, 5],
  [1300, 6],
  [1500, 6],
  [1700, 7],
  [1900, 7],
].map(([elo, level]) => ({
  kind: "maia",
  level,
  id: `maia-${elo}`,
  name: `Maia ${elo}`,
  subtitle: `Plays the moves a ${elo} human would`,
  elo,
  depth: 1,
  moveTimeMs: 700,
  blunderChance: 0,
  maiaModel: `maia-${elo}`,
}));

const texelPresets: BotPreset[] = [
  { kind: "texel", level: 4, id: "texel-600", name: "Texel 600", subtitle: "Strength dial: beginner", elo: 600, texelElo: 600, depth: 1, moveTimeMs: 500, blunderChance: 0 },
  { kind: "texel", level: 5, id: "texel-1000", name: "Texel 1000", subtitle: "Strength dial: improver", elo: 1000, texelElo: 1000, depth: 1, moveTimeMs: 600, blunderChance: 0 },
  { kind: "texel", level: 6, id: "texel-1400", name: "Texel 1400", subtitle: "Strength dial: club", elo: 1400, texelElo: 1400, depth: 1, moveTimeMs: 800, blunderChance: 0 },
  { kind: "texel", level: 7, id: "texel-1800", name: "Texel 1800", subtitle: "Strength dial: strong club", elo: 1800, texelElo: 1800, depth: 1, moveTimeMs: 1000, blunderChance: 0 },
  { kind: "texel", level: 8, id: "texel-2200", name: "Texel 2200", subtitle: "Strength dial: expert", elo: 2200, texelElo: 2200, depth: 1, moveTimeMs: 1400, blunderChance: 0 },
  { kind: "texel", level: 9, id: "texel-max", name: "Texel Max", subtitle: "Full strength, no limiter", elo: 3000, texelElo: null, depth: 1, moveTimeMs: 2000, blunderChance: 0 },
];

const allBots = [...levelPresets, ...maiaPresets, ...texelPresets];

const engineFamilies: Array<{ kind: EngineKind; label: string; blurb: string; lab: boolean }> = [
  { kind: "stockfish", label: "Academy", blurb: "Nine Stockfish-powered levels, from a first game to a full engine test.", lab: false },
  { kind: "maia", label: "Maia", blurb: "Neural nets trained on millions of human games. They make the moves real players at that rating make, mistakes included.", lab: true },
  { kind: "texel", label: "Texel", blurb: "A classic engine with a smooth strength dial. It thinks on the academy server.", lab: true },
];

const quickTimeControls = ["No Clock", "1+0", "3+0", "3+2", "5+0", "5+3", "10+0", "10+5", "15+10", "30+0"];
const HISTORY_STORAGE_KEY = "envision:play-computer-history:v1";
const BAR_HEIGHT = 56;

function stockfishSkillForLevel(level: number) {
  const skillByLevel: Record<number, number> = {
    1: 1,
    2: 3,
    3: 6,
    4: 9,
    5: 12,
    6: 14,
    7: 17,
    8: 20,
    9: 20,
  };
  return skillByLevel[clamp(Math.round(level), 1, MAX_ENGINE_LEVEL)] || 1;
}

function stockfishEloForLevel(level: number) {
  const eloByLevel: Record<number, number> = {
    1: 1320,
    2: 1320,
    3: 1320,
    4: 1350,
    5: 1450,
    6: 1650,
    7: 1900,
    8: 2200,
    9: 3200,
  };
  return eloByLevel[clamp(Math.round(level), 1, MAX_ENGINE_LEVEL)] || 1320;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function strengthBandForElo(elo: number) {
  if (elo < 150) return "Starter";
  if (elo < 500) return "Beginner";
  if (elo < 1000) return "Improver";
  if (elo < 1500) return "Club";
  return "Advanced";
}

function paceLabelForMoveTime(ms: number) {
  if (ms < 350) return "Instant";
  if (ms < 900) return "Quick";
  if (ms < 1800) return "Balanced";
  if (ms < 3200) return "Thoughtful";
  return "Deep think";
}

function engineTimingForClock(input: {
  baseMoveTimeMs: number;
  baseDepth: number;
  level: number;
  timeControl: string;
  turn: "w" | "b";
  whiteClockMs: number | null;
  blackClockMs: number | null;
}) {
  if (input.timeControl === "No Clock") {
    return { moveTimeMs: input.baseMoveTimeMs, depth: input.baseDepth };
  }

  const remainingMs = input.turn === "w" ? input.whiteClockMs : input.blackClockMs;
  const { incrementSeconds } = parseTimeControlValue(input.timeControl);
  const incrementMs = incrementSeconds * 1000;
  const safeRemainingMs = Math.max(1_000, remainingMs ?? 60_000);
  if (input.level >= 9) {
    // Maestro budgets like a real engine: a share of its own clock plus most of the increment,
    // so it thinks ~1s a move in bullet and up to 8s in classical instead of a flat 2.8s.
    const budgetMs = Math.floor((safeRemainingMs / 30) + (incrementMs * 0.8));
    const capMs =
      safeRemainingMs <= 20_000 ? 1_200
        : safeRemainingMs <= 60_000 ? 1_800
          : safeRemainingMs <= 180_000 ? 3_000
            : safeRemainingMs <= 600_000 ? 5_000
              : 8_000;
    return { moveTimeMs: clamp(budgetMs, 700, capMs), depth: input.baseDepth };
  }
  const clockBudgetMs = Math.floor((safeRemainingMs / 32) + (incrementMs * 0.65));
  const minThinkMs = input.level >= 8 ? 450 : input.level >= 6 ? 250 : input.level >= 5 ? 120 : 80;
  const maxThinkMs =
    safeRemainingMs <= 20_000 ? 450 : safeRemainingMs <= 60_000 ? 800 : safeRemainingMs <= 180_000 ? 1_500 : 3_500;
  const moveTimeMs = clamp(Math.min(input.baseMoveTimeMs, clockBudgetMs), minThinkMs, maxThinkMs);
  const depthPenalty = moveTimeMs < input.baseMoveTimeMs * 0.45 ? 3 : moveTimeMs < input.baseMoveTimeMs * 0.7 ? 2 : moveTimeMs < input.baseMoveTimeMs * 0.9 ? 1 : 0;
  return { moveTimeMs, depth: clamp(input.baseDepth - depthPenalty, 1, input.baseDepth) };
}

// The VPS fishnet workers search ~540k nodes/s per core (one core per position). fishnet kills a
// search after 7s and then backs off 25-30s, so the budget must finish well inside the think
// time: 4M nodes (the old 1,450/ms) took ~7.5s, timed out on every Maestro move, and left the
// bot on the browser fallback. 450/ms is ~0.85 of the think time; the server sizes fishnet's
// timeout from the node count, so long formats (8s thinks, 3.6M nodes) are not cut off.
function engineNodesForTiming(moveTimeMs: number, level: number) {
  const levelMultiplier = level >= 9 ? 450 : level >= 8 ? 400 : level >= 6 ? 350 : 300;
  return Math.round(clamp(moveTimeMs * levelMultiplier, 40_000, 4_000_000));
}

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// Last-resort move when no engine answered in time: never a random move for the strong bots.
// Takes the best material swing one ply deep (what we capture minus the most the reply can take).
function safestFallbackMove(game: Chess) {
  const moves = game.moves({ verbose: true }) as Array<{ from: string; to: string; promotion?: string; captured?: string; san: string }>;
  let best: (typeof moves)[number] | null = null;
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

function parseTimeControlValue(value: string) {
  const match = value.match(/^(\d+)(?:\+(\d+))?$/);
  return {
    minutes: match ? Number(match[1]) : 0,
    incrementSeconds: match ? Number(match[2] || 0) : 0,
  };
}

function uciHistory(game: Chess) {
  return (game.history({ verbose: true }) as Array<{ from: string; to: string; promotion?: string }>).map(
    (move) => `${move.from}${move.to}${move.promotion || ""}`
  );
}

function positionHistoryFens(game: Chess) {
  const replay = new Chess();
  const fens = [replay.fen()];
  for (const move of game.history({ verbose: true }) as Array<{ from: string; to: string; promotion?: string }>) {
    replay.move({ from: move.from, to: move.to, promotion: move.promotion });
    fens.push(replay.fen());
  }
  return fens;
}

const START_COUNTS: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const CAPTURE_GLYPHS: Record<"w" | "b", Record<string, string>> = {
  // Pieces of that colour, shown in the capturing player's bar.
  w: { p: "♙", n: "♘", b: "♗", r: "♖", q: "♕" },
  b: { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛" },
};

function materialFromFen(fen: string) {
  const counts = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 } as Record<string, number>, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } as Record<string, number> };
  for (const char of fen.split(" ")[0]) {
    const lower = char.toLowerCase();
    if (!(lower in START_COUNTS)) continue;
    counts[char === lower ? "b" : "w"][lower] += 1;
  }
  const order = ["q", "r", "b", "n", "p"];
  const captured = (victim: "w" | "b") =>
    order.flatMap((type) => Array.from({ length: Math.max(0, START_COUNTS[type] - counts[victim][type]) }, () => CAPTURE_GLYPHS[victim][type]));
  const score = (side: "w" | "b") => order.reduce((sum, type) => sum + counts[side][type] * PIECE_VALUES[type], 0);
  const diff = score("w") - score("b");
  return {
    // Pieces white has taken are black pieces, and the other way round.
    byWhite: captured("b"),
    byBlack: captured("w"),
    whiteAhead: diff > 0 ? diff : 0,
    blackAhead: diff < 0 ? -diff : 0,
  };
}

function eloLabel(bot: BotPreset) {
  if (bot.kind === "texel" && bot.texelElo === null) return "Max";
  return String(bot.elo);
}

export default function PlayVsComputer({ depth = 8, showLabBots = false }: { depth?: number; showLabBots?: boolean }) {
  const gameRef = useRef(new Chess());
  const workerRef = useRef<Worker | null>(null);
  const statusRef = useRef<GameStatus>("idle");
  const boardWrapRef = useRef<HTMLDivElement | null>(null);
  const engineWarningRef = useRef<string | null>(null);
  const savedRewardGameIdRef = useRef<number | null>(null);
  const commitTurnClockRef = useRef<() => void>(() => {});
  const engineFallbackTimerRef = useRef<number | null>(null);
  // Which position the browser worker is searching. A "stop" makes the previous search answer
  // first, so that answer (counted in skip) and any answer for an older position are dropped:
  // played on the current board they were illegal and the catch then made a random move.
  const engineSearchRef = useRef<{ active: boolean; skip: number; fen: string | null }>({ active: false, skip: 0, fen: null });
  const [position, setPosition] = useState(gameRef.current.fen());
  const [boardWidth, setBoardWidth] = useState(460);
  const [isDesktop, setIsDesktop] = useState(false);
  const [status, setStatus] = useState<GameStatus>("idle");
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState("");
  const [resultReason, setResultReason] = useState("");
  const [lastOutcome, setLastOutcome] = useState<GameResult | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [engineFamily, setEngineFamily] = useState<EngineKind>("stockfish");
  const [maiaState, setMaiaState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [checkingDemoLimit, setCheckingDemoLimit] = useState(false);
  const [selectedColor, setSelectedColor] = useState<PlayerColor>("white");
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [botId, setBotId] = useState(levelPresets[0].id);
  const [timeControl, setTimeControl] = useState("No Clock");
  const [whiteClockMs, setWhiteClockMs] = useState<number | null>(null);
  const [blackClockMs, setBlackClockMs] = useState<number | null>(null);
  const [activeTurnStartedAt, setActiveTurnStartedAt] = useState<number | null>(null);
  const [liveTick, setLiveTick] = useState(0);
  const [gameInstanceId, setGameInstanceId] = useState<number | null>(null);
  const [gameStartedAt, setGameStartedAt] = useState<number | null>(null);
  const [rewardSummary, setRewardSummary] = useState<{ xp: number; coins: number; badge?: string } | null>(null);
  const [records, setRecords] = useState<GameRecord[]>([]);
  const recordsLoadedRef = useRef(false);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);

  const verboseHistory =
    gameRef.current.history({ verbose: true }) as Array<{ san: string; color: "w" | "b"; from: string; to: string; promotion?: string }>;
  const moveRows = useMemo<MoveRow[]>(() => {
    const rows: MoveRow[] = [];
    verboseHistory.forEach((move, index) => {
      const rowIndex = Math.floor(index / 2);
      if (!rows[rowIndex]) rows[rowIndex] = { number: rowIndex + 1, white: "", black: "" };
      if (move.color === "w") rows[rowIndex].white = move.san;
      else rows[rowIndex].black = move.san;
    });
    return rows;
  }, [verboseHistory]);
  const displayedPosition = useMemo(() => {
    if (viewPly === null) return position;
    const replay = new Chess();
    verboseHistory.slice(0, viewPly).forEach((move) => {
      replay.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
    });
    return replay.fen();
  }, [position, verboseHistory, viewPly]);

  const selectedBot = useMemo(() => allBots.find((preset) => preset.id === botId) || levelPresets[0], [botId]);
  const level = selectedBot.level;
  const targetElo = selectedBot.elo;
  const currentDepth = clamp(selectedBot.depth || depth, 1, 18);
  const engineSkillLevel = stockfishSkillForLevel(level);
  const engineElo = stockfishEloForLevel(level);
  const effectiveBlunderChance = selectedBot.blunderChance;
  const engineMoveTimeMs = selectedBot.moveTimeMs;
  const strengthBandLabel = strengthBandForElo(targetElo);
  const thinkPaceLabel = paceLabelForMoveTime(engineMoveTimeMs);
  const difficultyLabel = `${strengthBandLabel}`;
  const isPlayerTurn = gameRef.current.turn() === (playerColor === "white" ? "w" : "b");
  const usesClock = timeControl !== "No Clock";
  const totalDurationSeconds = gameStartedAt ? Math.max(0, Math.floor((Date.now() - gameStartedAt) / 1000)) : 0;

  const beginNextTurn = useCallback(() => {
    setActiveTurnStartedAt(usesClock ? Date.now() : null);
  }, [usesClock]);

  const addRecord = useCallback((recordResult: GameResult, moves = gameRef.current.history().length, durationSeconds = totalDurationSeconds) => {
    setRecords((current) => [
      {
        id: gameInstanceId ?? Date.now(),
        date: new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(new Date()),
        color: playerColor,
        difficulty: difficultyLabel,
        botName: selectedBot.name,
        timeControl,
        result: recordResult,
        moves,
        durationSeconds,
        xp: rewardSummary?.xp || 0,
        coins: rewardSummary?.coins || 0,
      },
      ...current,
    ]);
  }, [difficultyLabel, gameInstanceId, playerColor, rewardSummary?.coins, rewardSummary?.xp, selectedBot.name, timeControl, totalDurationSeconds]);

  const saveReward = useCallback(async (recordResult: GameResult, moves: number, durationSeconds: number, gameId: number) => {
    if (savedRewardGameIdRef.current === gameId) return;
    savedRewardGameIdRef.current = gameId;

    const outcome =
      recordResult === "Victory"
        ? "victory"
        : recordResult === "Draw"
          ? "draw"
          : recordResult === "Resigned"
            ? "resigned"
            : "defeat";

    try {
      const response = await fetch("/api/play/computer/reward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          botName: selectedBot.name,
          moveCount: moves,
          durationSeconds,
          level,
        }),
      });
      if (!response.ok) return;
      const payload = await response.json();
      setRewardSummary({ xp: payload.xp || 0, coins: payload.coins || 0, badge: payload.badge || "" });
      setRecords((current) =>
        current.map((record) =>
          record.id === gameId
            ? { ...record, xp: payload.xp || 0, coins: payload.coins || 0 }
            : record
        )
      );
    } catch {
      // If reward saving fails, the game result still stands.
    }
  }, [level, selectedBot.name]);

  const finishGame = useCallback((recordResult: GameResult, finalMessage: string, reason = "") => {
    if (engineFallbackTimerRef.current) window.clearTimeout(engineFallbackTimerRef.current);
    engineFallbackTimerRef.current = null;
    const moves = gameRef.current.history().length;
    const durationSeconds = gameStartedAt ? Math.max(0, Math.floor((Date.now() - gameStartedAt) / 1000)) : 0;
    setResult(finalMessage);
    setResultReason(reason);
    setLastOutcome(recordResult);
    setStatus("ended");
    statusRef.current = "ended";
    setActiveTurnStartedAt(null);
    setConfirmResign(false);
    setViewPly(null);
    setShowResult(true);
    addRecord(recordResult, moves, durationSeconds);
    if (gameInstanceId !== null) {
      void saveReward(recordResult, moves, durationSeconds, gameInstanceId);
    }
  }, [addRecord, gameInstanceId, gameStartedAt, saveReward]);

  const checkGameOver = useCallback(() => {
    const game = gameRef.current;
    if (!game.isGameOver()) return;

    let finalResult = "Draw";
    let recordResult: GameResult = "Draw";
    let reason = "by agreement";
    if (game.isCheckmate()) {
      const winner = game.turn() === "w" ? "black" : "white";
      const playerWon = winner === playerColor;
      recordResult = playerWon ? "Victory" : "Defeat";
      finalResult = playerWon ? "You won" : `${selectedBot.name} won`;
      reason = "by checkmate";
    } else if (game.isStalemate()) {
      reason = "by stalemate";
    } else if (game.isThreefoldRepetition()) {
      reason = "by threefold repetition";
    } else if (game.isInsufficientMaterial()) {
      reason = "by insufficient material";
    } else {
      reason = "by the 50-move rule";
    }
    finishGame(recordResult, finalResult, reason);
  }, [finishGame, playerColor, selectedBot.name]);

  const beginNextTurnRef = useRef(beginNextTurn);
  const checkGameOverRef = useRef(checkGameOver);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    beginNextTurnRef.current = beginNextTurn;
    checkGameOverRef.current = checkGameOver;
  }, [beginNextTurn, checkGameOver]);

  useEffect(() => {
    try {
      const worker = new Worker("/stockfish/stockfish.js");
      workerRef.current = worker;
      worker.postMessage("uci");
      worker.postMessage("setoption name UCI_LimitStrength value true");
      worker.onmessage = (event) => {
        const line = typeof event.data === "string" ? event.data : "";
        const bestMove = line.match(/^bestmove\s(\S+)/);
        if (!bestMove) return;
        const search = engineSearchRef.current;
        if (search.skip > 0) {
          search.skip -= 1;
          return;
        }
        const searchedFen = search.fen;
        search.active = false;
        search.fen = null;
        if (statusRef.current !== "playing" || searchedFen !== gameRef.current.fen()) return;
        if (engineFallbackTimerRef.current) window.clearTimeout(engineFallbackTimerRef.current);
        engineFallbackTimerRef.current = null;

        const uci = bestMove[1];
        if (!uci || uci === "(none)") {
          setThinking(false);
          checkGameOverRef.current();
          return;
        }
        const move = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" };
        try {
          commitTurnClockRef.current();
          const applied = gameRef.current.move(move);
          if (!applied) throw new Error("Invalid engine move");
        } catch {
          const fallback = safestFallbackMove(gameRef.current);
          if (fallback) gameRef.current.move({ from: fallback.from, to: fallback.to, promotion: fallback.promotion || "q" });
        }
        setThinking(false);
        beginNextTurnRef.current();
        refreshBoard();
        checkGameOverRef.current();
      };
    } catch {
      // The board still works if the engine asset is unavailable.
    }

    return () => {
      if (engineFallbackTimerRef.current) window.clearTimeout(engineFallbackTimerRef.current);
      workerRef.current?.terminate();
    };
  }, []);

  useEffect(() => {
    if (!usesClock || status !== "playing" || activeTurnStartedAt === null) return;
    const interval = window.setInterval(() => {
      setLiveTick((value) => value + 1);
      const elapsed = Date.now() - activeTurnStartedAt;
      if (gameRef.current.turn() === "w" && whiteClockMs !== null && whiteClockMs - elapsed <= 0) {
        setWhiteClockMs(0);
        setThinking(false);
        finishGame(playerColor === "white" ? "Defeat" : "Victory", playerColor === "white" ? `${selectedBot.name} won` : "You won", "on time");
      } else if (gameRef.current.turn() === "b" && blackClockMs !== null && blackClockMs - elapsed <= 0) {
        setBlackClockMs(0);
        setThinking(false);
        finishGame(playerColor === "black" ? "Defeat" : "Victory", playerColor === "black" ? `${selectedBot.name} won` : "You won", "on time");
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [usesClock, status, activeTurnStartedAt, whiteClockMs, blackClockMs, playerColor, selectedBot.name, finishGame]);

  useEffect(() => {
    if (status !== "playing") return;
    const interval = window.setInterval(() => setLiveTick((value) => value + 1), 1000);
    return () => window.clearInterval(interval);
  }, [status]);

  useEffect(() => {
    const element = boardWrapRef.current;
    if (!element) return;

    // The dashboard scrolls an inner <main> on md+ and the window below it, so the space left
    // under the board is measured from the column's unscrolled top, not assumed.
    const unscrolledTop = (node: HTMLElement) => {
      let offset = node.getBoundingClientRect().top + window.scrollY;
      let parent = node.parentElement;
      while (parent && parent !== document.body && parent !== document.documentElement) {
        offset += parent.scrollTop;
        parent = parent.parentElement;
      }
      return offset;
    };
    // The wrapper is sized to the board, so measure the column around it.
    const column = element.parentElement || element;
    const resize = () => {
      const width = column.clientWidth;
      const isDesktop = window.innerWidth >= 1024;
      setIsDesktop(isDesktop);
      // Two player bars sit with the board inside this column; leave a little air below.
      const heightBudget = window.innerHeight - unscrolledTop(element) - BAR_HEIGHT * 2 - 20;
      const size = isDesktop ? Math.min(width, heightBudget, 760) : Math.min(width, Math.max(300, window.innerHeight - 170), 640);
      setBoardWidth(Math.floor(Math.max(240, size)));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(column);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
      if (Array.isArray(saved)) setRecords(saved.slice(0, 50));
    } catch {
      // A broken saved history just starts fresh.
    }
    recordsLoadedRef.current = true;
  }, []);

  useEffect(() => {
    if (!recordsLoadedRef.current) return;
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records.slice(0, 50)));
    } catch {
      // Storage full or blocked: history stays for this visit only.
    }
  }, [records]);

  // Fetch the Maia runtime and net as soon as one is picked, so the first move is not a wait.
  useEffect(() => {
    if (selectedBot.kind !== "maia" || !selectedBot.maiaModel) return;
    let cancelled = false;
    setMaiaState("loading");
    preloadMaia(selectedBot.maiaModel)
      .then(() => !cancelled && setMaiaState("ready"))
      .catch(() => !cancelled && setMaiaState("failed"));
    return () => {
      cancelled = true;
    };
  }, [selectedBot.kind, selectedBot.maiaModel]);

  function refreshBoard() {
    setPosition(gameRef.current.fen());
    setViewPly(null);
  }

  function formatClock(ms: number | null) {
    if (ms === null) return "No clock";
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function parseTimeControl(value: string) {
    return parseTimeControlValue(value);
  }

  function formatDuration(totalSeconds: number) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function commitTurnClock() {
    if (!usesClock || activeTurnStartedAt === null) return;
    const elapsed = Date.now() - activeTurnStartedAt;
    const incrementMs = parseTimeControl(timeControl).incrementSeconds * 1000;
    if (gameRef.current.turn() === "w") {
      setWhiteClockMs((current) => (current === null ? null : Math.max(0, current - elapsed) + incrementMs));
    } else {
      setBlackClockMs((current) => (current === null ? null : Math.max(0, current - elapsed) + incrementMs));
    }
  }

  useEffect(() => {
    commitTurnClockRef.current = commitTurnClock;
  });

  const displayedWhiteClock =
    usesClock && whiteClockMs !== null && status === "playing" && gameRef.current.turn() === "w" && activeTurnStartedAt !== null
      ? Math.max(0, whiteClockMs - (Date.now() - activeTurnStartedAt) + liveTick * 0)
      : whiteClockMs;

  const displayedBlackClock =
    usesClock && blackClockMs !== null && status === "playing" && gameRef.current.turn() === "b" && activeTurnStartedAt !== null
      ? Math.max(0, blackClockMs - (Date.now() - activeTurnStartedAt) + liveTick * 0)
      : blackClockMs;

  async function requestEngineMove() {
    const worker = workerRef.current;
    const legalMoves = gameRef.current.moves({ verbose: true }) as Array<{ from: string; to: string; promotion?: string }>;
    if (gameRef.current.isGameOver() || !legalMoves.length) return;
    setThinking(true);
    // random = the deliberate blunders of levels 1-5; otherwise the safest move we can find.
    const playFallbackMove = (random = false) => {
      if (statusRef.current !== "playing" || gameRef.current.isGameOver()) return;
      const moves = gameRef.current.moves({ verbose: true }) as Array<{ from: string; to: string; promotion?: string }>;
      const chosenMove = random ? moves[Math.floor(Math.random() * moves.length)] : safestFallbackMove(gameRef.current);
      if (!chosenMove) {
        setThinking(false);
        checkGameOver();
        return;
      }
      commitTurnClock();
      gameRef.current.move({ from: chosenMove.from, to: chosenMove.to, promotion: chosenMove.promotion || "q" });
      setThinking(false);
      beginNextTurn();
      refreshBoard();
      checkGameOver();
    };

    const engineTiming = engineTimingForClock({
      baseMoveTimeMs: engineMoveTimeMs,
      baseDepth: currentDepth,
      level,
      timeControl,
      turn: gameRef.current.turn(),
      whiteClockMs,
      blackClockMs,
    });
    const clock = usesClock
      ? {
          white: Math.max(0, Math.round(displayedWhiteClock ?? whiteClockMs ?? 0)),
          black: Math.max(0, Math.round(displayedBlackClock ?? blackClockMs ?? 0)),
          increment: parseTimeControl(timeControl).incrementSeconds * 1000,
      }
      : undefined;

    // Maia and Texel answer first; if either fails, Stockfish at the bot's level plays the move.
    if (selectedBot.kind !== "stockfish") {
      const searchFen = gameRef.current.fen();
      const stillCurrent = () => statusRef.current === "playing" && gameRef.current.fen() === searchFen;
      const playUci = (uci: string) => {
        commitTurnClockRef.current();
        const applied = gameRef.current.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
        if (!applied) return false;
        setThinking(false);
        beginNextTurnRef.current();
        refreshBoard();
        checkGameOverRef.current();
        return true;
      };
      const warnOnce = (message: string) => {
        const key = `${selectedBot.id}:${gameInstanceId}`;
        if (engineWarningRef.current === key) return;
        engineWarningRef.current = key;
        toast.warning(message);
      };
      const startedAt = Date.now();
      try {
        let uci = "";
        if (selectedBot.kind === "maia" && selectedBot.maiaModel) {
          const move = await maiaBestMove({
            model: selectedBot.maiaModel,
            fens: positionHistoryFens(gameRef.current),
            legalMoves: gameRef.current.moves({ verbose: true }) as Array<{ from: string; to: string; promotion?: string; piece?: string }>,
            turn: gameRef.current.turn(),
          });
          uci = move ? `${move.from}${move.to}${move.promotion || ""}` : "";
          // The net answers in milliseconds; a human-sized pause makes it feel like an opponent.
          const pauseMs = clamp(engineTiming.moveTimeMs, 350, 1100) - (Date.now() - startedAt);
          if (pauseMs > 0) await new Promise((resolve) => window.setTimeout(resolve, pauseMs));
        } else if (selectedBot.kind === "texel") {
          const response = await fetch("/api/play/computer/texel", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fen: searchFen, elo: selectedBot.texelElo ?? null, movetimeMs: engineTiming.moveTimeMs }),
          });
          const payload = await response.json().catch(() => null);
          if (response.ok) uci = String(payload?.move || "");
        }
        if (!stillCurrent()) return;
        const isLegal = legalMoves.some((move) => `${move.from}${move.to}${move.promotion || ""}` === uci);
        if (uci && isLegal && playUci(uci)) return;
        warnOnce(`${selectedBot.kind === "maia" ? "Maia" : "Texel"} did not answer, so Stockfish is playing for ${selectedBot.name} this game.`);
      } catch {
        if (!stillCurrent()) return;
        warnOnce(`${selectedBot.kind === "maia" ? "Maia" : "Texel"} could not load, so Stockfish is playing for ${selectedBot.name} this game.`);
      }
    }

    let bookTimeout: number | null = null;
    try {
      const controller = new AbortController();
      bookTimeout = window.setTimeout(() => controller.abort(), 1200);
      const response = await fetch("/api/play/computer/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          moves: uciHistory(gameRef.current),
          turn: gameRef.current.turn(),
          level,
        }),
      });
      if (bookTimeout !== null) window.clearTimeout(bookTimeout);
      const book = await response.json().catch(() => null);
      const uci = String(book?.move || "").trim();
      const isLegalBookMove = legalMoves.some((move) => `${move.from}${move.to}${move.promotion || ""}` === uci);
      if (uci && isLegalBookMove && statusRef.current === "playing") {
        commitTurnClockRef.current();
        const applied = gameRef.current.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
        if (applied) {
          setThinking(false);
          beginNextTurnRef.current();
          refreshBoard();
          checkGameOverRef.current();
          return;
        }
      }
    } catch {
      // Continue with Stockfish if the opening explorer is unavailable.
    } finally {
      if (bookTimeout !== null) window.clearTimeout(bookTimeout);
    }

    const requestStartedAt = Date.now();
    const requestServerEngineMove = async (maxAttempts = 12, delayMs = 250, minPauseMs = 0) => {
      const response = await fetch(level >= 9 ? "/v1/engine/analyse" : "/v1/engine/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          level >= 9
            ? {
                fen: gameRef.current.fen(),
                // Full strength: the node budget (sized to the think time) is the only limit.
                depth: 24,
                nodes: engineNodesForTiming(engineTiming.moveTimeMs, level),
                multiPv: 1,
                source: "ANALYSIS_BOARD",
              }
            : {
                fen: gameRef.current.fen(),
                level,
                clock,
                source: "PLAY_VS_COMPUTER",
              }
        ),
      });
      const created = await response.json().catch(() => null);
      if (!response.ok) return false;

      let result = created?.result;
      if (!result && created?.jobId) {
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, delayMs));
          const jobResponse = await fetch(`/v1/engine/jobs/${created.jobId}`, { cache: "no-store" });
          const job = await jobResponse.json().catch(() => null);
          if (job?.status === "COMPLETED") {
            result = job.result;
            break;
          }
          if (job?.status === "FAILED" || job?.status === "CANCELLED") break;
        }
      }

      const uci = String(result?.bestMove || result?.lines?.[0]?.pv?.[0] || "").trim();
      const isLegalEngineMove = legalMoves.some((move) => `${move.from}${move.to}${move.promotion || ""}` === uci);
      if (uci && isLegalEngineMove) {
        // The server answers in a few hundred ms; a short pause keeps the bot from feeling robotic.
        const remainingPauseMs = minPauseMs - (Date.now() - requestStartedAt);
        if (remainingPauseMs > 0) await new Promise((resolve) => window.setTimeout(resolve, remainingPauseMs));
      }
      if (uci && isLegalEngineMove && statusRef.current === "playing") {
        commitTurnClockRef.current();
        gameRef.current.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
        setThinking(false);
        beginNextTurnRef.current();
        refreshBoard();
        checkGameOverRef.current();
        return true;
      }
      return false;
    };

    // Levels 6-9 play on the server's Stockfish (current NNUE build, 2 cores). The browser's
    // 2019 single-thread engine is only a fallback for them, and still plays levels 1-5.
    if (level >= SERVER_ENGINE_MIN_LEVEL) {
      try {
        // Wait for the think time plus pickup/network slack before falling back to the browser engine.
        const slackMs = level >= 9 ? 4_000 : 3_000;
        const minPauseMs = level >= 9 ? 0 : Math.min(engineTiming.moveTimeMs, 900);
        if (await requestServerEngineMove(Math.ceil((engineTiming.moveTimeMs + slackMs) / 250), 250, minPauseMs)) return;
      } catch {
        // Fall through to the local worker when the server engine is unavailable.
      }
    }

    const startLocalEngine = () => {
      if (!worker) return false;
      if (effectiveBlunderChance > 0 && legalMoves.length && Math.random() < effectiveBlunderChance) {
        window.setTimeout(() => playFallbackMove(true), 260);
        return true;
      }
      if (engineFallbackTimerRef.current) window.clearTimeout(engineFallbackTimerRef.current);
      engineFallbackTimerRef.current = window.setTimeout(() => {
        // Slow device: ask for the best move found so far before giving up on the engine.
        worker.postMessage("stop");
        engineFallbackTimerRef.current = window.setTimeout(() => {
          engineFallbackTimerRef.current = null;
          playFallbackMove();
        }, 1500);
      }, engineTiming.moveTimeMs + 1600);
      const search = engineSearchRef.current;
      if (search.active) search.skip += 1;
      search.active = true;
      search.fen = gameRef.current.fen();
      worker.postMessage("stop");
      worker.postMessage("setoption name Threads value 1");
      worker.postMessage(`setoption name UCI_LimitStrength value ${level >= 9 ? "false" : "true"}`);
      if (level < 9) {
        worker.postMessage(`setoption name Skill Level value ${engineSkillLevel}`);
        worker.postMessage(`setoption name UCI_Elo value ${engineElo}`);
      }
      worker.postMessage(`position fen ${gameRef.current.fen()}`);
      worker.postMessage(`go movetime ${engineTiming.moveTimeMs}`);
      return true;
    };

    if (startLocalEngine()) return;

    try {
      if (await requestServerEngineMove(8, 250)) return;
    } catch {
      // Fall through to the local worker when the coordinator is unavailable.
    }

    window.setTimeout(() => playFallbackMove(), 250);
  }

  async function startGame() {
    if (checkingDemoLimit) return;
    setCheckingDemoLimit(true);
    try {
      const response = await fetch("/api/play/computer/reward", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || "Your demo Play vs Computer limit is finished.");
    } catch (error: any) {
      toast.error(error?.message || "Could not start a new game.");
      setCheckingDemoLimit(false);
      return;
    }
    setCheckingDemoLimit(false);
    const color = selectedColor === "random" ? (Math.random() > 0.5 ? "white" : "black") : selectedColor;
    const clockMinutes = parseTimeControl(timeControl).minutes;
    const openingClock = clockMinutes > 0 ? clockMinutes * 60 * 1000 : null;
    const freshGameId = Date.now();
    gameRef.current.reset();
    setPlayerColor(color);
    setPosition(gameRef.current.fen());
    setResult("");
    setResultReason("");
    setLastOutcome(null);
    setThinking(false);
    setStatus("playing");
    statusRef.current = "playing";
    setShowResult(false);
    setConfirmResign(false);
    setFlipped(false);
    setSelectedSquare(null);
    setRewardSummary(null);
    setWhiteClockMs(openingClock);
    setBlackClockMs(openingClock);
    setActiveTurnStartedAt(openingClock === null ? null : Date.now());
    setGameStartedAt(Date.now());
    setGameInstanceId(freshGameId);
    setPendingPromotion(null);
    setViewPly(null);
    savedRewardGameIdRef.current = null;

    if (color === "black") {
      window.setTimeout(requestEngineMove, 150);
    }
  }

  // Back to the setup panel with a fresh board (after a game, or before the first one).
  function chooseNewOpponent() {
    if (statusRef.current === "playing") return;
    gameRef.current.reset();
    setPosition(gameRef.current.fen());
    setStatus("idle");
    statusRef.current = "idle";
    setShowResult(false);
    setViewPly(null);
    setFlipped(false);
    setWhiteClockMs(null);
    setBlackClockMs(null);
    setEngineFamily(selectedBot.kind);
  }

  function resignGame() {
    if (status !== "playing") return;
    setConfirmResign(false);
    setThinking(false);
    finishGame("Resigned", `${selectedBot.name} won`, "by resignation");
  }

  function commitMove(source: string, target: string, promotion: PromotionPiece = "q") {
    if (status !== "playing" || thinking || !isPlayerTurn || viewPly !== null) return false;

    try {
      commitTurnClock();
      const move = gameRef.current.move({ from: source, to: target, promotion });
      if (!move) return false;
      setSelectedSquare(null);
      beginNextTurn();
      refreshBoard();
      checkGameOver();
      if (!gameRef.current.isGameOver()) window.setTimeout(requestEngineMove, 150);
      return true;
    } catch {
      return false;
    }
  }

  function onDrop(source: string, target: string) {
    return commitMove(source, target);
  }

  function onPromotionPieceSelect(piece?: string, from?: string, to?: string) {
    const promotion = promotionFromBoardPiece(piece);
    const move = from && to ? { from, to } : pendingPromotion;
    setPendingPromotion(null);
    if (!promotion || !move) return false;
    return commitMove(move.from, move.to, promotion);
  }

  const moveTargets = useMemo(() => {
    if (!selectedSquare || status !== "playing" || thinking || !isPlayerTurn || viewPly !== null) return [];
    return legalTargetsFromGame(gameRef.current, selectedSquare);
  }, [selectedSquare, status, thinking, isPlayerTurn, viewPly]);
  const moveHintStyles = useMemo(() => buildMoveHintStyles(moveTargets, selectedSquare), [moveTargets, selectedSquare]);

  function onSquareClick(square: string) {
    if (status !== "playing" || thinking || !isPlayerTurn || viewPly !== null) return;
    const clickedPiece = gameRef.current.get(square as any);
    if (selectedSquare && selectedSquare !== square) {
      if (isPromotionMove(gameRef.current, selectedSquare, square)) {
        setPendingPromotion({ from: selectedSquare, to: square });
        return;
      }
      const moved = onDrop(selectedSquare, square);
      if (moved) return;
    }
    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }
    if (clickedPiece && clickedPiece.color === gameRef.current.turn()) {
      setSelectedSquare(square);
      return;
    }
    setSelectedSquare(null);
  }

  const visibleFamilies = engineFamilies.filter((family) => showLabBots || !family.lab);
  const familyBots = allBots.filter((bot) => bot.kind === engineFamily);
  const currentPly = viewPly ?? verboseHistory.length;
  const boardOrientation: "white" | "black" = flipped ? (playerColor === "white" ? "black" : "white") : playerColor;
  const botColor: "white" | "black" = playerColor === "white" ? "black" : "white";
  const material = useMemo(() => materialFromFen(displayedPosition), [displayedPosition]);
  const turn = gameRef.current.turn();
  const inGame = status !== "idle";

  // Last move and check, for the position on the board (which may be a reviewed one).
  const boardSquareStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {};
    const lastMove = currentPly > 0 ? verboseHistory[currentPly - 1] : null;
    if (lastMove) {
      const tint = { boxShadow: "inset 0 0 0 999px rgba(253, 231, 90, 0.42)" };
      styles[lastMove.from] = tint;
      styles[lastMove.to] = tint;
    }
    try {
      const shown = new Chess(displayedPosition);
      if (shown.inCheck()) {
        const kingColor = shown.turn();
        for (const row of shown.board()) {
          for (const piece of row) {
            if (piece && piece.type === "k" && piece.color === kingColor) {
              styles[piece.square] = { ...(styles[piece.square] || {}), backgroundImage: "radial-gradient(circle, rgba(220, 38, 38, 0.85) 0%, rgba(220, 38, 38, 0.35) 45%, transparent 72%)" };
            }
          }
        }
      }
    } catch {
      // A position we cannot parse just goes without highlights.
    }
    return mergeSquareStyles(styles, moveHintStyles);
  }, [currentPly, displayedPosition, moveHintStyles, verboseHistory]);

  useEffect(() => {
    if (status === "idle") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const total = gameRef.current.history().length;
      const at = viewPly ?? total;
      if (event.key === "ArrowLeft") setViewPly(Math.max(0, at - 1));
      else if (event.key === "ArrowRight") setViewPly(at + 1 >= total ? null : at + 1);
      else if (event.key === "ArrowUp") setViewPly(0);
      else if (event.key === "ArrowDown") setViewPly(null);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [status, viewPly]);

  useEffect(() => {
    if (!confirmResign) return;
    const timer = window.setTimeout(() => setConfirmResign(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmResign]);

  const botBar = (
    <PlayerBar
      name={selectedBot.name}
      rating={eloLabel(selectedBot)}
      isBot
      kind={selectedBot.kind}
      clock={usesClock && inGame ? formatClock(botColor === "white" ? displayedWhiteClock : displayedBlackClock) : null}
      clockMs={botColor === "white" ? displayedWhiteClock : displayedBlackClock}
      clockActive={status === "playing" && turn === (botColor === "white" ? "w" : "b")}
      thinking={status === "playing" && thinking}
      captured={botColor === "white" ? material.byWhite : material.byBlack}
      advantage={botColor === "white" ? material.whiteAhead : material.blackAhead}
    />
  );
  const playerBar = (
    <PlayerBar
      name="You"
      isBot={false}
      clock={usesClock && inGame ? formatClock(playerColor === "white" ? displayedWhiteClock : displayedBlackClock) : null}
      clockMs={playerColor === "white" ? displayedWhiteClock : displayedBlackClock}
      clockActive={status === "playing" && isPlayerTurn}
      thinking={false}
      captured={playerColor === "white" ? material.byWhite : material.byBlack}
      advantage={playerColor === "white" ? material.whiteAhead : material.blackAhead}
    />
  );
  const statusText =
    status === "playing"
      ? viewPly !== null
        ? `Reviewing move ${viewPly} of ${verboseHistory.length}`
        : thinking
          ? `${selectedBot.name} is thinking…`
          : isPlayerTurn
            ? "Your move"
            : `${selectedBot.name} to move`
      : status === "ended"
        ? `${result}${resultReason ? ` ${resultReason}` : ""}`
        : "";

  return (
    <div className="mx-auto w-full max-w-[1200px] text-slate-900">
      <header className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-slate-950 sm:text-2xl">Play vs Computer</h1>
          <p className="hidden truncate text-sm text-slate-500 sm:block">
            {inGame
              ? `${selectedBot.name} · ${timeControl === "No Clock" ? "Unlimited time" : timeControl} · you play ${playerColor}`
              : "Pick an opponent, a time control and a side."}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-brand/30 hover:text-brand"
          onClick={() => setShowHistory(true)}
          aria-label="My games"
        >
          <History size={16} /> <span className="hidden sm:inline">My games</span>
          {records.length > 0 && <span className="rounded-full bg-slate-100 px-1.5 text-xs font-bold text-slate-600">{records.length}</span>}
        </button>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
        <section className="min-w-0">
          <div ref={boardWrapRef} className="mx-auto w-full" style={{ maxWidth: Math.max(boardWidth, 240) }}>
            <div style={{ height: BAR_HEIGHT }} className="flex items-center">{inGame ? botBar : <IdleBar label="Your opponent" name={selectedBot.name} rating={eloLabel(selectedBot)} kind={selectedBot.kind} />}</div>
            <div className="relative overflow-hidden rounded-md shadow-[0_10px_30px_rgba(40,20,60,0.18)]" style={{ width: boardWidth, height: boardWidth }}>
              <Chessboard
                id="play-vs-computer"
                position={displayedPosition}
                onPieceDrop={onDrop}
                onSquareClick={onSquareClick as any}
                onPromotionPieceSelect={onPromotionPieceSelect as any}
                showPromotionDialog={!!pendingPromotion}
                promotionToSquare={pendingPromotion?.to as any}
                promotionDialogVariant="modal"
                arePiecesDraggable={status === "playing" && viewPly === null}
                boardOrientation={boardOrientation}
                boardWidth={boardWidth}
                animationDuration={180}
                customSquareStyles={boardSquareStyles as any}
                customDarkSquareStyle={{ backgroundColor: "#9b6bb0" }}
                customLightSquareStyle={{ backgroundColor: "#f3eaf7" }}
                customNotationStyle={{ fontSize: `${Math.max(10, Math.round(boardWidth / 42))}px`, fontWeight: 700 }}
              />
              {status === "ended" && showResult && (
                <ResultCard
                  outcome={lastOutcome}
                  title={result}
                  reason={resultReason}
                  reward={rewardSummary}
                  onRematch={startGame}
                  onNewOpponent={chooseNewOpponent}
                  onReview={() => setShowResult(false)}
                  starting={checkingDemoLimit}
                />
              )}
            </div>
            <div style={{ height: BAR_HEIGHT }} className="flex items-center">{inGame ? playerBar : <IdleBar label="You" name="You" kind={null} />}</div>
          </div>
        </section>

        <aside className={["min-w-0", status === "idle" ? "order-first lg:order-none" : ""].join(" ")}>
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-0" style={isDesktop ? { height: boardWidth + BAR_HEIGHT * 2 } : undefined}>
            {status === "idle" ? (
              <SetupPanel
                families={visibleFamilies}
                family={engineFamily}
                onFamilyChange={(kind) => {
                  setEngineFamily(kind);
                  const first = allBots.find((bot) => bot.kind === kind);
                  if (first && selectedBot.kind !== kind) setBotId(first.id);
                }}
                bots={familyBots}
                selectedBot={selectedBot}
                onBotChange={setBotId}
                timeControl={timeControl}
                onTimeControlChange={setTimeControl}
                selectedColor={selectedColor}
                onColorChange={setSelectedColor}
                onStart={startGame}
                starting={checkingDemoLimit}
                maiaState={maiaState}
              />
            ) : (
              <>
                <div
                  className={[
                    "flex items-center gap-2.5 border-b px-4 py-3",
                    status === "ended"
                      ? lastOutcome === "Victory"
                        ? "border-emerald-100 bg-emerald-50 text-emerald-800"
                        : lastOutcome === "Draw"
                          ? "border-amber-100 bg-amber-50 text-amber-800"
                          : "border-rose-100 bg-rose-50 text-rose-800"
                      : "border-slate-100 bg-slate-50 text-slate-800",
                  ].join(" ")}
                  aria-live="polite"
                >
                  {status === "playing" && thinking ? (
                    <Loader2 size={16} className="shrink-0 animate-spin text-brand" />
                  ) : (
                    <span className={["h-2.5 w-2.5 shrink-0 rounded-full", status === "ended" ? "bg-current" : isPlayerTurn ? "bg-emerald-500" : "bg-slate-400"].join(" ")} />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{statusText}</span>
                  {status === "ended" && !showResult && (
                    <button type="button" className="text-xs font-semibold underline-offset-2 hover:underline" onClick={() => setShowResult(true)}>
                      Result
                    </button>
                  )}
                </div>

                <MoveList rows={moveRows} currentPly={currentPly} totalPly={verboseHistory.length} onNavigate={setViewPly} />

                <div className="flex items-center justify-between gap-1 border-t border-slate-100 px-2 py-1.5">
                  <NavButton label="First move" disabled={currentPly === 0} onClick={() => setViewPly(0)}><ChevronsLeft size={18} /></NavButton>
                  <NavButton label="Previous move" disabled={currentPly === 0} onClick={() => setViewPly(Math.max(0, currentPly - 1))}><ChevronLeft size={18} /></NavButton>
                  <NavButton label="Next move" disabled={currentPly >= verboseHistory.length} onClick={() => setViewPly(currentPly + 1 >= verboseHistory.length ? null : currentPly + 1)}><ChevronRight size={18} /></NavButton>
                  <NavButton label="Latest move" disabled={currentPly >= verboseHistory.length} onClick={() => setViewPly(null)}><ChevronsRight size={18} /></NavButton>
                  <span className="mx-1 h-6 w-px bg-slate-200" />
                  <NavButton label="Flip board" onClick={() => setFlipped((value) => !value)}><ArrowUpDown size={17} /></NavButton>
                </div>

                <div className="grid gap-2 border-t border-slate-100 p-3">
                  {status === "playing" ? (
                    confirmResign ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" className="h-11 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setConfirmResign(false)}>
                          Keep playing
                        </button>
                        <button type="button" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-rose-600 text-sm font-bold text-white hover:bg-rose-700" onClick={resignGame}>
                          <Flag size={15} /> Yes, resign
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700" onClick={() => setConfirmResign(true)}>
                        <Flag size={15} /> Resign
                      </button>
                    )
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" className="h-11 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:border-brand/30 hover:text-brand" onClick={chooseNewOpponent}>
                        New opponent
                      </button>
                      <button type="button" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60" onClick={startGame} disabled={checkingDemoLimit}>
                        <RotateCcw size={15} /> Rematch
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {showHistory && <HistoryDrawer records={records} onClose={() => setShowHistory(false)} />}
    </div>
  );
}

function EngineIcon({ kind, size = 16 }: { kind: EngineKind; size?: number }) {
  if (kind === "maia") return <Brain size={size} />;
  if (kind === "texel") return <Cpu size={size} />;
  return <Bot size={size} />;
}

function BotAvatar({ kind, size = 36 }: { kind: EngineKind | null; size?: number }) {
  return (
    <span
      className={[
        "grid shrink-0 place-items-center rounded-lg",
        kind === null ? "bg-slate-200 text-slate-600" : kind === "maia" ? "bg-sky-100 text-sky-700" : kind === "texel" ? "bg-amber-100 text-amber-700" : "bg-brand-50 text-brand",
      ].join(" ")}
      style={{ width: size, height: size }}
    >
      {kind === null ? <User size={Math.round(size * 0.5)} /> : <EngineIcon kind={kind} size={Math.round(size * 0.5)} />}
    </span>
  );
}

function IdleBar({ label, name, rating, kind }: { label: string; name: string; rating?: string; kind: EngineKind | null }) {
  return (
    <div className="flex w-full items-center gap-3">
      <BotAvatar kind={kind} />
      <div className="min-w-0 leading-tight">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
        <div className="truncate text-sm font-semibold text-slate-900">
          {name} {rating && <span className="font-normal text-slate-500">({rating})</span>}
        </div>
      </div>
    </div>
  );
}

function PlayerBar({
  name,
  rating,
  isBot,
  kind,
  clock,
  clockMs,
  clockActive,
  thinking,
  captured,
  advantage,
}: {
  name: string;
  rating?: string;
  isBot: boolean;
  kind?: EngineKind;
  clock: string | null;
  clockMs: number | null;
  clockActive: boolean;
  thinking: boolean;
  captured: string[];
  advantage: number;
}) {
  const lowTime = clockMs !== null && clockMs < 20_000;
  return (
    <div className="flex w-full items-center gap-3">
      <BotAvatar kind={isBot ? kind || "stockfish" : null} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <span className="truncate">{name}</span>
          {rating && <span className="shrink-0 font-normal text-slate-500">({rating})</span>}
          {thinking && (
            <span className="ml-1 inline-flex shrink-0 gap-0.5" aria-label="thinking">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand" />
            </span>
          )}
        </div>
        <div className="mt-0.5 flex h-4 items-center gap-1 overflow-hidden text-[15px] leading-none text-slate-500">
          <span className="truncate tracking-[-0.12em]">{captured.join("")}</span>
          {advantage > 0 && <span className="shrink-0 text-xs font-semibold text-slate-500">+{advantage}</span>}
        </div>
      </div>
      {clock !== null && (
        <div
          className={[
            "min-w-[84px] rounded-md px-3 py-1.5 text-right font-mono text-lg font-bold tabular-nums transition sm:min-w-[96px] sm:text-xl",
            clockActive ? (lowTime ? "bg-rose-600 text-white" : "bg-slate-900 text-white") : "bg-slate-100 text-slate-500",
          ].join(" ")}
        >
          {clock}
        </div>
      )}
    </div>
  );
}

function NavButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-10 flex-1 place-items-center rounded-md text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function MoveList({
  rows,
  currentPly,
  totalPly,
  onNavigate,
}: {
  rows: MoveRow[];
  currentPly: number;
  totalPly: number;
  onNavigate: (ply: number | null) => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const go = (ply: number) => onNavigate(ply >= totalPly ? null : Math.max(0, ply));

  // Follow the game: keep the newest move in view unless the student is reviewing.
  useEffect(() => {
    if (currentPly !== totalPly) return;
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    if (stripRef.current) stripRef.current.scrollLeft = stripRef.current.scrollWidth;
  }, [currentPly, totalPly]);

  const cell = (ply: number, san: string) =>
    san ? (
      <button
        type="button"
        onClick={() => go(ply)}
        className={[
          "rounded px-2 py-1 text-left font-mono text-[13px] font-medium transition",
          ply === currentPly ? "bg-brand text-white" : "text-slate-800 hover:bg-brand-50 hover:text-brand",
        ].join(" ")}
      >
        {san}
      </button>
    ) : (
      <span />
    );

  return (
    <>
      {/* Phones: one scrolling line of moves under the status, like a score sheet. */}
      <div ref={stripRef} className="flex min-h-[44px] items-center gap-0.5 overflow-x-auto whitespace-nowrap border-b border-slate-100 px-2 py-1.5 lg:hidden">
        {rows.length === 0 ? (
          <span className="px-2 text-sm text-slate-400">Moves will appear here</span>
        ) : (
          rows.map((row) => (
            <span key={row.number} className="inline-flex shrink-0 items-center">
              <span className="pl-1.5 pr-0.5 font-mono text-xs text-slate-400">{row.number}.</span>
              {cell((row.number - 1) * 2 + 1, row.white)}
              {row.black && cell(row.number * 2, row.black)}
            </span>
          ))
        )}
      </div>

      {/* Desktop: the full move table. */}
      <div ref={listRef} className="hidden min-h-0 flex-1 overflow-y-auto lg:block">
        {rows.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
            <div className="text-sm font-semibold text-slate-700">No moves yet</div>
            <div className="mt-1 text-xs text-slate-500">Your game&apos;s notation appears here. Use ← → to step through it.</div>
          </div>
        ) : (
          <div className="py-1">
            {rows.map((row) => (
              <div key={row.number} className={["grid grid-cols-[44px_1fr_1fr] items-center gap-1 px-2 py-0.5", row.number % 2 === 0 ? "bg-slate-50/70" : ""].join(" ")}>
                <span className="pl-2 font-mono text-xs text-slate-400">{row.number}.</span>
                {cell((row.number - 1) * 2 + 1, row.white)}
                {cell(row.number * 2, row.black)}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function SetupPanel({
  families,
  family,
  onFamilyChange,
  bots,
  selectedBot,
  onBotChange,
  timeControl,
  onTimeControlChange,
  selectedColor,
  onColorChange,
  onStart,
  starting,
  maiaState,
}: {
  families: typeof engineFamilies;
  family: EngineKind;
  onFamilyChange: (kind: EngineKind) => void;
  bots: BotPreset[];
  selectedBot: BotPreset;
  onBotChange: (id: string) => void;
  timeControl: string;
  onTimeControlChange: (value: string) => void;
  selectedColor: PlayerColor;
  onColorChange: (color: PlayerColor) => void;
  onStart: () => void;
  starting?: boolean;
  maiaState: "idle" | "loading" | "ready" | "failed";
}) {
  const familyInfo = families.find((entry) => entry.kind === family) || families[0];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {families.length > 1 && (
          <div>
            <div className="grid rounded-lg bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${families.length}, minmax(0, 1fr))` }}>
              {families.map((entry) => (
                <button
                  key={entry.kind}
                  type="button"
                  onClick={() => onFamilyChange(entry.kind)}
                  className={[
                    "inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-sm font-semibold transition",
                    family === entry.kind ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
                  ].join(" ")}
                >
                  <EngineIcon kind={entry.kind} size={15} />
                  {entry.label}
                  {entry.lab && <span className="rounded bg-amber-100 px-1 text-[9px] font-bold uppercase tracking-wide text-amber-700">Beta</span>}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">{familyInfo.blurb}</p>
          </div>
        )}

        <div>
          <SectionLabel>Opponent</SectionLabel>
          <div className="grid grid-cols-3 gap-2">
            {bots.map((bot) => (
              <button
                key={bot.id}
                type="button"
                onClick={() => onBotChange(bot.id)}
                aria-label={`${bot.name}, rating ${eloLabel(bot)}`}
                aria-pressed={selectedBot.id === bot.id}
                className={[
                  "flex min-h-[64px] flex-col items-center justify-center rounded-lg border px-1 py-2 text-center transition",
                  selectedBot.id === bot.id ? "border-brand bg-brand-50 ring-1 ring-brand" : "border-slate-200 bg-white hover:border-brand/40",
                ].join(" ")}
              >
                <span className="text-sm font-semibold text-slate-900">{bot.kind === "stockfish" ? bot.name : bot.name.replace(/^(Maia|Texel) /, "")}</span>
                <span className="mt-0.5 text-[11px] text-slate-500">{bot.kind === "stockfish" ? `Lvl ${bot.level} · ${bot.elo}` : bot.kind === "texel" && bot.texelElo === null ? "Full strength" : "Rating"}</span>
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <EngineIcon kind={selectedBot.kind} size={14} />
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-slate-900">{selectedBot.name}</span> · {selectedBot.subtitle}
            </span>
            {selectedBot.kind === "maia" && maiaState === "loading" && <Loader2 size={14} className="shrink-0 animate-spin text-sky-600" aria-label="Loading Maia" />}
          </div>
          {selectedBot.kind === "maia" && maiaState === "failed" && (
            <p className="mt-1.5 text-xs text-rose-600">Maia could not load on this device. Stockfish will stand in if you play.</p>
          )}
        </div>

        <div>
          <SectionLabel>Time control</SectionLabel>
          <div className="grid grid-cols-5 gap-1.5">
            {quickTimeControls.map((control) => (
              <button
                key={control}
                type="button"
                onClick={() => onTimeControlChange(control)}
                className={[
                  "h-9 rounded-md text-sm font-semibold transition",
                  timeControl === control ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200",
                ].join(" ")}
              >
                {control === "No Clock" ? "∞" : control}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">{timeControl === "No Clock" ? "Unlimited: take all the time you need." : `${timeControl.split("+")[0]} min each, +${timeControl.split("+")[1] || 0}s per move.`}</p>
        </div>

        <div>
          <SectionLabel>Play as</SectionLabel>
          <div className="grid grid-cols-3 gap-2">
            {(["white", "random", "black"] as const).map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => onColorChange(color)}
                className={[
                  "flex h-12 items-center justify-center gap-2 rounded-lg border text-sm font-semibold capitalize transition",
                  selectedColor === color ? "border-brand bg-brand-50 text-brand ring-1 ring-brand" : "border-slate-200 bg-white text-slate-700 hover:border-brand/40",
                ].join(" ")}
              >
                <span
                  className="h-4 w-4 rounded-full border border-slate-400"
                  style={{ background: color === "white" ? "#fff" : color === "black" ? "#111827" : "linear-gradient(90deg, #fff 50%, #111827 50%)" }}
                />
                {color}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 p-4">
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand text-base font-bold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
        >
          {starting ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
          {starting ? "Starting…" : `Play ${selectedBot.name}`}
        </button>
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{children}</div>;
}

function ResultCard({
  outcome,
  title,
  reason,
  reward,
  onRematch,
  onNewOpponent,
  onReview,
  starting,
}: {
  outcome: GameResult | null;
  title: string;
  reason: string;
  reward: { xp: number; coins: number; badge?: string } | null;
  onRematch: () => void;
  onNewOpponent: () => void;
  onReview: () => void;
  starting?: boolean;
}) {
  const won = outcome === "Victory";
  const drew = outcome === "Draw";
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-slate-950/35 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-[300px] overflow-hidden rounded-xl bg-white text-center shadow-2xl">
        <div className={["px-5 pb-4 pt-5", won ? "bg-emerald-50" : drew ? "bg-amber-50" : "bg-slate-50"].join(" ")}>
          <div className={["mx-auto grid h-11 w-11 place-items-center rounded-full", won ? "bg-emerald-500 text-white" : drew ? "bg-amber-400 text-white" : "bg-slate-300 text-slate-700"].join(" ")}>
            {won ? <Sparkles size={20} /> : drew ? <span className="text-lg font-black">½</span> : <Flag size={18} />}
          </div>
          <div className="mt-2 text-xl font-bold text-slate-950">{title}</div>
          {reason && <div className="text-sm text-slate-600">{reason}</div>}
          {reward && (reward.xp > 0 || reward.coins > 0) && (
            <div className="mt-2 text-xs font-semibold text-slate-600">
              +{reward.xp} XP · +{reward.coins} coins{reward.badge ? ` · ${reward.badge}` : ""}
            </div>
          )}
        </div>
        <div className="grid gap-2 p-3">
          <button type="button" onClick={onRematch} disabled={starting} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
            <RotateCcw size={15} /> Rematch
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onNewOpponent} className="h-10 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              New opponent
            </button>
            <button type="button" onClick={onReview} className="h-10 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Review
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HistoryDrawer({ records, onClose }: { records: GameRecord[]; onClose: () => void }) {
  const [filter, setFilter] = useState<"all" | "won" | "drawn" | "lost">("all");
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isLoss = (record: GameRecord) => record.result === "Defeat" || record.result === "Resigned" || record.result === "Abandoned";
  const totals = {
    won: records.filter((record) => record.result === "Victory").length,
    drawn: records.filter((record) => record.result === "Draw").length,
    lost: records.filter(isLoss).length,
  };
  const shown = records.filter((record) =>
    filter === "all" ? true : filter === "won" ? record.result === "Victory" : filter === "drawn" ? record.result === "Draw" : isLoss(record),
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" onMouseDown={onClose} role="dialog" aria-modal="true" aria-label="My games">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <h2 className="text-base font-bold text-slate-950">My games</h2>
            <p className="text-xs text-slate-500">Saved on this device</p>
          </div>
          <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 p-4">
          {(
            [
              ["won", "Won", totals.won, "text-emerald-600"],
              ["drawn", "Drawn", totals.drawn, "text-amber-600"],
              ["lost", "Lost", totals.lost, "text-rose-600"],
            ] as const
          ).map(([key, label, value, tone]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(filter === key ? "all" : key)}
              className={["rounded-lg border px-3 py-2 text-left transition", filter === key ? "border-brand bg-brand-50" : "border-slate-200 hover:border-slate-300"].join(" ")}
            >
              <div className={`text-2xl font-bold ${tone}`}>{value}</div>
              <div className="text-xs font-semibold text-slate-500">{label}</div>
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {shown.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">{records.length ? "No games match this filter." : "Your finished games will be listed here."}</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {shown.map((record) => (
                <li key={record.id} className="flex items-center gap-3 py-3">
                  <span className={`h-3.5 w-3.5 shrink-0 rounded-full border ${record.color === "white" ? "border-slate-300 bg-white" : "border-slate-900 bg-slate-900"}`} title={`You played ${record.color}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-900">vs {record.botName}</div>
                    <div className="truncate text-xs text-slate-500">
                      {record.date} · {record.timeControl === "No Clock" ? "Unlimited" : record.timeControl} · {Math.ceil(record.moves / 2)} moves
                    </div>
                  </div>
                  <span
                    className={[
                      "shrink-0 rounded-md px-2 py-1 text-xs font-bold",
                      record.result === "Victory" ? "bg-emerald-50 text-emerald-700" : record.result === "Draw" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700",
                    ].join(" ")}
                  >
                    {record.result === "Victory" ? "Won" : record.result === "Draw" ? "Draw" : record.result === "Resigned" ? "Resigned" : "Lost"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
