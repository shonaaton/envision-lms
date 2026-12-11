"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FlipVertical2,
  Loader2,
  Play,
  RotateCcw,
  SkipForward,
  Star,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  buildGameReview,
  MOVE_CLASS_META,
  MOVE_CLASS_ORDER,
  parseReviewPgn,
  type GameReview,
  type MoveClass,
  type RawEval,
  type ReviewedMove,
} from "@/lib/chess/gameReview";
import type { ReviewGamePayload } from "@/lib/chess/reviewStore";

const Chessboard = dynamic(() => import("react-chessboard").then((m) => m.Chessboard), { ssr: false });

const ENGINE_DEPTH = 14;
const ENGINE_MOVETIME_MS = 1500;
const BAD: MoveClass[] = ["inaccuracy", "mistake", "miss", "blunder"];
// Envision "Academy" board (same as the Analysis Board theme).
const LIGHT = "#f0dcf6";
const DARK = "#7b3f98";

type EngineState = { status: "idle" | "running" | "done" | "error"; done: number; total: number; message?: string };

export function GameReviewClient({ game, backHref, studentId }: { game: ReviewGamePayload; backHref: string; studentId?: string }) {
  const parsed = useMemo(() => {
    try {
      return parseReviewPgn(game.pgn);
    } catch {
      return null;
    }
  }, [game.pgn]);

  const [evals, setEvals] = useState<RawEval[] | null>((game.rawEvals as RawEval[] | null) || null);
  const [engine, setEngine] = useState<EngineState>({ status: game.rawEvals ? "done" : "idle", done: 0, total: 0 });
  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(game.studentColor === "black");
  const [showBest, setShowBest] = useState(true);
  const workerRef = useRef<Worker | null>(null);

  const review: GameReview | null = useMemo(() => {
    if (!evals || !parsed) return null;
    try {
      return buildGameReview(game.pgn, evals);
    } catch {
      return null;
    }
  }, [evals, parsed, game.pgn]);

  const totalPlies = parsed?.moves.length || 0;
  const studentSide: "w" | "b" = game.studentColor === "black" ? "b" : "w";

  const runEngine = useCallback(async () => {
    if (!parsed) return;
    workerRef.current?.terminate();
    const fens = [parsed.startFen, ...parsed.moves.map((move) => move.fenAfter)];
    setEngine({ status: "running", done: 0, total: fens.length });
    let worker: Worker;
    try {
      worker = new Worker("/stockfish/stockfish.js");
    } catch {
      setEngine({ status: "error", done: 0, total: fens.length, message: "The analysis engine could not start in this browser." });
      return;
    }
    workerRef.current = worker;
    const results: RawEval[] = [];
    try {
      await engineHandshake(worker);
      for (let index = 0; index < fens.length; index += 1) {
        if (workerRef.current !== worker) return; // cancelled
        results.push(await analysePosition(worker, fens[index]));
        setEngine({ status: "running", done: index + 1, total: fens.length });
      }
    } catch {
      if (workerRef.current === worker) setEngine({ status: "error", done: results.length, total: fens.length, message: "Analysis stopped unexpectedly. Try again." });
      worker.terminate();
      return;
    }
    worker.terminate();
    if (workerRef.current !== worker) return;
    workerRef.current = null;
    setEvals(results);
    setEngine({ status: "done", done: fens.length, total: fens.length });
    // Save it, so the coach and next visits open the review instantly.
    void fetch(`/api/chess/games/${game.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evals: results, depth: ENGINE_DEPTH, studentId }),
    }).catch(() => undefined);
  }, [parsed, game.id, studentId]);

  // Start straight away when the game has never been reviewed.
  useEffect(() => {
    if (!game.rawEvals && parsed && parsed.moves.length) void runEngine();
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goTo = useCallback((next: number) => setPly(Math.max(0, Math.min(totalPlies, next))), [totalPlies]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "ArrowLeft") { event.preventDefault(); setPly((value) => Math.max(0, value - 1)); }
      if (event.key === "ArrowRight") { event.preventDefault(); setPly((value) => Math.min(totalPlies, value + 1)); }
      if (event.key === "Home") { event.preventDefault(); setPly(0); }
      if (event.key === "End") { event.preventDefault(); setPly(totalPlies); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [totalPlies]);

  if (!parsed || !parsed.moves.length) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-center">
        <div className="font-semibold text-slate-950">This game has no moves we can show.</div>
        <p className="mt-1 text-sm text-slate-500">The imported PGN is empty or could not be read.</p>
        <Link href={backHref} className="btn-outline mt-4 inline-flex items-center gap-2"><ArrowLeft size={14} /> Back to profile</Link>
      </div>
    );
  }

  const current: ReviewedMove | null = review && ply > 0 ? review.moves[ply - 1] : null;
  const currentRaw = parsed.moves[ply - 1];
  const fen = ply === 0 ? parsed.startFen : parsed.moves[ply - 1].fenAfter;
  const evalNow = review ? (ply === 0 ? review.startEval : review.moves[ply - 1].evalAfter) : null;
  const nextBadIndex = review ? review.moves.findIndex((move, index) => index + 1 > ply && move.color === studentSide && BAD.includes(move.classification)) : -1;

  const arrows: Array<[string, string, string]> = [];
  if (current && showBest && current.bestUci && current.bestUci !== current.uci && !["book", "forced", "best"].includes(current.classification)) {
    arrows.push([current.bestUci.slice(0, 2), current.bestUci.slice(2, 4), "rgba(253,231,90,0.95)"]);
  }
  if (current && showBest && (current.classification === "blunder" || current.classification === "mistake")) {
    const replyUci = evals?.[ply]?.pv?.[0] || evals?.[ply]?.best;
    if (replyUci) arrows.push([replyUci.slice(0, 2), replyUci.slice(2, 4), "rgba(250,65,45,0.75)"]);
  }

  const squareStyles: Record<string, React.CSSProperties> = {};
  if (currentRaw) {
    const tint = current ? `${MOVE_CLASS_META[current.classification].color}88` : "rgba(255,255,0,0.4)";
    squareStyles[currentRaw.uci.slice(0, 2)] = { backgroundColor: tint };
    squareStyles[currentRaw.uci.slice(2, 4)] = { backgroundColor: tint };
  }

  const topIsWhite = flipped;
  const whitePlayer = { name: game.whiteUsername, rating: game.whiteRating, accuracy: review?.white.accuracy };
  const blackPlayer = { name: game.blackUsername, rating: game.blackRating, accuracy: review?.black.accuracy };

  return (
    <div className="space-y-3 pb-24 lg:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={backHref} className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline"><ArrowLeft size={15} /> Back to chess profile</Link>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>{game.tournamentName ? `Envision Tournament · ${game.tournamentName}` : platformLabel(game.platform)} · {labelFor(game.timeControlCategory || "game")} · {formatDate(game.playedAt)}</span>
          {game.gameUrl && <a href={game.gameUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand">{game.tournamentName ? "Open in tournament" : "Open original"} <ExternalLink size={12} /></a>}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* Phones/tablets: the move's commentary sits above the board, so the
            board, the comment and the controls fit on one screen together. */}
        {review && (
          <div className="h-[140px] lg:hidden">
            {ply > 0 ? (
              <Coach current={current} ply={ply} studentSide={studentSide} review={review} onStart={() => goTo(1)} compact />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-brand/10 bg-white p-3 text-center text-sm text-slate-600 shadow-sm">
                <span>Your accuracy: <b className="text-brand">{(studentSide === "w" ? review.white : review.black).accuracy.toFixed(1)}%</b>. Step through every move to see what happened.</span>
                <button className="rounded-lg bg-accent px-5 py-2 font-bold text-brand shadow" onClick={() => goTo(1)}>Start Review</button>
              </div>
            )}
          </div>
        )}
        <BoardColumn
          fen={fen}
          flipped={flipped}
          arrows={arrows}
          squareStyles={squareStyles}
          badge={current && currentRaw ? { square: currentRaw.uci.slice(2, 4), cls: current.classification } : null}
          evalNow={evalNow}
          top={topIsWhite ? whitePlayer : blackPlayer}
          bottom={topIsWhite ? blackPlayer : whitePlayer}
          topColor={topIsWhite ? "w" : "b"}
        />

        <div className="flex flex-col overflow-hidden rounded-xl bg-brand-800 text-white shadow-lg lg:h-[calc(100dvh-110px)] lg:min-h-[560px]">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
            <Star size={18} className="text-accent" />
            <div className="font-bold">Game Review</div>
            <div className="ml-auto truncate text-xs text-brand-200">{game.opening || game.eco || game.tournamentName}</div>
            <button
              className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold lg:hidden ${showBest ? "bg-white/20 text-white" : "bg-white/5 text-brand-200"}`}
              onClick={() => setShowBest((value) => !value)}
              aria-pressed={showBest}
            >
              Arrows {showBest ? "on" : "off"}
            </button>
          </div>

          {/* Laptops: the panel has a set height and every block below has a set
              height too, so stepping through moves never shifts the list or
              the buttons. Only the move list (and the summary at the start)
              scroll inside themselves. */}
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
            {engine.status === "running" && <Progress engine={engine} />}
            {engine.status === "error" && (
              <div className="rounded-lg bg-rose-500/15 p-3 text-sm text-rose-200">
                {engine.message}
                <button className="ml-2 font-semibold underline" onClick={() => void runEngine()}>Retry</button>
              </div>
            )}
            {engine.status === "idle" && !review && (
              <button className="w-full rounded-lg bg-accent py-3 font-bold text-brand shadow hover:brightness-95" onClick={() => void runEngine()}>
                <Play size={16} className="mr-2 inline" /> Start Game Review
              </button>
            )}

            {review && ply === 0 && (
              <div className="space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                <div className="hidden lg:block">
                  <Coach current={current} ply={ply} studentSide={studentSide} review={review} onStart={() => goTo(1)} />
                </div>
                <Summary review={review} white={game.whiteUsername} black={game.blackUsername} />
              </div>
            )}
            {review && ply > 0 && (
              <div className="hidden h-[184px] shrink-0 lg:block">
                <Coach current={current} ply={ply} studentSide={studentSide} review={review} onStart={() => goTo(1)} />
              </div>
            )}
            {review && <div className="shrink-0"><EvalGraph review={review} ply={ply} onPick={goTo} /></div>}

            <div className={`${review && ply === 0 ? "lg:hidden" : ""} lg:flex lg:min-h-0 lg:flex-1 lg:flex-col`}>
              <MoveList moves={parsed.moves} review={review} ply={ply} onPick={goTo} startFen={parsed.startFen} />
            </div>
          </div>

          {/* Phones and tablets: pinned to the bottom of the screen, under the
              thumb, so stepping through moves never needs a scroll. */}
          <div className="fixed inset-x-0 bottom-0 z-30 space-y-2 border-t border-white/10 bg-brand-900/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-white shadow-[0_-8px_24px_rgba(26,6,34,0.35)] backdrop-blur md:inset-x-auto md:bottom-4 md:right-5 md:w-[440px] md:rounded-2xl md:border md:pb-2 lg:static lg:z-auto lg:mt-auto lg:w-auto lg:rounded-none lg:border-x-0 lg:border-b-0 lg:bg-brand-900 lg:p-3 lg:shadow-none">
            {review && (
              <button className="hidden w-full items-center justify-center gap-2 rounded-lg bg-white/10 py-2 text-sm font-semibold hover:bg-white/15 disabled:opacity-40 lg:flex" disabled={nextBadIndex < 0} onClick={() => goTo(nextBadIndex + 1)}>
                <SkipForward size={15} />
                {nextBadIndex >= 0
                  ? <>Next mistake ({review.moves[nextBadIndex].moveNumber}{review.moves[nextBadIndex].color === "w" ? "." : "..."} {review.moves[nextBadIndex].san})</>
                  : "No more mistakes after this move"}
              </button>
            )}
            <div className="grid grid-cols-6 gap-1">
              <NavButton label="First move" onClick={() => goTo(0)} disabled={ply === 0}><ChevronFirst size={18} /></NavButton>
              <NavButton label="Previous move" onClick={() => goTo(ply - 1)} disabled={ply === 0}><ChevronLeft size={20} /></NavButton>
              <NavButton label="Next move" onClick={() => goTo(ply + 1)} primary disabled={ply >= totalPlies}><ChevronRight size={20} /></NavButton>
              <NavButton label="Last move" onClick={() => goTo(totalPlies)} disabled={ply >= totalPlies}><ChevronLast size={18} /></NavButton>
              {/* Phones: "next mistake" takes the arrows slot; the toggle lives in the panel. */}
              <NavButton label="Next mistake" onClick={() => goTo(nextBadIndex + 1)} disabled={!review || nextBadIndex < 0} className="lg:hidden"><SkipForward size={18} className="text-[#f97316]" /></NavButton>
              <NavButton label="Flip board" onClick={() => setFlipped((value) => !value)}><FlipVertical2 size={16} /></NavButton>
              <NavButton label={showBest ? "Hide arrows" : "Show arrows"} onClick={() => setShowBest((value) => !value)} active={showBest} className="hidden lg:flex"><ArrowRight size={16} /></NavButton>
            </div>
            {review && engine.status === "done" && (
              <button className="hidden w-full items-center justify-center gap-1 py-0.5 text-[11px] text-brand-300 hover:text-brand-100 lg:flex" onClick={() => void runEngine()}>
                <RotateCcw size={11} /> Re-run analysis
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- engine ---------------- */

function engineHandshake(worker: Worker) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("engine timeout")), 20000);
    worker.onmessage = (event) => {
      if (event.data === "readyok") {
        clearTimeout(timer);
        resolve();
      }
    };
    worker.onerror = () => { clearTimeout(timer); reject(new Error("engine error")); };
    worker.postMessage("uci");
    worker.postMessage("setoption name MultiPV value 2");
    worker.postMessage("ucinewgame");
    worker.postMessage("isready");
  });
}

