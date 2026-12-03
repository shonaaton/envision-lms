import { Types } from "mongoose";
import { coreStaffFilter } from "@/lib/staffAudience";
import { Attendance } from "@/models/Attendance";
import { Classroom } from "@/models/Classroom";
import { Notification } from "@/models/Fee";
import { User } from "@/models/User";
import { recordActivity } from "@/lib/activity";
import { getSessionEnd } from "@/lib/classroomSessions";
import { CLASS_TIME_PATTERN, scheduleDatesFrom } from "@/lib/classroomSchedule";

export const MIN_COMPLETED_TEACHING_MINUTES = 30;
export const COACH_NO_SHOW_GRACE_MINUTES = 20;
export const MONTHLY_NO_SHOW_FLAG_THRESHOLD = 3;
export const STUDENT_NO_SHOW_FREE_ALLOWANCE_PER_MONTH = 1;
export const CONTINUE_TOPIC_OUTCOME = "completed_continue_topic";

export const NON_TOPIC_CONSUMING_STATUSES = new Set([
  "scheduled",
  "ongoing",
  "in_progress",
  "rescheduled",
  "cancelled",
  "missed",
  "abandoned",
  "absent",
  "coach_no_show",
  "student_no_show",
  "technical_issue",
]);

export function normalizeSessionOutcome(value: unknown, actualTeachingMinutes = 0, adminOverride = false) {
  const requested = String(value || "").toLowerCase();
  const allowed = new Set([
    "completed",
    CONTINUE_TOPIC_OUTCOME,
    "cancelled",
    "missed",
    "abandoned",
    "absent",
    "coach_no_show",
    "student_no_show",
    "technical_issue",
    "rescheduled",
  ]);
  if (requested === "completed" || requested === CONTINUE_TOPIC_OUTCOME) {
    return actualTeachingMinutes >= MIN_COMPLETED_TEACHING_MINUTES || adminOverride ? "completed" : "abandoned";
  }
  if (allowed.has(requested)) return requested;
  return actualTeachingMinutes >= MIN_COMPLETED_TEACHING_MINUTES ? "completed" : "abandoned";
}

/**
 * Outcomes that say the class failed for a reason on the academy's side. A
 * student marked no-show does not override these.
 */
const COACH_SIDE_OUTCOMES = new Set(["coach_no_show", "technical_issue", "cancelled", "rescheduled"]);

/**
 * The class outcome implied by the per-student marks.
 *
 * A coach can leave the class outcome on "completed" and mark the only student
 * as a no-show. After a short wait that used to fall below
 * MIN_COMPLETED_TEACHING_MINUTES and be saved as "abandoned". That kept it out
 * of the admin's no-show rulings and skipped the no-show warning. If nobody
 * attended and at least one student was marked no-show, the class was a
 * student no-show, whatever outcome was picked.
 */
export function outcomeFromStudentRecords(requestedOutcome: unknown, records: Array<{ status?: unknown }> = []) {
  const requested = requestedOutcome ? String(requestedOutcome) : undefined;
  if (requested && COACH_SIDE_OUTCOMES.has(requested.toLowerCase())) return requested;
  const statuses = records.map((record) => String(record?.status || ""));
  if (statuses.some((status) => status === "present" || status === "late")) return requested;
  return statuses.includes("student_no_show") ? "student_no_show" : requested;
}

/**
 * Session statuses that mean "this class is behind us", however it went. Note
 * that most of them taught nothing - see `isReadyToComplete` for why that
 * distinction matters.
 */
export const TERMINAL_SESSION_STATUSES = new Set([
  "completed",
  "cancelled",
  "missed",
  "abandoned",
  "absent",
  "coach_no_show",
  "student_no_show",
  "technical_issue",
]);

/**
 * The outcome a class's attendance save already decided, if it has one.
 *
 * Ending a live class saves the attendance first and closes the room second.
 * The attendance save is the authority: it applies the per-student marks, so a
 * class saved "Not completed" whose only student was marked no-show becomes a
 * student no-show. Closing the room used to re-derive the outcome from the raw
 * summary and overwrite that with "abandoned", which hid the class from the
 * no-show rulings.
 */
export function settledSessionOutcome(session: any) {
  const status = String(session?.status || "").toLowerCase();
  return session?.attendanceMarkedAt && TERMINAL_SESSION_STATUSES.has(status) ? status : null;
}

export function sessionConsumesTopic(session: any) {
  return String(session?.status || "").toLowerCase() === "completed" && session?.summary?.topicCompleted !== false;
}

export function shouldContinueTopic(value: unknown) {
  return String(value || "").toLowerCase() === CONTINUE_TOPIC_OUTCOME;
}

