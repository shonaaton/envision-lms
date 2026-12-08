/**
 * "Schedule ending": a running series classroom that is down to its last few
 * classes with nothing booked after it. The batch would simply stop having
 * classes, so the next classroom (the next level, or more classes) has to be
 * created before the last one is taught.
 *
 * Pure rules only - the sweep that raises Muktara's task and the classroom list
 * that shows the warning both call these, so they can never disagree.
 */

/** Warn once this many upcoming classes (or fewer) are left. */
export const SCHEDULE_ENDING_THRESHOLD = 3;

/**
 * A schedule that already ran out still shows (and still raises the task) for
 * this many days after its last class, so a classroom that crossed the line
 * between two sweeps, or ended just before this rule shipped, is not missed.
 * Older ones are left alone - nobody wants a task for a course from June.
 */
export const SCHEDULE_ENDED_GRACE_DAYS = 7;

/** Outcomes that mean a class is over. Same list as classroomLifecycle's. */
const FINISHED_STATUSES = new Set([
  "completed",
  "cancelled",
  "missed",
  "abandoned",
  "absent",
  "coach_no_show",
  "student_no_show",
  "technical_issue",
]);

export type ScheduleEndingState = {
  /** Classes still to be taught that have not ended yet. */
  classesLeft: number;
  /** Start of the last class on the calendar. */
  lastClassAt: Date;
  /**
   * Syllabus topics neither taught nor on any class still to come: the level
   * will not be finished by the classes booked. 0 = the level finishes on
   * schedule (create the next classroom); more = add classes to this one.
   * null = no topic plan, so the app cannot tell.
   */
  topicsUncovered: number | null;
};

function time(value: unknown) {
  const ms = value ? new Date(value as any).getTime() : NaN;
  return Number.isFinite(ms) ? ms : NaN;
}

function sessionsOf(classroom: any): any[] {
  return Array.isArray(classroom?.generatedSessions) ? classroom.generatedSessions : [];
}

function isFinished(session: any) {
  return FINISHED_STATUSES.has(String(session?.status || "scheduled").toLowerCase());
}

/** Only a running, real series classroom can "run out" of classes. */
export function canRunOutOfClasses(classroom: any) {
  if (!classroom) return false;
  if (classroom.classroomType !== "series") return false;
  if (["completed", "cancelled"].includes(String(classroom.status || ""))) return false;
  if (classroom.isActive === false || classroom.isPaused === true) return false;
  if (classroom.isSessionInstance || classroom.isTestClassroom || classroom.branch) return false;
  return true;
}

/**
 * Start of the last class still on the calendar (cancelled ones do not count:
 * they are not a class the batch will have).
 */
export function lastScheduledClassAt(classroom: any): Date | null {
  let last = NaN;
  for (const session of sessionsOf(classroom)) {
    if (String(session?.status || "") === "cancelled") continue;
    const at = time(session?.scheduledFor);
    if (Number.isFinite(at) && (!Number.isFinite(last) || at > last)) last = at;
  }
  return Number.isFinite(last) ? new Date(last) : null;
}

const topicKey = (value: unknown) => String(value || "").trim().toLowerCase();

/**
 * How many topics in the classroom's plan are neither taught nor sitting on a
 * class still to be held, or null when the classroom has no topic plan.
 * "Taught" follows classroomLifecycle's sessionConsumesTopic: a completed
 * class whose topic was not marked "continue next class".
 */
export function topicsNotCovered(classroom: any): number | null {
  const plan = (Array.isArray(classroom?.sessionPlan) ? classroom.sessionPlan : [])
    .map((topic: any) => topicKey(topic?.topicName))
    .filter(Boolean);
  if (!plan.length) return null;
  const covered = new Set<string>();
  for (const session of sessionsOf(classroom)) {
    const status = String(session?.status || "scheduled").toLowerCase();
    const taught = status === "completed" && session?.summary?.topicCompleted !== false;
    const stillToCome = !isFinished(session);
    if (taught || stillToCome) covered.add(topicKey(session?.topicName));
  }
  return new Set(plan.filter((topic: string) => !covered.has(topic))).size;
}

/** Classes not yet taught whose time has not passed. */
export function upcomingClassesLeft(classroom: any, now = new Date()) {
  const nowMs = now.getTime();
  return sessionsOf(classroom).filter((session) => {
    if (isFinished(session)) return false;
    const start = time(session?.scheduledFor);
    if (!Number.isFinite(start)) return false;
    const minutes = Math.max(0, Number(session?.durationMinutes) || 60);
    return start + minutes * 60_000 > nowMs;
  }).length;
}

/**
 * The warning state, or null when this classroom is fine. Says nothing about
 * whether a next classroom already exists - that needs the database
 * (see `classroomScheduleEndingService`).
 */
export function scheduleEndingState(classroom: any, now = new Date()): ScheduleEndingState | null {
  if (!canRunOutOfClasses(classroom)) return null;
  const sessions = sessionsOf(classroom);
  // A short series that was only ever a handful of classes (a crash course, a
  // two-class revision block) is not a batch running out; it was planned so.
  if (sessions.length <= SCHEDULE_ENDING_THRESHOLD) return null;
  const lastClassAt = lastScheduledClassAt(classroom);
  if (!lastClassAt) return null;
  const classesLeft = upcomingClassesLeft(classroom, now);
  if (classesLeft > SCHEDULE_ENDING_THRESHOLD) return null;
  if (classesLeft === 0 && now.getTime() - lastClassAt.getTime() > SCHEDULE_ENDED_GRACE_DAYS * 24 * 3600_000) return null;
  return { classesLeft, lastClassAt, topicsUncovered: topicsNotCovered(classroom) };
}

function ids(values: unknown): string[] {
  return (Array.isArray(values) ? values : [])
    .map((value: any) => String(value?._id ?? value ?? ""))
    .filter(Boolean);
}

/**
 * Has the batch already got its next classroom? Another running classroom for
 * the same batch (or, for a classroom with no batch, any of the same students)
 * that still has a class after this one's last class.
 */
export function isNextClassroomFor(ending: any, candidate: any, lastClassAt: Date) {
  if (!candidate || String(candidate._id) === String(ending?._id)) return false;
  if (["completed", "cancelled"].includes(String(candidate.status || ""))) return false;
  if (candidate.isActive === false || candidate.isSessionInstance || candidate.isTestClassroom) return false;
  if (candidate.classroomType === "demo") return false;

  const endingBatches = ids(ending?.batches);
  if (endingBatches.length) {
    const theirs = new Set(ids(candidate.batches));
    if (!endingBatches.some((id) => theirs.has(id))) return false;
  } else {
    const theirs = new Set(ids(candidate.students));
    if (!ids(ending?.students).some((id) => theirs.has(id))) return false;
  }

  const after = lastClassAt.getTime();
  const later = (value: unknown) => {
    const at = time(value);
    return Number.isFinite(at) && at > after;
  };
  if (candidate.classroomType === "single") return later(candidate.classDate);
  if (sessionsOf(candidate).some((session) => session?.status !== "cancelled" && later(session?.scheduledFor))) return true;
  // Sessions are generated on save, but a paused classroom may be waiting to
  // restart with none laid out yet: its start date still says "next".
  return later(candidate.startDate);
}

/** The first day the next classroom could start: the day after the last class. */
export function suggestedNextStartDate(lastClassAt: Date) {
  return new Date(lastClassAt.getTime() + 24 * 3600_000);
}
