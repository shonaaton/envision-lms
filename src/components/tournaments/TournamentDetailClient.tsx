"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock3,
  Crown,
  Download,
  Eye,
  History,
  Info,
  ListOrdered,
  Medal,
  MessageCircle,
  Send,
  Share2,
  Swords,
  Timer,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useTournamentSocket } from "@/lib/useTournamentSocket";
import { applyLeaderboardRows, findMyPairing, rankOf } from "@/lib/tournament/leaderboard";
import { describeTournament, relativeTime, resolvePlayerAction } from "@/lib/tournament/playerAction";
import { useNow } from "@/lib/useLiveClock";
import { formatAcademyDateTime } from "@/lib/academyTime";
import { useViewerTimeZone, zoneAbbreviation } from "@/lib/viewerTime";
import { TournamentAdminPanel } from "./TournamentAdminPanel";
import { OnlineDot } from "./OnlineDot";
import { isRoomOpenStatus, useOnlinePlayers } from "@/lib/tournament/useOnlinePlayers";
import { TournamentRules } from "./TournamentRules";
import { tournamentRuleSections, type RuleSection } from "@/lib/tournament/rules";
import { lateEntryOpen } from "@/lib/tournament/lichessRules";

const LOBBY_REFRESH_SPACING_MS = 3_000;

type DetailState = {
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
  tieBreak?: { key: string; label: string } | null;
  maxRounds?: number | null;
  health?: any;
  myPlayerKey?: string;
  canManage: boolean;
  canChat?: boolean;
  canReviewGames?: boolean;
  canPlay: boolean;
};