export function topicCompletedForOutcome(status: string, requestedOutcome: unknown) {
  return status === "completed" && !shouldContinueTopic(requestedOutcome);
}

/**
 * Whether every topic this classroom set out to teach has actually been taught.
 *
 * Deliberately not "every session reached an end state". A session that was
 * cancelled, missed or no-showed is terminal but taught nothing, so counting it
 * would let a series where a third of the syllabus never happened report itself
 * complete. `sessionConsumesTopic` is the same test the topic scheduler uses, so
 * a topic that ran over two classes counts once and a continuation class does
 * not close its topic early.
 *
 * A classroom with no session plan - a single class, or a series created with
 * `seriesTopicMode: "none"` - has no topics to check, so it falls back to every
 * session having finished one way or another.
 *
 * This only ever *suggests* completion. Marking a classroom completed is an
 * admin action, because only a person can say the syllabus was really covered.
 */
export function isReadyToComplete(classroom: any) {
  const sessions: any[] = Array.isArray(classroom?.generatedSessions) ? classroom.generatedSessions : [];
  if (!sessions.length) return false;

  const plan: any[] = Array.isArray(classroom?.sessionPlan) ? classroom.sessionPlan : [];
  if (!plan.length) {
    return sessions.every((session: any) => TERMINAL_SESSION_STATUSES.has(String(session?.status || "").toLowerCase()));
  }

  const taughtTopics = new Set(
    sessions
      .filter((session: any) => sessionConsumesTopic(session))
      .map((session: any) => String(session?.topicName || "").trim().toLowerCase())
      .filter(Boolean),
  );
  return plan.every((item: any) => taughtTopics.has(String(item?.topicName || "").trim().toLowerCase()));
}

/**
 * Whether any class is still waiting to be taught or to have its register
 * marked. This is what "close after the last scheduled class" waits on.
 *
 * Deliberately register-based rather than date-based: a class whose date has
 * passed but whose attendance was never marked is still outstanding, and
 * auto-closing over it would strand the register and the credit it consumes.
 * The attendance nudge job already chases those.
 */
export function hasClassesLeftToTeach(classroom: any) {
  return (Array.isArray(classroom?.generatedSessions) ? classroom.generatedSessions : []).some(
    (session: any) => !TERMINAL_SESSION_STATUSES.has(String(session?.status || "scheduled").toLowerCase()),
  );
}

export function isFutureTopicAssignable(session: any) {
  const status = String(session?.status || "scheduled").toLowerCase();
  return !session?.actualEndedAt && !["completed", "cancelled", "missed", "abandoned", "absent", "coach_no_show", "student_no_show", "technical_issue"].includes(status);
}

export function coachNoShowDeadline(session: any) {
  const end = getSessionEnd(session);
  if (!end) return null;
  return new Date(end.getTime() + COACH_NO_SHOW_GRACE_MINUTES * 60000);
}

export function isCoachNoShowExpired(session: any, now = new Date()) {
  const deadline = coachNoShowDeadline(session);
  return Boolean(deadline && now > deadline);
}

function monthRange(date = new Date()) {
  return {
    start: new Date(date.getFullYear(), date.getMonth(), 1),
    end: new Date(date.getFullYear(), date.getMonth() + 1, 1),
  };
}

async function notifyAdminsAndSubAdmins(title: string, message: string, metadata: Record<string, unknown>) {
  const users = await User.find(coreStaffFilter()).select("_id").lean();
  if (!users.length) return;
  await Notification.insertMany(
    users.map((user: any) => ({
      user: user._id,
      type: String(metadata.type || "classroom_lifecycle"),
      title,
      message,
      metadata,
    })),
    { ordered: false }
  ).catch(() => undefined);
}

export async function notifyCoachNoShowIfThreshold(coachId: string, context: Record<string, unknown> = {}) {
  if (!coachId) return 0;
  const { start, end } = monthRange();
  const count = await Attendance.countDocuments({
    coach: coachId,
    coachStatus: "coach_no_show",
    sessionDate: { $gte: start, $lt: end },
  });
  if (count >= MONTHLY_NO_SHOW_FLAG_THRESHOLD) {
    await notifyAdminsAndSubAdmins(
      "Coach no-show threshold reached",
      `A coach has ${count} coach no-shows this month. Please review the class records.`,
      { type: "coach_no_show_threshold", coach: coachId, count, ...context }
    );
  }
  return count;
}

export async function studentNoShowCountThisMonth(studentId: string, date = new Date()) {
  const { start, end } = monthRange(date);
  return Attendance.countDocuments({
    sessionDate: { $gte: start, $lt: end },
    records: { $elemMatch: { student: new Types.ObjectId(studentId), status: "student_no_show" } },
  });
}