function analysePosition(worker: Worker, fen: string): Promise<RawEval> {
  const game = new Chess(fen);
  if (game.isCheckmate() || game.isStalemate()) return Promise.resolve({});
  const whiteToMove = game.turn() === "w";
  return new Promise((resolve, reject) => {
    const lines: Record<number, { cp?: number; mate?: number; pv: string[]; depth: number }> = {};
    const timer = setTimeout(() => reject(new Error("position timeout")), ENGINE_MOVETIME_MS + 15000);
    worker.onmessage = (event) => {
      const line = typeof event.data === "string" ? event.data : "";
      if (line.startsWith("bestmove")) {
        clearTimeout(timer);
        const best = line.split(/\s+/)[1];
        const first = lines[1];
        const second = lines[2];
        const sign = whiteToMove ? 1 : -1;
        const result: RawEval = { depth: first?.depth || 0 };
        if (first?.mate !== undefined) result.mate = first.mate * sign;
        else result.cp = (first?.cp || 0) * sign;
        if (second?.mate !== undefined) result.mate2 = second.mate * sign;
        else if (second?.cp !== undefined) result.cp2 = second.cp * sign;
        if (best && best !== "(none)") result.best = best;
        result.pv = (first?.pv || (best ? [best] : [])).slice(0, 10);
        resolve(result);
        return;
      }
      if (!line.startsWith("info") || /\b(lowerbound|upperbound)\b/.test(line)) return;
      const score = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
      if (!score) return;
      const multipv = Number(line.match(/\bmultipv\s+(\d+)/)?.[1] || 1);
      const depth = Number(line.match(/\bdepth\s+(\d+)/)?.[1] || 0);
      const pv = line.match(/\bpv\s+(.+)$/)?.[1].trim().split(/\s+/) || [];
      lines[multipv] = score[1] === "mate" ? { mate: Number(score[2]), pv, depth } : { cp: Number(score[2]), pv, depth };
    };
    worker.onerror = () => { clearTimeout(timer); reject(new Error("engine error")); };
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${ENGINE_DEPTH} movetime ${ENGINE_MOVETIME_MS}`);
  });
}

/* ---------------- board ---------------- */

function BoardColumn({
  fen,
  flipped,
  arrows,
  squareStyles,
  badge,
  evalNow,
  top,
  bottom,
  topColor,
}: {
  fen: string;
  flipped: boolean;
  arrows: Array<[string, string, string]>;
  squareStyles: Record<string, React.CSSProperties>;
  badge: { square: string; cls: MoveClass } | null;
  evalNow: { cp: number | null; mate: number | null } | null;
  top: { name: string; rating: number | null; accuracy?: number };
  bottom: { name: string; rating: number | null; accuracy?: number };
  topColor: "w" | "b";
}) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState(480);

  useEffect(() => {
    const node = holderRef.current;
    if (!node) return;
    const measure = () => {
      const style = getComputedStyle(node);
      const inner = node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const width = Math.floor(inner - 30); // eval bar + gap
      // Laptops: keep the whole board and both name strips on screen.
      // Phones/tablets: the width decides; the page scrolls under the board.
      const height = window.innerWidth >= 1024 ? window.innerHeight - 200 : Infinity;
      setSize(Math.max(240, Math.min(760, width, Math.max(360, height))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  const orientation = flipped ? "black" : "white";
  return (
    <div ref={holderRef} className="flex flex-col items-center rounded-xl bg-brand-900 p-2 shadow-lg sm:p-3">
      <div style={{ width: size + 30 }}>
        <PlayerStrip player={top} color={topColor} />
        <div className="my-2 flex gap-2">
          <EvalBar evalNow={evalNow} flipped={flipped} height={size} />
          <div className="relative" style={{ width: size, height: size }}>
            <Chessboard
              id="game-review-board"
              position={fen}
              boardWidth={size}
              boardOrientation={orientation}
              arePiecesDraggable={false}
              customArrows={arrows as any}
              customSquareStyles={squareStyles}
              customDarkSquareStyle={{ backgroundColor: DARK }}
              customLightSquareStyle={{ backgroundColor: LIGHT }}
              animationDuration={150}
            />
            {badge && <SquareBadge square={badge.square} cls={badge.cls} size={size} flipped={flipped} />}
          </div>
        </div>
        <PlayerStrip player={bottom} color={topColor === "w" ? "b" : "w"} />
      </div>
    </div>
  );
}

function SquareBadge({ square, cls, size, flipped }: { square: string; cls: MoveClass; size: number; flipped: boolean }) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const cell = size / 8;
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  const badge = Math.max(18, cell * 0.38);
  return (
    <div className="pointer-events-none absolute z-10" style={{ left: (col + 1) * cell - badge * 0.7, top: row * cell - badge * 0.3 }}>
      <ClassIcon cls={cls} size={badge} />
    </div>
  );
}

function PlayerStrip({ player, color }: { player: { name: string; rating: number | null; accuracy?: number }; color: "w" | "b" }) {
  return (
    <div className="flex items-center gap-2 text-sm text-white">
      <span className={`h-5 w-5 rounded-sm border border-black/30 ${color === "w" ? "bg-white" : "bg-brand-900"}`} />
      <span className="font-semibold">{player.name}</span>
      {player.rating ? <span className="text-brand-200">({player.rating})</span> : null}
      {player.accuracy !== undefined && <span className="ml-auto rounded bg-white/10 px-2 py-0.5 text-xs font-bold">{player.accuracy.toFixed(1)}%</span>}
    </div>
  );
}

function EvalBar({ evalNow, flipped, height }: { evalNow: { cp: number | null; mate: number | null } | null; flipped: boolean; height: number }) {
  let whiteShare = 50;
  let label = "0.0";
  if (evalNow) {
    if (evalNow.mate !== null && evalNow.mate !== undefined) {
      whiteShare = evalNow.mate > 0 ? 100 : evalNow.mate < 0 ? 0 : 50;
      label = `M${Math.abs(evalNow.mate)}`;
    } else if (evalNow.cp !== null && evalNow.cp !== undefined) {
      const cp = Math.max(-1000, Math.min(1000, evalNow.cp));
      whiteShare = 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
      label = `${evalNow.cp > 0 ? "+" : ""}${(evalNow.cp / 100).toFixed(1)}`;
    }
  }
  whiteShare = Math.max(3, Math.min(97, whiteShare));
  const whiteAhead = whiteShare >= 50;
  return (
    <div className="relative w-6 overflow-hidden rounded-sm bg-brand-700" style={{ height }} title={evalNow ? `Evaluation ${label}` : "Not analysed yet"}>
      <div className="absolute inset-x-0 bg-white transition-all duration-300" style={{ height: `${whiteShare}%`, [flipped ? "top" : "bottom"]: 0 } as React.CSSProperties} />
      {evalNow && (
        <div
          className={`absolute inset-x-0 text-center text-[10px] font-bold ${whiteAhead ? "text-brand-700" : "text-white"}`}
          style={whiteAhead === !flipped ? { bottom: 4 } : { top: 4 }}
        >
          {label.replace("+", "")}
        </div>
      )}
    </div>
  );
}

/* ---------------- panel ---------------- */

function Progress({ engine }: { engine: EngineState }) {
  const pct = engine.total ? Math.round((engine.done / engine.total) * 100) : 0;
  return (
    <div className="rounded-lg bg-white/5 p-3">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Loader2 size={15} className="animate-spin text-accent" /> Analysing the game… {pct}%
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 text-xs text-brand-200">
        Position {engine.done} of {engine.total}. This takes a minute or two - keep this tab open. You can step through the moves while it works.
      </div>
    </div>
  );
}

function Coach({ current, ply, studentSide, review, onStart, compact }: { current: ReviewedMove | null; ply: number; studentSide: "w" | "b"; review: GameReview; onStart: () => void; compact?: boolean }) {
  if (!current || ply === 0) {
    const mine = studentSide === "w" ? review.white : review.black;
    const bad = mine.counts.blunder + mine.counts.mistake + mine.counts.miss;
    return (
      <div className="rounded-lg bg-white/5 p-3">
        <div className="text-sm leading-relaxed text-brand-50">
          {mine.accuracy >= 85
            ? "A well-played game! Step through it to see what you did right and where you could be even sharper."
            : bad === 0
              ? "No big mistakes - a few moves could still be sharper. Step through to see them."
              : `There ${bad === 1 ? "is 1 key moment" : `are ${bad} key moments`} where the game turned. Step through each move to see what happened and what was better.`}
        </div>
        <button className="mt-3 w-full rounded-lg bg-accent py-2.5 font-bold text-brand shadow hover:brightness-95" onClick={onStart}>Start Review</button>
      </div>
    );
  }
  const meta = MOVE_CLASS_META[current.classification];
  const isMine = current.color === studentSide;
  return (
    <div className={`h-full overflow-y-auto rounded-lg bg-white text-slate-900 ${compact ? "border border-brand/10 p-2.5 shadow-sm" : "p-3"}`}>
      <div className="flex items-center gap-2">
        <ClassIcon cls={current.classification} size={24} />
        <div className="font-bold" style={{ color: meta.color }}>
          {current.moveNumber}{current.color === "w" ? "." : "..."} {current.san} {HEADLINE[current.classification]}
        </div>
        <span className="ml-auto text-xs font-semibold text-brand-400">{isMine ? "Your move" : "Opponent"}</span>
      </div>
      <p className={`text-sm leading-relaxed text-slate-700 ${compact ? "mt-1" : "mt-2"}`}>{current.comment}</p>
      {current.bestLine.length > 0 && current.bestUci !== current.uci && !["book", "forced"].includes(current.classification) && (
        <div className="mt-2 rounded-md bg-brand-50 px-2 py-1.5 text-xs text-brand-700">
          <span className="font-bold">Best line: </span>{formatLine(current.bestLine, current.moveNumber, current.color)}
        </div>
      )}
      {!compact && BAD.includes(current.classification) && current.replyLine.length > 0 && (
        <div className="mt-1.5 rounded-md bg-rose-50 px-2 py-1.5 text-xs text-rose-900">
          <span className="font-bold">Threat after your move: </span>{formatLine(current.replyLine, current.color === "w" ? current.moveNumber : current.moveNumber + 1, current.color === "w" ? "b" : "w")}
        </div>
      )}
    </div>
  );
}

function Summary({ review, white, black }: { review: GameReview; white: string; black: string }) {
  return (
    <div className="rounded-lg bg-white/5 p-3">
      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1 text-sm">
        <span />
        <span className="max-w-[90px] truncate text-center text-xs font-semibold text-brand-100">{white}</span>
        <span className="max-w-[90px] truncate text-center text-xs font-semibold text-brand-100">{black}</span>
        <span className="text-brand-100">Accuracy</span>
        <span className="rounded bg-white px-2 py-1 text-center font-black text-slate-900">{review.white.accuracy.toFixed(1)}</span>
        <span className="rounded bg-brand-900 px-2 py-1 text-center font-black text-white ring-1 ring-white/20">{review.black.accuracy.toFixed(1)}</span>
      </div>
      <div className="mt-3 space-y-1">
        {MOVE_CLASS_ORDER.map((cls) => (
          <div key={cls} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 text-sm">
            <span className="flex items-center gap-2 text-brand-100"><ClassIcon cls={cls} size={18} /> {MOVE_CLASS_META[cls].label}</span>
            <span className="w-[56px] text-center font-bold" style={{ color: review.white.counts[cls] ? MOVE_CLASS_META[cls].color : "#6b4a7a" }}>{review.white.counts[cls]}</span>
            <span className="w-[56px] text-center font-bold" style={{ color: review.black.counts[cls] ? MOVE_CLASS_META[cls].color : "#6b4a7a" }}>{review.black.counts[cls]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function EvalGraph({ review, ply, onPick }: { review: GameReview; ply: number; onPick: (ply: number) => void }) {
  const width = 360;
  const height = 80;
  const points = [50, ...review.moves.map((move) => (move.color === "w" ? move.winAfter : 100 - move.winAfter))];
  const x = (index: number) => (points.length <= 1 ? 0 : (index / (points.length - 1)) * width);
  const y = (win: number) => height - (win / 100) * height;
  const area = `0,${height} ${points.map((win, index) => `${x(index)},${y(win)}`).join(" ")} ${width},${height}`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-20 w-full cursor-pointer rounded-md bg-brand-700"
      onClick={(event) => {
        const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
        onPick(Math.round(((event.clientX - rect.left) / rect.width) * (points.length - 1)));
      }}
      role="img"
      aria-label="Evaluation graph - click to jump to a move"
      preserveAspectRatio="none"
    >
      <polygon points={area} fill="#ffffff" />
      <line x1="0" x2={width} y1={height / 2} y2={height / 2} stroke="#b27cd2" strokeDasharray="3 3" strokeWidth="0.6" />
      {review.moves.map((move, index) =>
        ["blunder", "mistake", "miss", "brilliant", "great"].includes(move.classification) ? (
          <circle key={move.ply} cx={x(index + 1)} cy={y(points[index + 1])} r="3" fill={MOVE_CLASS_META[move.classification].color} stroke="#2a0936" strokeWidth="1" />
        ) : null
      )}
      <line x1={x(ply)} x2={x(ply)} y1="0" y2={height} stroke="#fde75a" strokeWidth="1.5" />
    </svg>
  );
}

function MoveList({ moves, review, ply, onPick, startFen }: { moves: Array<{ san: string }>; review: GameReview | null; ply: number; onPick: (ply: number) => void; startFen: string }) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  // Keep the current move visible by scrolling the list itself only.
  // scrollIntoView would also scroll the page, dragging the board off a phone screen.
  useEffect(() => {
    const list = listRef.current;
    const active = activeRef.current;
    if (!list || !active) return;
    const top = active.offsetTop; // the list is position:relative, so this is list-relative
    if (top < list.scrollTop) list.scrollTop = top - 4;
    else if (top + active.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + active.offsetHeight - list.clientHeight + 4;
  }, [ply]);
  const blackFirst = startFen.split(" ")[1] === "b";
  const startNumber = Number(startFen.split(" ")[5] || 1);
  const rows: Array<{ number: number; white?: number; black?: number }> = [];
  moves.forEach((_, index) => {
    const offset = index + (blackFirst ? 1 : 0);
    const number = startNumber + Math.floor(offset / 2);
    const isWhite = offset % 2 === 0;
    let row = rows[rows.length - 1];
    if (!row || row.number !== number) { row = { number }; rows.push(row); }
    if (isWhite) row.white = index + 1; else row.black = index + 1;
  });
  const cell = (moveIndex?: number) => {
    if (!moveIndex) return <span />;
    const reviewed = review?.moves[moveIndex - 1];
    const meta = reviewed ? MOVE_CLASS_META[reviewed.classification] : null;
    const active = moveIndex === ply;
    return (
      <button
        ref={active ? activeRef : undefined}
        onClick={() => onPick(moveIndex)}
        className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-sm font-semibold ${active ? "bg-white/20" : "hover:bg-white/10"}`}
      >
        {reviewed && reviewed.classification !== "book" && reviewed.classification !== "best" && reviewed.classification !== "excellent" && reviewed.classification !== "good" && reviewed.classification !== "forced" ? <ClassIcon cls={reviewed.classification} size={15} /> : null}
        <span style={meta && BAD.includes(reviewed!.classification) ? { color: meta.color } : undefined}>{moves[moveIndex - 1].san}</span>
      </button>
    );
  };
  return (
    <div ref={listRef} className="relative max-h-[260px] overflow-y-auto rounded-lg bg-black/20 p-1 lg:max-h-none lg:min-h-0 lg:flex-1">
      {rows.map((row) => (
        <div key={row.number} className="grid grid-cols-[34px_1fr_1fr] items-center odd:bg-white/[0.03]">
          <span className="pl-2 text-xs text-brand-300">{row.number}.</span>
          {cell(row.white)}
          {cell(row.black)}
        </div>
      ))}
    </div>
  );
}

