import "server-only";

import { Types } from "mongoose";
import { academyDateTime } from "@/lib/academyTime";
import { exitStudentId as idOf } from "@/lib/classroomStudentExits";
import { dbConnect } from "@/lib/db";
import { academyWeekday, engagementWeekKey, hasAnythingToReport, nextClassLabel } from "@/lib/engagement/engagementRules";
import { STUDENT_FIELDS, loadWeeklySnapshots } from "@/lib/engagement/weeklySnapshot";
import {
  ACHIEVEMENT_FRESH_HOURS,
  ACHIEVEMENT_MAX_VIEWS,
  ACHIEVEMENT_POPUP_LIMIT,
  ALL_ROLE_AUDIENCES,
  BADGE_FRESH_DAYS,
  FEEDBACK_FRESH_DAYS,
  HOMEWORK_DUE_WINDOW_MS,
  campaignIsLive,
  campaignMatches,
  choosePopup,
  isRecapDay,
  popupRank,
  popupImageSrc,
  safePopupHref,
  type PopupCandidate,
  type PopupViewState,
} from "@/lib/popups/popupRules";
import { sessionHoldsPopups } from "@/lib/popups/classTime";
import { rosterForSession } from "@/lib/classroomStudentExits";
import { parseUploadUrl } from "@/lib/uploadUrls";
import { Achievement } from "@/models/Achievement";
import { Batch } from "@/models/Batch";
import { Classroom } from "@/models/Classroom";
import { StudentReward } from "@/models/ClassroomLive";
import { MonthlyFeedback } from "@/models/MonthlyFeedback";
import { Popup, PopupView } from "@/models/Popup";
import { User } from "@/models/User";
import { BranchStudent } from "@/models/Branch";
import { Tournament } from "@/models/Tournament";
import { formatAcademyDateTime } from "@/lib/academyTime";
import { formatTimeControl, resolveTimeControl } from "@/lib/tournament/timeControl";
import { lateEntryOpen } from "@/lib/tournament/lichessRules";
import { memberCanPlayTournaments, roleCanPlayTournament } from "@/lib/tournament/studentAccess";

const DAY = 86_400_000;
const KEY_PATTERN = /^(campaign:[a-f0-9]{24}|auto:[a-z_]+:[A-Za-z0-9_-]+)$/;

export function isPopupKey(value: unknown): value is string {
  return typeof value === "string" && KEY_PATTERN.test(value);
}

export type PopupPayload = Omit<PopupCandidate, "createdAt" | "maxViews">;

/**
 * The one pop-up this student should see now, or null - and it is counted as
 * seen. Cheap candidates (admin pop-ups, report, badge) are read first; the
 * homework and recap ones need the weekly snapshot, so they are only worked
 * out when nothing ahead of them in the order is waiting.
 */
export async function nextPopupFor(userId: string, now = new Date()): Promise<PopupPayload | null> {
  await dbConnect();
  const user: any = await User.findById(userId).select(`${STUDENT_FIELDS} branch`).lean();
  if (!user || user.isActive === false) return null;
  // Coaches and admins only get the pop-ups written for everyone or for staff.
  if (user.role !== "student") return nextLivePopupFor(userId, user.role, now, user);
  const views = await readViews(user._id);
  const isDemo = user.accountStatus === "demo";

  const candidates: PopupCandidate[] = [
    ...(await tournamentCandidates(user, now)),
    ...(await campaignCandidates(user, now)),
    ...(await achievementCandidates(now)),
  ];
  if (!isDemo) {
    candidates.push(...(await feedbackCandidate(user._id, now)), ...(await badgeCandidate(user._id, now)));
  }
  let chosen = choosePopup(candidates, views, now);
  if (!isDemo && !user.isPaused && (!chosen || popupRank(chosen.kind) > popupRank("homework"))) {
    candidates.push(...(await snapshotCandidates(user, now)));
    chosen = choosePopup(candidates, views, now);
  }
  if (!chosen) return null;
  if (await inOwnClassNow(user, now)) return null;
  await markSeen(user._id, chosen, now);
  const { createdAt: _createdAt, maxViews: _maxViews, ...payload } = chosen;
  return payload;
}

const OPEN_TOURNAMENT_STATUSES = ["created", "registration_open", "starting_soon", "upcoming"];
const LIVE_TOURNAMENT_STATUSES = ["live", "playing"];
const TOURNAMENT_LOOKAHEAD_DAYS = 30;

// Tournaments that can still be entered, shared by every request in this
// process for a minute, like the admin pop-ups: the frame's check every few
// minutes picks up a newly created tournament without a read per account.
let tournamentCache: { at: number; rows: any[] } | null = null;

