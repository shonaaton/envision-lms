"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { ArrowLeft, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Copy, Download, Eye, History, ListOrdered, RefreshCcw, Repeat } from "lucide-react";
import { useTournamentSocket } from "@/lib/useTournamentSocket";
import { clockBaselineFromGame, deriveClocks, useNow, type ClockBaseline } from "@/lib/useLiveClock";
import { CLOCK_START_PLY } from "@/lib/tournament/timeControl";
import { BOARD_DARK_SQUARE, BOARD_LIGHT_SQUARE, buildBoardSquareStyles, findKingSquare } from "@/lib/tournament/boardTheme";
import { MoveList } from "./game/MoveList";
import { PlayerBar } from "./game/PlayerBar";
import { useBoardSizing } from "./game/useBoardSizing";
import { useOnlinePlayers } from "@/lib/tournament/useOnlinePlayers";

const Chessboard = dynamic(() => import("react-chessboard").then((m) => m.Chessboard), { ssr: false });

function resultLabel(game: any) {
  if (!game) return "-";
  if (game.status === "active") return "In progress";
  if (game.status === "aborted") return "Aborted";
  if (game.result === "1/2-1/2") return "Draw";
  if (game.result === "1-0") return `${game.whiteName || "White"} won`;
  if (game.result === "0-1") return `${game.blackName || "Black"} won`;
  return game.result || "-";
}

const TERMINATION_LABELS: Record<string, string> = {
  checkmate: "by checkmate",
  stalemate: "by stalemate",
  repetition: "by threefold repetition",
  fifty_moves: "by the fifty-move rule",
  insufficient_material: "by insufficient material",
  timeout: "on time",
  resign: "by resignation",
  draw_agreement: "by agreement",
  bye: "(bye)",
  manual: "(set by the arbiter)",
  abandoned: "(nobody moved)",
  forfeit: "by forfeit",
};

/**
 * Every position of the game, rebuilt from the recorded moves: index 0 is the
 * start, index n the position after the n-th ply. Null when the history will
 * not replay, in which case the board just shows the stored position.
 */
function replayPositions(game: any): { fens: string[]; uci: string[] } | null {
  try {
    const start = game?.startFen && game.startFen !== "start" ? String(game.startFen) : undefined;
    const chess = new Chess(start);
    const fens = [chess.fen()];
    const uci: string[] = [];
    for (const san of game?.moveHistorySAN || []) {
      const move = chess.move(san);
      if (!move) return null;
      fens.push(chess.fen());
      uci.push(`${move.from}${move.to}`);
    }
    return { fens, uci };
  } catch {
    return null;
  }
}

/**
 * Watching someone else's board.
 *
 * Read-only by construction: there is no move path in this component at all,
 * so spectating cannot become playing however the state is manipulated. It
 * shares the board, clock and move list with the playing screen so a game
 * looks the same whoever is looking at it.
 */
