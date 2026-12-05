"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { isPromotionMove, promotionFromBoardPiece, type PendingPromotion, type PromotionPiece } from "@/lib/chessPromotion";
import { ArrowLeft, Flag, Handshake, Pause, Play, RefreshCcw, Trophy, X, Zap } from "lucide-react";
import { SWISS_NO_DRAW_BEFORE_PLIES, firstMoveMsForClock } from "@/lib/tournament/lichessRules";
import { serverNow, syncServerClock } from "@/lib/serverClock";
import { FirstMoveAlert, OpponentOfflineNotice } from "./game/FirstMoveAlert";
import { useTournamentSocket } from "@/lib/useTournamentSocket";
import { clockBaselineFromGame, deriveClocks, useNow, type ClockBaseline } from "@/lib/useLiveClock";
import { sideOwingFirstMove } from "@/lib/tournament/firstMove";
import { CLOCK_START_PLY } from "@/lib/tournament/timeControl";
import { applyLeaderboardRows, findMyPairing, mergeLiveGames, rankOf } from "@/lib/tournament/leaderboard";
import { BOARD_DARK_SQUARE, BOARD_LIGHT_SQUARE, buildBoardSquareStyles, findKingSquare } from "@/lib/tournament/boardTheme";
import { legalTargetsFromGame } from "@/lib/chessboardUi";
import { GameDialog } from "./game/GameDialog";
import { GameStatus, type GameStatusKind } from "./game/GameStatus";
import { PlayerBar, PlayerIdentity, type PlayerInfo } from "./game/PlayerBar";
import { GameClock } from "./game/GameClock";
import { MoveList } from "./game/MoveList";
import { isRoomOpenStatus, useOnlinePlayers } from "@/lib/tournament/useOnlinePlayers";
import { SidePanel } from "./game/SidePanel";
import { useBoardSizing } from "./game/useBoardSizing";

const Chessboard = dynamic(() => import("react-chessboard").then((m) => m.Chessboard), { ssr: false });

type PlayState = {
  tournament: any;
  activeGame: any;
  games: any[];
  myGames: any[];
  liveGames?: any[];
  joined: boolean;
  currentSeat: any;
  participantState?: any;
  roundProgress?: any;
  nextRoundAt?: number | null;
  arenaEndsAt?: string | null;
  /** Arena: other players in the room and not paused, who could be paired now. */
  otherPlayersInRoom?: number | null;
  onlinePlayerKeys?: string[];
  berserkAvailable?: boolean;
  tieBreak?: { key: string; label: string } | null;
  maxRounds?: number | null;
  serverNow?: number;
  myPlayerKey?: string;
  canManage: boolean;
  canPlay: boolean;
  guestUsername?: string;
};

type Premove = { from: string; to: string; promotion?: PromotionPiece };

/** Allow time for an HTTP refresh after live updates are interrupted. */
const RECONNECT_NOTICE_MS = 18_000;

function terminationLabel(game: any) {
  if (!game) return "";
  if (game.status === "aborted") return "Nobody moved in time, so the board was abandoned and no result was recorded";
  if (game.termination === "forfeit") return "Won by forfeit: the opponent did not start the game";
  const reasons: Record<string, string> = {
    checkmate: "Checkmate",
    resign: "Resignation",
    timeout: "Time out",
    draw_agreement: "Draw by agreement",
    stalemate: "Stalemate",
    repetition: "Draw by repetition",
    fifty_moves: "Draw by the fifty-move rule",
    insufficient_material: "Draw by insufficient material",
    bye: "Bye",
    manual: "Result set by an arbiter",
  };
  return reasons[String(game.termination)] || "Game finished";
}

/** "Won 0-1", not a bare "0-1" a student has to decode from their colour. */
function seatOutcome(seat: any) {
  if (!seat || seat.result === "*") return "No result";
  if (seat.termination === "bye" || seat.opponentName === "Bye") return "Bye (1 point)";
  const won = (seat.result === "1-0" && seat.color === "white") || (seat.result === "0-1" && seat.color === "black");
  const word = seat.result === "1/2-1/2" ? "Draw" : won ? "Won" : "Lost";
  return `${word} ${seat.result === "1/2-1/2" ? "½-½" : seat.result}${seat.termination === "forfeit" ? " by forfeit" : ""}`;
}

function resultHeadline(game: any, myColour: "white" | "black") {
  if (!game) return "Game over";
  if (game.status === "aborted") return "Game aborted";
  if (game.result === "1/2-1/2") return "Draw";
  const won = (game.result === "1-0" && myColour === "white") || (game.result === "0-1" && myColour === "black");
  return won ? "You won" : "You lost";
}