/** A tournament was created, edited or joined: read them again next time. */
export function forgetCachedTournaments() {
  tournamentCache = null;
}

async function enterableTournaments(now: Date) {
  if (tournamentCache && now.getTime() - tournamentCache.at < CAMPAIGN_CACHE_MS) return tournamentCache.rows;
  const rows: any[] = await Tournament.find({
    status: { $in: [...OPEN_TOURNAMENT_STATUSES, ...LIVE_TOURNAMENT_STATUSES] },
    startAt: { $lte: new Date(now.getTime() + TOURNAMENT_LOOKAHEAD_DAYS * DAY) },
  })
    .select("name type status startAt rounds arenaDurationMinutes arenaEndsAt initialClockSeconds timeControlMinutes incrementSeconds lateJoiningAllowed pausedByAdmin currentRound rulesVersion access.users access.allActiveStudents access.coachesCanPlay participants")
    .sort({ startAt: 1 })
    .limit(30)
    .lean();
  tournamentCache = { at: now.getTime(), rows };
  return rows;
}

/** Whether this account is on a tournament's invite list (by name, or as an enrolled student of an all-students event). */
function invitedTo(row: any, me: string, role: string, accountStatus?: string) {
  if (role === "student" && accountStatus !== "demo" && row.access?.allActiveStudents) return true;
  return (row.access?.users || []).some((id: any) => idOf(id) === me);
}

/**
 * The next tournament this account was invited to and has not entered: an
 * upcoming one, or one already running that still takes late entries. Same
 * audience as the tournaments page: named invitees (students, and coaches or
 * sub-admins when the event lets coaches play) and, for an all-students event,
 * every enrolled student. Demo accounts only see one they were invited to by
 * name.
 */
async function tournamentCandidates(user: any, now: Date): Promise<PopupCandidate[]> {
  const me = idOf(user);
  const role = user.role || "student";
  const rows = (await enterableTournaments(now)).filter((row) =>
    roleCanPlayTournament(role, row) &&
    invitedTo(row, me, role, user.accountStatus) &&
    !(row.participants || []).some((player: any) => idOf(player) === me)
  );
  const open = rows.find((row) => {
    if (LIVE_TOURNAMENT_STATUSES.includes(row.status)) {
      if (!lateEntryOpen(row) || row.pausedByAdmin) return false;
      return !(row.type === "arena" && row.arenaEndsAt && new Date(row.arenaEndsAt) <= now);
    }
    return new Date(row.startAt) > now;
  });
  if (!open) return [];
  // "Register now" opens a tournament page; an account without Tournaments
  // view/join is sent straight back to the dashboard from there.
  if (!(await memberCanPlayTournaments({ id: me, role, accountStatus: user.accountStatus } as any, open))) return [];
  const live = LIVE_TOURNAMENT_STATUSES.includes(open.status);
  const format = open.type === "arena" ? `Arena, ${Number(open.arenaDurationMinutes || 0)} minutes` : `Swiss, ${Number(open.rounds || 0)} rounds`;
  const control = formatTimeControl(resolveTimeControl(open));
  return [{
    key: `auto:tournament:${idOf(open)}`,
    kind: "tournament",
    title: live ? `${open.name} is live - join now` : `Tournament: ${open.name}`,
    body: live
      ? `${format}, time control ${control}. It started at ${formatAcademyDateTime(open.startAt)} IST and you can still join.\n\nYou will see the rules before you confirm.`
      : `${format}, time control ${control}.\nStarts ${formatAcademyDateTime(open.startAt)} IST.\n\nRegister now to get your place. You will see the rules before you confirm, and we will remind you 30 and 10 minutes before the start.`,
    ctaLabel: live ? "Join now" : "Register now",
    ctaHref: `/tournaments/${idOf(open)}?register=1`,
    createdAt: open.startAt,
  }];
}

async function readViews(userId: any) {
  const rows: any[] = await PopupView.find({ user: userId }).select("key seenCount lastSeenAt dismissedAt clickedAt").lean();
  return new Map<string, PopupViewState>(rows.map((row) => [row.key, row]));
}

// Active admin pop-ups, shared by every request in this process for a minute.
// The portal asks every few minutes whether a new pop-up has gone live; with
// nothing live for the account that answer costs no database read at all.
const CAMPAIGN_CACHE_MS = 60_000;
let campaignCache: { at: number; rows: any[] } | null = null;

