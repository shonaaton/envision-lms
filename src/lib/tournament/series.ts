import { dbConnect } from "@/lib/db";
import { formatAcademyDateTime } from "@/lib/academyTime";
import { Tournament } from "@/models/Tournament";
import { TournamentSeries } from "@/models/TournamentSeries";
import { CURRENT_RULES_VERSION } from "@/lib/tournament/scoring";
import { resolveTournamentAccess, type TournamentAccessInput } from "@/lib/tournament/accessUsers";
import { describeSeriesRule, nextSeriesStart, seriesCreateAt, seriesEventIsDue, type SeriesRule } from "@/lib/tournament/seriesSchedule";
import { raiseTournamentMessageTasks } from "@/lib/tasks/taskTriggers";
import { recordActivity } from "@/lib/activity";
import { forgetCachedTournaments } from "@/lib/popups/popupService";

/**
 * Recurring tournaments. The create form makes the first event and a
 * TournamentSeries; `processDueTournamentSeries` (hourly) creates each later
 * event SERIES_LEAD_DAYS (3) before it starts, copying the latest event.
 * Every event gets Saptarshi's three message tasks, like a hand-made one.
 */

// The hourly job reaches this file from instrumentation.ts, which is also
// compiled for Edge, where a static `import "crypto"` breaks dev and the build.
function randomBytes(size: number): Buffer {
  return eval("require")("crypto").randomBytes(size);
}

// en-IN picks the format, not the timezone. The name is stamped into the
// tournament permanently, so it has to be the same academy time the schedule shows.
export function tournamentDatedName(name: string, date: Date) {
  const day = formatAcademyDateTime(date, { day: "2-digit", month: "long", year: "numeric", hour: undefined, minute: undefined });
  const time = formatAcademyDateTime(date, { day: undefined, month: undefined, year: undefined, hour: "numeric", minute: "2-digit" });
  return `${name} - ${day} - ${time}`;
}

function ruleOf(series: any): SeriesRule {
  return {
    daily: Boolean(series.daily),
    days: (series.days || []).map(Number),
    timeOfDay: String(series.timeOfDay),
    untilDateKey: series.untilDateKey || null,
    maxCount: series.maxCount || null,
  };
}

export async function createTournamentSeries(input: {
  firstTournament: any;
  name: string;
  rule: SeriesRule;
  accessInput: TournamentAccessInput;
  initialStatus: string;
  inviteExpiryOffsetMs: number | null;
  createdBy: string;
}) {
  await dbConnect();
  const first = input.firstTournament;
  const series: any = await TournamentSeries.create({
    name: input.name,
    daily: input.rule.daily,
    days: input.rule.days,
    timeOfDay: input.rule.timeOfDay,
    untilDateKey: input.rule.untilDateKey || null,
    maxCount: input.rule.maxCount || null,
    createdCount: 1,
    nextStartAt: nextSeriesStart(new Date(first.startAt), input.rule, 1),
    active: true,
    latestTournament: first._id,
    firstTournament: first._id,
    accessInput: input.accessInput,
    initialStatus: input.initialStatus,
    inviteExpiryOffsetMs: input.inviteExpiryOffsetMs,
    createdBy: input.createdBy,
  });
  await Tournament.updateOne({ _id: first._id }, { $set: { series: series._id } });
  // A daily series starting soon already has events inside the 3-day window.
  await processTournamentSeries(series._id);
  return series;
}

async function createNextEvent(series: any, startAt: Date) {
  const source: any =
    (series.latestTournament && (await Tournament.findById(series.latestTournament).lean())) ||
    (await Tournament.findOne({ series: series._id }).sort({ startAt: -1 }).lean());
  if (!source) throw new Error("No tournament left in this series to copy.");
  const access = await resolveTournamentAccess(series.accessInput || {});
  const invite = source.externalInvite || {};
  return Tournament.create({
    name: tournamentDatedName(series.name, startAt),
    description: source.description,
    type: source.type,
    status: series.initialStatus || "registration_open",
    rulesVersion: CURRENT_RULES_VERSION,
    arenaDurationMinutes: source.arenaDurationMinutes,
    rounds: source.rounds,
    initialClockSeconds: source.initialClockSeconds,
    timeControlMinutes: source.timeControlMinutes,
    incrementSeconds: source.incrementSeconds,
    breakBetweenRoundsMinutes: source.breakBetweenRoundsMinutes,
    rated: source.rated,
    allowBerserk: source.allowBerserk,
    arenaStreaks: source.arenaStreaks,
    berserkMinPlies: source.berserkMinPlies,
    earlyDrawMoveLimit: source.earlyDrawMoveLimit,
    drawStreakLimit: source.drawStreakLimit,
    chatEnabled: source.chatEnabled,
    lateJoiningAllowed: source.lateJoiningAllowed,
    bots: { enabled: source.bots?.enabled !== false },
    entryRestrictions: source.entryRestrictions,
    startAt,
    startingPosition: source.startingPosition,
    access: {
      allActiveStudents: Boolean(source.access?.allActiveStudents),
      includeCoaches: Boolean(source.access?.includeCoaches),
      coachesCanPlay: Boolean(source.access?.coachesCanPlay),
      includeInactiveStudents: Boolean(source.access?.includeInactiveStudents),
      batches: source.access?.batches || [],
      courses: source.access?.courses || [],
      levels: access.levels,
      users: access.users,
    },
    externalInvite: invite.enabled
      ? {
          enabled: true,
          token: randomBytes(24).toString("hex"),
          password: invite.password || "",
          entryCode: invite.entryCode || "",
          accessMode: invite.accessMode || "private",
          createdAt: new Date(),
          expiresAt: series.inviteExpiryOffsetMs != null ? new Date(startAt.getTime() + Number(series.inviteExpiryOffsetMs)) : undefined,
        }
      : { enabled: false, token: "", accessMode: "private" },
    createdBy: series.createdBy,
    parentTournament: source._id,
    series: series._id,
  });
}

