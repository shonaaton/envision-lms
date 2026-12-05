import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download, Eye, History, Swords } from "lucide-react";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Tournament } from "@/models/Tournament";
import { TournamentGame } from "@/models/TournamentGame";
import { inactiveStudentMessage, isCurrentStudent } from "@/lib/studentAccess";
import { canReviewAllGames, memberCanViewTournament } from "@/lib/tournament/reviewAccess";
import { playerKeyForUser } from "@/lib/tournamentEngine";
import { isExportableGame } from "@/lib/tournament/gamePgn";
import { formatAcademyDateTime } from "@/lib/academyTime";
import { GamesPlayerFilter } from "@/components/tournaments/GamesPlayerFilter";

export const dynamic = "force-dynamic";

const TERMINATION: Record<string, string> = {
  checkmate: "Checkmate",
  stalemate: "Stalemate",
  repetition: "Repetition",
  fifty_moves: "50-move rule",
  insufficient_material: "Insufficient material",
  timeout: "Time",
  resign: "Resignation",
  draw_agreement: "Agreed draw",
  bye: "Bye",
  manual: "Arbiter",
  abandoned: "Not started",
  forfeit: "Forfeit",
  ongoing: "Playing",
};

function ResultPill({ game }: { game: any }) {
  if (game.status === "active") {
    return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-600/20">Live</span>;
  }
  if (game.status === "aborted") return <span className="text-xs font-semibold text-slate-400">Aborted</span>;
  const label = game.result === "1/2-1/2" ? "½-½" : game.result || "*";
  return <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-bold tabular-nums text-brand ring-1 ring-brand/10">{label}</span>;
}

/**
 * Every game of a tournament, for replay and PGN download.
 *
 * Staff (admin, sub-admin, coach) see and export everything; a player sees the
 * whole list too - any board in the event can be watched - but downloads only
 * their own games.
 */