async function activeCampaigns(now: Date) {
  if (campaignCache && now.getTime() - campaignCache.at < CAMPAIGN_CACHE_MS) return campaignCache.rows;
  const rows: any[] = await Popup.find({ status: "active", $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }).sort({ createdAt: -1 }).limit(50).lean();
  campaignCache = { at: now.getTime(), rows };
  return rows;
}

/** An admin created, edited, paused or archived a pop-up: read them again next time. */
export function forgetCachedCampaigns() {
  campaignCache = null;
}

/**
 * The pop-up an account already inside the portal should see now, or null -
 * and it is counted as seen. Only admin pop-ups, achievements and tournament
 * invitations are checked here (the other personal ones wait for the next
 * visit to the dashboard), all from per-process caches, so the frame can ask
 * every few minutes for next to nothing. This is staff's whole check.
 */
export async function nextLivePopupFor(userId: string, role: string, now = new Date(), loadedUser?: any): Promise<PopupPayload | null> {
  await dbConnect();
  const live = (await activeCampaigns(now)).filter((campaign) => campaignIsLive(campaign, now));
  const possible = role === "student" ? live : live.filter((campaign) => ALL_ROLE_AUDIENCES.includes(campaign.audience));
  const achievements = await achievementCandidates(now);
  // Account details are not loaded yet, so this may over-match (a demo account
  // and an all-students event); tournamentCandidates decides exactly.
  const maybeInvited = (await enterableTournaments(now)).some((row) => invitedTo(row, String(userId), role));
  if (!possible.length && !achievements.length && !maybeInvited) return null;
  const user: any = loadedUser || (await User.findById(userId).select(`${STUDENT_FIELDS} branch`).lean());
  if (!user || user.isActive === false) return null;
  const candidates = [
    ...(maybeInvited ? await tournamentCandidates(user, now) : []),
    ...(possible.length ? await campaignCandidates(user, now, possible) : []),
    ...achievements,
  ];
  if (!candidates.length) return null;
  const rows: any[] = await PopupView.find({ user: user._id, key: { $in: candidates.map((candidate) => candidate.key) } }).select("key seenCount lastSeenAt dismissedAt clickedAt").lean();
  const chosen = choosePopup(candidates, new Map<string, PopupViewState>(rows.map((row) => [row.key, row])), now);
  if (!chosen) return null;
  if (await inOwnClassNow(user, now)) return null;
  await markSeen(user._id, chosen, now);
  const { createdAt: _createdAt, maxViews: _maxViews, ...payload } = chosen;
  return payload;
}

async function campaignCandidates(user: any, now: Date, preloaded?: any[]): Promise<PopupCandidate[]> {
  const live = (preloaded || (await activeCampaigns(now))).filter((campaign) => campaignIsLive(campaign, now));
  if (!live.length) return [];
  const needsMembership = user.role === "student" && live.some((campaign) => campaign.audience === "batch" || campaign.audience === "course");
  const [batchIds, courseIds] = needsMembership ? await membershipOf(user) : [[], []];
  const slotIds = user.branch && live.some((campaign) => campaign.audience === "branch_slot")
    ? ((await BranchStudent.findOne({ user: user._id }).select("slots").lean()) as any)?.slots?.map((slot: unknown) => String(slot)) || []
    : [];
  const student = { id: idOf(user), role: user.role || "student", accountStatus: user.accountStatus, batchIds, courseIds, branch: user.branch || null, slotIds };
  return live
    .filter((campaign) => campaignMatches(campaign, student))
    .map((campaign) => ({
      key: `campaign:${idOf(campaign)}`,
      kind: campaign.priority === "high" ? "campaign_high" : "campaign",
      title: campaign.title,
      body: campaign.body,
      imageUrl: popupImageSrc(campaign.imageUrl),
      ctaLabel: campaign.ctaLabel || "",
      ctaHref: safePopupHref(campaign.ctaHref),
      createdAt: campaign.createdAt,
      maxViews: campaign.maxViews || null,
    }));
}

// Newest published achievements, shared by every request in this process for a
// minute, like the admin pop-ups: the frame's check every few minutes costs no
// database read while nothing new has been added.
let achievementCache: { at: number; rows: any[] } | null = null;

/** An admin added, edited or deleted an achievement: read them again next time. */
export function forgetCachedAchievements() {
  achievementCache = null;
}