export async function notifyStudentNoShowCreditDeduction(studentId: string, count: number, context: Record<string, unknown> = {}) {
  await notifyAdminsAndSubAdmins(
    "Repeated student no-show charged",
    `A student reached ${count} no-shows this month, so the no-show credit rule was applied.`,
    { type: "student_no_show_credit_deducted", student: studentId, count, ...context }
  );
}

type PlannedTopic = { topicName: string; topicOrder: number };

/** Revision / practice / analysis classes: not a new chess topic, so never "skipped". */
export function isReviewTopic(topicName: unknown) {
  return /\b(revision|revise|practice|analysis)\b/i.test(String(topicName || ""));
}

/** A class whose topic a person chose, so the classes after it continue from there. */
export function isTopicAnchor(session: any) {
  if (!session?.topicLocked) return false;
  if (String(session?.status || "").toLowerCase() === "cancelled") return false;
  return Boolean(session?.topicAnchor || session?.summary?.adminTopicCorrection);
}

/**
 * Which plan topic each upcoming class gets. `plan` is sorted by topicOrder.
 *
 * Untaught topics go out in syllabus order. When a person sets a class's topic
 * (an anchor), the classes after it continue from that point in the syllabus:
 * the topics after it come first, and topics it skipped over only return once
 * those have run out, so no class is left without a topic. Before anchors, a
 * class set to "Mate in One (Rook & Bishop)" was followed by the earlier topics
 * it had jumped past (Promotion, En-Passant, ...).
 */
export function planFutureSessionTopics(sessions: any[], plan: PlannedTopic[]) {
  const key = (name: unknown) => String(name || "").trim().toLowerCase();
  const orderOf = (session: any) => {
    const planned = plan.find((topic) => key(topic.topicName) === key(session?.topicName));
    if (planned) return planned.topicOrder;
    return Number.isFinite(Number(session?.topicOrder)) ? Number(session.topicOrder) : null;
  };

  const consumed = new Set<string>();
  sessions.forEach((session: any) => {
    if (sessionConsumesTopic(session)) consumed.add(key(session.topicName));
    if (session?.topicLocked && isFutureTopicAssignable(session)) consumed.add(key(session.topicName));
  });
  const remaining = plan.filter((topic) => !consumed.has(key(topic.topicName)));

  const byDate = [...sessions].sort((a: any, b: any) => new Date(a?.scheduledFor || 0).getTime() - new Date(b?.scheduledFor || 0).getTime());
  const assignments: Array<{ session: any; topic: PlannedTopic }> = [];
  let anchorOrder = -Infinity;
  byDate.forEach((session: any) => {
    if (isTopicAnchor(session)) {
      const order = orderOf(session);
      if (order !== null) anchorOrder = order;
      return;
    }
    const assignable = isFutureTopicAssignable(session) && (!session.isExtra || session.summary?.createdForTopicContinuation) && !session.topicLocked;
    if (!assignable) return;
    // After the topics past the bookmark: review classes (Revision, Practice and
    // Analysis) belong to wherever the student is, so they come next. Topics the
    // bookmark skipped over only fill whatever classes are left after that.
    const laterIndex = remaining.findIndex((topic) => topic.topicOrder > anchorOrder);
    const reviewIndex = remaining.findIndex((topic) => isReviewTopic(topic.topicName));
    const index = laterIndex >= 0 ? laterIndex : reviewIndex >= 0 ? reviewIndex : 0;
    const topic = remaining[index];
    if (!topic) return;
    remaining.splice(index, 1);
    assignments.push({ session, topic });
  });
  return assignments;
}

export async function recalculateFutureSessionTopics(classroomOrId: any, actorId?: string) {
  const classroom: any = typeof classroomOrId === "string" ? await Classroom.findById(classroomOrId) : classroomOrId;
  if (!classroom || !Array.isArray(classroom.generatedSessions) || !classroom.generatedSessions.length) return classroom;
  const plan = (classroom.sessionPlan || [])
    .map((topic: any, index: number) => ({
      topicName: String(topic.topicName || "").trim(),
      topicOrder: Number(topic.topicOrder ?? index),
    }))
    .filter((topic: any) => topic.topicName)
    .sort((a: any, b: any) => a.topicOrder - b.topicOrder);
  if (!plan.length) return classroom;

  const changes: Array<{ sessionId: string; from: string; to: string }> = [];
  planFutureSessionTopics(classroom.generatedSessions || [], plan).forEach(({ session, topic }) => {
    const from = String(session.topicName || "");
    if (from !== topic.topicName || Number(session.topicOrder || 0) !== topic.topicOrder) {
      session.topicName = topic.topicName;
      session.topicOrder = topic.topicOrder;
      changes.push({ sessionId: String(session._id), from, to: topic.topicName });
    }
  });

  if (changes.length) {
    await recordActivity({
      actor: actorId,
      type: "classroom.topics.recalculated",
      label: `Recalculated ${changes.length} future class topic${changes.length === 1 ? "" : "s"}`,
      entityType: "Classroom",
      entityId: String(classroom._id),
      metadata: { classroom: String(classroom._id), changes },
    });
  }
  return classroom;
}