function countdown(ms: number) {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function resultLabel(game: any) {
  if (!game) return "-";
  if (game.status === "active") return "Playing";
  if (game.status === "aborted") return "Aborted";
  if (game.termination === "bye") return "Bye";
  if (game.result === "1/2-1/2") return "Draw";
  if (game.result === "1-0") return "1-0";
  if (game.result === "0-1") return "0-1";
  return "-";
}

/**
 * The tournament centre.
 *
 * Ordered the way a player reads it: what is happening, what I should do about
 * it, where I stand, what is being played, and only then the details. The
 * arbiter's controls live in one collapsed panel rather than woven through the
 * page, so a student is not shown a wall of buttons they cannot press.
 */
export function TournamentDetailClient({
  tournamentId,
  role,
  initialState,
}: {
  tournamentId: string;
  role: string;
  initialState: DetailState;
}) {
  const router = useRouter();
  const [state, setState] = useState<DetailState>(initialState);
  const { online, onPresence } = useOnlinePlayers((state as any)?.onlinePlayerKeys);
  const [error, setError] = useState("");
  const [chatMessage, setChatMessage] = useState("");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [justRegistered, setJustRegistered] = useState(false);
  const searchParams = useSearchParams();
  const autoOpenedRegisterRef = useRef(false);
  const [pending, startTransition] = useTransition();
  const autoOpenedGameRef = useRef("");
  const now = useNow(1000);
  const { timeZone: viewerTimeZone } = useViewerTimeZone(role);

  const lastRefreshAtRef = useRef(0);
  const refreshTimerRef = useRef<number | null>(null);
  const myPlayerKeyRef = useRef("");
  myPlayerKeyRef.current = state.myPlayerKey || "";

  const refresh = useCallback(async () => {
    lastRefreshAtRef.current = Date.now();
    const response = await fetch(`/api/tournaments/${tournamentId}/state`, { cache: "no-store" });
    if (!response.ok) return;
    setState(await response.json());
  }, [tournamentId]);

  /* A busy arena finishes a board or pairs a player every few seconds, and
     each used to refetch this page's state. Those are coalesced to one refetch
     per few seconds; nothing on the lobby needs them sooner. */
  const refreshSoon = useCallback(() => {
    if (refreshTimerRef.current !== null) return;
    const wait = Math.max(0, lastRefreshAtRef.current + LOBBY_REFRESH_SPACING_MS - Date.now());
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      void refresh();
    }, wait);
  }, [refresh]);

  useEffect(
    () => () => {
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    },
    []
  );

  /* The lobby cares about pairings, standings, rounds and status - never about
     individual moves - so it subscribes to no game room and a move on any board
     costs it nothing. */
  const handlers = useMemo(
    () => ({
      onStandings: (payload: any) =>
        setState((current: any) =>
          current
            ? { ...current, tournament: { ...current.tournament, standings: applyLeaderboardRows(current.tournament?.standings || [], payload.rows || []) } }
            : current
        ),
      // A pairing that seats me must reach the board at once; the rest can wait.
      onPairingCreated: (payload: any) => {
        if (myPlayerKeyRef.current && findMyPairing(payload?.pairings || [], myPlayerKeyRef.current)) void refresh();
        else refreshSoon();
      },
      onGameEnded: () => refreshSoon(),
      onRoundStarted: () => void refresh(),
      onRoundCompleted: () => void refresh(),
      onTournamentStatus: () => void refresh(),
      onTournamentEnded: () => void refresh(),
      onPresence,
      onResync: () => void refresh(),
    }),
    [refresh, refreshSoon, onPresence]
  );
  const { connected } = useTournamentSocket({ tournamentId, handlers });

  /* Without the live connection a pairing event never arrives, and a player
     waiting here would sit out their board until the first-move clock beat
     them. Poll instead, as the play room does. */
  const showOnline = isRoomOpenStatus(state.tournament?.status);
  const lobbyLive = ["live", "playing"].includes(String(state.tournament?.status || "")) && Boolean(state.joined);
  useEffect(() => {
    if (connected || !lobbyLive) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 8_000);
    return () => window.clearInterval(timer);
  }, [connected, lobbyLive, refresh]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // A player (student, or staff in a "Coaches can play" event) with a live
  // board belongs at the board, not on this page.
  useEffect(() => {
    const activeGameId = state.activeGame?._id ? String(state.activeGame._id) : "";
    if ((role !== "student" && !(role !== "admin" && state.canPlay)) || !activeGameId || autoOpenedGameRef.current === activeGameId) return;
    autoOpenedGameRef.current = activeGameId;
    router.push(`/tournaments/${tournamentId}/play`);
  }, [role, router, state.activeGame?._id, state.canPlay, tournamentId]);

  const runAction = useCallback(
    async (path: string, body?: any) => {
      setError("");
      startTransition(async () => {
        const response = await fetch(path, {
          method: "POST",
          ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          setError(payload?.error || "Could not update the tournament.");
          return;
        }
        await refresh();
        router.refresh();
      });
    },
    [refresh, router]
  );

  const patchTournament = useCallback(
    async (body: any) => {
      setError("");
      const response = await fetch(`/api/tournaments/${tournamentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(payload?.error || "Could not update the tournament.");
        return false;
      }
      await refresh();
      return true;
    },
    [refresh, tournamentId]
  );

  async function submitChat() {
    const message = chatMessage.trim();
    if (!message) return;
    setError("");
    const response = await fetch(`/api/tournaments/${tournamentId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      setError(payload?.error || "Could not send that message.");
      return;
    }
    setChatMessage("");
    await refresh();
  }

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: tournament?.name || "Tournament", url }).catch(() => null);
      return;
    }
    await navigator.clipboard?.writeText(url).catch(() => null);
  }

  // Memoised: a fresh `|| {}` every render would defeat the memos beneath it,
  // recomputing the summary and the player's next step on every clock tick.
  const tournament = useMemo(() => state?.tournament || {}, [state?.tournament]);
  const summary = useMemo(() => describeTournament(tournament), [tournament]);
  const standings = useMemo(() => (Array.isArray(tournament?.standings) ? tournament.standings : []), [tournament?.standings]);
  const rounds = Array.isArray(tournament?.roundsData) ? tournament.roundsData : [];
  const activeRound = rounds.find((round: any) => round.status !== "completed") || null;
  const myPlayerKey = state.myPlayerKey || "";
  const myStanding = standings.find((entry: any) => entry.playerKey === myPlayerKey) || null;
  const myRank = rankOf(standings, myPlayerKey);
  const isPlaying = ["live", "playing"].includes(String(tournament.status || ""));
  const isFinished = ["completed", "finished"].includes(String(tournament.status || ""));
  const liveGames = state.liveGames || (state.games || []).filter((game: any) => game.status === "active");
  const finishedGames = (state.games || []).filter((game: any) => game.status === "completed" && game.termination !== "bye" && game.blackName);
  const tieBreak = state.tieBreak || null;

  const action = useMemo(
    () =>
      resolvePlayerAction({
        tournamentId,
        status: String(tournament.status || ""),
        type: tournament.type === "arena" ? "arena" : "swiss",
        joined: Boolean(state.joined),
        canPlay: Boolean(state.canPlay),
        hasActiveGame: Boolean(state.activeGame),
        participantStatus: state.participantState?.status,
        roundProgress: state.roundProgress,
        nextRoundAt: state.nextRoundAt,
        lateJoiningAllowed: lateEntryOpen(tournament) ? tournament.lateJoiningAllowed : false,
        now,
      }),
    [tournamentId, tournament, state, now]
  );

  const rules = useMemo(() => tournamentRuleSections(tournament), [tournament]);

  // Arriving from the login pop-up (?register=1): open the registration dialog once.
  useEffect(() => {
    if (autoOpenedRegisterRef.current || action.kind !== "join" || !searchParams?.get("register")) return;
    autoOpenedRegisterRef.current = true;
    setRegisterOpen(true);
  }, [action.kind, searchParams]);

  async function register() {
    setError("");
    const response = await fetch(`/api/tournaments/${tournamentId}/join`, { method: "POST" });
    const payload = await response.json().catch(() => null);
    setRegisterOpen(false);
    if (!response.ok) {
      setError(payload?.error || "Could not register you for this tournament.");
      return;
    }
    setJustRegistered(true);
    await refresh();
  }

  const arenaMsLeft = state.arenaEndsAt && isPlaying ? Math.max(0, new Date(state.arenaEndsAt).getTime() - now) : 0;
  const startsIn = !isPlaying && !isFinished && tournament.startAt ? new Date(tournament.startAt).getTime() - now : 0;

  return (
    <div className="w-full space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {justRegistered ? (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span className="flex-1">
            You are registered. A confirmation with the rules is on its way by email and WhatsApp, and we will remind you 30 and 10 minutes before the
            start. Keep this page open at the start time: your board appears automatically.
          </span>
          <button type="button" onClick={() => setJustRegistered(false)} aria-label="Dismiss" className="text-emerald-700/60 hover:text-emerald-900">
            <X size={14} aria-hidden />
          </button>
        </div>
      ) : null}

      {registerOpen ? (
        <RegisterDialog
          name={tournament.name || "Tournament"}
          late={isPlaying}
          rules={rules}
          pending={pending}
          onCancel={() => setRegisterOpen(false)}
          onConfirm={() => startTransition(register)}
        />
      ) : null}

      {/* 1. Status. What is this event, and where is it up to. */}
      <header className="tournament-hero px-5 py-5 sm:px-7 sm:py-7">
        <div aria-hidden className="tournament-checker pointer-events-none absolute inset-0 opacity-[0.08]" />
        <div aria-hidden className="pointer-events-none absolute -right-6 -top-10 text-[11rem] leading-none text-white/[0.06] select-none">♚</div>
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">Envision Chess Academy · Tournament</p>
              <h1 className="mt-1.5 text-2xl font-semibold leading-tight sm:text-3xl">{tournament.name || "Tournament"}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    summary.tone === "live"
                      ? "bg-emerald-400 text-emerald-950"
                      : summary.tone === "cancelled"
                        ? "bg-red-400 text-red-950"
                        : "bg-accent text-brand-900"
                  }`}
                >
                  {summary.statusLabel}
                </span>
                {!isFinished && summary.tone !== "cancelled" ? (
                  <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${connected ? "text-emerald-200" : "text-amber-200"}`}>
                    <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-300" : "bg-amber-300"}`} />
                    {connected ? "Live updates" : "Reconnecting"}
                  </span>
                ) : null}
              </div>
              {tournament.description ? <p className="mt-2 max-w-2xl text-sm text-white/75">{tournament.description}</p> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {state.games?.length ? (
                <Link href={`/tournaments/${tournamentId}/games`} className="btn min-h-11 border border-white/20 bg-white/10 text-white hover:bg-white/20">
                  <ListOrdered size={15} aria-hidden /> Games
                </Link>
              ) : null}
              <button type="button" onClick={share} className="btn min-h-11 border border-white/20 bg-white/10 text-white hover:bg-white/20" aria-label="Share this tournament">
                <Share2 size={15} aria-hidden /> Share
              </button>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat icon={<Swords size={14} />} label="Format" value={summary.format} />
            <Stat icon={<Clock3 size={14} />} label="Time control" value={summary.timeControl} />
            <Stat icon={<Users size={14} />} label="Players" value={String(summary.participants)} />
            <Stat
              icon={<Timer size={14} />}
              label={arenaMsLeft ? "Ends in" : startsIn > 0 ? "Starts" : "Started"}
              value={
                arenaMsLeft
                  ? countdown(arenaMsLeft)
                  : startsIn > 0
                    ? relativeTime(tournament.startAt, now)
                    : tournament.startAt
                      ? `${formatAcademyDateTime(tournament.startAt, { year: undefined }, viewerTimeZone)} ${zoneAbbreviation(tournament.startAt, viewerTimeZone)}`
                      : "-"
              }
            />
          </dl>
        </div>
      </header>

      {/* 2. My current action. Exactly one, whatever the state. */}
      <section
        className={`tournament-card flex flex-wrap items-center gap-3 border-l-4 ${action.emphasis === "primary" ? "border-l-accent-500 bg-accent-50/50" : "border-l-brand"}`}
        aria-label="Your next step"
      >
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-950">{action.label}</p>
          {action.hint ? <p className="mt-0.5 text-sm text-slate-600">{action.hint}</p> : null}
          {myStanding ? (
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              You are #{myRank} on {myStanding.points} point{myStanding.points === 1 ? "" : "s"} from {myStanding.gamesPlayed} game
              {myStanding.gamesPlayed === 1 ? "" : "s"}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          {action.kind === "join" ? (
            <button type="button" disabled={pending} onClick={() => setRegisterOpen(true)} className="btn-primary min-h-11">
              <Trophy size={15} aria-hidden /> {action.label}
            </button>
          ) : action.href ? (
            <Link href={action.href} className={action.emphasis === "primary" ? "btn-primary min-h-11" : "btn-outline min-h-11"}>
              <Swords size={15} aria-hidden /> {action.kind === "rejoin" ? "Rejoin game" : "Open play room"}
            </Link>
          ) : null}
          {state.joined && !isPlaying && !isFinished ? (
            <button type="button" disabled={pending} onClick={() => runAction(`/api/tournaments/${tournamentId}/withdraw`)} className="btn-ghost min-h-11">
              Withdraw
            </button>
          ) : null}
        </div>
      </section>

      {/* 3. Where everyone stands. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {isFinished && standings.length ? <Podium standings={standings} /> : null}

          <section className="tournament-card">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="tournament-card-title">
                <Medal size={15} aria-hidden /> Standings
              </h2>
              {tieBreak ? <span className="text-xs text-slate-400">Ties broken on {tieBreak.label}</span> : null}
            </div>
            {standings.length ? (
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full min-w-[420px] text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-[0.1em] text-slate-400">
                      <th scope="col" className="px-1 py-1.5 font-bold">#</th>
                      <th scope="col" className="px-1 py-1.5 font-bold">Player</th>
                      <th scope="col" className="px-1 py-1.5 text-right font-bold">Pts</th>
                      <th scope="col" className="px-1 py-1.5 text-right font-bold">W/D/L</th>
                      {tieBreak ? (
                        <th scope="col" className="px-1 py-1.5 text-right font-bold" title={tieBreak.label}>
                          TB
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {standings.slice(0, 60).map((entry: any, index: number) => (
                      <tr key={entry.playerKey} className={entry.playerKey === myPlayerKey ? "bg-accent-50" : "hover:bg-brand-50/40"}>
                        <td className="px-1 py-2 text-xs font-bold tabular-nums text-slate-400">
                          {index < 3 ? (
                            <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] ${RANK_BADGES[index]}`}>
                              {index === 0 ? <Crown size={12} aria-label="Leader" /> : index + 1}
                            </span>
                          ) : (
                            <span className="inline-block w-6 text-center">{index + 1}</span>
                          )}
                        </td>
                        <td className="max-w-0 truncate px-1 py-2 font-medium text-slate-800">
                          {showOnline ? <OnlineDot online={online.has(entry.playerKey)} className="mr-1.5 align-middle" /> : null}
                          {entry.displayName}
                          {entry.onStreak ? <span className="ml-1.5 text-[11px] font-bold text-orange-600">2x</span> : null}
                        </td>
                        <td className="px-1 py-2 text-right font-bold tabular-nums text-brand">{entry.points}</td>
                        <td className="px-1 py-2 text-right text-xs tabular-nums text-slate-500">
                          {entry.wins}/{entry.draws}/{entry.losses}
                        </td>
                        {tieBreak ? (
                          <td className="px-1 py-2 text-right text-xs tabular-nums text-slate-400">
                            {tieBreak.key === "performance"
                              ? Number(entry.performance || 0) ? Math.round(Number(entry.performance)) : "-"
                              : Number(entry[tieBreak.key] || 0).toFixed(1)}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-400">Standings appear once the first games finish.</p>
            )}
          </section>

          {/* Swiss pairings for the round in progress. */}
          {activeRound?.pairings?.length ? (
            <section className="tournament-card">
              <h2 className="tournament-card-title mb-3">
                <Swords size={15} aria-hidden /> Round {activeRound.roundNumber} pairings
              </h2>
              <ol className="divide-y divide-slate-100">
                {activeRound.pairings.map((pairing: any) => (
                  <li key={`${pairing.tableNumber}-${pairing.whiteKey}`} className="flex items-center gap-2 py-2 text-sm">
                    <span className="w-6 shrink-0 text-right text-xs font-bold tabular-nums text-slate-400">{pairing.tableNumber}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-700">
                      {pairing.whiteName} <span className="text-slate-400">vs</span> {pairing.blackName || "Bye"}
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-500">{pairing.result}</span>
                    {pairing.gameId && pairing.status !== "completed" ? (
                      <Link
                        href={`/tournaments/${tournamentId}/games/${pairing.gameId}`}
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand hover:bg-brand-50"
                      >
                        <Eye size={13} aria-hidden /> Watch
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>

        {/* 4. What is being played, then 5. the details. */}
        <aside className="space-y-4">
          <section className="tournament-card">
            <h2 className="tournament-card-title mb-2">
              <span aria-hidden className={`h-2 w-2 rounded-full ${liveGames.length ? "animate-pulse bg-emerald-500" : "bg-slate-300"}`} /> Live boards
            </h2>
            {liveGames.length ? (
              <ol className="divide-y divide-slate-100">
                {liveGames.slice(0, 10).map((game: any) => (
                  <li key={String(game._id)} className="flex items-center gap-2 py-2 text-sm">
                    <span className="w-6 shrink-0 text-right text-xs font-bold tabular-nums text-slate-400">{game.tableNumber || "-"}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-700">
                      {game.whiteName} <span className="text-slate-400">vs</span> {game.blackName || "Bye"}
                    </span>
                    <Link
                      href={`/tournaments/${tournamentId}/games/${game._id}`}
                      className="inline-flex h-9 shrink-0 items-center rounded-lg px-2 text-xs font-semibold text-brand hover:bg-brand-50"
                    >
                      Watch
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-4 text-center text-sm text-slate-400">
                {isPlaying ? "No boards running right now." : isFinished ? "All boards have finished." : "Boards appear when the tournament starts."}
              </p>
            )}
          </section>

          {finishedGames.length ? (
            <section className="tournament-card">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="tournament-card-title">
                  <History size={15} aria-hidden /> {isFinished ? "Game replays" : "Finished games"}
                </h2>
                <Link href={`/tournaments/${tournamentId}/games`} className="text-xs font-semibold text-brand hover:underline">
                  See all
                </Link>
              </div>
              <ol className="divide-y divide-slate-100">
                {finishedGames.slice(0, 6).map((game: any) => (
                  <li key={String(game._id)} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-slate-700">
                      {game.whiteName} <span className="text-slate-400">vs</span> {game.blackName}
                    </span>
                    <span className="shrink-0 text-xs font-bold tabular-nums text-brand">{resultLabel(game)}</span>
                    <Link
                      href={`/tournaments/${tournamentId}/games/${game._id}`}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand hover:bg-brand-50"
                      aria-label={`Replay ${game.whiteName} vs ${game.blackName}`}
                    >
                      <History size={13} aria-hidden /> Replay
                    </Link>
                  </li>
                ))}
              </ol>
              {state.canReviewGames ? (
                <a href={`/api/tournaments/${tournamentId}/games/pgn`} className="btn-outline mt-3 min-h-11 w-full">
                  <Download size={15} aria-hidden /> Download all games (PGN)
                </a>
              ) : null}
            </section>
          ) : null}

          {state.myGames?.length ? (
            <section className="tournament-card">
              <h2 className="tournament-card-title mb-2">
                <Swords size={15} aria-hidden /> Your games
              </h2>
              <ol className="divide-y divide-slate-100">
                {state.myGames.slice(0, 8).map((game: any) => (
                  <li key={String(game._id)} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-slate-700">
                      {game.whiteName} <span className="text-slate-400">vs</span> {game.blackName || "Bye"}
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-500">{resultLabel(game)}</span>
                    {(() => {
                      const diff = game.whiteKey === myPlayerKey ? game.whiteRatingDiff : game.blackKey === myPlayerKey ? game.blackRatingDiff : undefined;
                      if (typeof diff !== "number") return null;
                      return (
                        <span className={`shrink-0 text-xs font-semibold tabular-nums ${diff > 0 ? "text-emerald-600" : diff < 0 ? "text-red-600" : "text-slate-400"}`}>
                          {diff > 0 ? `+${diff}` : diff}
                        </span>
                      );
                    })()}
                    {game.termination !== "bye" ? (
                      <Link
                        href={`/tournaments/${tournamentId}/games/${game._id}`}
                        className="inline-flex h-9 shrink-0 items-center rounded-lg px-2 text-brand hover:bg-brand-50"
                        aria-label={game.status === "active" ? "Watch this game" : "Replay this game"}
                        title={game.status === "active" ? "Watch" : "Replay"}
                      >
                        {game.status === "active" ? <Eye size={14} aria-hidden /> : <History size={14} aria-hidden />}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ol>
              {myPlayerKey ? (
                <a href={`/api/tournaments/${tournamentId}/games/pgn?player=${encodeURIComponent(myPlayerKey)}`} className="btn-ghost mt-2 min-h-11 w-full text-xs">
                  <Download size={14} aria-hidden /> Download my games (PGN)
                </a>
              ) : null}
            </section>
          ) : null}

          {tournament.chatEnabled ? (
            <section className="tournament-card">
              <h2 className="tournament-card-title mb-2">
                <MessageCircle size={15} aria-hidden /> Tournament chat
              </h2>
              <ol className="mb-2 max-h-48 space-y-1.5 overflow-y-auto overscroll-contain text-sm">
                {(tournament.chatMessages || [])
                  .filter((message: any) => !message.hidden)
                  .slice(-40)
                  .map((message: any, index: number) => (
                    <li key={`${message.createdAt}-${index}`}>
                      <span className="font-semibold text-slate-700">{message.senderName}</span>{" "}
                      <span className="text-slate-600">{message.message}</span>
                    </li>
                  ))}
                {!(tournament.chatMessages || []).length ? <li className="text-slate-400">No messages yet.</li> : null}
              </ol>
              {state.canChat ? <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitChat();
                }}
              >
                <input
                  className="input"
                  value={chatMessage}
                  onChange={(event) => setChatMessage(event.target.value)}
                  placeholder="Say something"
                  aria-label="Chat message"
                  maxLength={500}
                />
                <button type="submit" disabled={!chatMessage.trim()} className="btn-primary min-h-11 disabled:opacity-50" aria-label="Send message">
                  <Send size={15} aria-hidden />
                </button>
              </form> : <p className="text-xs text-slate-500">Only players in this tournament can post here.</p>}
            </section>
          ) : null}

          <section className="tournament-card">
            <h2 className="tournament-card-title mb-2">
              <Info size={15} aria-hidden /> Rules
            </h2>
            {state.maxRounds && tournament.rounds > state.maxRounds ? (
              <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Scheduled for {tournament.rounds} rounds, but {summary.participants} players can only fill {state.maxRounds} without a repeat pairing.
              </p>
            ) : null}
            <p className="text-sm text-slate-600">How the event is played, scored and kept fair. Worth a read before your first game.</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {rules.map((section) => (
                <li key={section.title} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand ring-1 ring-brand/10">
                  {section.title}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setRulesOpen(true)} className="btn-outline mt-3 min-h-11 w-full">
              <BookOpen size={15} aria-hidden /> Read the rules
            </button>
          </section>
          {rulesOpen ? <RulesDialog name={tournament.name || "Tournament"} rules={rules} onClose={() => setRulesOpen(false)} /> : null}
        </aside>
      </div>

      {/* The arbiter's surface: one panel, only for people who can use it. */}
      {state.canManage ? (
        <TournamentAdminPanel
          tournamentId={tournamentId}
          tournament={tournament}
          games={state.games || []}
          standings={standings}
          online={showOnline ? online : undefined}
          pending={pending}
          onAction={runAction}
          onPatch={patchTournament}
          onRefresh={refresh}
          onError={setError}
        />
      ) : null}
    </div>
  );
}

const RANK_BADGES = [
  "bg-gradient-to-br from-accent-200 to-accent-500 text-brand-900 shadow-sm",
  "bg-gradient-to-br from-slate-100 to-slate-300 text-slate-700",
  "bg-gradient-to-br from-orange-100 to-orange-300 text-orange-900",
];

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-sm">
      <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">
        <span className="text-accent" aria-hidden>
          {icon}
        </span>
        {label}
      </dt>
      <dd className="mt-0.5 truncate font-semibold tabular-nums text-white">{value}</dd>
    </div>
  );
}

/** Champion in the middle and raised, as on a real podium. */
function Podium({ standings }: { standings: any[] }) {
  const top = standings.slice(0, 3);
  if (!top.length) return null;
  const order = top.length === 3 ? [1, 0, 2] : top.map((_, index) => index);
  const styles = [
    { block: "h-24 bg-gradient-to-b from-accent-300 to-accent-500 text-brand-900", ring: "ring-accent-400", label: "Champion" },
    { block: "h-16 bg-gradient-to-b from-slate-200 to-slate-300 text-slate-700", ring: "ring-slate-300", label: "Runner-up" },
    { block: "h-12 bg-gradient-to-b from-orange-200 to-orange-300 text-orange-900", ring: "ring-orange-300", label: "Third place" },
  ];
  return (
    <section className="tournament-card overflow-hidden bg-gradient-to-b from-brand-50/70 to-white">
      <h2 className="tournament-card-title mb-4">
        <Trophy size={15} aria-hidden /> Final placings
      </h2>
      <ol className="grid grid-cols-3 items-end gap-2 sm:gap-4">
        {order.map((index) => {
          const entry = top[index];
          const style = styles[index];
          return (
            <li key={entry.playerKey} className="flex min-w-0 flex-col items-center text-center">
              {index === 0 ? <Crown size={22} className="mb-1 text-accent-500" aria-hidden /> : null}
              <span className={`grid h-11 w-11 place-items-center rounded-full bg-white text-base font-bold text-brand ring-4 ${style.ring}`}>
                {String(entry.displayName || "?").trim().charAt(0).toUpperCase()}
              </span>
              <span className="mt-2 w-full truncate text-sm font-semibold text-slate-950">{entry.displayName}</span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">{style.label}</span>
              <span className={`mt-2 flex w-full flex-col items-center justify-center rounded-t-xl ${style.block}`}>
                <span className="text-xl font-bold">{index + 1}</span>
                <span className="text-[11px] font-semibold tabular-nums opacity-80">{entry.points} pts</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The full rules, read in a pop-up rather than as a long column on the page. */
function RulesDialog({ name, rules, onClose }: { name: string; rules: RuleSection[]; onClose: () => void }) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", closeOnEscape);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-dialog-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="relative flex items-start justify-between gap-3 overflow-hidden bg-gradient-to-br from-brand-800 via-brand-600 to-brand-400 px-5 py-5 text-white">
          <div aria-hidden className="tournament-checker pointer-events-none absolute inset-0 opacity-[0.08]" />
          <div className="relative min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">Tournament rules</p>
            <h2 id="rules-dialog-title" className="mt-1 break-words text-lg font-semibold">
              {name}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="relative rounded-full p-1.5 text-white/70 hover:bg-white/15 hover:text-white" aria-label="Close">
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          <TournamentRules sections={rules} />
        </div>
        <div className="flex justify-end border-t border-slate-100 px-5 py-3">
          <button type="button" onClick={onClose} className="btn-primary min-h-11">
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

/** Registration from the portal: the rules first, then one tick and one button. */
function RegisterDialog({
  name,
  late,
  rules,
  pending,
  onCancel,
  onConfirm,
}: {
  name: string;
  late: boolean;
  rules: RuleSection[];
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && onCancel();
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="register-dialog-title"
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="relative flex items-start justify-between gap-3 overflow-hidden bg-gradient-to-br from-brand-800 via-brand-600 to-brand-400 px-5 py-5 text-white">
          <div aria-hidden className="tournament-checker pointer-events-none absolute inset-0 opacity-[0.08]" />
          <div className="relative min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">{late ? "Join now" : "Register"}</p>
            <h2 id="register-dialog-title" className="mt-1 break-words text-lg font-semibold">
              {name}
            </h2>
          </div>
          <button type="button" onClick={onCancel} className="relative rounded-full p-1.5 text-white/70 hover:bg-white/15 hover:text-white" aria-label="Close">
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <p className="mb-3 text-sm text-slate-600">Please read the rules before you register.</p>
          <TournamentRules sections={rules} compact />
        </div>
        <div className="space-y-3 border-t border-slate-100 px-5 py-4">
          <label className="flex items-start gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
            />
            I have read the rules and agree to play by them.
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onCancel} className="btn border border-slate-200 bg-white text-slate-700">
              Not now
            </button>
            <button type="button" disabled={!accepted || pending} onClick={onConfirm} className="btn-primary">
              <Trophy size={15} aria-hidden /> {pending ? "Registering..." : late ? "Join now" : "Register"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
