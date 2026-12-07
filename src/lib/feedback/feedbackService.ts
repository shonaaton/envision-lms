import "server-only";

import { Types } from "mongoose";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import { hasStudentExited } from "@/lib/classroomStudentExits";
import { dbConnect } from "@/lib/db";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { feedbackEmailHtml, feedbackEmailSubject, feedbackEmailText } from "@/lib/feedback/feedbackEmail";
import {
  cycleDueAt,
  cycleOpensAt,
  academyMonthOf,
  isFeedbackMonth,
  monthBounds,
  monthLabel,
  openCycleMonth,
  shiftMonth,
} from "@/lib/feedback/feedbackCycleDates";
import { classroomRanInMonth, currentCoachId, liveClassroomForStudent, monthTeachingCoachId, monthTopCoach, reportCoachId } from "@/lib/feedback/feedbackCoach";
import { QUESTION_SET_VERSION, reportTier } from "@/lib/feedback/feedbackQuestions";
import { STATS_ROOM_FIELDS, STATS_VERSION, monthStatsFromRegisters } from "@/lib/feedback/feedbackStats";
import {
  COACH_EDITABLE_STATUSES,
  MIN_CLASSES_FOR_FEEDBACK,
  REASSIGNABLE_STATUSES,
  WITHDRAWABLE_STATUSES,
  duplicateReportsToWithdraw,
  hasEnoughClasses,
  SKIP_REASONS,
  cleanRatings,
  isParentNoteComplete,
  isReviewer,
  missingForSubmit,
  serializeFeedback,
  type FeedbackActionInput,
  type FeedbackViewer,
  type ReassignInput,
} from "@/lib/feedback/feedbackRules";
import { resolveStudentContact } from "@/lib/studentContact";
import {
  raiseFeedbackReviewTask,
  raiseMonthlyFeedbackTask,
  reopenMonthlyFeedbackTask,
  resolveFeedbackReviewTask,
  resolveMonthlyFeedbackTask,
  withdrawMonthlyFeedbackTask,
} from "@/lib/tasks/taskTriggers";
import { Attendance } from "@/models/Attendance";
import { Classroom } from "@/models/Classroom";
import { Course } from "@/models/Course";
import { FeedbackCycle } from "@/models/FeedbackCycle";
import { Notification } from "@/models/Fee";
import { MonthlyFeedback } from "@/models/MonthlyFeedback";
import { StudentPause } from "@/models/StudentPause";
import { reassignAutoTasks } from "@/lib/tasks/taskService";
import { User } from "@/models/User";

export class FeedbackError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function idOf(value: any) {
  if (!value) return "";
  return String(value._id ?? value);
}

function toObjectId(value: unknown) {
  const raw = idOf(value);
  return Types.ObjectId.isValid(raw) ? new Types.ObjectId(raw) : null;
}

const ATTENDED = ["present", "late"];

// ---------------------------------------------------------------------------
// Month stats (attendance + topics), computed - never typed by the coach
// ---------------------------------------------------------------------------

/**
 * Counts the student's registers in every classroom that month, not just the
 * report's: `classroom` only says which room's remaining classes still count.
 */
export async function computeMonthStats(classroom: any, studentId: string, month: string) {
  const bounds = monthBounds(month);
  const student = toObjectId(studentId);
  const registers: any[] = await Attendance.aggregate([
    { $match: { "records.student": student, sessionDate: { $gte: bounds.start, $lte: bounds.end } } },
    { $unwind: "$records" },
    { $match: { "records.student": student } },
    {
      $group: {
        _id: "$classroom",
        attended: { $sum: { $cond: [{ $in: ["$records.status", ATTENDED] }, 1, 0] } },
        held: { $sum: { $cond: [{ $in: ["$records.status", ["excused", "coach_no_show", "coach_no_show_pending", "technical_issue"]] }, 0, 1] } },
      },
    },
  ]);
  const roomIds = [classroom?._id, ...registers.map((row) => row._id)].filter(Boolean);
  const rooms: any[] = await Classroom.find({ _id: { $in: roomIds } }).select(STATS_ROOM_FIELDS).lean();
  return monthStatsFromRegisters({ reportRoomId: classroom?._id, rooms, registers, studentId, bounds });
}

// ---------------------------------------------------------------------------
// The monthly sweep
// ---------------------------------------------------------------------------

async function ensureCycle(month: string) {
  return FeedbackCycle.findOneAndUpdate(
    { month },
    { $setOnInsert: { month, opensAt: cycleOpensAt(month), dueAt: cycleDueAt(month) } },
    { upsert: true, new: true }
  ).lean<any>();
}

/**
 * Creates the month's empty reports and the coach tasks for them. Swept hourly
 * from the 25th until the due date, so a restart cannot miss it and a student
 * who joins a class late in the month still gets a report. Idempotent: the
 * unique {month, student, coach} index makes every re-run a no-op for reports
 * that already exist.
 */