/** Every account (students, demo families, coaches, admins) hears about a new achievement once. */
async function achievementCandidates(now: Date): Promise<PopupCandidate[]> {
  if (!achievementCache || now.getTime() - achievementCache.at >= CAMPAIGN_CACHE_MS) {
    const rows: any[] = await Achievement.find({ isPublished: { $ne: false }, createdAt: { $gte: new Date(now.getTime() - ACHIEVEMENT_FRESH_HOURS * 60 * 60_000) } })
      .sort({ createdAt: -1 })
      .limit(ACHIEVEMENT_POPUP_LIMIT)
      .select("studentName tournamentName result tournamentLocation shortDescription achievementImageUrl createdAt")
      .lean();
    achievementCache = { at: now.getTime(), rows };
  }
  return achievementCache.rows.map((row) => {
    const where = row.tournamentLocation && row.tournamentLocation !== "Not specified" ? ` (${row.tournamentLocation})` : "";
    // The default description only repeats the first line, so it is left out.
    const description = String(row.shortDescription || "").trim();
    const extra = description && !description.startsWith(`${row.studentName} achieved`) ? `\n\n${description}` : "";
    return {
      key: `auto:achievement:${idOf(row)}`,
      kind: "achievement" as const,
      title: `Congratulations, ${row.studentName}!`,
      body: `${row.result} at ${row.tournamentName}${where}.${extra}\n\nA proud moment for the whole Envision family.`,
      imageUrl: achievementImageSrc(row.achievementImageUrl),
      ctaLabel: "See all achievements",
      ctaHref: "/success-stories",
      createdAt: row.createdAt,
      maxViews: ACHIEVEMENT_MAX_VIEWS,
    };
  });
}

/** An uploaded achievement picture or one of the site's own; otherwise the pop-up rules for links apply. */
function achievementImageSrc(value?: string | null) {
  const raw = String(value || "").trim();
  if (parseUploadUrl(raw)?.area === "achievements") return raw;
  if (/^\/images\/achievements\/[\w./-]+$/.test(raw) && !raw.includes("..")) return raw;
  return popupImageSrc(raw);
}

/**
 * Whether one of this account's own classes is on right now (it teaches it,
 * covers it or is on its roster). Only asked once a pop-up is about to be
 * shown, so a check with nothing to show costs nothing.
 */
async function inOwnClassNow(user: any, now: Date) {
  const id = user._id;
  const classrooms: any[] = await Classroom.find({
    isActive: { $ne: false },
    status: { $ne: "cancelled" },
    isTestClassroom: { $ne: true },
    $or: [{ coach: id }, { instructor: id }, { students: id }, { "generatedSessions.students": id }, { "generatedSessions.substituteCoach": id }],
    "generatedSessions.scheduledFor": { $gte: new Date(now.getTime() - 2 * DAY), $lte: new Date(now.getTime() + DAY) },
  })
    .select("coach instructor students studentExits classDate startDate generatedSessions._id generatedSessions.scheduledFor generatedSessions.startTime generatedSessions.durationMinutes generatedSessions.status generatedSessions.actualStartedAt generatedSessions.actualEndedAt generatedSessions.students generatedSessions.substituteCoach")
    .lean();
  const me = idOf(user);
  return classrooms.some((classroom) =>
    (classroom.generatedSessions || []).some((session: any) => {
      if (!sessionHoldsPopups(session, now)) return false;
      const teaches = [classroom.coach, classroom.instructor, session.substituteCoach].some((person) => person && idOf(person) === me);
      return teaches || rosterForSession(classroom, session).some((student) => idOf(student) === me);
    })
  );
}

async function membershipOf(user: any): Promise<[string[], string[]]> {
  const [batches, courses] = await Promise.all([
    Batch.find({ students: user._id }).distinct("_id"),
    Classroom.find({ students: user._id, isActive: { $ne: false }, isSessionInstance: { $ne: true }, status: { $ne: "cancelled" } }).distinct("course"),
  ]);
  const batchIds = new Set([...(user.batches || []), ...batches].map(idOf));
  return [Array.from(batchIds), courses.filter(Boolean).map(idOf)];
}

async function feedbackCandidate(userId: any, now: Date): Promise<PopupCandidate[]> {
  const report: any = await MonthlyFeedback.findOne({ student: userId, status: "sent", sentAt: { $gte: new Date(now.getTime() - FEEDBACK_FRESH_DAYS * DAY) } })
    .sort({ sentAt: -1 })
    .select("month sentAt")
    .lean();
  if (!report) return [];
  const monthLabel = monthName(report.month);
  return [{
    key: `auto:feedback:${idOf(report)}`,
    kind: "feedback",
    title: `Your ${monthLabel} progress report is ready`,
    body: "Your coach has written about how the month went: what went well and what to work on next. Have a look together with your parents.",
    ctaLabel: "Read the report",
    ctaHref: "/feedback",
    createdAt: report.sentAt,
  }];
}