function countdown(ms: number) {
  const safe = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function TournamentPlayClient({
  tournamentId,
  backHref,
  backLabel,
  guestLabel,
  publicRoom = false,
  initialNotice = "",
}: {
  tournamentId: string;
  backHref?: string;
  backLabel?: string;
  guestLabel?: string;
  publicRoom?: boolean;
  /** Shown once on arrival, e.g. "You're registered" straight after the invite form. */
  initialNotice?: string;
}) {
  const tabIdRef = useRef("");
  const myPlayerKeyRef = useRef("");
  const [state, setState] = useState<PlayState | null>(null);
  const [game, setGame] = useState<any>(null);
  const [clockBaseline, setClockBaseline] = useState<ClockBaseline | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(initialNotice);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [premoveForPromotion, setPremoveForPromotion] = useState<PendingPromotion | null>(null);
  const [confirmAction, setConfirmAction] = useState<"resign" | "draw" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hasBoardControl, setHasBoardControl] = useState(true);
  const [dismissedResultFor, setDismissedResultFor] = useState("");
  const [offlineSince, setOfflineSince] = useState<number | null>(null);
  const { online, onPresence } = useOnlinePlayers(state?.onlinePlayerKeys);
  /* Only claim "offline" once the server has told us who is in the room. */
  const presenceKnown = Array.isArray(state?.onlinePlayerKeys);
  const [opponentOfflineSince, setOpponentOfflineSince] = useState<number | null>(null);

  const { columnRef, areaRef, footerRef, size: boardWidth, boardColumnStyle } = useBoardSizing();

  if (!tabIdRef.current && typeof window !== "undefined") {
    tabIdRef.current = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  const gameId = game?._id ? String(game._id) : "";
  const gameIdRef = useRef("");
  gameIdRef.current = gameId;
  const gameIsActive = game?.status === "active";
  /* Derived from a value that changes every tick, so the clock actually counts
     down instead of freezing until the next server response. */
  const now = useNow(200, gameIsActive);
  const clocks = useMemo(() => deriveClocks(clockBaseline, now), [clockBaseline, now]);

  const guestQuery = publicRoom ? "?guest=1" : "";
  const latestRefresh = useRef(0);
  const lastHttpContact = useRef(0);
  const lastStateSnapshot = useRef<{
    status: string;
    round: number;
    gameId: string;
    gamePly: number;
  } | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const refresh = useCallback(async (): Promise<void> => {
    const requestNumber = ++latestRefresh.current;
    const response = await fetch(`/api/tournaments/${tournamentId}/state${guestQuery}`, { cache: "no-store" }).catch(() => null);
    if (!response || requestNumber !== latestRefresh.current) return;
    if (response.ok || response.status === 429) lastHttpContact.current = Date.now();
    if (response.status === 429) {
      /* Throttled: this fetch may be the one carrying a new pairing, so try
         again shortly rather than leave the player without their board. */
      if (retryTimerRef.current === null) {
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          void refresh();
        }, 2_000);
      }
      return;
    }
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      setError(payload?.error || "Could not load the tournament room.");
      return;
    }
    const payload: PlayState = await response.json();
    if (requestNumber !== latestRefresh.current) return;
    const last = lastStateSnapshot.current;
    if (payload.activeGame && last?.gameId === String(payload.activeGame._id) &&
        last.gamePly > Number(payload.activeGame.ply || 0)) return;
    lastStateSnapshot.current = {
      status: String(payload.tournament?.status || ""),
      round: Number(payload.tournament?.currentRound || 0),
      gameId: String(payload.activeGame?._id || ""),
      gamePly: Number(payload.activeGame?.ply || 0),
    };
    setError("");
    setState(payload);
    setGame(payload.activeGame || null);
    setClockBaseline(clockBaselineFromGame(payload.activeGame));
  }, [tournamentId, guestQuery]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /* Event-driven reloads, merged. A new round sends "pairing created" and
     "round started" back to back, to every player at once: two full reloads
     each, all in the same second, was the worst burst a live event put on the
     database. Events now ask for one reload, a moment later and spread a
     little per player; anything else asking meanwhile rides along. */
  const scheduledRefreshRef = useRef<number | null>(null);
  const scheduleRefresh = useCallback(
    (spreadMs = 0) => {
      if (scheduledRefreshRef.current !== null) return;
      scheduledRefreshRef.current = window.setTimeout(() => {
        scheduledRefreshRef.current = null;
        void refresh();
      }, 120 + Math.round(Math.random() * spreadMs));
    },
    [refresh]
  );

  useEffect(
    () => () => {
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
      if (scheduledRefreshRef.current !== null) window.clearTimeout(scheduledRefreshRef.current);
    },
    []
  );

  /* A premove belongs to one position on one board, so anything that changes
     which board we are looking at discards it. */
  useEffect(() => {
    setPremove(null);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setPremoveForPromotion(null);
    setDismissedResultFor("");
  }, [gameId]);

  useEffect(() => {
    if (!gameIsActive) setPremove(null);
  }, [gameIsActive]);

  const handlers = useMemo(
    () => ({
      onGameMove: (payload: any) => {
        const last = lastStateSnapshot.current;
        if (last?.gameId === String(payload.gameId)) {
          const ply = Number(payload.ply);
          if (ply <= last.gamePly) return;
          if (ply !== last.gamePly + 1) {
            void refresh();
            return;
          }
          lastStateSnapshot.current = { ...last, gamePly: ply };
        }
        setGame((current: any) => {
          if (!current || String(current._id) !== String(payload.gameId)) return current;
          // Ignore an event describing a position we have already passed.
          if (Number(payload.ply) <= Number(current.ply || 0)) return current;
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
            firstMoveDeadlineAt: payload.firstMoveDeadlineAt ?? null,
            drawOfferBy: "",
            moveHistorySAN: [...(current.moveHistorySAN || []), payload.san],
            moveHistoryUCI: [...(current.moveHistoryUCI || []), payload.uci],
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
      onGameFlags: (payload: any) => {
        setGame((current: any) => {
          if (!current || String(current._id) !== String(payload.gameId)) return current;
          const next = { ...current };
          if (payload.drawOfferBy !== undefined) next.drawOfferBy = payload.drawOfferBy;
          if (payload.berserkWhite !== undefined) next.berserkWhite = payload.berserkWhite;
          if (payload.berserkBlack !== undefined) next.berserkBlack = payload.berserkBlack;
          if (payload.whiteClockMs !== undefined) next.whiteClockMs = payload.whiteClockMs;
          if (payload.blackClockMs !== undefined) next.blackClockMs = payload.blackClockMs;
          return next;
        });
        if (payload.whiteClockMs !== undefined || payload.blackClockMs !== undefined) {
          setClockBaseline((current) =>
            current
              ? {
                  ...current,
                  whiteClockMs: payload.whiteClockMs ?? current.whiteClockMs,
                  blackClockMs: payload.blackClockMs ?? current.blackClockMs,
                  since: Date.now(),
                }
              : current
          );
        }
      },
      onClockSync: (payload: any) => {
        setClockBaseline({
          whiteClockMs: Number(payload.whiteClockMs || 0),
          blackClockMs: Number(payload.blackClockMs || 0),
          turn: payload.turn === "b" ? "b" : "w",
          since: Date.now(),
          running: true,
        });
      },
      /* Both game:ended (my board) and tournament:game-ended (every board in
         the event) land here. Only my own board needs the server; refetching
         for every board meant a busy arena sent each player's heaviest read
         dozens of times a minute and tripped the rate limit. Another board
         finishing just leaves the live list. */
      onGameEnded: (payload: any) => {
        const endedId = String(payload?.gameId || "");
        if (endedId && endedId !== gameIdRef.current) {
          setState((current) =>
            current ? { ...current, liveGames: (current.liveGames || []).filter((entry: any) => String(entry._id) !== endedId) } : current
          );
          return;
        }
        setPremove(null);
        scheduleRefresh();
      },
      /* A pairing pass in a large arena opens dozens of boards at once. Only
         the board that is mine is worth a refetch; the rest top up the live
         list in place. */
      onPairingCreated: (payload: any) => {
        const pairings = payload?.pairings || [];
        if (findMyPairing(pairings, myPlayerKeyRef.current)) {
          scheduleRefresh(300);
          return;
        }
        setState((current) => (current ? { ...current, liveGames: mergeLiveGames(current.liveGames || [], pairings) } : current));
      },
      // Sent to the whole room at once, so spread out further.
      onRoundStarted: () => scheduleRefresh(800),
      onRoundCompleted: () => scheduleRefresh(1500),
      onTournamentStatus: () => scheduleRefresh(800),
      onTournamentEnded: () => scheduleRefresh(1500),
      onStandings: (payload: any) => {
        setState((current) =>
          current
            ? {
                ...current,
                tournament: { ...current.tournament, standings: applyLeaderboardRows(current.tournament?.standings || [], payload.rows || []) },
              }
            : current
        );
      },
      onPresence,
      onResync: () => void refresh(),
    }),
    [refresh, scheduleRefresh, onPresence]
  );

  const { connected } = useTournamentSocket({ tournamentId, gameId, handlers });

  /* The board remains playable over HTTP while live updates reconnect. */
  useEffect(() => {
    if (connected) {
      setOfflineSince(null);
      return;
    }
    setOfflineSince((current) => current ?? Date.now());
  }, [connected]);
  const showReconnectDialog =
    !connected && offlineSince !== null && now - Math.max(offlineSince, lastHttpContact.current) > RECONNECT_NOTICE_MS;

  const tournamentStatus = String(state?.tournament?.status || "");
  useEffect(() => {
    if (["completed", "finished", "cancelled"].includes(tournamentStatus) && !gameIsActive) return;
    // A board can be assigned before the socket subscribes or while its events
    // are unavailable. Read the authoritative state even on a quiet connection.
    const pollQuery = publicRoom ? "?guest=1&poll=1" : "?poll=1";
    let polls = 0;
    const timer = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const last = lastStateSnapshot.current;
      polls += 1;
      if (!last || (!connected && polls % 3 === 0)) {
        void refresh();
        return;
      }
      const response = await fetch(`/api/tournaments/${tournamentId}/state${pollQuery}`, { cache: "no-store" }).catch(() => null);
      if (response?.ok || response?.status === 429) lastHttpContact.current = Date.now();
      if (!response?.ok || lastStateSnapshot.current !== last) return;
      const next = await response.json().catch(() => null);
      if (!next || lastStateSnapshot.current !== last) return;
      if (next.status !== last.status || next.round !== last.round || next.gameId !== last.gameId ||
          (next.gamePly !== last.gamePly && next.gameId)) {
        void refresh();
      }
      /* With the socket up, every change arrives as an event and this poll is
         only a safety net, so it runs every 20-25 s; 50 players polling every
         7-9 s was a steady third of a live event's database load. Without the
         socket it is the board's lifeline and stays fast. */
    }, connected ? 20_000 + Math.round(Math.random() * 5_000) : gameIsActive ? 4_000 : 7_000 + Math.round(Math.random() * 2_000));
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [tournamentId, tournamentStatus, gameIsActive, publicRoom, connected, refresh]);
  const tournamentPlaying = ["live", "playing"].includes(tournamentStatus);
  const tournamentFinished = ["completed", "finished"].includes(tournamentStatus);
  const currentSeat = state?.currentSeat || null;
  const participantState = state?.participantState || null;
  const myColor: "white" | "black" = currentSeat?.color === "black" ? "black" : "white";
  const myPlayerKey = state?.myPlayerKey || "";
  myPlayerKeyRef.current = myPlayerKey;
  const myTurn = gameIsActive && ((game.turn === "w" && myColor === "white") || (game.turn === "b" && myColor === "black"));
  const canInteract = gameIsActive && hasBoardControl && !submitting;
  const isArena = state?.tournament?.type === "arena";
  // lila Game.swissPreventsDraw: no draw offers before move 30 in Swiss (rules v4).
  const swissDrawLocked =
    !isArena && Number(state?.tournament?.rulesVersion || 1) >= 4 && Number(game?.ply ?? (game?.moveHistorySAN || []).length ?? 0) < SWISS_NO_DRAW_BEFORE_PLIES;
  const tieBreak = state?.tieBreak || null;
  // Memoised: a fresh `|| []` on every render would defeat the memos below it,
  // recomputing the rank and standings lookups on every clock tick.
  const standings = useMemo(() => state?.tournament?.standings || [], [state?.tournament?.standings]);

  const myStanding = useMemo(
    () => (myPlayerKey ? standings.find((entry: any) => entry.playerKey === myPlayerKey) || null : null),
    [standings, myPlayerKey]
  );
  const myRank = useMemo(() => rankOf(standings, myPlayerKey), [standings, myPlayerKey]);
  const lastRoundNumber = useMemo(
    () =>
      (state?.tournament?.roundsData || [])
        .filter((round: any) => round.status === "completed")
        .reduce((highest: number, round: any) => Math.max(highest, Number(round.roundNumber || 0)), 0),
    [state?.tournament?.roundsData]
  );

  const chess = useMemo(() => {
    try {
      return new Chess(game?.fen && game.fen !== "start" ? game.fen : undefined);
    } catch {
      return new Chess();
    }
  }, [game?.fen]);

  /* The first-move deadline is a server timestamp. Measured against the
     server's clock, not the device's: a phone running slow would otherwise
     show seconds that no longer exist. */
  useEffect(() => {
    void syncServerClock();
  }, []);
  const serverTime = now + (serverNow().getTime() - Date.now());
  const firstMoveOwedBy = game?.firstMoveDeadlineAt ? sideOwingFirstMove(game) : null;
  const firstMoveMsLeft = firstMoveOwedBy ? Math.max(0, new Date(game.firstMoveDeadlineAt).getTime() - serverTime) : 0;
  const firstMoveTotalMs = useMemo(
    () => firstMoveMsForClock(Number(game?.initialClockMs || 0), Number(game?.incrementMs || 0)),
    [game?.initialClockMs, game?.incrementMs]
  );

  const arenaMsLeft = useMemo(
    () => (state?.arenaEndsAt ? Math.max(0, new Date(state.arenaEndsAt).getTime() - now) : 0),
    [state?.arenaEndsAt, now]
  );
  const nextRoundIn = useMemo(
    () => (state?.nextRoundAt ? Math.max(0, Number(state.nextRoundAt) - now) : 0),
    [state?.nextRoundAt, now]
  );

  /* Presence: connectivity and tab ownership only. It no longer decides games. */
  useEffect(() => {
    if (!gameId) return;
    const send = (visible = document.visibilityState === "visible", claim = false) =>
      fetch(`/api/tournaments/games/${gameId}/presence${guestQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabId: tabIdRef.current, visible, claim }),
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((payload) => {
          if (payload) setHasBoardControl(payload.activeTab !== false);
        })
        .catch(() => null);

    void send();
    const timer = window.setInterval(() => void send(), 10_000);
    const onVisibility = () => void send(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [gameId, guestQuery]);

  const claimBoard = useCallback(async () => {
    if (!gameId) return;
    const response = await fetch(`/api/tournaments/games/${gameId}/presence${guestQuery}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tabId: tabIdRef.current, visible: true, claim: true }),
    }).catch(() => null);
    const payload = response && response.ok ? await response.json().catch(() => null) : null;
    setHasBoardControl(payload?.activeTab !== false);
  }, [gameId, guestQuery]);

  const postMove = useCallback(
    async (from: string, to: string, promotion: PromotionPiece = "q", options?: { quiet?: boolean }) => {
      if (!game || submitting) return false;
      setSubmitting(true);
      setError("");
      try {
        const response = await fetch(`/api/tournaments/games/${game._id}/move${guestQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // The ply we believe we are moving from. The server rejects the move
          // if the position has already advanced rather than applying it twice.
          body: JSON.stringify({ from, to, promotion, tabId: tabIdRef.current, expectedPly: Number(game.ply || 0) }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          if (payload?.code === "move_conflict") {
            setNotice("Your board was out of date and has been resynchronised.");
            await refresh();
          } else if (response.status === 409) {
            setHasBoardControl(false);
            setError(payload?.error || "This board is open in another tab.");
          } else if (options?.quiet) {
            setNotice("Premove cancelled because the position changed.");
          } else {
            setError(payload?.error || "Could not register move.");
          }
          return false;
        }
        const payload = await response.json().catch(() => null);
        if (payload?.game) {
          setGame(payload.game);
          setClockBaseline(clockBaselineFromGame({ ...payload.game, serverNow: Date.now() }));
        }
        setSelectedSquare(null);
        setNotice("");
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [game, guestQuery, refresh, submitting]
  );

  /* Run a queued premove the moment the turn arrives, if it is still legal in
     the position the opponent actually created. */
  useEffect(() => {
    if (!myTurn || !premove || !gameIsActive || submitting || !hasBoardControl) return;
    const queued = premove;
    setPremove(null);
    const legal = chess
      .moves({ square: queued.from as any, verbose: true })
      .some((candidate: any) => candidate.to === queued.to && (!candidate.promotion || candidate.promotion === (queued.promotion || "q")));
    if (!legal) {
      setNotice("Premove cancelled: it is no longer legal in this position.");
      return;
    }
    void postMove(queued.from, queued.to, queued.promotion || "q", { quiet: true });
  }, [myTurn, premove, gameIsActive, submitting, hasBoardControl, chess, postMove]);

  const ownColorCode = myColor === "white" ? "w" : "b";

  function premoveNeedsPromotion(from: string, to: string) {
    const piece = chess.get(from as any);
    if (!piece || piece.type !== "p" || piece.color !== ownColorCode) return false;
    return ownColorCode === "w" ? to.endsWith("8") : to.endsWith("1");
  }

  function queuePremove(from: string, to: string) {
    if (premoveNeedsPromotion(from, to)) {
      setPremoveForPromotion({ from, to });
      return;
    }
    setPremove({ from, to });
    setNotice("");
    setSelectedSquare(null);
  }

  function onDrop(source: string, target: string) {
    if (!canInteract) return false;
    if (!myTurn) {
      const piece = chess.get(source as any);
      if (piece?.color !== ownColorCode) return false;
      queuePremove(source, target);
      // The piece snaps back; the premove highlight carries the intent.
      return false;
    }
    if (isPromotionMove(chess, source, target)) {
      setPendingPromotion({ from: source, to: target });
      return false;
    }
    void postMove(source, target);
    return true;
  }

  function onPromotionPieceSelect(piece?: string, from?: string, to?: string) {
    const promotion = promotionFromBoardPiece(piece);
    const target = from && to ? { from, to } : premoveForPromotion || pendingPromotion;
    const wasPremove = Boolean(premoveForPromotion);
    setPendingPromotion(null);
    setPremoveForPromotion(null);
    if (!promotion || !target) return false;
    if (wasPremove || !myTurn) {
      setPremove({ from: target.from, to: target.to, promotion });
      setNotice("");
      setSelectedSquare(null);
      return true;
    }
    void postMove(target.from, target.to, promotion);
    return true;
  }

  const moveTargets = useMemo(
    () => (selectedSquare && canInteract ? legalTargetsFromGame(chess, selectedSquare) : []),
    [selectedSquare, canInteract, chess]
  );

  const boardSquareStyles = useMemo(() => {
    const history = game?.moveHistoryUCI || [];
    const occupied = new Set<string>();
    for (const row of chess.board()) {
      for (const square of row) {
        if (square?.square) occupied.add(square.square);
      }
    }
    return buildBoardSquareStyles({
      targets: moveTargets,
      selectedSquare,
      lastMoveUci: history.length ? String(history[history.length - 1]) : null,
      checkSquare: chess.isCheck() ? findKingSquare(chess.board() as any, chess.turn()) : null,
      premove,
      occupied,
    });
  }, [moveTargets, selectedSquare, game?.moveHistoryUCI, chess, premove]);

  function onSquareClick(square: string) {
    if (!canInteract) return;
    const clickedPiece = chess.get(square as any);

    if (premove && (square === premove.from || square === premove.to)) {
      setPremove(null);
      setSelectedSquare(null);
      return;
    }

    if (!myTurn) {
      if (!selectedSquare && clickedPiece?.color === ownColorCode) {
        setSelectedSquare(square);
        return;
      }
      if (selectedSquare && selectedSquare !== square) {
        queuePremove(selectedSquare, square);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare && selectedSquare !== square) {
      if (isPromotionMove(chess, selectedSquare, square)) {
        setPendingPromotion({ from: selectedSquare, to: square });
        return;
      }
      void postMove(selectedSquare, square);
      return;
    }
    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }
    if (clickedPiece && clickedPiece.color === chess.turn()) {
      setSelectedSquare(square);
      return;
    }
    setSelectedSquare(null);
  }

  async function submitResult(action: "resign" | "draw" | "decline_draw" | "berserk") {
    if (!game) return;
    setError("");
    const response = await fetch(`/api/tournaments/games/${game._id}/result${guestQuery}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, tabId: tabIdRef.current }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      setError(payload?.error || "Could not update game result.");
      return;
    }
    if (payload?.drawOffered) setNotice("Draw offer sent.");
    else if (payload?.drawDeclined) setNotice("Draw offer declined.");
    else if (payload?.berserked) setNotice("Berserk activated - half the clock, no increment.");
    if (payload?.game) {
      setGame(payload.game);
      setClockBaseline(clockBaselineFromGame({ ...payload.game, serverNow: Date.now() }));
    } else {
      await refresh();
    }
  }

  async function setQueueStatus(action: "pause" | "resume") {
    setError("");
    const response = await fetch(`/api/tournaments/${tournamentId}/queue${guestQuery}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      setError(payload?.error || "Could not update your status.");
      return;
    }
    setNotice(
      !isArena
        ? action === "pause"
          ? "You will sit out from the next round. Your score is kept, and you can come back at any time."
          : "You are back in. You will be paired from the next round."
        : action === "pause"
          ? payload?.finishingGame
            ? "Paused. You will not be paired again after this game finishes."
            : "Paused. You will not be paired until you resume."
          : "Back in the queue. Looking for an opponent."
    );
    await refresh();
  }

  const drawOffered = Boolean(game?.drawOfferBy && game.drawOfferBy !== myPlayerKey);
  const canBerserkNow =
    state?.berserkAvailable &&
    gameIsActive &&
    Number(game?.ply || 0) === (myColor === "white" ? 0 : 1) &&
    !(myColor === "white" ? game?.berserkWhite : game?.berserkBlack);

  const opponentIsWhite = myColor === "black";
  const opponentName = opponentIsWhite ? game?.whiteName : game?.blackName;
  const opponentKey = opponentIsWhite ? game?.whiteKey : game?.blackKey;
  const myName = opponentIsWhite ? game?.blackName : game?.whiteName;
  const standingFor = (key: string) => standings.find((entry: any) => entry.playerKey === key);

  const statusKind: GameStatusKind = !gameIsActive
    ? "over"
    : !connected
      ? "reconnecting"
      : !hasBoardControl
        ? "read-only"
        : drawOffered
          ? "draw-offered"
          : premove
            ? "premove"
            : myTurn
              ? "your-move"
              : "their-move";

  const statusDetail =
    statusKind === "premove"
      ? `${premove?.from}-${premove?.to}${premove?.promotion ? `=${premove.promotion.toUpperCase()}` : ""} plays as soon as it is your turn`
      : statusKind === "read-only"
        ? "This board is open in another tab or device."
        : statusKind === "draw-offered"
          ? "Accept below, or play on to decline."
          : statusKind === "over"
            ? terminationLabel(game)
            : undefined; // The first-move countdown has its own banner (FirstMoveAlert).

  const showResultDialog = Boolean(game) && !gameIsActive && dismissedResultFor !== gameId;

  const opponentClockMs = opponentIsWhite ? clocks.whiteClockMs : clocks.blackClockMs;
  const myClockMs = opponentIsWhite ? clocks.blackClockMs : clocks.whiteClockMs;
  const opponentActive = Boolean(gameIsActive && game?.turn === (opponentIsWhite ? "w" : "b"));
  const myClockActive = Boolean(gameIsActive && game?.turn === (opponentIsWhite ? "b" : "w"));
  const firstMoveFor = (color: string) =>
    // Kept at 0:00 once it runs out, until the server ends the board.
    gameIsActive && firstMoveOwedBy === color ? { msLeft: firstMoveMsLeft, totalMs: firstMoveTotalMs } : null;
  const opponentColor = opponentIsWhite ? "white" : "black";
  const opponentFirstMove = firstMoveFor(opponentColor);
  const myFirstMove = firstMoveFor(myColor);
  const opponentOffline = Boolean(gameIsActive && opponentKey && presenceKnown && !online.has(String(opponentKey)));
  useEffect(() => {
    // The server's presence grace has already passed when this flips, so the
    // count starts from when this page learned of it.
    setOpponentOfflineSince((since) => (opponentOffline ? since ?? Date.now() : null));
  }, [opponentOffline]);
  const opponentOfflineMs = opponentOffline && opponentOfflineSince ? Math.max(0, now - opponentOfflineSince) : 0;

  const opponentInfo: PlayerInfo = {
    name: opponentName || "Opponent",
    rating: opponentIsWhite ? game?.whiteRating : game?.blackRating,
    rank: rankOf(standings, opponentKey) || undefined,
    points: standingFor(opponentKey)?.points,
    onStreak: standingFor(opponentKey)?.onStreak,
    berserk: opponentIsWhite ? game?.berserkWhite : game?.berserkBlack,
    online: gameIsActive && opponentKey ? online.has(String(opponentKey)) : undefined,
  };
  const myInfo: PlayerInfo = {
    name: myName || "You",
    rating: opponentIsWhite ? game?.blackRating : game?.whiteRating,
    rank: myRank || undefined,
    points: myStanding?.points,
    onStreak: myStanding?.onStreak,
    berserk: opponentIsWhite ? game?.berserkBlack : game?.berserkWhite,
    isYou: true,
  };

  const firstMoveBanner =
    (myFirstMove || opponentFirstMove) && statusKind !== "over" ? (
      <FirstMoveAlert
        mine={Boolean(myFirstMove)}
        msLeft={firstMoveMsLeft}
        totalMs={firstMoveTotalMs}
        opponentName={opponentName || "your opponent"}
      />
    ) : null;
  const offlineNotice = opponentOffline ? (
    <OpponentOfflineNotice
      opponentName={opponentName || "Your opponent"}
      offlineMs={opponentOfflineMs}
      theirTurn={opponentActive}
      owesFirstMove={Boolean(opponentFirstMove)}
    />
  ) : null;

  const gameStatusLine = (
    <GameStatus
      kind={statusKind}
      detail={statusDetail}
      action={
        statusKind === "read-only" ? (
          <button type="button" onClick={claimBoard} className="rounded-md bg-amber-700 px-2.5 py-1 text-xs font-semibold text-white">
            Play here
          </button>
        ) : statusKind === "premove" ? (
          <button type="button" onClick={() => setPremove(null)} className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-teal-800">
            Cancel
          </button>
        ) : null
      }
    />
  );

  const statusLine = (
    <div className="space-y-2">
      {firstMoveBanner}
      {/* The banner replaces the routine "your move" line, never a warning. */}
      {firstMoveBanner && (statusKind === "your-move" || statusKind === "their-move") ? null : gameStatusLine}
      {offlineNotice}
    </div>
  );

  // Rendered under the board on phones and inside the game panel on desktop.
  const controls = (
    <>
      {gameIsActive ? (
        <>
          <button
            type="button"
            onClick={() => setConfirmAction("resign")}
            disabled={!hasBoardControl}
            className="btn min-h-11 border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
          >
            <Flag size={15} aria-hidden /> Resign
          </button>
          <button
            type="button"
            onClick={() => setConfirmAction("draw")}
            disabled={!hasBoardControl || swissDrawLocked}
            title={swissDrawLocked ? "Draw offers open at move 30 in a Swiss tournament" : undefined}
            className="btn-outline min-h-11 disabled:opacity-50"
          >
            <Handshake size={15} aria-hidden /> {drawOffered ? "Accept draw" : "Offer draw"}
          </button>
          {drawOffered ? (
            <button type="button" onClick={() => submitResult("decline_draw")} className="btn-ghost min-h-11">
              <X size={15} aria-hidden /> Decline
            </button>
          ) : null}
          {canBerserkNow ? (
            <button type="button" onClick={() => submitResult("berserk")} className="btn-accent min-h-11">
              <Zap size={15} aria-hidden /> Berserk
            </button>
          ) : null}
        </>
      ) : null}
      {tournamentPlaying ? (
        participantState?.status === "paused" ? (
          <button type="button" onClick={() => setQueueStatus("resume")} className="btn col-span-2 min-h-11 bg-emerald-600 text-white hover:bg-emerald-700">
            <Play size={15} aria-hidden /> {isArena ? "Resume queue" : "Play next round"}
          </button>
        ) : (
          <button type="button" onClick={() => setQueueStatus("pause")} className="btn-ghost col-span-2 min-h-11">
            <Pause size={15} aria-hidden /> {isArena ? "Pause after this game" : "Sit out next round"}
          </button>
        )
      ) : null}
    </>
  );

  const sidePanelProps = {
    moves: game?.moveHistorySAN || [],
    standings,
    myPlayerKey,
    tieBreak,
    liveGames: state?.liveGames || [],
    tournamentId,
    online: isRoomOpenStatus(tournamentStatus) ? online : undefined,
  };

  return (
    <div className="min-h-screen pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-[1400px] px-3 py-3 sm:px-5 sm:py-4 lg:px-6">
        {/* Compact header: the board is the point of this screen, not the title. */}
        <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-semibold text-slate-950 sm:text-lg">{state?.tournament?.name || "Tournament"}</h1>
              <span className="chip shrink-0">{isArena ? "Arena" : "Swiss"}</span>
              <span
                title={connected ? "Live connection" : "Reconnecting"}
                className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${connected ? "text-emerald-600" : "text-amber-600"}`}
              >
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500"}`} />
                <span className="hidden sm:inline">{connected ? "Live" : "Reconnecting"}</span>
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
              {game ? (
                <span>
                  Board {game.tableNumber || "-"}
                  {game.roundNumber ? ` - Round ${game.roundNumber}` : ""}
                </span>
              ) : null}
              {isArena && arenaMsLeft > 0 ? <span className="tabular-nums">Arena ends in {countdown(arenaMsLeft)}</span> : null}
              {myStanding ? (
                <span className="tabular-nums">
                  #{myRank} - {myStanding.points} pts
                </span>
              ) : null}
              {guestLabel || state?.guestUsername ? <span>Guest: {guestLabel || state?.guestUsername}</span> : null}
            </div>
          </div>
          <Link href={backHref || `/tournaments/${tournamentId}`} className="btn-outline min-h-11">
            <ArrowLeft size={15} aria-hidden /> {backLabel || (isArena ? "Arena" : "Tournament")}
          </Link>
        </header>

        {error ? (
          <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        ) : null}
        {notice ? (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            <span className="flex-1">{notice}</span>
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message" className="text-slate-400 hover:text-slate-600">
              <X size={14} aria-hidden />
            </button>
          </div>
        ) : null}

        <div className="lg:flex lg:items-start lg:justify-center lg:gap-4">
          {/* Wide screens: standings and live boards get their own column, so
              the board and its game panel keep the full height. */}
          {game ? (
            <aside className="hidden w-[260px] shrink-0 xl:block">
              <SidePanel {...sidePanelProps} stacked sections={["standings", "boards"]} />
            </aside>
          ) : null}

          {game ? (
            <section
              ref={columnRef}
              className="flex min-w-0 flex-1 flex-col gap-2 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-[var(--board-size)] lg:[&>*]:mr-0 xl:[&>*]:mx-auto"
              style={boardColumnStyle}
            >
              {/* Phones and tablets: a slim row for each player frames the board.
                  From lg the clocks live in the game panel beside it. */}
              <div className="lg:hidden">
                <PlayerBar {...opponentInfo} clockMs={opponentClockMs} active={opponentActive} running={gameIsActive} firstMove={opponentFirstMove} />
              </div>

              {/* Square, absolutely-filled area: measuring it can never feed back
                  into the size of the board it contains. */}
              <div ref={areaRef} className="relative aspect-square">
                <div className="absolute inset-0 flex items-center justify-center" style={{ touchAction: "none" }}>
                  <Chessboard
                    id={`tournament-board-${game._id}`}
                    position={game.fen === "start" ? new Chess().fen() : game.fen}
                    boardWidth={boardWidth}
                    onPieceDrop={onDrop}
                    onSquareClick={onSquareClick as any}
                    onPromotionPieceSelect={onPromotionPieceSelect as any}
                    showPromotionDialog={Boolean(pendingPromotion || premoveForPromotion)}
                    promotionToSquare={(pendingPromotion?.to || premoveForPromotion?.to) as any}
                    promotionDialogVariant="modal"
                    arePiecesDraggable={canInteract}
                    boardOrientation={myColor}
                    customSquareStyles={boardSquareStyles as any}
                    customDarkSquareStyle={{ backgroundColor: BOARD_DARK_SQUARE }}
                    customLightSquareStyle={{ backgroundColor: BOARD_LIGHT_SQUARE }}
                    customBoardStyle={{ borderRadius: "0.5rem", boxShadow: "0 10px 34px rgba(42, 9, 54, 0.16)" }}
                  />
                </div>
              </div>

              <div ref={footerRef} className="lg:hidden">
                <PlayerBar {...myInfo} clockMs={myClockMs} active={myClockActive} running={gameIsActive} firstMove={myFirstMove} />
              </div>

              <div className="space-y-2 lg:hidden">
                {statusLine}
                <div className="flex flex-wrap items-center gap-2">{controls}</div>
              </div>

              {/* Below the board where the panel columns have collapsed under it. */}
              <div className="mt-2 !max-w-none lg:hidden">
                <SidePanel {...sidePanelProps} stacked={false} />
              </div>
            </section>
          ) : (
            <section ref={columnRef} className="min-w-0 flex-1">
              <WaitingPanel
                state={state}
                publicRoom={publicRoom}
                tournamentFinished={tournamentFinished}
                tournamentPlaying={tournamentPlaying}
                isArena={isArena}
                currentSeat={currentSeat}
                roundProgress={state?.roundProgress || null}
                nextRoundIn={nextRoundIn}
                tournamentId={tournamentId}
                isPaused={participantState?.status === "paused"}
                myStanding={myStanding}
                myRank={myRank}
                lastRoundNumber={lastRoundNumber}
                onQueue={setQueueStatus}
                onRefresh={refresh}
              />
            </section>
          )}

          {game ? (
            <aside className="hidden w-[300px] shrink-0 lg:block xl:w-[320px]" style={{ height: Math.max(boardWidth, 460) }}>
              <div className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
                <div className={`shrink-0 border-b border-slate-100 p-3 transition-colors ${opponentActive ? "bg-brand-50/50" : ""}`}>
                  <GameClock ms={opponentClockMs} active={opponentActive} running={gameIsActive} label={`${opponentInfo.name} clock`} size="lg" firstMove={opponentFirstMove} />
                  <div className="mt-2">
                    <PlayerIdentity {...opponentInfo} />
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  <MoveList moves={game?.moveHistorySAN || []} />
                </div>
                {/* Shrinks and scrolls before either clock is pushed out of view. */}
                <div className="min-h-0 shrink space-y-2 overflow-y-auto overscroll-contain border-t border-slate-100 p-3">
                  {statusLine}
                  <div className="grid grid-cols-2 gap-2 [&>*]:justify-center [&>*]:px-2">{controls}</div>
                </div>
                <div className={`shrink-0 border-t border-slate-100 p-3 transition-colors ${myClockActive ? "bg-brand-50/50" : ""}`}>
                  <PlayerIdentity {...myInfo} />
                  <div className="mt-2">
                    <GameClock ms={myClockMs} active={myClockActive} running={gameIsActive} label={`${myInfo.name} clock`} size="lg" firstMove={myFirstMove} />
                  </div>
                </div>
              </div>
            </aside>
          ) : (
            <aside className="hidden w-[340px] shrink-0 lg:block">
              <SidePanel {...sidePanelProps} stacked />
            </aside>
          )}
        </div>

        {/* lg only: no third column yet, so standings and boards sit underneath. */}
        {game ? (
          <div className="mt-4 hidden gap-4 lg:grid lg:grid-cols-2 xl:hidden">
            <SidePanel {...sidePanelProps} stacked sections={["standings"]} />
            <SidePanel {...sidePanelProps} stacked sections={["boards"]} />
          </div>
        ) : null}
      </div>

      <GameDialog
        open={confirmAction !== null}
        title={confirmAction === "resign" ? "Resign this game?" : drawOffered ? "Accept the draw?" : "Offer a draw?"}
        description={
          confirmAction === "resign"
            ? "The game ends immediately and the point goes to your opponent."
            : drawOffered
              ? "The game ends now as a draw and you each take half a point."
              : "Your opponent can accept, or decline simply by playing on."
        }
        tone={confirmAction === "resign" ? "danger" : "default"}
        onClose={() => setConfirmAction(null)}
      >
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirmAction(null)} className="btn-ghost min-h-11">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const action = confirmAction;
              setConfirmAction(null);
              if (action) void submitResult(action);
            }}
            className={confirmAction === "resign" ? "btn min-h-11 bg-red-600 text-white hover:bg-red-700" : "btn-primary min-h-11"}
          >
            {confirmAction === "resign" ? "Resign" : drawOffered ? "Accept draw" : "Offer draw"}
          </button>
        </div>
      </GameDialog>

      <GameDialog
        open={showResultDialog}
        title={resultHeadline(game, myColor)}
        description={`${terminationLabel(game)}${opponentName ? ` against ${opponentName}` : ""}.`}
        tone={resultHeadline(game, myColor) === "You won" ? "success" : "default"}
        onClose={() => setDismissedResultFor(gameId)}
      >
        {myStanding ? (
          <dl className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Your rank</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950">#{myRank}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Your score</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950">{myStanding.points} pts</dd>
            </div>
          </dl>
        ) : null}
        {myStanding?.onStreak ? (
          <p className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-700">
            You are on a streak - your next game scores double.
          </p>
        ) : null}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Link href={backHref || `/tournaments/${tournamentId}`} className="btn-ghost min-h-11 justify-center">
            <ArrowLeft size={15} aria-hidden /> {isArena ? "Back to Arena" : "Back to Tournament"}
          </Link>
          <button
            type="button"
            onClick={() => {
              setDismissedResultFor(gameId);
              void refresh();
            }}
            className="btn-primary min-h-11 justify-center"
          >
            {isArena ? "Find next opponent" : "Continue"}
          </button>
        </div>
      </GameDialog>

      <GameDialog
        open={showReconnectDialog}
        title="Reconnecting"
        description="You have lost your connection to the tournament. Your game is safe on the server and your clock is still running - this clears as soon as you are back."
        dismissible={false}
        onClose={() => undefined}
      >
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={() => void refresh()} className="btn-primary min-h-11">
            <RefreshCcw size={15} aria-hidden /> Try now
          </button>
        </div>
      </GameDialog>
    </div>
  );
}