/**
 * Creates every event of one series that is due (start within 3 days), under
 * a lock so two ticks never create the same event. An event whose start has
 * already passed (the server was down) is skipped, not created late.
 */
export async function processTournamentSeries(seriesId: unknown, now = new Date()) {
  await dbConnect();
  const token = randomBytes(8).toString("hex");
  const series: any = await TournamentSeries.findOneAndUpdate(
    { _id: seriesId, active: true, $or: [{ "lock.expiresAt": { $exists: false } }, { "lock.expiresAt": null }, { "lock.expiresAt": { $lt: now } }] },
    { $set: { lock: { token, expiresAt: new Date(now.getTime() + 5 * 60_000) } } },
    { new: true }
  ).lean();
  if (!series) return { created: 0 };
  const rule = ruleOf(series);
  let created = 0;
  let nextStartAt: Date | null = series.nextStartAt ? new Date(series.nextStartAt) : null;
  let createdCount = Number(series.createdCount || 0);
  let latest = series.latestTournament;
  let lastError = "";
  try {
    for (let guard = 0; guard < 14 && nextStartAt && seriesEventIsDue(nextStartAt, now); guard += 1) {
      if (nextStartAt.getTime() > now.getTime()) {
        const doc: any = await createNextEvent({ ...series, latestTournament: latest }, nextStartAt);
        created += 1;
        latest = doc._id;
        await raiseTournamentMessageTasks(doc, now);
        await recordActivity({
          actor: String(series.createdBy),
          type: "tournament.series_created",
          label: `Created recurring tournament ${doc.name}`,
          entityType: "Tournament",
          entityId: doc._id.toString(),
          metadata: { seriesId: String(series._id) },
        }).catch(() => undefined);
      }
      createdCount += 1;
      nextStartAt = nextSeriesStart(nextStartAt, rule, createdCount);
    }
  } catch (error: any) {
    lastError = String(error?.message || error).slice(0, 300);
    console.error("[tournament-series] could not create the next event", error);
  }
  await TournamentSeries.updateOne(
    { _id: series._id, "lock.token": token },
    {
      $set: {
        nextStartAt,
        createdCount,
        latestTournament: latest,
        lastError,
        ...(nextStartAt ? {} : { active: false }),
      },
      $unset: { lock: 1 },
    }
  );
  if (created) forgetCachedTournaments();
  return { created };
}

export async function processDueTournamentSeries(now = new Date()) {
  await dbConnect();
  const horizon = new Date(now.getTime() + 3 * 24 * 3600_000);
  const due: any[] = await TournamentSeries.find({ active: true, nextStartAt: { $ne: null, $lte: horizon } }).select("_id").limit(100).lean();
  let created = 0;
  for (const series of due) created += (await processTournamentSeries(series._id, now)).created;
  return { series: due.length, created };
}

export async function stopTournamentSeries(seriesId: unknown, by: string) {
  await dbConnect();
  return TournamentSeries.findOneAndUpdate(
    { _id: seriesId, active: true },
    { $set: { active: false, stoppedAt: new Date(), stoppedBy: by } },
    { new: true }
  ).lean();
}

export type TournamentSeriesSummary = {
  id: string;
  active: boolean;
  rule: string;
  createdCount: number;
  nextStartAt: string | null;
  nextCreateAt: string | null;
  stoppedAt: string | null;
  lastError: string;
};

/** What the tournament page shows about the series an event belongs to. */
export async function seriesSummaryFor(tournament: any): Promise<TournamentSeriesSummary | null> {
  if (!tournament?.series) return null;
  await dbConnect();
  const series: any = await TournamentSeries.findById(tournament.series).lean();
  if (!series) return null;
  const nextStartAt = series.active && series.nextStartAt ? new Date(series.nextStartAt) : null;
  return {
    id: String(series._id),
    active: Boolean(series.active),
    rule: describeSeriesRule(ruleOf(series)),
    createdCount: Number(series.createdCount || 0),
    nextStartAt: nextStartAt ? nextStartAt.toISOString() : null,
    nextCreateAt: nextStartAt ? seriesCreateAt(nextStartAt).toISOString() : null,
    stoppedAt: series.stoppedAt ? new Date(series.stoppedAt).toISOString() : null,
    lastError: series.lastError || "",
  };
}