export async function processMonthlyFeedbackCycle(now = new Date(), options: { month?: string } = {}) {
  const month = options.month || openCycleMonth(now);
  await dbConnect();
  // Runs every hour, cycle open or not: a late report for last month still
  // belongs to the coach who taught it.
  const duplicates = await withdrawDuplicateReports();
  const repointed = await repointReportsToLiveClassrooms();
  const statsRefreshed = await refreshOutdatedReportStats();
  const rehomed = await rehomeUnfinishedReports();
  if (!month) return { month: null, created: 0, retiered: 0, removed: 0, rehomed, duplicates, repointed, statsRefreshed };
  const cycle = await ensureCycle(month);
  const { start, end } = monthBounds(month);
  const label = monthLabel(month);

  const found: any[] = await Classroom.find({
    isActive: { $ne: false },
    isTestClassroom: { $ne: true },
    isSessionInstance: { $ne: true },
    classroomType: { $ne: "demo" },
    status: { $ne: "cancelled" },
    $and: [
      { $or: [{ coach: { $ne: null } }, { instructor: { $ne: null } }] },
      { $or: [{ "generatedSessions.scheduledFor": { $gte: start, $lte: end } }, { classDate: { $gte: start, $lte: end } }] },
    ],
  })
    .select("title level course levelName courseName coach instructor students studentExits closedForStudents generatedSessions status completedAt isActive isPaused pausedFrom")
    .lean();
  // A student gets one report, from the first classroom reached: running
  // classrooms go first, and a completed one that only has ghost classes is out.
  const classrooms = found
    .filter((room) => classroomRanInMonth(room, { start, end }))
    .sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed"));
  if (!classrooms.length) {
    const removed = await withdrawReportsForNewStudents(month);
    return { month, created: 0, retiered: 0, removed, rehomed, duplicates, repointed, statsRefreshed };
  }
  const tierOf = await classroomTierResolver(classrooms);

  // Read directly rather than via studentPause.ts: that module pulls in the fees
  // code (and Node's crypto), which the instrumentation bundle cannot load.
  const pauses: any[] = await StudentPause.find({ status: "active" }).select("student").lean();
  const paused = new Set(pauses.map((row) => idOf(row.student)));
  const studentIds = Array.from(new Set(classrooms.flatMap((row) => (row.students || []).map(idOf))));
  const coachIds = await coachesForMonth(classrooms, { start, end });
  const people: any[] = await User.find({ _id: { $in: [...studentIds, ...coachIds] } }).select("name username role isActive").lean();
  const byId = new Map(people.map((person) => [idOf(person), person]));
  const isActiveCoach = (coachId: string) => {
    const person = byId.get(coachId);
    return Boolean(person && person.isActive !== false && person.role !== "student");
  };
  const lifetime = await lifetimeClassesAttended(studentIds, end);

  const createdByCoach = new Map<string, number>();
  let created = 0;

  for (const classroom of classrooms) {
    // The coach who taught the month, not whoever holds the classroom today.
    const coachId = reportCoachId(classroom, month, isActiveCoach);
    const coach = byId.get(coachId);
    if (!coach || coach.isActive === false) continue;
    const closed = new Set((classroom.closedForStudents || []).map(idOf));
    for (const studentId of (classroom.students || []).map(idOf)) {
      const student = byId.get(studentId);
      if (!student || student.role !== "student" || student.isActive === false) continue;
      if (paused.has(studentId) || closed.has(studentId) || hasStudentExited(classroom, studentId)) continue;
      // A newly joined student with fewer than three classes in total has no
      // report yet. Swept every hour until the due date, so one who reaches
      // three before then still gets one.
      if (!hasEnoughClasses(lifetime.get(studentId))) continue;

      // One report per student per month, whichever group raised it first. A
      // student who moves to a new group mid-cycle must not get a second one
      // (2026-10-05: five students got a second September report from their new
      // group after the first had already gone to their families).
      const exists = await MonthlyFeedback.exists({ month, student: studentId });
      if (exists) continue;
      const stats = await computeMonthStats(classroom, studentId, month);
      const result: any = await MonthlyFeedback.findOneAndUpdate(
        { month, student: studentId, coach: coachId },
        {
          $setOnInsert: {
            month,
            student: studentId,
            coach: coachId,
            classroom: classroom._id,
            cycle: cycle?._id,
            tier: tierOf(classroom),
            questionSetVersion: QUESTION_SET_VERSION,
            studentName: String(student.name || student.username || "Student"),
            coachName: String(coach.name || coach.username || "Coach"),
            courseName: String(classroom.courseName || classroom.title || ""),
            levelName: String(classroom.levelName || ""),
            stats,
            statsVersion: STATS_VERSION,
            status: "pending",
            dueAt: cycle?.dueAt || cycleDueAt(month),
          },
        },
        { upsert: true, new: true, includeResultMetadata: true }
      );
      if (!result?.lastErrorObject?.upserted) continue;
      created += 1;
      createdByCoach.set(coachId, (createdByCoach.get(coachId) || 0) + 1);
      await raiseMonthlyFeedbackTask({ feedback: result.value, monthLabel: label, silent: true });
    }
  }

  const dueLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(cycle?.dueAt || cycleDueAt(month));
  for (const [coachId, count] of Array.from(createdByCoach.entries())) {
    await notifyCoachOfNewReports({ coachId, count, month, label, dueLabel }).catch((error) => console.error("[feedback] coach notice failed", error));
  }
  const removed = await withdrawReportsForNewStudents(month);

  // Reports raised before a course's tier was corrected carry the wrong
  // questions. Any the coach has not submitted yet move to the right tier.
  let retiered = 0;
  for (const classroom of classrooms) {
    const tier = tierOf(classroom);
    const stale: any[] = await MonthlyFeedback.find({ month, classroom: classroom._id, status: { $in: COACH_EDITABLE_STATUSES }, tier: { $ne: tier } });
    for (const doc of stale) {
      applyTier(doc, tier);
      await doc.save();
      retiered += 1;
    }
  }

  await FeedbackCycle.updateOne({ _id: cycle?._id }, { $set: { lastSweepAt: new Date() } });
  return { month, created, retiered, removed, rehomed, duplicates, repointed, statsRefreshed };
}

/**
 * Unsent reports whose numbers came from an older way of counting are recomputed
 * once, whatever the month or status. Sent reports keep what the family received.
 */
export async function refreshOutdatedReportStats() {
  const outdated: any[] = await MonthlyFeedback.find({ status: { $in: WITHDRAWABLE_STATUSES }, statsVersion: { $ne: STATS_VERSION } })
    .select("_id month student classroom")
    .lean();
  let refreshed = 0;
  for (const row of outdated) {
    if (!isFeedbackMonth(row.month)) continue;
    const stats = await computeMonthStats({ _id: row.classroom }, idOf(row.student), row.month);
    const result = await MonthlyFeedback.updateOne(
      { _id: row._id, status: { $in: WITHDRAWABLE_STATUSES } },
      { $set: { stats, statsVersion: STATS_VERSION } },
      { timestamps: false }
    );
    if (result?.modifiedCount) refreshed += 1;
  }
  return refreshed;
}

/**
 * Reports not yet sent that were raised from a completed classroom holding only
 * ghost classes that month move to the student's running classroom, with their
 * numbers recomputed. The approval step recalculates from `classroom`, so left
 * alone they would tell the family 0 classes attended. The coach is not changed
 * here: `rehomeUnfinishedReports` applies the usual rule, and pins still hold.
 */
export async function repointReportsToLiveClassrooms() {
  const reports: any[] = await MonthlyFeedback.find({ status: { $in: WITHDRAWABLE_STATUSES }, classroom: { $ne: null } })
    .select("_id month student classroom")
    .lean();
  if (!reports.length) return 0;
  const completed: any[] = await Classroom.find({ _id: { $in: Array.from(new Set(reports.map((row) => idOf(row.classroom)))) }, status: "completed" })
    .select("status completedAt isActive isPaused pausedFrom batches generatedSessions")
    .lean();
  const completedById = new Map(completed.map((room) => [idOf(room), room]));
  const stranded = reports.filter((row) => {
    const room = completedById.get(idOf(row.classroom));
    return room && isFeedbackMonth(row.month) && !classroomRanInMonth(room, monthBounds(row.month));
  });
  if (!stranded.length) return 0;

  const running: any[] = await Classroom.find({
    ...LIVE_CLASSROOM,
    status: { $nin: ["cancelled", "completed"] },
    students: { $in: Array.from(new Set(stranded.map((row) => idOf(row.student)))) },
  })
    .select("title level course levelName courseName coach instructor students studentExits closedForStudents batches generatedSessions status")
    .lean();
  if (!running.length) return 0;
  const tierOf = await classroomTierResolver(running);

  let moved = 0;
  for (const row of stranded) {
    const studentId = idOf(row.student);
    const room = liveClassroomForStudent(completedById.get(idOf(row.classroom)), running, studentId, monthBounds(row.month));
    if (!room) continue;
    const doc: any = await MonthlyFeedback.findOne({ _id: row._id, classroom: row.classroom, status: { $in: WITHDRAWABLE_STATUSES } });
    if (!doc) continue;
    doc.classroom = room._id;
    doc.stats = await computeMonthStats(room, studentId, row.month);
    doc.statsVersion = STATS_VERSION;
    doc.courseName = String(room.courseName || room.title || "");
    doc.levelName = String(room.levelName || "");
    // A submitted report keeps the questions its coach answered.
    if (COACH_EDITABLE_STATUSES.includes(doc.status) && tierOf(room) !== doc.tier) applyTier(doc, tierOf(room));
    await doc.save();
    moved += 1;
  }
  return moved;
}