/**
 * What a player sees when they have no board.
 *
 * A student who finished early used to get an empty dashed panel and a refresh
 * button. They now get their result, their standing, how far the round has got,
 * the boards still playing, and what happens next.
 */
function WaitingPanel({
  state,
  publicRoom,
  tournamentFinished,
  tournamentPlaying,
  isArena,
  currentSeat,
  roundProgress,
  nextRoundIn,
  tournamentId,
  isPaused,
  myStanding,
  myRank,
  lastRoundNumber,
  onQueue,
  onRefresh,
}: {
  state: PlayState | null;
  publicRoom: boolean;
  tournamentFinished: boolean;
  tournamentPlaying: boolean;
  isArena: boolean;
  currentSeat: any;
  roundProgress: any;
  nextRoundIn: number;
  tournamentId: string;
  isPaused: boolean;
  myStanding: any;
  myRank: number;
  lastRoundNumber: number;
  onQueue: (action: "pause" | "resume") => void;
  onRefresh: () => void;
}) {
  const liveGames = state?.liveGames || [];
  const waitingForOpponent = Boolean(tournamentPlaying && isArena && state?.joined && !isPaused);
  // Nobody else to play: say so, rather than a spinner that never resolves.
  const aloneInRoom = waitingForOpponent && state?.otherPlayersInRoom === 0;
  const roundDone = Boolean(roundProgress && roundProgress.total > 0 && roundProgress.completed >= roundProgress.total);

  /* A Swiss player who finishes early moves through a definite sequence, and
     each step says what is happening and what happens next. */
  const swissStage =
    !isArena && tournamentPlaying && state?.joined && !isPaused
      ? roundProgress && !roundDone
        ? "playing-round"
        : nextRoundIn > 0
          ? "counting-down"
          : roundDone || lastRoundNumber > 0
            ? "pairing"
            : null
      : null;

  const headline = !state?.joined
    ? "Join this tournament first"
    : tournamentFinished
      ? "Tournament finished"
      : isPaused && tournamentPlaying
        ? isArena
          ? "You are paused"
          : "You are sitting out"
        : aloneInRoom
          ? "Waiting for another player"
          : waitingForOpponent
          ? "Finding your next opponent"
          : swissStage === "playing-round"
            ? `Waiting for round ${roundProgress.roundNumber} to finish`
            : swissStage === "counting-down"
              ? `Round ${lastRoundNumber} complete`
              : swissStage === "pairing"
                ? "Pairings are being generated"
                : tournamentPlaying
                  ? "Waiting for your next pairing"
                  : "The tournament has not started yet";

  const detail =
    isPaused && tournamentPlaying
      ? isArena
        ? "You will not be paired again until you rejoin the queue."
        : "You will not be paired in the coming rounds, and your score is kept. Rejoin to be paired from the next round."
      : !state?.joined
        ? publicRoom
          ? "Finish the guest join step first. Once you are registered on this device your pairing appears here automatically."
          : "You can watch the event, but you will only be paired after joining from the tournament page."
        : tournamentFinished
          ? "Final standings are on the tournament page."
          : aloneInRoom
            ? "No other player is in the tournament room right now. Keep this page open: you are paired the moment someone joins or comes back."
          : waitingForOpponent
            ? "Your board opens here the moment an opponent is free. You do not need to refresh."
            : swissStage === "playing-round"
              ? `${roundProgress.completed} of ${roundProgress.total} games complete. Your next board opens when the round ends.`
              : swissStage === "counting-down"
                ? `Round ${lastRoundNumber + 1} starts in ${countdown(nextRoundIn)}.`
                : swissStage === "pairing"
                  ? "Your next opponent appears here in a moment. You do not need to refresh."
                  : tournamentPlaying
                    ? "Your board appears automatically."
                    : "When the scheduled start time arrives the tournament opens and boards are assigned automatically.";

  const busy = waitingForOpponent || swissStage === "playing-round" || swissStage === "pairing";

  return (
    <div className="card">
      <div className="py-4 text-center sm:py-8">
        {busy ? (
          <span className="mx-auto mb-3 flex h-1.5 w-24 overflow-hidden rounded-full bg-slate-200" aria-hidden>
            <span className="h-full w-1/3 animate-pulse rounded-full bg-brand motion-reduce:animate-none" />
          </span>
        ) : null}
        <h2 className="text-lg font-semibold text-slate-950">{headline}</h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">{detail}</p>
      </div>

      {(currentSeat?.status === "completed" && currentSeat.opponentName) || myStanding ? (
        <div className="mx-auto grid w-full max-w-md gap-2 sm:grid-cols-2">
          {currentSeat?.status === "completed" && currentSeat.opponentName ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Your last result</div>
              <div className="mt-0.5 font-semibold text-slate-900">{seatOutcome(currentSeat)}</div>
              <div className="text-xs text-slate-500">vs {currentSeat.opponentName}</div>
            </div>
          ) : null}
          {myStanding ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Your standing</div>
              <div className="mt-0.5 font-semibold tabular-nums text-slate-900">
                #{myRank} - {myStanding.points} pts
              </div>
              <div className="text-xs text-slate-500">
                {myStanding.gamesPlayed} game{myStanding.gamesPlayed === 1 ? "" : "s"} played
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {roundProgress && roundProgress.total > 0 ? (
        <div className="mx-auto mt-4 w-full max-w-md">
          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Round {roundProgress.roundNumber}</span>
            <span className="tabular-nums">
              {roundProgress.completed} / {roundProgress.total}
            </span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={roundProgress.total}
            aria-valuenow={roundProgress.completed}
            aria-label={`Round ${roundProgress.roundNumber} progress`}
          >
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${Math.round((roundProgress.completed / Math.max(1, roundProgress.total)) * 100)}%` }}
            />
          </div>
        </div>
      ) : null}

      {liveGames.length ? (
        <div className="mx-auto mt-5 w-full max-w-xl">
          <h3 className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
            {tournamentFinished ? "Finishing after the end (not scored)" : "Games still being played"}
          </h3>
          <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200/80">
            {liveGames.slice(0, 6).map((liveGame: any) => (
              <li key={String(liveGame._id)} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="w-6 shrink-0 text-right text-xs font-bold tabular-nums text-slate-400">{liveGame.tableNumber || "-"}</span>
                <span className="min-w-0 flex-1 truncate text-slate-700">
                  {liveGame.whiteName} <span className="text-slate-400">vs</span> {liveGame.blackName || "Bye"}
                </span>
                <Link
                  href={`/tournaments/${tournamentId}/games/${liveGame._id}`}
                  className="inline-flex h-9 shrink-0 items-center rounded-lg px-2.5 text-xs font-semibold text-brand hover:bg-brand-50"
                >
                  Watch
                </Link>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href={`/tournaments/${tournamentId}`} className="btn-primary min-h-11">
          <Trophy size={15} aria-hidden /> Tournament centre
        </Link>
        {tournamentPlaying && state?.joined ? (
          isPaused ? (
            <button type="button" onClick={() => onQueue("resume")} className="btn min-h-11 bg-emerald-600 text-white hover:bg-emerald-700">
              <Play size={15} aria-hidden /> {isArena ? "Rejoin the queue" : "Rejoin the tournament"}
            </button>
          ) : (
            <button type="button" onClick={() => onQueue("pause")} className="btn-ghost min-h-11">
              <Pause size={15} aria-hidden /> {isArena ? "Stop pairing me" : "Sit out next round"}
            </button>
          )
        ) : null}
        <button type="button" onClick={onRefresh} className="btn-outline min-h-11">
          <RefreshCcw size={15} aria-hidden /> Refresh
        </button>
      </div>
    </div>
  );
}