/**
 * Where a class added at the end of the series goes: the next slot of the
 * weekly pattern after the last class. Only a series with no usable pattern
 * repeats the gap between its last two classes - that gap alone turned a
 * Mon + Fri batch into Monday-only extras (PIC-99927, 2026-12).
 */
export function nextSessionSlot(classroom: any): { scheduledFor: Date; startTime?: string; durationMinutes?: number } | null {
  const sessions = [...(classroom.generatedSessions || [])]
    .filter((session: any) => session?.scheduledFor)
    .sort((a: any, b: any) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());
  const last = sessions.at(-1);
  if (!last) return null;
  const dayAfterLast = new Date(new Date(last.scheduledFor).getTime() + 24 * 60 * 60 * 1000);
  const [patternSlot] = scheduleDatesFrom(classroom.daysOfWeek || [], dayAfterLast, 1, Number(last.durationMinutes || classroom.durationMinutes || 60));
  if (patternSlot && CLASS_TIME_PATTERN.test(patternSlot.startTime) && !Number.isNaN(patternSlot.scheduledFor.getTime())) {
    return patternSlot;
  }
  const scheduledFor = nextSessionDate(sessions);
  return scheduledFor ? { scheduledFor } : null;
}

function nextSessionDate(sessions: any[]) {
  const last = sessions.at(-1);
  if (!last) return null;
  const previous = sessions.length > 1 ? sessions.at(-2) : null;
  const fallbackMs = 7 * 24 * 60 * 60 * 1000;
  const gapMs = previous
    ? Math.max(24 * 60 * 60 * 1000, new Date(last.scheduledFor).getTime() - new Date(previous.scheduledFor).getTime())
    : fallbackMs;
  return new Date(new Date(last.scheduledFor).getTime() + gapMs);
}

export async function ensureTopicContinuationSession(classroom: any, sourceSession: any, actorId?: string) {
  if (!classroom || !sourceSession || !Array.isArray(classroom.generatedSessions)) return;
  const sourceSessionId = String(sourceSession._id || "");
  if (!sourceSessionId) return;
  const exists = classroom.generatedSessions.some((session: any) => String(session?.summary?.continuesFromSessionId || "") === sourceSessionId);
  if (exists) return;
  const nextSlot = nextSessionSlot(classroom);
  if (!nextSlot) return;
  const scheduledFor = nextSlot.scheduledFor;
  const sessions = classroom.generatedSessions || [];
  const last = [...sessions].sort((a: any, b: any) => new Date(a.scheduledFor || 0).getTime() - new Date(b.scheduledFor || 0).getTime()).at(-1);
  const sessionNumber = Math.max(0, ...sessions.map((session: any) => Number(session.sessionNumber || 0))) + 1;
  classroom.generatedSessions.push({
    sessionNumber,
    topicName: String(last?.topicName || sourceSession.topicName || classroom.topicName || classroom.title || "Continuation"),
    topicOrder: Number(last?.topicOrder ?? sourceSession.topicOrder ?? 0),
    scheduledFor,
    startTime: String(nextSlot.startTime || last?.startTime || sourceSession.startTime || classroom.startTime || "16:00"),
    durationMinutes: Math.max(15, Number(nextSlot.durationMinutes || last?.durationMinutes || sourceSession.durationMinutes || classroom.durationMinutes || 60)),
    status: "scheduled",
    isExtra: true,
    notes: `Created because ${sourceSession.topicName || "the topic"} needs one more class.`,
    summary: {
      createdForTopicContinuation: true,
      continuesFromSessionId: sourceSessionId,
      continuedTopicName: sourceSession.topicName || "",
    },
  });
  await recordActivity({
    actor: actorId,
    type: "classroom.topic_continuation.extra_session_created",
    label: "Created extra class for topic continuation",
    entityType: "Classroom",
    entityId: String(classroom._id),
    metadata: { classroom: String(classroom._id), sourceSessionId, topicName: sourceSession.topicName || "", newSessionNumber: sessionNumber },
  });
}