async function badgeCandidate(userId: any, now: Date): Promise<PopupCandidate[]> {
  const reward: any = await StudentReward.findOne({ student: userId, badge: { $nin: [null, ""] }, createdAt: { $gte: new Date(now.getTime() - BADGE_FRESH_DAYS * DAY) } })
    .sort({ createdAt: -1 })
    .select("badge reason xp createdAt")
    .lean();
  if (!reward) return [];
  return [{
    key: `auto:badge:${idOf(reward)}`,
    kind: "badge",
    title: `New badge: ${reward.badge}`,
    body: reward.reason ? `${reward.reason}. Well done - keep it going!` : "Well done - keep it going!",
    ctaLabel: "See my rewards",
    ctaHref: "/dashboard",
    createdAt: reward.createdAt,
  }];
}

/** Homework due within 48 hours and, Monday to Wednesday, last week's recap. */
async function snapshotCandidates(user: any, now: Date): Promise<PopupCandidate[]> {
  const result: PopupCandidate[] = [];
  const weekKey = engagementWeekKey(now);
  const weekStart = academyDateTime(weekKey, "00:00");
  const thisWeek = (await loadWeeklySnapshots([user], weekStart, now)).get(idOf(user));
  if (!thisWeek?.audience.inClass) return result;
  const task = thisWeek.snapshot.task;
  if (task.kind === "homework" && task.dueAt && task.dueAt > now && task.dueAt.getTime() - now.getTime() <= HOMEWORK_DUE_WINDOW_MS) {
    const homeworkId = task.href.split("/").pop() || "";
    result.push({
      key: `auto:homework:${homeworkId}`,
      kind: "homework",
      title: "Homework due soon",
      body: `"${task.title}" is due ${nextClassLabel(task.dueAt)}. A few minutes today keeps you on track.`,
      ctaLabel: "Start homework",
      ctaHref: task.href,
      createdAt: task.dueAt,
    });
  }
  if (isRecapDay(academyWeekday(now))) {
    const lastWeekKey = engagementWeekKey(new Date(weekStart.getTime() - 12 * 60 * 60_000));
    const lastWeek = (await loadWeeklySnapshots([user], academyDateTime(lastWeekKey, "00:00"), weekStart)).get(idOf(user));
    if (lastWeek && hasAnythingToReport(lastWeek.snapshot)) {
      const snap = lastWeek.snapshot;
      result.push({
        key: `auto:recap:${lastWeekKey}`,
        kind: "recap",
        title: "Your week in review",
        body: `Classes attended: ${snap.classesAttended} of ${snap.classesScheduled}. Homework done: ${snap.homeworkSubmitted}. Puzzles and lessons solved: ${snap.puzzlesSolved + snap.lessonsCompleted}. XP earned: ${snap.xpEarned}. Next class: ${nextClassLabel(thisWeek.snapshot.nextClassAt)}.`,
        ctaLabel: snap.puzzlesSolved + snap.lessonsCompleted > 0 ? "Keep practising" : "Try a puzzle",
        ctaHref: task.href,
        createdAt: weekStart,
      });
    }
  }
  return result;
}

async function markSeen(userId: any, candidate: PopupCandidate, now: Date) {
  const popupId = candidate.key.startsWith("campaign:") ? new Types.ObjectId(candidate.key.slice("campaign:".length)) : undefined;
  await PopupView.updateOne(
    { user: userId, key: candidate.key },
    { $setOnInsert: { firstSeenAt: now, ...(popupId ? { popup: popupId } : {}) }, $set: { lastSeenAt: now }, $inc: { seenCount: 1 } },
    { upsert: true }
  ).catch((error: any) => {
    if (error?.code !== 11000) throw error;
  });
}

/** The student closed the pop-up or pressed its button. Either way it does not come back. */
export async function recordPopupAction(userId: string, key: string, action: "dismiss" | "click", now = new Date()) {
  await dbConnect();
  const popupId = key.startsWith("campaign:") ? new Types.ObjectId(key.slice("campaign:".length)) : undefined;
  await PopupView.updateOne(
    { user: userId, key },
    {
      $set: action === "click" ? { clickedAt: now } : { dismissedAt: now },
      $setOnInsert: { firstSeenAt: now, lastSeenAt: now, seenCount: 1, ...(popupId ? { popup: popupId } : {}) },
    },
    { upsert: true }
  );
}

function monthName(month: string) {
  const [year, value] = String(month || "").split("-").map(Number);
  if (!year || !value) return "monthly";
  return new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, value - 1, 1)));
}
