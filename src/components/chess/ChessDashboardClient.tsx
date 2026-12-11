"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Link2, RefreshCw, Search, ShieldCheck, SlidersHorizontal, TrendingUp, Trophy, Unlink } from "lucide-react";
import { DataPanel, EmptyState, PageHeader, StatCard } from "@/components/common/PageHeader";
import { GAME_DATE_RANGES } from "@/lib/chess/gameListFilter";

type Dashboard = any;
type StudentRow = {
  id: string;
  name: string;
  username: string;
  rapidRating: number | null;
  ratingChange30: number | null;
  games30: number;
  connectionStatus: string;
  syncStatus: string;
};

const periods = [
  ["7d", "7 Days"],
  ["30d", "30 Days"],
  ["3m", "3 Months"],
  ["6m", "6 Months"],
  ["1y", "1 Year"],
  ["all", "All Time"],
];
const timeControls = ["all", "rapid", "blitz", "bullet", "classical", "correspondence"];

export function ChessDashboardClient({ initialDashboard, selectedStudentId, viewerMode }: { initialDashboard: Dashboard; selectedStudentId?: string; viewerMode: "student" | "teacher" | "admin" }) {
  const [dashboard, setDashboard] = useState<Dashboard>(initialDashboard);
  const [period, setPeriod] = useState("all");
  const [platform, setPlatform] = useState("ALL");
  const [timeControl, setTimeControl] = useState("all");
  const [loading, setLoading] = useState(false);
  const [syncingAccountId, setSyncingAccountId] = useState<string | null>(null);
  const [accountForm, setAccountForm] = useState({ chessCom: "", lichess: "" });
  const canManage = viewerMode === "student" || viewerMode === "admin";

  async function reload(next = { period, platform, timeControl }) {
    setLoading(true);
    const params = new URLSearchParams({ period: next.period, platform: next.platform, timeControl: next.timeControl });
    if (selectedStudentId) params.set("studentId", selectedStudentId);
    const response = await fetch(`/api/chess/profile?${params.toString()}`, { cache: "no-store" });
    if (response.ok) setDashboard(await response.json());
    setLoading(false);
  }

  async function linkAccount(platformValue: "CHESS_COM" | "LICHESS", username: string) {
    if (!username.trim()) return;
    setLoading(true);
    const response = await fetch("/api/chess/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: platformValue, username, studentId: selectedStudentId }),
    });
    if (response.ok) {
      await reload();
      setAccountForm({ chessCom: "", lichess: "" });
    } else {
      alert((await response.json().catch(() => ({}))).error || "Could not link account.");
    }
    setLoading(false);
  }

  async function syncNow(accountId: string, full = false) {
    setLoading(true);
    setSyncingAccountId(accountId);
    const response = await fetch("/api/chess/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountId, studentId: selectedStudentId, full }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      alert(body.error || "Could not sync this chess account.");
    } else if (body.status === "COMPLETED") {
      const imported = Number(body.gamesImported || 0);
      const duplicates = Number(body.duplicatesSkipped || 0);
      alert(`Sync completed. Imported ${imported} game${imported === 1 ? "" : "s"} and skipped ${duplicates} duplicate${duplicates === 1 ? "" : "s"}.`);
    } else if (body.status === "SYNCING") {
      alert("A sync is already running for this account. Please try refreshing in a minute.");
    }
    await reload();
    setSyncingAccountId(null);
    setLoading(false);
  }

  async function unlink(accountId: string) {
    setLoading(true);
    const params = new URLSearchParams({ accountId });
    if (selectedStudentId) params.set("studentId", selectedStudentId);
    await fetch(`/api/chess/accounts?${params.toString()}`, { method: "DELETE" });
    await reload();
    setLoading(false);
  }

  const currentRatings = useMemo(() => latestRatings(dashboard.ratingSeries || []), [dashboard.ratingSeries]);

  if (!dashboard.connected) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Player Analytics" title={viewerMode === "student" ? "Track Your Chess Progress" : "Chess Profile Not Connected"} icon={BarChart3} subtitle={viewerMode === "student" ? "Connect the accounts you use to play online. We will collect public games and build your performance dashboard." : `${dashboard.student.name} has not linked a Chess.com or Lichess account yet.`} />
        {canManage ? (
          <AccountLinkPanel accountForm={accountForm} setAccountForm={setAccountForm} onLink={linkAccount} loading={loading} />
        ) : (
          <EmptyState title="No chess accounts connected" description="The student needs to connect their Chess.com or Lichess account before progress analytics can appear." />
        )}
        <GamesSection source="TOURNAMENT" studentId={selectedStudentId} refreshKey="" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <PageHeader eyebrow="Chess Profile" title={dashboard.student.name} icon={ShieldCheck} subtitle={<span>Connected accounts stay tied to this LMS student record. Ratings are shown separately by platform.</span>}>
        <div className="grid gap-2 md:grid-cols-3">
          <select className="input" value={period} onChange={(event) => { setPeriod(event.target.value); void reload({ period: event.target.value, platform, timeControl }); }}>
            {periods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select className="input" value={platform} onChange={(event) => { setPlatform(event.target.value); void reload({ period, platform: event.target.value, timeControl }); }}>
            <option value="ALL">All Accounts</option>
            <option value="CHESS_COM">Chess.com</option>
            <option value="LICHESS">Lichess</option>
          </select>
          <select className="input" value={timeControl} onChange={(event) => { setTimeControl(event.target.value); void reload({ period, platform, timeControl: event.target.value }); }}>
            {timeControls.map((value) => <option key={value} value={value}>{labelFor(value)}</option>)}
          </select>
        </div>
      </PageHeader>

      <SectionNav
        items={[
          ["overview", "Overview"],
          ...(dashboard.accounts.some((account: any) => account.platform === "CHESS_COM") ? [["games-chess_com", "Chess.com"] as [string, string]] : []),
          ...(dashboard.accounts.some((account: any) => account.platform === "LICHESS") ? [["games-lichess", "Lichess"] as [string, string]] : []),
          ["games-tournament", "Tournaments"],
        ]}
      />

      <div id="overview" className="scroll-mt-24" />
      <DataPanel>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            {dashboard.accounts.map((account: any) => (
              <div key={account.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{platformLabel(account.platform)}</div>
                <div className="mt-1 font-semibold text-slate-950">{account.username}</div>
                <div className="mt-2 text-xs text-slate-500">Last sync: {account.lastSyncedAt ? formatRelative(account.lastSyncedAt) : "Not synced yet"}</div>
                {account.lastError && <div className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-xs text-rose-700">{account.lastError}</div>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn-outline inline-flex items-center gap-2" onClick={() => syncNow(account.id)} disabled={loading}>
                    <RefreshCw size={14} className={syncingAccountId === account.id ? "animate-spin" : ""} /> {syncingAccountId === account.id ? "Syncing..." : "Sync"}
                  </button>
                  <button className="btn-outline inline-flex items-center gap-2" onClick={() => syncNow(account.id, true)} disabled={loading}>
                    Full sync
                  </button>
                  {canManage && <button className="btn-outline inline-flex items-center gap-2" onClick={() => unlink(account.id)} disabled={loading}><Unlink size={14} /> Remove</button>}
                </div>
              </div>
            ))}
          </div>
          <div className="grid min-w-[240px] gap-2 rounded-lg border border-brand/10 bg-brand-50 p-3 text-sm">
            {["rapid", "blitz", "bullet"].map((ratingType) => (
              <div key={ratingType} className="flex justify-between gap-3">
                <span className="font-medium text-brand">{labelFor(ratingType)}</span>
                <span className="text-right text-slate-700">{formatRatingPair(currentRatings, ratingType)}</span>
              </div>
            ))}
          </div>
        </div>
      </DataPanel>

      <div className="grid gap-3 md:grid-cols-4">
        <StatCard label="Games" value={dashboard.summary.gamesPlayed} note={gamesNote(dashboard.summary, period)} icon={CalendarDays} />
        <StatCard label="Win Rate" value={`${dashboard.summary.winPercentage}%`} note="Selected range" icon={TrendingUp} tone="green" />
        <StatCard label="Active Days" value={dashboard.heatmapSummary.activeDays} note={`${dashboard.heatmapSummary.gamesThisMonth} games this month`} icon={BarChart3} tone="blue" />
        <StatCard label="Current Form" value={dashboard.form.last10.join(" ") || "-"} note={dashboard.form.currentStreak || "No streak"} icon={RefreshCw} tone="amber" />
      </div>

      {dashboard.coachInsights.length > 0 && (
        <DataPanel title="Coach Insight" subtitle="Only shown when there is enough calculated data" icon={ShieldCheck}>
          <div className="grid gap-3 md:grid-cols-4">
            {dashboard.coachInsights.map((item: any) => (
              <div key={item.label} className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{item.label}</div>
                <div className="mt-1 font-semibold text-slate-950">{item.value}</div>
                <div className="mt-1 text-xs text-slate-500">{item.note}</div>
              </div>
            ))}
          </div>
        </DataPanel>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <RatingChart series={dashboard.ratingSeries || []} />
        <ActivityHeatmap days={dashboard.heatmap || []} summary={dashboard.heatmapSummary} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ResultsPanel summary={dashboard.summary} />
        <OpponentPanel data={dashboard.opponentAnalytics} form={dashboard.form} />
      </div>

      <OpeningPanel openings={dashboard.openings} />
      {(["CHESS_COM", "LICHESS"] as const).filter((source) => dashboard.accounts.some((account: any) => account.platform === source)).map((source) => (
        <GamesSection key={source} source={source} studentId={selectedStudentId} refreshKey={(dashboard.accounts || []).map((account: any) => `${account.id}:${account.lastSyncedAt || ""}`).join("|")} />
      ))}
      <GamesSection source="TOURNAMENT" studentId={selectedStudentId} refreshKey="" />
    </div>
  );
}

export function StudentSelectorClient({ students, mode }: { students: StudentRow[]; mode: "teacher" | "admin" }) {
  const [query, setQuery] = useState("");
  const filtered = students.filter((student) => `${student.name} ${student.username} ${student.connectionStatus}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="space-y-4">
      <PageHeader eyebrow={mode === "teacher" ? "My Students" : "Player Analytics"} title={mode === "teacher" ? "My Students" : "Select Student"} icon={Search} subtitle={mode === "teacher" ? "Only students assigned to you appear here." : "Search active students and open their chess progress profile."}>
        <input className="input" placeholder="Search students..." value={query} onChange={(event) => setQuery(event.target.value)} />
      </PageHeader>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((student) => (
          <a key={student.id} href={`${mode === "teacher" ? "/instructor/students" : "/admin/player-analytics"}?studentId=${student.id}`} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand/30 hover:shadow-md">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-950">{student.name}</div>
                <div className="text-xs text-slate-500">{student.connectionStatus}</div>
              </div>
              <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${student.syncStatus === "FAILED" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{student.syncStatus}</span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <Metric label="Rapid" value={student.rapidRating || "-"} />
              <Metric label="30d" value={student.ratingChange30 === null ? "-" : signed(student.ratingChange30)} />
              <Metric label="Games" value={student.games30} />
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand">View Progress <ExternalLink size={12} /></div>
          </a>
        ))}
      </div>
      {!filtered.length && <EmptyState title="No students found" description="Try another search or clear the filter." />}
    </div>
  );
}

function AccountLinkPanel({ accountForm, setAccountForm, onLink, loading }: any) {
  return (
    <DataPanel title="Connect accounts" icon={Link2}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="font-semibold text-slate-950">Lichess</div>
          <input className="input mt-3" placeholder="Lichess username" value={accountForm.lichess} onChange={(event) => setAccountForm({ ...accountForm, lichess: event.target.value })} />
          <button className="btn-primary mt-3" disabled={loading} onClick={() => onLink("LICHESS", accountForm.lichess)}>Connect Lichess</button>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="font-semibold text-slate-950">Chess.com</div>
          <input className="input mt-3" placeholder="Chess.com username" value={accountForm.chessCom} onChange={(event) => setAccountForm({ ...accountForm, chessCom: event.target.value })} />
          <button className="btn-primary mt-3" disabled={loading} onClick={() => onLink("CHESS_COM", accountForm.chessCom)}>Link Chess.com</button>
        </div>
      </div>
    </DataPanel>
  );
}

function RatingChart({ series }: { series: any[] }) {
  const [ratingType, setRatingType] = useState("rapid");
  const filtered = series.filter((point) => point.ratingType === ratingType);
  const min = Math.min(...filtered.map((point) => point.rating), 0);
  const max = Math.max(...filtered.map((point) => point.rating), 1);
  const grouped = ["CHESS_COM", "LICHESS"].map((platform) => ({ platform, points: filtered.filter((point) => point.platform === platform) }));
  return (
    <DataPanel title="Rating Progress" subtitle="Platform ratings stay separate" icon={TrendingUp} action={<select className="input h-9" value={ratingType} onChange={(event) => setRatingType(event.target.value)}>{["rapid", "blitz", "bullet", "classical"].map((value) => <option key={value} value={value}>{labelFor(value)}</option>)}</select>}>
      <div className="h-72 rounded-lg bg-slate-50 p-3">
        {filtered.length < 1 ? <EmptyState title="No rating snapshots yet" description="Sync an account to begin rating history." className="h-full min-h-0" /> : (
          <svg viewBox="0 0 640 260" className="h-full w-full" role="img" aria-label="Rating progress chart">
            {[0, 1, 2, 3].map((line) => <line key={line} x1="36" x2="620" y1={30 + line * 55} y2={30 + line * 55} stroke="#e2e8f0" />)}
            {grouped.map((group) => <polyline key={group.platform} fill="none" stroke={group.platform === "CHESS_COM" ? "#7c3aed" : "#059669"} strokeWidth="3" points={pointsFor(group.points, min, max)} />)}
            {grouped.map((group) => group.points.map((point: any, index: number) => <circle key={`${group.platform}-${point.id}`} cx={xFor(index, group.points.length)} cy={yFor(point.rating, min, max)} r="4" fill={group.platform === "CHESS_COM" ? "#7c3aed" : "#059669"}><title>{`${platformLabel(point.platform)} ${labelFor(point.ratingType)} ${point.rating} on ${formatDate(point.recordedAt)}`}</title></circle>))}
          </svg>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
        <span className="font-semibold text-purple-700">Chess.com {labelFor(ratingType)}</span>
        <span className="font-semibold text-emerald-700">Lichess {labelFor(ratingType)}</span>
        <span>High {max || "-"}</span>
        <span>Low {min || "-"}</span>
      </div>
    </DataPanel>
  );
}

function ActivityHeatmap({ days, summary }: { days: any[]; summary: any }) {
  const map = new Map(days.map((day) => [day.date, day.count]));
  const today = new Date();
  const cells = Array.from({ length: 365 }, (_, index) => {
    const date = new Date(today.getTime() - (364 - index) * 24 * 60 * 60 * 1000);
    const key = date.toISOString().slice(0, 10);
    return { date: key, count: map.get(key) || 0 };
  });
  return (
    <DataPanel title="Games Played" subtitle={`${summary.longestActiveStreak} day longest streak`} icon={CalendarDays}>
      <div className="grid grid-cols-[repeat(31,minmax(0,1fr))] gap-1 rounded-lg bg-slate-50 p-3">
        {cells.map((cell) => <span key={cell.date} title={`${cell.date}: ${cell.count} games`} className={`aspect-square rounded-sm ${heatColor(cell.count)}`} />)}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
        <Metric label="This Month" value={summary.gamesThisMonth} />
        <Metric label="Active Days" value={summary.activeDays} />
        <Metric label="Avg / Day" value={summary.averageGamesPerDay} />
        <Metric label="Current Streak" value={summary.currentStreak} />
      </div>
    </DataPanel>
  );
}

function ResultsPanel({ summary }: { summary: any }) {
  return (
    <DataPanel title="Results Analytics" icon={BarChart3}>
      <div className="grid gap-2 sm:grid-cols-3">
        <Metric label="Wins" value={`${summary.wins} (${summary.winPercentage}%)`} />
        <Metric label="Draws" value={summary.draws} />
        <Metric label="Losses" value={summary.losses} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Metric label="As White" value={`${summary.byColor.white.wins}W / ${summary.byColor.white.draws}D / ${summary.byColor.white.losses}L`} />
        <Metric label="As Black" value={`${summary.byColor.black.wins}W / ${summary.byColor.black.draws}D / ${summary.byColor.black.losses}L`} />
      </div>
    </DataPanel>
  );
}

function OpponentPanel({ data, form }: { data: any; form: any }) {
  return (
    <DataPanel title="Opponent & Form" icon={TrendingUp}>
      <div className="grid gap-2 sm:grid-cols-2">
        <Metric label="Average Opponent" value={data.averageOpponent || "-"} />
        <Metric label="Average Length" value={`${form.last25.averageGameLength || 0} moves`} />
        <Metric label="100+ Below" value={`${data.weaker.winPercentage}% from ${data.weaker.games}`} />
        <Metric label="+/- 100" value={`${data.similar.winPercentage}% from ${data.similar.games}`} />
        <Metric label="100+ Above" value={`${data.stronger.winPercentage}% from ${data.stronger.games}`} />
        <Metric label="Last 25 Rating" value={signed(form.last25.ratingChange || 0)} />
      </div>
    </DataPanel>
  );
}

function OpeningPanel({ openings }: { openings: any }) {
  return (
    <DataPanel title="Opening Performance" subtitle="Rows become meaningful after 5 games" icon={BarChart3}>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Opening</th><th>Colour</th><th>Games</th><th>Win %</th><th>Draw %</th><th>Loss %</th><th>Avg Opp</th></tr></thead>
          <tbody>
            {openings.rows.slice(0, 12).map((row: any) => (
              <tr key={`${row.opening}-${row.color}`} className="border-t border-slate-100">
                <td className="px-3 py-2 font-medium text-slate-950">{row.opening}<div className="text-xs text-slate-500">{row.eco || "No ECO"}{!row.meaningful ? " · small sample" : ""}</div></td>
                <td>{labelFor(row.color)}</td><td>{row.games}</td><td>{row.winPercentage}%</td><td>{row.drawPercentage}%</td><td>{row.lossPercentage}%</td><td>{row.averageOpponent || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!openings.rows.length && <EmptyState title="No opening data yet" description="Imported PGNs need opening/ECO tags before this panel can calculate trends." />}
      </div>
    </DataPanel>
  );
}

const GAME_PAGE_SIZE = 25;

type GameSource = "CHESS_COM" | "LICHESS" | "TOURNAMENT";

const SECTION_TEXT: Record<GameSource, { title: string; subtitle: string; empty: string }> = {
  CHESS_COM: { title: "Chess.com Games", subtitle: "Every game from the linked Chess.com account. Open Review to go through any game move by move.", empty: "Use Sync on the Chess.com account to import games." },
  LICHESS: { title: "Lichess Games", subtitle: "Every game from the linked Lichess account. Open Review to go through any game move by move.", empty: "Use Sync on the Lichess account to import games." },
  TOURNAMENT: { title: "Envision Tournament Games", subtitle: "Games played in the academy's own tournaments. Open Review to go through any game move by move.", empty: "Games from academy tournaments appear here once they are played." },
};

/**
 * One source's games - a platform account, or our own tournaments - newest
 * first, with day-wise filters (Today, Yesterday, Last 7 days, ... or picked
 * dates) and paging. The profile shows one section per source.
 */
function GamesSection({ source, studentId, refreshKey }: { source: GameSource; studentId?: string; refreshKey: string }) {
  const isTournament = source === "TOURNAMENT";
  const text = SECTION_TEXT[source];
  const [filters, setFilters] = useState({ range: "all", from: "", to: "", tournamentId: "all", timeControl: "all", result: "all", color: "all", opponent: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ games: any[]; total: number; pages: number; tally: { win: number; draw: number; loss: number }; tournaments?: Array<{ id: string; name: string }> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (filters.range === "custom" && !filters.from && !filters.to) return; // wait for a date
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setFailed(false);
      const params = new URLSearchParams({ page: String(page), limit: String(GAME_PAGE_SIZE), range: filters.range });
      if (filters.range === "custom") {
        if (filters.from) params.set("from", filters.from);
        if (filters.to) params.set("to", filters.to);
      }
      if (!isTournament) params.set("platform", source);
      if (isTournament && filters.tournamentId !== "all") params.set("tournamentId", filters.tournamentId);
      if (filters.timeControl !== "all") params.set("timeControl", filters.timeControl);
      if (filters.result !== "all") params.set("result", filters.result);
      if (filters.color !== "all") params.set("color", filters.color);
      if (filters.opponent.trim()) params.set("opponent", filters.opponent.trim());
      if (studentId) params.set("studentId", studentId);
      try {
        const response = await fetch(`/api/chess/${isTournament ? "tournament-games" : "games"}?${params.toString()}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("load failed");
        setData(await response.json());
      } catch (error) {
        if ((error as Error).name !== "AbortError") setFailed(true);
      }
      if (!controller.signal.aborted) setLoading(false);
    }, filters.opponent ? 300 : 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [filters, page, studentId, refreshKey, isTournament, source]);

  function update(patch: Partial<typeof filters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  }

  const games = data?.games || [];
  const total = data?.total || 0;
  const first = total ? (page - 1) * GAME_PAGE_SIZE + 1 : 0;
  const last = Math.min(total, page * GAME_PAGE_SIZE);
  const activeFilters = [filters.tournamentId !== "all", filters.timeControl !== "all", filters.result !== "all", filters.color !== "all", Boolean(filters.opponent.trim())].filter(Boolean).length;
  const reviewHref = (game: any) => `/chess-profile/games/${game.id}${studentId ? `?studentId=${studentId}` : ""}`;
  const externalHref = (game: any) => (isTournament ? `/tournaments/${game.tournamentId}/games/${game.id}` : game.gameUrl);

  return (
    <section id={`games-${source.toLowerCase()}`} className="scroll-mt-24">
      <DataPanel title={text.title} subtitle={text.subtitle} icon={isTournament ? Trophy : CalendarDays}>
        {/* Day ranges: one swipeable row on phones, wrapping on wider screens. */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
          {GAME_DATE_RANGES.map(([value, label]) => (
            <button
              key={value}
              onClick={() => update({ range: value })}
              className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${filters.range === value ? "bg-brand text-white shadow-sm" : "bg-brand-50 text-brand hover:bg-brand-100"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {filters.range === "custom" && (
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:flex sm:items-center">
            <label className="grid gap-1 text-xs font-semibold text-slate-500 sm:flex sm:items-center sm:gap-2">From <input type="date" className="input h-10" value={filters.from} max={filters.to || undefined} onChange={(event) => update({ from: event.target.value })} /></label>
            <label className="grid gap-1 text-xs font-semibold text-slate-500 sm:flex sm:items-center sm:gap-2">To <input type="date" className="input h-10" value={filters.to} min={filters.from || undefined} onChange={(event) => update({ to: event.target.value })} /></label>
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 md:hidden">
          <input className="input h-10 flex-1" placeholder="Search opponent..." value={filters.opponent} onChange={(event) => update({ opponent: event.target.value })} />
          <button className={`relative inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold ${showFilters ? "border-brand bg-brand text-white" : "border-slate-200 bg-white text-brand"}`} onClick={() => setShowFilters((value) => !value)} aria-expanded={showFilters}>
            <SlidersHorizontal size={15} /> Filters
            {activeFilters - (filters.opponent.trim() ? 1 : 0) > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-black text-brand">{activeFilters - (filters.opponent.trim() ? 1 : 0)}</span>}
          </button>
        </div>
        <div className={`mt-3 gap-2 ${showFilters ? "grid grid-cols-2" : "hidden"} md:grid ${isTournament ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
          {isTournament && (
            <select className="input h-10 col-span-2 md:col-span-1" value={filters.tournamentId} onChange={(event) => update({ tournamentId: event.target.value })}>
              <option value="all">All tournaments</option>
              {(data?.tournaments || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          )}
          <select className="input h-10" value={filters.timeControl} onChange={(event) => update({ timeControl: event.target.value })}>
            {timeControls.filter((value) => !isTournament || value !== "correspondence").map((value) => <option key={value} value={value}>{value === "all" ? "All time controls" : labelFor(value)}</option>)}
          </select>
          <select className="input h-10" value={filters.result} onChange={(event) => update({ result: event.target.value })}>
            <option value="all">All results</option>
            <option value="win">Wins</option>
            <option value="draw">Draws</option>
            <option value="loss">Losses</option>
          </select>
          <select className="input h-10" value={filters.color} onChange={(event) => update({ color: event.target.value })}>
            <option value="all">Both colours</option>
            <option value="white">As White</option>
            <option value="black">As Black</option>
          </select>
          <input className="input hidden h-10 md:block" placeholder="Search opponent..." value={filters.opponent} onChange={(event) => update({ opponent: event.target.value })} />
          {activeFilters > 0 && (
            <button className="col-span-2 text-left text-xs font-semibold text-brand hover:underline md:col-span-full" onClick={() => update({ tournamentId: "all", timeControl: "all", result: "all", color: "all", opponent: "" })}>Clear filters</button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-bold text-slate-950">{total} game{total === 1 ? "" : "s"}</span>
          {data && total > 0 && (
            <span className="flex gap-1 text-xs font-bold">
              <span className="rounded-md bg-brand-50 px-2 py-0.5 text-brand">{data.tally.win}W</span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">{data.tally.draw}D</span>
              <span className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-700">{data.tally.loss}L</span>
            </span>
          )}
          {loading && <span className="inline-flex items-center gap-1 text-xs text-slate-500"><RefreshCw size={12} className="animate-spin" /> Loading</span>}
        </div>

        <div className={`mt-2 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {/* Phones and small tablets: one tappable card per game. */}
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 md:hidden">
            {games.map((game) => (
              <li key={game.id}>
                <a href={reviewHref(game)} className="flex items-center gap-3 bg-white px-3 py-3 active:bg-brand-50">
                  <ResultChip result={game.result} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate font-semibold text-slate-950">{game.opponentUsername}</span>
                      <span className="shrink-0 text-xs text-slate-500">{game.opponentRating || ""}</span>
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {isTournament ? `${game.tournamentName}${game.roundNumber ? ` · R${game.roundNumber}` : ""}` : game.opening} · {labelFor(game.timeControlCategory || "")}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{formatDate(game.playedAt)}, {formatTime(game.playedAt)}</span>
                      <span className={`h-2.5 w-2.5 rounded-sm border border-slate-300 ${game.studentColor === "white" ? "bg-white" : "bg-slate-800"}`} title={`Played as ${game.studentColor}`} />
                      {game.ratingChange ? <span className={`font-bold ${Number(game.ratingChange) >= 0 ? "text-brand" : "text-rose-600"}`}>{signed(game.ratingChange)}</span> : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {game.reviewAccuracy !== null && game.reviewAccuracy !== undefined
                      ? <span className="rounded-md bg-brand px-2 py-1 text-xs font-black text-white">{Number(game.reviewAccuracy).toFixed(1)}%</span>
                      : <span className="rounded-md bg-accent px-2 py-1 text-xs font-bold text-brand">Review</span>}
                    <ChevronRight size={16} className="text-slate-300" />
                  </div>
                </a>
              </li>
            ))}
          </ul>

          {/* Laptops and desktops: a table where the whole row opens the review. */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Result</th><th>Opponent</th><th>Rating</th><th>{isTournament ? "Tournament" : "Opening"}</th><th className="hidden lg:table-cell">{isTournament ? "Time control" : "Moves"}</th><th>Date</th><th className="text-right">Review</th><th className="w-8"></th></tr></thead>
              <tbody>
                {games.map((game) => (
                  <tr key={game.id} className="group cursor-pointer border-t border-slate-100 hover:bg-brand-50/60" onClick={(event) => { if (!(event.target as HTMLElement).closest("a")) window.location.href = reviewHref(game); }}>
                    <td className="px-3 py-2.5"><ResultChip result={game.result} /></td>
                    <td className="font-medium text-slate-950">{game.opponentUsername}<div className="text-xs font-normal text-slate-500">As {game.studentColor}</div></td>
                    <td>{game.studentRating || "-"} <span className={Number(game.ratingChange) >= 0 ? "text-brand" : "text-rose-600"}>{game.ratingChange ? signed(game.ratingChange) : ""}</span><div className="text-xs text-slate-500">Opp {game.opponentRating || "-"}</div></td>
                    {isTournament
                      ? <td>{game.tournamentName}<div className="text-xs text-slate-500">{game.source === "arena" ? "Arena" : "Swiss"}{game.roundNumber ? ` · Round ${game.roundNumber}` : ""}</div></td>
                      : <td>{game.opening}<div className="text-xs text-slate-500">{game.eco}{game.eco ? " · " : ""}{labelFor(game.timeControlCategory || "")}</div></td>}
                    <td className="hidden lg:table-cell">{isTournament ? <>{game.timeControl}<div className="text-xs text-slate-500">{labelFor(game.timeControlCategory || "")} · {game.moveCount} moves</div></> : game.moveCount || "-"}</td>
                    <td className="whitespace-nowrap">{formatDate(game.playedAt)}<div className="text-xs text-slate-500">{formatTime(game.playedAt)}</div></td>
                    <td className="text-right">
                      <a className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600" href={reviewHref(game)}>
                        {game.reviewAccuracy !== null && game.reviewAccuracy !== undefined ? `${Number(game.reviewAccuracy).toFixed(1)}% · Review` : "Review"}
                      </a>
                    </td>
                    <td className="pl-2 pr-3">{externalHref(game) && <a className="text-slate-400 hover:text-brand" href={externalHref(game)} target="_blank" rel="noreferrer" aria-label={isTournament ? "Open in the tournament" : "Open on the platform"} title={isTournament ? "Open in the tournament" : "Open on the platform"}><ExternalLink size={15} /></a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!loading && failed && <EmptyState title="Could not load games" description="Check your connection and try again." />}
          {!loading && !failed && !games.length && (
            filters.range === "all" && activeFilters === 0
              ? <EmptyState title={isTournament ? "No tournament games yet" : "No games imported yet"} description={text.empty} />
              : <EmptyState title="No games match these filters" description="Try a longer date range or clear a filter." />
          )}
        </div>

        {total > GAME_PAGE_SIZE && (
          <div className="mt-3 flex items-center justify-between gap-2 text-sm">
            <button className="btn-outline inline-flex h-10 items-center gap-1" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} /> Newer</button>
            <span className="text-center text-xs text-slate-500">{first}-{last} of {total}</span>
            <button className="btn-outline inline-flex h-10 items-center gap-1" disabled={page >= (data?.pages || 1) || loading} onClick={() => setPage((value) => value + 1)}>Older <ChevronRight size={15} /></button>
          </div>
        )}
      </DataPanel>
    </section>
  );
}

/**
 * Jump bar for the long profile page. From md up the dashboard shell scrolls
 * an inner <main>, so `sticky` pins it to the top there. On phones the whole
 * document scrolls but <main> still has overflow set, which stops `sticky`
 * from ever engaging - so phones get it as a floating bar at the bottom.
 */
function SectionNav({ items }: { items: Array<[string, string]> }) {
  const [active, setActive] = useState(items[0]?.[0]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" }
    );
    for (const [id] of items) {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [items]);
  return (
    <nav className="fixed inset-x-3 bottom-3 z-30 rounded-2xl border border-brand/15 bg-white/95 p-1.5 shadow-[0_8px_30px_rgba(90,19,114,0.25)] backdrop-blur md:sticky md:inset-x-auto md:bottom-auto md:top-0 md:z-20 md:-mx-1 md:rounded-xl md:shadow-sm" aria-label="Profile sections">
      <div className="flex gap-0.5 md:gap-1 md:overflow-x-auto md:[scrollbar-width:none]">
        {items.map(([id, label]) => (
          <button
            key={id}
            onClick={() => { setActive(id); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
            className={`min-w-0 flex-1 whitespace-nowrap rounded-xl px-1.5 py-2.5 text-[13px] font-semibold transition md:flex-none md:shrink-0 md:rounded-lg md:px-4 md:py-2 md:text-sm ${active === id ? "bg-brand text-white shadow" : "text-brand hover:bg-brand-50"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function ResultChip({ result }: { result: string }) {
  const style = result === "win" ? "bg-brand text-white" : result === "draw" ? "bg-slate-200 text-slate-700" : "bg-rose-100 text-rose-700";
  return <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black ${style}`} title={result === "win" ? "Won" : result === "draw" ? "Draw" : "Lost"}>{resultText(result)}</span>;
}

function Metric({ label, value }: { label: string; value: any }) {
  return <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">{label}</div><div className="mt-1 font-semibold text-slate-950">{value}</div></div>;
}

function gamesNote(summary: any, period: string) {
  const resultText = `${summary.wins}W / ${summary.draws}D / ${summary.losses}L`;
  const total = Number(summary.totalImportedGames || 0);
  if (period !== "all" && total > Number(summary.gamesPlayed || 0)) {
    return `${resultText} · ${total} imported all time`;
  }
  return resultText;
}

function latestRatings(series: any[]) {
  const map = new Map<string, any>();
  for (const point of series) map.set(`${point.platform}:${point.ratingType}`, point);
  return map;
}

function formatRatingPair(map: Map<string, any>, type: string) {
  const cc = map.get(`CHESS_COM:${type}`)?.rating;
  const li = map.get(`LICHESS:${type}`)?.rating;
  return [cc ? `Chess.com ${cc}` : null, li ? `Lichess ${li}` : null].filter(Boolean).join(" · ") || "-";
}

function pointsFor(points: any[], min: number, max: number) {
  return points.map((point, index) => `${xFor(index, points.length)},${yFor(point.rating, min, max)}`).join(" ");
}

function xFor(index: number, length: number) {
  return 36 + (length <= 1 ? 0 : (index / (length - 1)) * 584);
}

function yFor(value: number, min: number, max: number) {
  const span = Math.max(1, max - min);
  return 230 - ((value - min) / span) * 200;
}

function heatColor(count: number) {
  if (!count) return "bg-slate-200";
  if (count < 3) return "bg-emerald-200";
  if (count < 6) return "bg-emerald-400";
  if (count < 12) return "bg-emerald-600";
  return "bg-emerald-800";
}

function platformLabel(platform: string) {
  return platform === "CHESS_COM" ? "Chess.com" : platform === "LICHESS" ? "Lichess" : platform;
}

function labelFor(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function signed(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

function resultText(result: string) {
  return result === "win" ? "W" : result === "draw" ? "D" : "L";
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(value));
}

function formatRelative(value: string) {
  const diff = Date.now() - new Date(value).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} hr ago`;
  return formatDate(value);
}