/**
 * Withdraws extra reports where a student has more than one for the same month
 * (see `duplicateReportsToWithdraw` for which one stays), with their tasks.
 */
async function withdrawDuplicateReports() {
  const groups: any[] = await MonthlyFeedback.aggregate([
    { $group: { _id: { month: "$month", student: "$student" }, ids: { $push: "$_id" }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]);
  if (!groups.length) return 0;
  const docs: any[] = await MonthlyFeedback.find({ _id: { $in: groups.flatMap((group) => group.ids) } })
    .select("_id month student coach classroom status createdAt coachPinned")
    .lean();
  const classrooms: any[] = await Classroom.find({ _id: { $in: Array.from(new Set(docs.map((doc) => idOf(doc.classroom)).filter(Boolean))) } })
    .select("coach instructor generatedSessions")
    .lean();
  const classroomById = new Map(classrooms.map((row) => [idOf(row), row]));

  let removed = 0;
  const reviewMonths = new Set<string>();
  for (const group of groups) {
    const members = docs.filter((doc) => group.ids.some((id: any) => idOf(id) === idOf(doc)));
    const withdraw = duplicateReportsToWithdraw(
      members.map((doc) => {
        const classroom = classroomById.get(idOf(doc.classroom));
        // An admin's reassignment outranks the computed teaching coach.
        const taughtCoachId = doc.coachPinned
          ? idOf(doc.coach)
          : classroom && isFeedbackMonth(doc.month)
            ? reportCoachId(classroom, doc.month, () => true)
            : "";
        return { id: idOf(doc), status: String(doc.status), coachId: idOf(doc.coach), taughtCoachId, createdAt: doc.createdAt };
      })
    );
    for (const id of withdraw) {
      const doc = members.find((row) => idOf(row) === id);
      const result = await MonthlyFeedback.deleteOne({ _id: doc._id, status: doc.status });
      if (!result.deletedCount) continue;
      await withdrawMonthlyFeedbackTask(doc._id, "Duplicate: this student already has a report for this month.");
      if (doc.status === "submitted") reviewMonths.add(String(doc.month));
      removed += 1;
    }
  }
  for (const month of Array.from(reviewMonths)) await syncReviewTask(month);
  return removed;
}

/**
 * Every unfinished report, any month, goes to the coach who taught that month
 * in its classroom. Repairs reports raised to - or handed over to - a coach who
 * only took the group afterwards.
 */
async function rehomeUnfinishedReports() {
  await releasePinsOfDepartedCoaches();
  const groups: any[] = await MonthlyFeedback.aggregate([
    { $match: { status: { $in: COACH_EDITABLE_STATUSES }, classroom: { $ne: null } } },
    { $group: { _id: { month: "$month", classroom: "$classroom" } } },
  ]);
  if (!groups.length) return 0;
  const classroomIds = Array.from(new Set(groups.map((row) => idOf(row._id.classroom))));
  const classrooms: any[] = await Classroom.find({ _id: { $in: classroomIds } }).select("coach instructor generatedSessions").lean();
  const classroomById = new Map(classrooms.map((row) => [idOf(row), row]));

  const owners: { classroom: any; month: string }[] = [];
  const candidateIds = new Set<string>();
  for (const row of groups) {
    const classroom = classroomById.get(idOf(row._id.classroom));
    if (!classroom || !isFeedbackMonth(row._id.month)) continue;
    owners.push({ classroom, month: row._id.month });
    // Both possible owners - the current coach and the month's teaching coach - for one User lookup.
    const taught = monthTeachingCoachId(classroom, monthBounds(row._id.month));
    if (taught) candidateIds.add(taught);
    const current = idOf(classroom.coach || classroom.instructor);
    if (current) candidateIds.add(current);
  }
  const people: any[] = await User.find({ _id: { $in: Array.from(candidateIds) } }).select("name username role isActive").lean();
  const byId = new Map(people.map((person) => [idOf(person), person]));
  const isActiveCoach = (coachId: string) => {
    const person = byId.get(coachId);
    return Boolean(person && person.isActive !== false && person.role !== "student");
  };

  let moved = 0;
  for (const { classroom, month } of owners) {
    moved += (await rehomeClassroomReports(classroom, month, reportCoachId(classroom, month, isActiveCoach), byId)).moved;
  }
  return moved;
}

/**
 * A report an admin pinned to a coach who has since left (or was deactivated)
 * goes back to the automatic rule, so it is not stranded with nobody to write it.
 */
async function releasePinsOfDepartedCoaches() {
  const pinnedCoachIds: any[] = await MonthlyFeedback.distinct("coach", { coachPinned: true, status: { $in: COACH_EDITABLE_STATUSES } });
  if (!pinnedCoachIds.length) return 0;
  const active: any[] = await User.find({ _id: { $in: pinnedCoachIds }, isActive: { $ne: false }, role: { $ne: "student" } }).select("_id").lean();
  const activeIds = new Set(active.map(idOf));
  const departed = pinnedCoachIds.filter((id) => !activeIds.has(idOf(id)));
  if (!departed.length) return 0;
  const result = await MonthlyFeedback.updateMany(
    { coachPinned: true, coach: { $in: departed }, status: { $in: COACH_EDITABLE_STATUSES } },
    { $set: { coachPinned: false } }
  );
  return Number(result?.modifiedCount || 0);
}

/** Today's coach of each classroom plus the coach who taught it this month, for one User lookup. */
async function coachesForMonth(classrooms: any[], bounds: { start: Date; end: Date }) {
  const ids = new Set<string>();
  for (const classroom of classrooms) {
    const current = idOf(classroom.coach || classroom.instructor);
    if (current) ids.add(current);
    const taught = monthTeachingCoachId(classroom, bounds);
    if (taught) ids.add(taught);
  }
  return Array.from(ids);
}

/**
 * Moves the classroom's unfinished reports for `month` to `ownerId` - the coach
 * who taught that month. Submitted, approved and sent reports stay with whoever
 * wrote them. A report is left where it is if the owner already has one for that
 * student and month.
 */
async function rehomeClassroomReports(classroom: any, month: string, ownerId: string, people?: Map<string, any>) {
  if (!ownerId || !Types.ObjectId.isValid(ownerId)) return { moved: 0, kept: 0 };
  // Reports an admin reassigned by hand stay with the coach they chose.
  const misplaced: any[] = await MonthlyFeedback.find({
    month,
    classroom: classroom._id,
    coach: { $ne: ownerId },
    status: { $in: COACH_EDITABLE_STATUSES },
    coachPinned: { $ne: true },
  })
    .select("_id month student coach status")
    .lean();
  if (!misplaced.length) return { moved: 0, kept: 0 };
  const owner: any = people?.get(ownerId) || (await User.findById(ownerId).select("name username").lean());
  if (!owner) return { moved: 0, kept: misplaced.length };

  const movedIds: string[] = [];
  let kept = 0;
  for (const report of misplaced) {
    const clash = await MonthlyFeedback.exists({ month: report.month, student: report.student, coach: ownerId });
    if (clash) {
      kept += 1;
      continue;
    }
    const updated = await MonthlyFeedback.updateOne(
      { _id: report._id, coach: report.coach, status: { $in: COACH_EDITABLE_STATUSES }, coachPinned: { $ne: true } },
      { $set: { coach: ownerId, coachName: String(owner.name || owner.username || "Coach") } }
    ).catch(() => null);
    if (updated?.modifiedCount) movedIds.push(String(report._id));
    else kept += 1;
  }
  if (movedIds.length) await reassignAutoTasks("MonthlyFeedback", movedIds, ownerId, "Report follows the coach who taught the month");
  return { moved: movedIds.length, kept };
}

/**
 * Classes each student has attended at the academy in total, up to `until`.
 * Demo and test classrooms are left out: a demo is a trial, not a class of the
 * course the student joined.
 */
async function lifetimeClassesAttended(studentIds: string[], until: Date) {
  const ids = studentIds.map(toObjectId).filter(Boolean);
  if (!ids.length) return new Map<string, number>();
  const excluded = await Classroom.find({ $or: [{ classroomType: "demo" }, { isTestClassroom: true }] }).distinct("_id");
  const rows: any[] = await Attendance.aggregate([
    { $match: { sessionDate: { $lte: until }, classroom: { $nin: excluded }, "records.student": { $in: ids } } },
    { $unwind: "$records" },
    { $match: { "records.student": { $in: ids }, "records.status": { $in: ATTENDED } } },
    { $group: { _id: "$records.student", attended: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [idOf(row._id), Number(row.attended || 0)]));
}

/**
 * Withdraws every report the family has not received yet whose student is
 * still too new (fewer than three classes at the academy in total) - including
 * reports raised before the rule existed. For everyone else the month's
 * attendance on the report is kept current, as it was snapshotted when the
 * report was raised.
 */
async function withdrawReportsForNewStudents(month: string) {
  const open: any[] = await MonthlyFeedback.find({ month, status: { $in: WITHDRAWABLE_STATUSES } });
  if (!open.length) return 0;
  const lifetime = await lifetimeClassesAttended(Array.from(new Set(open.map((doc) => idOf(doc.student)))), monthBounds(month).end);
  const classroomIds = Array.from(new Set(open.map((doc) => idOf(doc.classroom)).filter(Boolean)));
  const rooms: any[] = await Classroom.find({ _id: { $in: classroomIds } }).select("generatedSessions").lean();
  const roomById = new Map(rooms.map((room) => [idOf(room), room]));
  const reason = `New student: fewer than ${MIN_CLASSES_FOR_FEEDBACK} classes attended so far.`;

  let removed = 0;
  let reviewQueueChanged = false;
  for (const doc of open) {
    if (hasEnoughClasses(lifetime.get(idOf(doc.student)))) {
      const classroom = roomById.get(idOf(doc.classroom));
      if (!classroom || doc.status === "submitted") continue;
      const stats = await computeMonthStats(classroom, idOf(doc.student), month);
      const current = doc.stats || {};
      const changed =
        Number(current.classesAttended || 0) !== stats.classesAttended ||
        Number(current.classesScheduled || 0) !== stats.classesScheduled ||
        (current.topicsCovered || []).length !== stats.topicsCovered.length;
      if (changed) {
        doc.stats = stats;
        await doc.save();
      }
      continue;
    }
    // Guarded on the status just read, so a report submitted or sent in the
    // meantime is re-checked next hour rather than deleted from under someone.
    const result = await MonthlyFeedback.deleteOne({ _id: doc._id, status: doc.status });
    if (!result.deletedCount) continue;
    await withdrawMonthlyFeedbackTask(doc._id, reason);
    if (doc.status === "submitted") reviewQueueChanged = true;
    removed += 1;
  }
  if (reviewQueueChanged) await syncReviewTask(month);
  return removed;
}

/** Looks each classroom's course up once, so the tier comes from the course, not the classroom's stale copy. */
async function classroomTierResolver(classrooms: any[]) {
  const courseIds = Array.from(new Set(classrooms.map((row) => idOf(row.course)).filter(Boolean)));
  const courses: any[] = courseIds.length ? await Course.find({ _id: { $in: courseIds } }).select("level").lean() : [];
  const courseLevel = new Map(courses.map((course) => [idOf(course), course.level]));
  return (classroom: any) => reportTier({ courseLevel: courseLevel.get(idOf(classroom.course)), classroomLevel: classroom.level });
}

/** Moves a not-yet-submitted report to another tier, keeping only ratings that still have a question. */
function applyTier(doc: any, tier: string) {
  const ratings = doc.ratings instanceof Map ? Object.fromEntries(doc.ratings) : { ...(doc.ratings || {}) };
  doc.tier = tier;
  doc.questionSetVersion = QUESTION_SET_VERSION;
  doc.ratings = cleanRatings(tier, ratings);
}

/** Before a report goes back to its coach, make sure it asks the questions for the student's real tier. */
async function refreshTier(doc: any) {
  if (!doc.classroom) return;
  const classroom: any = await Classroom.findById(doc.classroom).select("level course").lean();
  if (!classroom) return;
  const tier = (await classroomTierResolver([classroom]))(classroom);
  if (tier !== doc.tier) applyTier(doc, tier);
}

/**
 * An admin opening a month by hand - for the month a feature launches after
 * the 25th, or to pick up students added since the last sweep. Limited to the
 * current academy month (even before the 25th) or the cycle still open, so
 * nobody can back-fill reports for a month long gone.
 */
export async function generateFeedbackNow(viewer: FeedbackViewer, month?: string) {
  if (!isReviewer(viewer)) throw new FeedbackError("Only admins can generate feedback.", 403);
  const now = new Date();
  const allowed = Array.from(new Set([academyMonthOf(now), openCycleMonth(now)].filter(Boolean))) as string[];
  const target = month && isFeedbackMonth(month) ? month : openCycleMonth(now) || academyMonthOf(now);
  if (!allowed.includes(target)) throw new FeedbackError(`Reports can only be generated for ${allowed.map(monthLabel).join(" or ")}.`);
  return processMonthlyFeedbackCycle(now, { month: target });
}

async function notifyCoachOfNewReports(input: { coachId: string; count: number; month: string; label: string; dueLabel: string }) {
  const coach: any = await User.findById(input.coachId).select("name email").lean();
  if (!coach) return;
  const title = `${input.label} feedback: ${input.count} student${input.count === 1 ? "" : "s"} due by ${input.dueLabel}`;
  const message = `It's feedback time. Rate each student's month in a few taps - it takes under a minute per student. Due by ${input.dueLabel}.`;
  const href = `/feedback?month=${input.month}`;
  await Notification.create({ user: coach._id, type: "monthly_feedback", title, message, metadata: { href, month: input.month } });
  if (coach.email) {
    const appUrl = resolvePublicAppUrl();
    await sendAutomationEmail({
      to: String(coach.email),
      subject: title,
      message: [`Hello ${coach.name || "Coach"},`, "", message, "", appUrl ? `Open feedback: ${appUrl}${href}` : ""].filter(Boolean).join("\n"),
      metadata: { kind: "monthly_feedback_due", month: input.month, href, actionLabel: "Open Feedback" },
    });
  }
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

type CoachContext = { permanentCoachId: string; permanentCoachName: string; topCoachId: string; topCoachName: string; topCoachClasses: number };

/**
 * For the admin list: each report's batch coach today (the permanent coach,
 * never a substitute) and the coach who has taken the most of the student's
 * group classes so far that month, with the count. Live, not snapshotted -
 * so an admin can see at a glance when a report sits with someone else.
 */
async function coachContext(docs: any[]) {
  const out = new Map<string, CoachContext>();
  const classroomIds = Array.from(new Set(docs.map((doc) => idOf(doc.classroom)).filter((id) => Types.ObjectId.isValid(id))));
  if (!classroomIds.length) return out;
  const classrooms: any[] = await Classroom.find({ _id: { $in: classroomIds } }).select("coach instructor generatedSessions.scheduledFor generatedSessions.status generatedSessions.conductedBy generatedSessions.substituteCoach generatedSessions.assignedCoach").lean();
  const byId = new Map(classrooms.map((row) => [idOf(row), row]));
  const now = new Date();
  const perRoomMonth = new Map<string, { permanent: string; top: string; classes: number }>();
  const coachIds = new Set<string>();
  for (const doc of docs) {
    const classroom = byId.get(idOf(doc.classroom));
    if (!classroom || !isFeedbackMonth(doc.month)) continue;
    const key = `${idOf(classroom)}:${doc.month}`;
    if (perRoomMonth.has(key)) continue;
    const top = monthTopCoach(classroom, monthBounds(doc.month), { until: now });
    const row = { permanent: currentCoachId(classroom), top: top.coachId, classes: top.classes };
    perRoomMonth.set(key, row);
    if (row.permanent) coachIds.add(row.permanent);
    if (row.top) coachIds.add(row.top);
  }
  const people: any[] = coachIds.size ? await User.find({ _id: { $in: Array.from(coachIds) } }).select("name username").lean() : [];
  const nameOf = new Map(people.map((person) => [idOf(person), String(person.name || person.username || "")]));
  for (const doc of docs) {
    const row = perRoomMonth.get(`${idOf(doc.classroom)}:${doc.month}`);
    if (!row) continue;
    out.set(idOf(doc), {
      permanentCoachId: row.permanent,
      permanentCoachName: nameOf.get(row.permanent) || "",
      topCoachId: row.top,
      topCoachName: nameOf.get(row.top) || "",
      topCoachClasses: row.classes,
    });
  }
  return out;
}

export type FeedbackListFilter = { month?: string; status?: string; coach?: string; q?: string };

export async function listFeedback(viewer: FeedbackViewer, filter: FeedbackListFilter) {
  await dbConnect();
  const scope: Record<string, any> = {};
  if (viewer.role === "instructor") scope.coach = toObjectId(viewer.id);
  else if (viewer.role === "student") Object.assign(scope, { student: toObjectId(viewer.id), status: "sent" });

  const months: string[] = (await MonthlyFeedback.distinct("month", scope)).filter(isFeedbackMonth).sort().reverse();
  const month = isFeedbackMonth(filter.month) ? filter.month : viewer.role === "student" ? "" : months[0] || openCycleMonth(new Date()) || "";

  const query: Record<string, any> = { ...scope };
  if (month) query.month = month;
  if ((viewer.role === "admin" || viewer.role === "sub-admin") && filter.coach && Types.ObjectId.isValid(filter.coach)) query.coach = new Types.ObjectId(filter.coach);
  if (filter.q) query.studentName = { $regex: filter.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };

  const docs: any[] = await MonthlyFeedback.find(query).sort({ month: -1, studentName: 1 }).limit(1500).lean();

  const counts: Record<string, number> = {};
  for (const doc of docs) counts[doc.status] = (counts[doc.status] || 0) + 1;
  const staff = viewer.role === "admin" || viewer.role === "sub-admin";
  const shown = docs.filter((doc) => !filter.status || filter.status === "all" || doc.status === filter.status);
  const context = staff ? await coachContext(shown) : new Map<string, CoachContext>();
  const items = shown
    .map((doc) => {
      const item = serializeFeedback(doc, viewer);
      return item && staff ? { ...item, ...context.get(idOf(doc)) } : item;
    })
    .filter(Boolean);

  // A coach starts from last month's ratings, so they only tap what changed.
  let previous: Record<string, Record<string, number>> = {};
  if (viewer.role === "instructor" && month) {
    const prior: any[] = await MonthlyFeedback.find({ coach: scope.coach, month: shiftMonth(month, -1), status: { $in: ["submitted", "approved", "sent"] } })
      .select("student ratings")
      .lean();
    previous = Object.fromEntries(prior.map((doc) => [idOf(doc.student), doc.ratings instanceof Map ? Object.fromEntries(doc.ratings) : { ...(doc.ratings || {}) }]));
  }

  // Per-coach progress for the admin overview (all statuses, ignoring the tab).
  let coaches: { id: string; name: string; total: number; done: number; waiting: number; overdue: number }[] = [];
  if (staff) {
    const now = Date.now();
    const byCoach = new Map<string, { id: string; name: string; total: number; done: number; waiting: number; overdue: number }>();
    const monthDocs = filter.coach || filter.q ? await MonthlyFeedback.find(month ? { month } : {}).select("coach coachName status dueAt").lean<any[]>() : docs;
    for (const doc of monthDocs) {
      const id = idOf(doc.coach);
      const row = byCoach.get(id) || { id, name: String(doc.coachName || "Coach"), total: 0, done: 0, waiting: 0, overdue: 0 };
      row.total += 1;
      if (["submitted", "approved", "sent", "skipped"].includes(doc.status)) row.done += 1;
      else {
        row.waiting += 1;
        if (doc.dueAt && new Date(doc.dueAt).getTime() < now) row.overdue += 1;
      }
      byCoach.set(id, row);
    }
    coaches = Array.from(byCoach.values()).sort((a, b) => b.waiting - a.waiting || a.name.localeCompare(b.name));
  }

  const cycle: any = month ? await FeedbackCycle.findOne({ month }).select("dueAt").lean() : null;
  return {
    month,
    monthLabel: month ? monthLabel(month) : "",
    dueAt: cycle?.dueAt ? new Date(cycle.dueAt).toISOString() : month ? cycleDueAt(month).toISOString() : null,
    months,
    counts,
    items,
    previous,
    coaches,
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

async function loadForAction(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new FeedbackError("Feedback not found.", 404);
  await dbConnect();
  const doc: any = await MonthlyFeedback.findById(id);
  if (!doc) throw new FeedbackError("Feedback not found.", 404);
  return doc;
}

async function syncReviewTask(month: string, by?: unknown) {
  const cycle: any = await FeedbackCycle.findOne({ month }).lean();
  if (!cycle) return;
  const waiting = await MonthlyFeedback.countDocuments({ month, status: "submitted" });
  if (waiting > 0) await raiseFeedbackReviewTask({ cycle, monthLabel: monthLabel(month), waiting });
  else await resolveFeedbackReviewTask(cycle._id, by);
}

export async function applyFeedbackAction(id: string, input: FeedbackActionInput, viewer: FeedbackViewer) {
  const doc = await loadForAction(id);
  const isCoach = viewer.role === "instructor" && idOf(doc.coach) === viewer.id;
  const reviewer = isReviewer(viewer);
  const label = monthLabel(doc.month);

  switch (input.action) {
    case "save_draft":
    case "submit": {
      if (!isCoach && !reviewer) throw new FeedbackError("Only the student's coach can fill in this report.", 403);
      if (isCoach && viewer.canEdit === false) throw new FeedbackError("You do not have permission to submit feedback.", 403);
      if (!COACH_EDITABLE_STATUSES.includes(doc.status) && !(reviewer && doc.status === "submitted")) {
        throw new FeedbackError("This report has already been submitted.", 409);
      }
      const ratings = cleanRatings(doc.tier, input.ratings);
      doc.ratings = ratings;
      doc.highlights = input.highlights;
      doc.focusAreas = input.focusAreas;
      doc.parentNote = input.parentNote;
      doc.internalNote = input.internalNote;
      if (input.action === "submit") {
        const missing = missingForSubmit(doc.tier, { ratings, parentNote: input.parentNote });
        if (missing.length) throw new FeedbackError(`Add ${missing.join(", ")} before submitting.`);
        doc.status = "submitted";
        doc.submittedAt = new Date();
        doc.reviewNote = "";
      } else if (doc.status === "pending") {
        doc.status = "draft";
      }
      await doc.save();
      if (input.action === "submit") {
        await resolveMonthlyFeedbackTask(doc._id, viewer.id);
        await syncReviewTask(doc.month, viewer.id);
      }
      break;
    }
    case "skip": {
      if (!isCoach && !reviewer) throw new FeedbackError("Only the student's coach can skip this report.", 403);
      if (!COACH_EDITABLE_STATUSES.includes(doc.status)) throw new FeedbackError("This report has already been submitted.", 409);
      const reason = SKIP_REASONS.find((row) => row.value === input.reason)?.label || input.reason;
      doc.status = "skipped";
      doc.skipReason = [reason, input.note].filter(Boolean).join(" - ");
      await doc.save();
      await resolveMonthlyFeedbackTask(doc._id, viewer.id, `Skipped: ${doc.skipReason}`);
      break;
    }
    case "approve": {
      if (!reviewer) throw new FeedbackError("Only admins can approve feedback.", 403);
      if (!["submitted", "approved"].includes(doc.status)) throw new FeedbackError("Only submitted reports can be approved.", 409);
      const alreadySent = await MonthlyFeedback.exists({ _id: { $ne: doc._id }, month: doc.month, student: doc.student, status: { $in: ["approved", "sent"] } });
      if (alreadySent) throw new FeedbackError(`${doc.studentName || "This student"}'s report for this month has already been sent to the family.`, 409);
      if (typeof input.parentNote === "string") doc.parentNote = input.parentNote;
      // Reports submitted before the note became required may still lack one.
      if (!isParentNoteComplete(doc.parentNote)) throw new FeedbackError("Write the note for parents before approving.");
      doc.status = "approved";
      doc.reviewedBy = toObjectId(viewer.id);
      doc.reviewedAt = new Date();
      await doc.save();
      await releaseToFamily(doc);
      await syncReviewTask(doc.month, viewer.id);
      break;
    }
    case "request_changes": {
      if (!reviewer) throw new FeedbackError("Only admins can send feedback back.", 403);
      if (doc.status !== "submitted") throw new FeedbackError("Only submitted reports can be sent back.", 409);
      doc.status = "changes_requested";
      doc.reviewNote = input.note;
      await refreshTier(doc);
      doc.reviewedBy = toObjectId(viewer.id);
      doc.reviewedAt = new Date();
      await doc.save();
      await reopenMonthlyFeedbackTask({ feedback: doc, monthLabel: label, note: input.note });
      await syncReviewTask(doc.month, viewer.id);
      break;
    }
    case "resend": {
      if (!reviewer) throw new FeedbackError("Only admins can resend feedback.", 403);
      if (!["approved", "sent"].includes(doc.status)) throw new FeedbackError("Only approved reports can be sent.", 409);
      await releaseToFamily(doc, { resend: true });
      break;
    }
    case "reopen": {
      if (!reviewer) throw new FeedbackError("Only admins can reopen feedback.", 403);
      if (doc.status !== "skipped") throw new FeedbackError("Only skipped reports can be reopened.", 409);
      doc.status = "pending";
      doc.skipReason = "";
      await refreshTier(doc);
      await doc.save();
      await reopenMonthlyFeedbackTask({ feedback: doc, monthLabel: label, note: "This report was reopened - please fill it in." });
      break;
    }
  }
  const fresh: any = await MonthlyFeedback.findById(doc._id).lean();
  return serializeFeedback(fresh, viewer);
}

export async function bulkApprove(ids: string[], viewer: FeedbackViewer) {
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of ids) {
    try {
      await applyFeedbackAction(id, { action: "approve" }, viewer);
      results.push({ id, ok: true });
    } catch (error) {
      results.push({ id, ok: false, error: error instanceof Error ? error.message : "Failed" });
    }
  }
  return results;
}

/**
 * A User.avatar (an uploaded photo path, a full URL, or a hex colour) as the
 * email needs it: mail clients fetch images themselves, so a photo must be an
 * absolute URL; a colour becomes the initials badge.
 */
function emailAvatar(avatar: unknown, appUrl: string) {
  const value = String(avatar || "").trim();
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value)) return { photoUrl: "", color: value };
  if (/^https?:\/\//i.test(value)) return { photoUrl: value, color: "" };
  if (value.startsWith("/") && appUrl) return { photoUrl: `${appUrl.replace(/\/$/, "")}${value}`, color: "" };
  return { photoUrl: "", color: "" };
}

/**
 * Keeps a photo only if it really loads: some accounts point at an upload whose
 * file was lost (written before uploads lived on a volume), and a broken image
 * in a family's email looks worse than the initials badge.
 */
async function loadableAvatar(avatar: unknown, appUrl: string) {
  const look = emailAvatar(avatar, appUrl);
  if (!look.photoUrl) return look;
  const response = await fetch(look.photoUrl, { method: "HEAD", signal: AbortSignal.timeout(4_000) }).catch(() => null);
  const isImage = Boolean(response?.ok && String(response.headers.get("content-type") || "").startsWith("image/"));
  return isImage ? look : { photoUrl: "", color: "" };
}

/**
 * Makes an approved report visible to the student and emails it to the family.
 * The report is released even when the email fails - the family can still read
 * it in the portal, and the admin sees the email error with a Resend button.
 */
async function releaseToFamily(doc: any, options: { resend?: boolean } = {}) {
  const month = String(doc.month);
  // Refresh the numbers: approval happens after the month has closed, when the
  // last registers are in.
  const classroom: any = doc.classroom ? await Classroom.findById(doc.classroom).select("generatedSessions").lean() : null;
  if (classroom && !options.resend) {
    doc.stats = await computeMonthStats(classroom, idOf(doc.student), month).catch(() => doc.stats);
  }

  const student: any = await User.findById(doc.student).select("name username email parentName parentEmail avatar").lean();
  const coachUser: any = doc.coach ? await User.findById(doc.coach).select("avatar").lean().catch(() => null) : null;
  const contact = resolveStudentContact(student || { name: doc.studentName });
  const view = serializeFeedback({ ...(doc.toObject?.() || doc), status: "sent" }, { id: idOf(doc.student), role: "student" })!;
  const appUrl = resolvePublicAppUrl();
  const portalUrl = appUrl ? `${appUrl}/feedback?month=${month}` : "";

  let emailError = "";
  if (!contact.email) {
    emailError = "No parent or student email on file.";
  } else {
    const [studentLook, coachLook] = await Promise.all([loadableAvatar(student?.avatar, appUrl), loadableAvatar(coachUser?.avatar, appUrl)]);
    const input = {
      parentName: contact.parentName || contact.contactName,
      portalUrl,
      studentPhotoUrl: studentLook.photoUrl,
      studentColor: studentLook.color,
      coachPhotoUrl: coachLook.photoUrl,
      coachColor: coachLook.color,
    };
    const result: any = await sendAutomationEmail({
      to: contact.email,
      subject: feedbackEmailSubject(view),
      message: feedbackEmailText(view, input),
      htmlBody: feedbackEmailHtml(view, input),
      htmlIsFinal: true,
      metadata: { kind: "monthly_feedback_report", feedbackId: idOf(doc), month, recipientType: contact.emailSource },
    }).catch(() => ({ ok: false }));
    if (!result?.ok) emailError = result?.skipped ? "Email is not configured." : "The email could not be delivered.";
  }

  const firstRelease = doc.status !== "sent";
  doc.status = "sent";
  doc.sentAt = doc.sentAt || new Date();
  doc.emailTo = contact.email;
  doc.emailError = emailError;
  await doc.save();

  if (firstRelease && student?._id) {
    await Notification.create({
      user: student._id,
      type: "monthly_feedback",
      title: `Your ${monthLabel(month)} progress report is ready`,
      message: `${doc.coachName ? `Coach ${doc.coachName}` : "Your coach"} shared how your month went. Take a look!`,
      metadata: { href: `/feedback?month=${month}`, feedbackId: idOf(doc) },
    }).catch(() => null);
  }
}


/**
 * A classroom changed coach: its unfinished reports, and their tasks, go to the
 * new coach. Anything already submitted, approved or sent stays with the coach
 * who wrote it. A draft keeps its content so the new coach can finish it.
 *
 * A report is left where it is when the new coach already has one for that
 * student and month (they teach the student in another classroom too) - the
 * unique {month, student, coach} index allows only one.
 */
export async function transferPendingFeedbackToCoach(input: { classroomId: unknown; fromCoachId: unknown; toCoachId: unknown }) {
  const classroomId = idOf(input.classroomId);
  const fromCoachId = idOf(input.fromCoachId);
  const toCoachId = idOf(input.toCoachId);
  if (![classroomId, fromCoachId, toCoachId].every((id) => Types.ObjectId.isValid(id)) || fromCoachId === toCoachId) {
    return { moved: 0, kept: 0 };
  }
  await dbConnect();
  const classroom: any = await Classroom.findById(classroomId).select("coach instructor generatedSessions").lean();
  if (!classroom) return { moved: 0, kept: 0 };
  const months: string[] = await MonthlyFeedback.distinct("month", { classroom: classroomId, coach: fromCoachId, status: { $in: COACH_EDITABLE_STATUSES } });

  // From November 2026 a month's unwritten reports follow the batch to its new
  // permanent coach. Earlier months go to the coach who taught that month: past
  // classes were pinned to the outgoing coach before the swap, so those reports
  // stay with them and only a month the new coach mostly teaches moves.
  const active = new Map<string, boolean>();
  const isActiveCoach = (coachId: string) => active.get(coachId) !== false;
  const candidates = Array.from(
    new Set([toCoachId, ...months.map((month) => monthTeachingCoachId(classroom, monthBounds(month)))].filter(Boolean))
  );
  const people: any[] = candidates.length ? await User.find({ _id: { $in: candidates } }).select("name username isActive role").lean() : [];
  for (const person of people) active.set(idOf(person), person.isActive !== false && person.role !== "student");
  const byId = new Map(people.map((person) => [idOf(person), person]));

  let moved = 0;
  let kept = 0;
  for (const month of months) {
    const ownerId = reportCoachId(classroom, month, isActiveCoach);
    if (ownerId !== toCoachId) {
      kept += await MonthlyFeedback.countDocuments({ month, classroom: classroomId, coach: fromCoachId, status: { $in: COACH_EDITABLE_STATUSES } });
      continue;
    }
    const result = await rehomeClassroomReports(classroom, month, ownerId, byId);
    moved += result.moved;
    kept += result.kept;
  }
  return { moved, kept };
}

// ---------------------------------------------------------------------------
// Reassigning a report to another coach (admin, before it is submitted)
// ---------------------------------------------------------------------------

const LIVE_CLASSROOM = { isActive: { $ne: false }, isTestClassroom: { $ne: true }, isSessionInstance: { $ne: true }, classroomType: { $ne: "demo" }, status: { $ne: "cancelled" } };

function isActiveStaff(person: any) {
  return Boolean(person && person.isActive !== false && person.role !== "student");
}

/**
 * Coaches a report can be given to: every active instructor, plus anyone else
 * (an admin who teaches) holding a live classroom. Coaches who teach one of the
 * reports' students today are flagged so the picker can list them first.
 */
export async function reassignableCoaches(viewer: FeedbackViewer, feedbackIds: string[] = []) {
  if (!isReviewer(viewer)) throw new FeedbackError("Only admins can reassign feedback.", 403);
  await dbConnect();
  const ids = feedbackIds.map(toObjectId).filter(Boolean);
  const reports: any[] = ids.length ? await MonthlyFeedback.find({ _id: { $in: ids } }).select("student coach").lean() : [];
  const studentIds = Array.from(new Set(reports.map((row) => idOf(row.student)))).map(toObjectId).filter(Boolean);
  const currentCoachIds = new Set(reports.map((row) => idOf(row.coach)));

  const [roomCoaches, roomInstructors, teachingRooms] = await Promise.all([
    Classroom.distinct("coach", LIVE_CLASSROOM),
    Classroom.distinct("instructor", LIVE_CLASSROOM),
    studentIds.length ? Classroom.find({ ...LIVE_CLASSROOM, students: { $in: studentIds } }).select("coach instructor").lean<any[]>() : Promise.resolve([] as any[]),
  ]);
  const teaches = new Set(teachingRooms.map((room) => idOf(room.coach || room.instructor)).filter(Boolean));
  const holdsClassroom = [...roomCoaches, ...roomInstructors].filter(Boolean);

  const people: any[] = await User.find({
    isActive: { $ne: false },
    $or: [{ role: "instructor" }, { _id: { $in: holdsClassroom }, role: { $ne: "student" } }],
  })
    .select("name username role")
    .sort({ name: 1 })
    .lean();
  return people.map((person) => ({
    id: idOf(person),
    name: String(person.name || person.username || "Coach"),
    role: String(person.role || ""),
    teachesStudent: teaches.has(idOf(person)),
    isCurrent: currentCoachIds.size === 1 && currentCoachIds.has(idOf(person)),
  }));
}

/**
 * Moves reports the coach has not submitted yet (pending, draft, or sent back
 * for changes) to another coach, with their tasks. A draft keeps what was
 * written so far. The report is pinned to the chosen coach so the hourly
 * re-homing does not move it back - unless the chosen coach is the one the
 * automatic rule picks anyway, in which case it just follows the rule again.
 */
export async function reassignFeedback(input: ReassignInput, viewer: FeedbackViewer) {
  if (!isReviewer(viewer)) throw new FeedbackError("Only admins can reassign feedback.", 403);
  await dbConnect();
  const target: any = await User.findById(input.coachId).select("name username email role isActive").lean();
  if (!isActiveStaff(target)) throw new FeedbackError("That coach is not an active account.");
  const targetId = idOf(target);
  const targetName = String(target.name || target.username || "Coach");
  const admin: any = await User.findById(viewer.id).select("name username").lean();
  const adminName = String(admin?.name || admin?.username || "An admin");

  const results: { id: string; ok: boolean; error?: string }[] = [];
  const moved: any[] = [];
  const fromCoaches = new Map<string, string[]>();

  for (const id of input.ids) {
    try {
      const doc: any = await MonthlyFeedback.findById(id).lean();
      if (!doc) throw new FeedbackError("Feedback not found.", 404);
      const name = String(doc.studentName || "This student");
      if (!REASSIGNABLE_STATUSES.includes(doc.status)) {
        throw new FeedbackError(
          doc.status === "skipped" ? `${name}'s report was skipped - reopen it first.` : `${name}'s report has already been submitted and can no longer be reassigned.`,
          409
        );
      }
      const fromId = idOf(doc.coach);
      if (fromId === targetId) throw new FeedbackError(`${name}'s report is already with ${targetName}.`, 409);
      const clash = await MonthlyFeedback.exists({ _id: { $ne: doc._id }, month: doc.month, student: doc.student, coach: target._id });
      if (clash) throw new FeedbackError(`${targetName} already has a report for ${name} this month.`, 409);

      // Handing it back to the coach the automatic rule would pick? Then no pin.
      let automaticOwner = "";
      if (doc.classroom && isFeedbackMonth(doc.month)) {
        const classroom: any = await Classroom.findById(doc.classroom).select("coach instructor generatedSessions").lean();
        if (classroom) automaticOwner = reportCoachId(classroom, doc.month, () => true);
      }

      const updated = await MonthlyFeedback.updateOne(
        { _id: doc._id, coach: doc.coach, status: { $in: REASSIGNABLE_STATUSES } },
        {
          $set: {
            coach: target._id,
            coachName: targetName,
            coachPinned: automaticOwner !== targetId,
            reassignedBy: toObjectId(viewer.id),
            reassignedAt: new Date(),
            reassignedFromName: String(doc.coachName || ""),
            reassignNote: input.note,
          },
        }
      );
      if (!updated.modifiedCount) throw new FeedbackError(`${name}'s report changed while you were reassigning it - reload and try again.`, 409);

      moved.push({ ...doc, coach: target._id, coachName: targetName });
      fromCoaches.set(fromId, [...(fromCoaches.get(fromId) || []), name]);
      results.push({ id, ok: true });
    } catch (error) {
      results.push({ id, ok: false, error: error instanceof Error ? error.message : "Failed" });
    }
  }

  if (moved.length) {
    // The open task follows the report; a report whose task went missing gets
    // a fresh one. Both quietly - the coach gets one summary below, not one
    // email per student.
    await reassignAutoTasks("MonthlyFeedback", moved.map(idOf), target._id, adminName, { notify: false });
    for (const doc of moved) await raiseMonthlyFeedbackTask({ feedback: doc, monthLabel: monthLabel(doc.month), silent: true });
    await notifyReassignment({ target, targetName, adminName, moved, fromCoaches, note: input.note }).catch((error) =>
      console.error("[feedback] reassignment notice failed", error)
    );
  }
  return { results, moved: moved.length };
}

function nameList(names: string[]) {
  return names.slice(0, 5).join(", ") + (names.length > 5 ? ` and ${names.length - 5} more` : "");
}

async function notifyReassignment(input: { target: any; targetName: string; adminName: string; moved: any[]; fromCoaches: Map<string, string[]>; note: string }) {
  const first = input.moved[0];
  const month = String(first.month);
  const label = monthLabel(month);
  const count = input.moved.length;
  const names = input.moved.map((doc) => String(doc.studentName || "a student"));
  const noteLine = input.note ? ` Note: ${input.note}` : "";
  const href = count === 1 ? `/feedback?month=${month}&open=${idOf(first)}` : `/feedback?month=${month}`;
  const title = count === 1 ? `${names[0]}'s ${label} feedback is now yours` : `${count} ${label} feedback reports moved to you`;
  const message = `${input.adminName} gave you ${count === 1 ? "this report" : nameList(names)} to write.${noteLine}`;

  await Notification.create({ user: input.target._id, type: "monthly_feedback", title, message, metadata: { href, month } });
  if (input.target.email) {
    const appUrl = resolvePublicAppUrl();
    await sendAutomationEmail({
      to: String(input.target.email),
      subject: title,
      message: [`Hello ${input.targetName},`, "", message, "", appUrl ? `Open feedback: ${appUrl}${href}` : ""].filter(Boolean).join("\n"),
      metadata: { kind: "monthly_feedback_reassigned", month, href, actionLabel: "Open Feedback" },
    }).catch(() => null);
  }

  for (const [coachId, list] of Array.from(input.fromCoaches.entries())) {
    if (!Types.ObjectId.isValid(coachId)) continue;
    await Notification.create({
      user: coachId,
      type: "monthly_feedback",
      title: list.length === 1 ? `${list[0]}'s ${label} feedback moved to ${input.targetName}` : `${list.length} ${label} feedback reports moved to ${input.targetName}`,
      message: `${input.adminName} gave ${nameList(list)} to ${input.targetName}. You no longer need to write ${list.length === 1 ? "it" : "them"}.`,
      metadata: { href: `/feedback?month=${month}`, month },
    }).catch(() => null);
  }
}