function NavButton({ children, label, onClick, primary, active, disabled, className = "" }: { children: ReactNode; label: string; onClick: () => void; primary?: boolean; active?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-12 items-center justify-center rounded-lg transition active:scale-95 disabled:opacity-35 lg:h-10 ${className} ${primary ? "bg-accent text-brand hover:brightness-95" : active ? "bg-white/20 text-white" : "bg-white/10 text-brand-50 hover:bg-white/15"}`}
    >
      {children}
    </button>
  );
}

export function ClassIcon({ cls, size = 18 }: { cls: MoveClass; size?: number }) {
  const meta = MOVE_CLASS_META[cls];
  const icon = size * 0.62;
  const inner =
    cls === "best" ? <Star size={icon} fill="currentColor" strokeWidth={0} />
      : cls === "excellent" ? <ThumbsUp size={icon} fill="currentColor" strokeWidth={0} />
        : cls === "good" ? <Check size={icon} strokeWidth={3.5} />
          : cls === "book" ? <BookOpen size={icon} strokeWidth={2.6} />
            : cls === "forced" ? <ArrowRight size={icon} strokeWidth={3.5} />
              : cls === "miss" ? <X size={icon} strokeWidth={3.5} />
                : <span style={{ fontSize: size * 0.5, lineHeight: 1 }} className="font-black tracking-tighter">{meta.symbol}</span>;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full shadow ring-1 ring-black/10"
      style={{ width: size, height: size, backgroundColor: meta.color, color: meta.text || "#ffffff" }}
      title={meta.label}
    >
      {inner}
    </span>
  );
}

/* ---------------- helpers ---------------- */

function formatLine(line: string[], moveNumber: number, color: "w" | "b") {
  const parts: string[] = [];
  let number = moveNumber;
  let side = color;
  line.forEach((san, index) => {
    if (side === "w") parts.push(`${number}. ${san}`);
    else parts.push(index === 0 ? `${number}... ${san}` : san);
    if (side === "b") number += 1;
    side = side === "w" ? "b" : "w";
  });
  return parts.join(" ");
}

/** Chess.com-style headline after the move: "Rxa7 is best", "c4 is a book move". */
const HEADLINE: Record<MoveClass, string> = {
  brilliant: "is brilliant",
  great: "is a great move",
  best: "is best",
  excellent: "is excellent",
  good: "is good",
  book: "is a book move",
  forced: "is forced",
  inaccuracy: "is an inaccuracy",
  mistake: "is a mistake",
  miss: "is a miss",
  blunder: "is a blunder",
};

function platformLabel(platform: string) {
  return platform === "CHESS_COM" ? "Chess.com" : platform === "LICHESS" ? "Lichess" : platform;
}

function labelFor(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}