export function TournamentSpectatorBoard({
  tournamentId,
  gameId,
  initialGame,
  initialTournament,
}: {
  tournamentId: string;
  gameId: string;
  initialGame: any;
  initialTournament: any;
}) {
  const [game, setGame] = useState(initialGame);
  const [tournament, setTournament] = useState(initialTournament);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [clockBaseline, setClockBaseline] = useState<ClockBaseline | null>(() => clockBaselineFromGame(initialGame));
  const [error, setError] = useState("");
  const [serverOnline, setServerOnline] = useState<string[] | null>(null);
  const { online, onPresence } = useOnlinePlayers(serverOnline);

  const { columnRef, areaRef, size: boardWidth, boardColumnStyle } = useBoardSizing();
  const gameIsActive = game?.status === "active";
  const now = useNow(250, gameIsActive);
  const clocks = useMemo(() => deriveClocks(clockBaseline, now), [clockBaseline, now]);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/tournaments/games/${gameId}`, { cache: "no-store" });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      setError(payload?.error || "Could not refresh this board.");
      return;
    }
    const payload = await response.json();
    setGame(payload.game);
    setTournament(payload.tournament);
    if (Array.isArray(payload.onlinePlayerKeys)) setServerOnline(payload.onlinePlayerKeys);
    setClockBaseline(clockBaselineFromGame({ ...payload.game, serverNow: payload.serverNow }));
    setError("");
  }, [gameId]);

  const handlers = useMemo(
    () => ({
      onGameMove: (payload: any) => {
        if (String(payload.gameId) !== String(gameId)) return;
        setGame((current: any) => {
          if (current && Number(payload.ply) <= Number(current.ply || 0)) return current;
          return {
            ...current,
            ply: payload.ply,
            fen: payload.fen,
            turn: payload.turn,
            status: payload.status,
            result: payload.result,
            whiteClockMs: payload.whiteClockMs,
            blackClockMs: payload.blackClockMs,
            lastMoveAt: payload.lastMoveAt,
            moveHistorySAN: [...(current?.moveHistorySAN || []), payload.san],
            moveHistoryUCI: [...(current?.moveHistoryUCI || []), payload.uci],
          };
        });
        setClockBaseline({
          whiteClockMs: Number(payload.whiteClockMs || 0),
          blackClockMs: Number(payload.blackClockMs || 0),
          turn: payload.turn === "b" ? "b" : "w",
          since: Date.now(),
          running: payload.status === "active" && Number(payload.ply || 0) >= CLOCK_START_PLY,
        });
      },
      onGameEnded: () => void refresh(),
      onPresence,
      onResync: () => void refresh(),
    }),
    [gameId, refresh, onPresence]
  );

  const { connected } = useTournamentSocket({ tournamentId, gameId, handlers });

  /* Replay. `viewPly` is the ply on the board (-1 = the starting position);
     null follows the game, so a live board keeps moving until someone steps
     back, and a finished one opens on its final position. */
  const moves: string[] = useMemo(() => game?.moveHistorySAN || [], [game?.moveHistorySAN]);
  const positions = useMemo(() => replayPositions(game), [game]);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const lastPly = moves.length - 1;
  const shownPly = viewPly === null ? lastPly : Math.min(viewPly, lastPly);
  const following = viewPly === null || shownPly === lastPly;
  const canStep = Boolean(positions) && moves.length > 0;

  const goTo = useCallback(
    (ply: number) => {
      const next = Math.max(-1, Math.min(lastPly, ply));
      setViewPly(next === lastPly && gameIsActive ? null : next);
    },
    [lastPly, gameIsActive]
  );

  useEffect(() => {
    if (!canStep) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.key === "ArrowLeft") goTo(shownPly - 1);
      else if (event.key === "ArrowRight") goTo(shownPly + 1);
      else if (event.key === "Home" || event.key === "ArrowUp") goTo(-1);
      else if (event.key === "End" || event.key === "ArrowDown") goTo(lastPly);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canStep, goTo, shownPly, lastPly]);

  const shownFen = positions && !following ? positions.fens[shownPly + 1] : positions ? positions.fens[positions.fens.length - 1] : game?.fen;

  const chess = useMemo(() => {
    try {
      return new Chess(shownFen && shownFen !== "start" ? shownFen : undefined);
    } catch {
      return new Chess();
    }
  }, [shownFen]);

  const squareStyles = useMemo(() => {
    const history: string[] = positions?.uci || game?.moveHistoryUCI || [];
    const lastMove = shownPly >= 0 ? history[shownPly] : null;
    return buildBoardSquareStyles({
      lastMoveUci: lastMove ? String(lastMove) : null,
      checkSquare: chess.isCheck() ? findKingSquare(chess.board() as any, chess.turn()) : null,
    });
  }, [positions, game?.moveHistoryUCI, shownPly, chess]);

  const pgnUrl = `/api/tournaments/${tournamentId}/games/pgn?game=${gameId}`;
  const [copied, setCopied] = useState(false);
  async function copyPgn() {
    const response = await fetch(pgnUrl, { cache: "no-store" });
    if (!response.ok) {
      setError("Could not load this game's PGN.");
      return;
    }
    await navigator.clipboard?.writeText(await response.text()).catch(() => null);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const topIsWhite = orientation === "black";
  const finished = !gameIsActive;
  const hasMoves = moves.length > 0;

  return (
    <div className="min-h-screen pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-[1400px] px-3 py-3 sm:px-5 sm:py-4 lg:px-6">
        <header className="relative mb-4 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-800 via-brand-600 to-brand-400 px-4 py-4 text-white shadow-lg shadow-brand-900/20 sm:px-6">
          <div aria-hidden className="tournament-checker pointer-events-none absolute inset-0 opacity-[0.07]" />
          <div className="relative flex flex-wrap items-center gap-x-3 gap-y-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold text-brand-900">
                  {finished ? <History size={12} aria-hidden /> : <Eye size={12} aria-hidden />} {finished ? "Replay" : "Watching live"}
                </span>
                {gameIsActive ? (
                  <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${connected ? "text-emerald-200" : "text-amber-200"}`}>
                    <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-300" : "bg-amber-300"}`} />
                    {connected ? "Live" : "Reconnecting"}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-1.5 truncate text-lg font-semibold sm:text-xl">
                {game?.whiteName || "White"} <span className="font-normal text-white/60">vs</span> {game?.blackName || "Black"}
              </h1>
              <p className="mt-0.5 truncate text-xs text-white/70">
                {tournament?.name || "Tournament"}
                {game?.roundNumber ? ` · Round ${game.roundNumber}` : ""}
                {game?.tableNumber ? ` · Board ${game.tableNumber}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOrientation((value) => (value === "white" ? "black" : "white"))}
                className="btn min-h-11 border border-white/20 bg-white/10 text-white hover:bg-white/20"
                aria-label="Flip the board"
              >
                <Repeat size={15} aria-hidden /> Flip
              </button>
              <Link href={`/tournaments/${tournamentId}/games`} className="btn min-h-11 border border-white/20 bg-white/10 text-white hover:bg-white/20">
                <ListOrdered size={15} aria-hidden /> All games
              </Link>
              <Link href={`/tournaments/${tournamentId}`} className="btn min-h-11 bg-white text-brand hover:bg-brand-50">
                <ArrowLeft size={15} aria-hidden /> Tournament
              </Link>
            </div>
          </div>
        </header>

        {error ? (
          <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section ref={columnRef} className="flex min-w-0 flex-col gap-2 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-[var(--board-size)]" style={boardColumnStyle}>
            <PlayerBar
              name={topIsWhite ? game?.whiteName : game?.blackName || "Black"}
              rating={topIsWhite ? game?.whiteRating : game?.blackRating}
              clockMs={topIsWhite ? clocks.whiteClockMs : clocks.blackClockMs}
              active={gameIsActive && game?.turn === (topIsWhite ? "w" : "b")}
              running={gameIsActive}
              berserk={topIsWhite ? game?.berserkWhite : game?.berserkBlack}
              online={gameIsActive ? online.has(String(topIsWhite ? game?.whiteKey : game?.blackKey)) : undefined}
            />

            <div ref={areaRef} className="relative aspect-square">
              <div className="absolute inset-0 flex items-center justify-center">
                <Chessboard
                  id={`spectator-${gameId}`}
                  position={!shownFen || shownFen === "start" ? new Chess().fen() : shownFen}
                  boardWidth={boardWidth}
                  arePiecesDraggable={false}
                  boardOrientation={orientation}
                  animationDuration={150}
                  customSquareStyles={squareStyles as any}
                  customDarkSquareStyle={{ backgroundColor: BOARD_DARK_SQUARE }}
                  customLightSquareStyle={{ backgroundColor: BOARD_LIGHT_SQUARE }}
                  customBoardStyle={{ borderRadius: "0.5rem", boxShadow: "0 10px 34px rgba(42, 9, 54, 0.16)" }}
                />
              </div>
            </div>

            <PlayerBar
              name={topIsWhite ? game?.blackName : game?.whiteName || "White"}
              rating={topIsWhite ? game?.blackRating : game?.whiteRating}
              clockMs={topIsWhite ? clocks.blackClockMs : clocks.whiteClockMs}
              active={gameIsActive && game?.turn === (topIsWhite ? "b" : "w")}
              running={gameIsActive}
              berserk={topIsWhite ? game?.berserkBlack : game?.berserkWhite}
              online={gameIsActive ? online.has(String(topIsWhite ? game?.blackKey : game?.whiteKey)) : undefined}
            />

            {canStep ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-brand/10 bg-white p-1.5 shadow-sm shadow-brand-900/5">
                <StepButton label="First position" disabled={shownPly < 0} onClick={() => goTo(-1)}>
                  <ChevronFirst size={18} aria-hidden />
                </StepButton>
                <StepButton label="Previous move" disabled={shownPly < 0} onClick={() => goTo(shownPly - 1)}>
                  <ChevronLeft size={18} aria-hidden />
                </StepButton>
                <span className="min-w-0 flex-1 text-center text-xs font-semibold tabular-nums text-slate-500">
                  {shownPly < 0 ? "Start" : `Move ${Math.floor(shownPly / 2) + 1}${shownPly % 2 ? "..." : "."} ${moves[shownPly]}`}
                  <span className="text-slate-300"> / {moves.length} plies</span>
                </span>
                <StepButton label="Next move" disabled={shownPly >= lastPly} onClick={() => goTo(shownPly + 1)}>
                  <ChevronRight size={18} aria-hidden />
                </StepButton>
                <StepButton label="Last position" disabled={shownPly >= lastPly} onClick={() => goTo(lastPly)}>
                  <ChevronLast size={18} aria-hidden />
                </StepButton>
              </div>
            ) : null}

            {finished ? (
              <div className="rounded-xl border border-accent-500/40 bg-accent-50 px-4 py-3 text-sm text-brand-900">
                <span className="font-semibold">{resultLabel(game)}</span>{" "}
                <span className="text-brand-900/70">{TERMINATION_LABELS[String(game?.termination || "")] || ""}</span>
                {game?.result && game.result !== "*" ? <span className="float-right font-bold tabular-nums">{game.result}</span> : null}
              </div>
            ) : null}
          </section>

          <aside className="space-y-4">
            <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm shadow-brand-900/5">
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-brand">Moves</h2>
                {canStep ? <span className="hidden text-[11px] text-slate-400 sm:inline">Use ← → to step</span> : null}
              </div>
              <div className="max-h-[28rem] overflow-y-auto overscroll-contain">
                <MoveList moves={moves} selectedPly={canStep ? shownPly : undefined} onSelect={canStep ? goTo : undefined} />
              </div>
            </section>

            {hasMoves ? (
              <section className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm shadow-brand-900/5">
                <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-brand">Game file</h2>
                <div className="grid grid-cols-2 gap-2">
                  <a href={pgnUrl} className="btn-primary min-h-11">
                    <Download size={15} aria-hidden /> PGN
                  </a>
                  <button type="button" onClick={() => void copyPgn()} className="btn-outline min-h-11">
                    <Copy size={15} aria-hidden /> {copied ? "Copied" : "Copy PGN"}
                  </button>
                </div>
              </section>
            ) : null}

            {gameIsActive ? (
              <button type="button" onClick={refresh} className="btn-outline min-h-11 w-full">
                <RefreshCcw size={15} aria-hidden /> Refresh
              </button>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-brand transition hover:bg-brand-50 disabled:text-slate-300 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}