export default async function TournamentGamesPage({ params, searchParams }: { params: { id: string }; searchParams: { player?: string } }) {
  const session = await auth();
  const role = String((session?.user as any)?.role || "");
  const userId = String((session?.user as any)?.id || "");
  await dbConnect();
  const tournament: any = await Tournament.findById(params.id).select("name type status startAt participants access").lean();
  if (!tournament) redirect("/tournaments");
  if (role === "student" && !(await isCurrentStudent(userId))) {
    return <div className="p-6 text-slate-950">{inactiveStudentMessage}</div>;
  }
  if (!memberCanViewTournament(role, userId, tournament)) return <div className="p-6">You do not have access to this tournament.</div>;

  const staff = canReviewAllGames(role);
  const myKey = userId ? playerKeyForUser(userId) : "";
  const games: any[] = await TournamentGame.find({ tournament: params.id })
    .select("roundNumber tableNumber whiteName blackName whiteKey blackKey whiteRating blackRating result status termination moveHistorySAN startedAt createdAt")
    .sort({ roundNumber: 1, startedAt: 1, tableNumber: 1 })
    .lean();

  const playerMap = new Map<string, string>();
  for (const game of games) {
    if (game.whiteKey) playerMap.set(game.whiteKey, game.whiteName || "?");
    if (game.blackKey) playerMap.set(game.blackKey, game.blackName || "?");
  }
  const players = Array.from(playerMap, ([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name));
  const selected = searchParams.player && playerMap.has(searchParams.player) ? searchParams.player : "";
  const shown = selected ? games.filter((game) => game.whiteKey === selected || game.blackKey === selected) : games;
  const exportable = shown.filter(isExportableGame).length;

  const pgnBase = `/api/tournaments/${params.id}/games/pgn`;
  const iPlayed = Boolean(myKey && playerMap.has(myKey));
  const selectedName = selected ? playerMap.get(selected) : "";

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <header className="tournament-hero px-5 py-5 sm:px-7 sm:py-6">
        <div aria-hidden className="tournament-checker pointer-events-none absolute inset-0 opacity-[0.07]" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <Link href={`/tournaments/${params.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-white/70 hover:text-white">
              <ArrowLeft size={13} aria-hidden /> {tournament.name}
            </Link>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
              <History size={22} className="text-accent" aria-hidden /> Games &amp; replays
            </h1>
            <p className="mt-1 text-sm text-white/75">
              {games.length} game{games.length === 1 ? "" : "s"} from {players.length} player{players.length === 1 ? "" : "s"}. Open any game to step through it move by move.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {staff ? (
              <a href={pgnBase} className="btn-accent min-h-11">
                <Download size={15} aria-hidden /> All games PGN
              </a>
            ) : null}
            {!staff && iPlayed ? (
              <a href={`${pgnBase}?player=${encodeURIComponent(myKey)}`} className="btn-accent min-h-11">
                <Download size={15} aria-hidden /> My games PGN
              </a>
            ) : null}
          </div>
        </div>
      </header>

      <section className="tournament-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <GamesPlayerFilter players={players} value={selected} />
            {selected ? (
              <Link href={`/tournaments/${params.id}/games`} className="btn-ghost min-h-11 text-xs">
                Clear
              </Link>
            ) : null}
          </div>
          {selected && (staff || selected === myKey) && exportable ? (
            <a href={`${pgnBase}?player=${encodeURIComponent(selected)}`} className="btn-primary min-h-11">
              <Download size={15} aria-hidden /> {selectedName}&apos;s games PGN ({exportable})
            </a>
          ) : null}
        </div>

        {shown.length ? (
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-[0.1em] text-slate-400">
                  <th scope="col" className="px-2 py-2 font-bold">{tournament.type === "arena" ? "Time" : "Rd"}</th>
                  <th scope="col" className="px-2 py-2 font-bold">White</th>
                  <th scope="col" className="px-2 py-2 text-center font-bold">Result</th>
                  <th scope="col" className="px-2 py-2 font-bold">Black</th>
                  <th scope="col" className="px-2 py-2 font-bold">Ending</th>
                  <th scope="col" className="px-2 py-2 text-right font-bold">Moves</th>
                  <th scope="col" className="px-2 py-2"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((game) => {
                  const plies = game.moveHistorySAN?.length || 0;
                  const mine = myKey && (game.whiteKey === myKey || game.blackKey === myKey);
                  const whiteWon = game.result === "1-0";
                  const blackWon = game.result === "0-1";
                  return (
                    <tr key={String(game._id)} className={mine ? "bg-accent-50/60" : "hover:bg-brand-50/40"}>
                      <td className="whitespace-nowrap px-2 py-2.5 text-xs tabular-nums text-slate-400">
                        {tournament.type === "arena"
                          ? formatAcademyDateTime(game.startedAt || game.createdAt, { year: undefined, month: undefined, day: undefined })
                          : `R${game.roundNumber || "-"}${game.tableNumber ? ` · B${game.tableNumber}` : ""}`}
                      </td>
                      <td className={`max-w-[12rem] truncate px-2 py-2.5 ${whiteWon ? "font-semibold text-slate-950" : "text-slate-700"}`}>
                        <span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm border border-slate-300 bg-white align-middle" />
                        {game.whiteName}
                        {game.whiteRating ? <span className="ml-1 text-xs text-slate-400">{game.whiteRating}</span> : null}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <ResultPill game={game} />
                      </td>
                      <td className={`max-w-[12rem] truncate px-2 py-2.5 ${blackWon ? "font-semibold text-slate-950" : "text-slate-700"}`}>
                        <span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-slate-800 align-middle" />
                        {game.blackName || "Bye"}
                        {game.blackRating ? <span className="ml-1 text-xs text-slate-400">{game.blackRating}</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-xs text-slate-500">{TERMINATION[String(game.termination)] || "-"}</td>
                      <td className="px-2 py-2.5 text-right text-xs tabular-nums text-slate-500">{plies ? Math.ceil(plies / 2) : "-"}</td>
                      <td className="px-2 py-2.5 text-right">
                        {game.termination !== "bye" ? (
                          <Link
                            href={`/tournaments/${params.id}/games/${game._id}`}
                            className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-brand hover:bg-brand-50"
                          >
                            {game.status === "active" ? <Eye size={13} aria-hidden /> : <History size={13} aria-hidden />}
                            {game.status === "active" ? "Watch" : "Replay"}
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center">
            <Swords size={26} className="mx-auto text-brand-200" aria-hidden />
            <p className="mt-2 text-sm text-slate-500">No games yet. They appear here as soon as the first board starts.</p>
          </div>
        )}
      </section>
    </div>
  );
}
