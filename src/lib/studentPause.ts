import { Types } from "mongoose";

import { recordActivity } from "@/lib/activity";
import { createInvoice, planPriceForAssignment } from "@/lib/fees";
import { syncClassroomSessionInstances } from "@/lib/classroomSessionInstances";
import { sessionRosterWithStudent, studentsMissingFromSessionRoster } from "@/lib/classroomStudentExits";
import { pauseEmptyGroupsForStudent, resumeGroupsForStudent } from "@/lib/groupLifecycle";
import { notifyPauseStarted, notifyStudentResumed } from "@/lib/studentLifecycleNotifications";
import { notifyCoachesStudentPaused, notifyCoachesStudentResumed } from "@/lib/studentPauseCoachNotifications";
import { Batch } from "@/models/Batch";
import { Classroom } from "@/models/Classroom";
import { FeeAssignment, FeePlan, Invoice, Notification } from "@/models/Fee";
import { StudentPause } from "@/models/StudentPause";
import { User } from "@/models/User";
import { cancelPauseReinstateTask, resolvePauseReinstateTask } from "@/lib/tasks/taskTriggers";
import { isPauseReason } from "@/lib/retention/exitReasons";

// Invoices in these states have not been settled, so a pause can still move them.
const SHIFTABLE_INVOICE_STATUSES = ["draft", "unpaid", "overdue"];

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * The date a paused student's billing lands on: the day after they restart.
 * Kept as an end-of-day value like every other due date in `fees.ts`.
 */
function dueDateAfterRestart(restartDate: Date) {
  return pauseDayEnd(addDays(restartDate, 1))!;
}

/**
 * Move a set of invoices so the earliest of them falls on `anchor`. In practice
 * a paused student has exactly one invoice outstanding, so this is simply "due
 * the day after you restart"; when there happens to be more than one, the gaps
 * between them are preserved rather than piling every invoice onto one day.
 */
export function anchoredDueDates(originalDueDates: Date[], anchor: Date) {
  if (!originalDueDates.length) return [];
  const earliest = Math.min(...originalDueDates.map((date) => date.getTime()));
  return originalDueDates.map((date) => new Date(anchor.getTime() + (date.getTime() - earliest)));
}

export const pausedStudentMessage =
  "Your classes are paused at the moment. Fees are not being billed for the paused period - the academy will reinstate your account on the agreed restart date.";

export type PauseActor = {
  id: string;
  name?: string;
  role?: string;
};

function idOf(value: any) {
  return String(value?._id || value || "");
}

function toDate(value: any) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value);
  const raw = String(value);
  // A plain "YYYY-MM-DD" from a date input is parsed as UTC midnight by the
  // Date constructor, which lands on the previous day west of UTC. Read the
  // parts directly so the calendar day the admin picked is the day we store.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Start of the day - pauses and restarts are whole-day decisions. */
export function pauseDayStart(value: any) {
  const date = toDate(value);
  if (!date) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

/**
 * End of the day, so "paused till 30 Nov" includes 30 Nov. This is also the
 * shape every invoice due date takes in `fees.ts` (`monthlyDueDate` ends the day
 * the same way), so a restart date lines up exactly with the monthly cycle that
 * `ensureMonthlyInvoices` later generates from it.
 */
export function pauseDayEnd(value: any) {
  const date = toDate(value);
  if (!date) return null;
  date.setHours(23, 59, 59, 999);
  return date;
}

/** True while a pause record is live and its end date has not passed. */
export function isPauseWindowOpen(pause: any, now = new Date()) {
  if (!pause || pause.status !== "active") return false;
  const until = toDate(pause.pausedUntil);
  return !until || until.getTime() >= now.getTime();
}

export async function getActivePause(studentId: string) {
  if (!Types.ObjectId.isValid(studentId)) return null;
  return StudentPause.findOne({ student: new Types.ObjectId(studentId), status: "active" }).lean();
}

export async function isStudentPaused(studentId: string) {
  if (!Types.ObjectId.isValid(studentId)) return false;
  return Boolean(await StudentPause.exists({ student: new Types.ObjectId(studentId), status: "active" }));
}

/** Ids of every currently paused student - for filtering rosters and billing runs. */
export async function pausedStudentIds() {
  const rows: any[] = await StudentPause.find({ status: "active" }).select("student").lean();
  return new Set(rows.map((row) => idOf(row.student)).filter(Boolean));
}

/**
 * Take the student out of every classroom session that has not happened yet.
 * Batch membership and the classroom roster stay untouched, so resuming only has
 * to put the student back into the sessions ahead of them.
 */
async function removeFromFutureSessions(studentId: string, fromDate: Date) {
  const classrooms: any[] = await Classroom.find({
    students: new Types.ObjectId(studentId),
    isActive: { $ne: false },
    isSessionInstance: { $ne: true },
  });
  let updated = 0;

  // A generated session carries no roster of its own until something edits it -
  // it is taught to whoever is on the classroom. So the classroom roster is what
  // the student has to be taken out of, written onto the session as the list of
  // who is actually expected. Reading only `session.students` made this a no-op
  // on every untouched session, which is how a paused student stayed on the
  // register of classes running through their break. Anyone else already away is
  // left off the roster being written, so standing in for a missing one never
  // puts an earlier pause back on the register.
  const away = await pausedStudentIds();

  for (const classroom of classrooms) {
    let changed = false;
    const classroomRoster = (classroom.students || []).map(idOf).filter((id: string) => id === studentId || !away.has(id));
    (classroom.generatedSessions || []).forEach((session: any) => {
      const startsAt = toDate(session?.scheduledFor);
      if (!startsAt || startsAt.getTime() < fromDate.getTime() || session?.actualEndedAt) return;
      const own = (session.students || []).map(idOf);
      const roster = own.length ? own : classroomRoster;
      if (!roster.includes(studentId)) return;
      session.students = roster.filter((id: string) => id !== studentId);
      changed = true;
    });
    if (changed) {
      await classroom.save();
      await syncClassroomSessionInstances(idOf(classroom._id)).catch(() => undefined);
      updated += 1;
    }
  }
  return updated;
}

/**
 * Take every currently paused student off the sessions still ahead of them.
 *
 * Pauses recorded before a session roster was written at all, and pauses taken
 * while the removal only read `session.students`, left the student on the
 * register of classes running through their break. Re-running is harmless: a
 * student already off a session is not on its roster to remove.
 */
export async function syncPausedStudentRosters() {
  const pauses: any[] = await StudentPause.find({ status: "active" }).select("student pausedFrom").lean();
  let studentsChanged = 0;
  let classroomsUpdated = 0;
  for (const pause of pauses) {
    const studentId = idOf(pause.student);
    if (!studentId) continue;
    const updated = await removeFromFutureSessions(studentId, pauseDayStart(pause.pausedFrom) || pauseDayStart(new Date())!);
    if (!updated) continue;
    studentsChanged += 1;
    classroomsUpdated += updated;
  }
  return { pausesScanned: pauses.length, studentsChanged, classroomsUpdated };
}

export type SessionRosterRepair = {
  apply: boolean;
  classroomsScanned: number;
  classroomsUpdated: number;
  sessionsUpdated: number;
  studentsRestored: number;
  classrooms: Array<{ id: string; title: string; sessions: number; students: number }>;
};

const CLOSED_SESSION_STATUSES = new Set(["cancelled", "completed", "rescheduled", "missed"]);

/**
 * Put classroom members back on the upcoming sessions whose written-out roster
 * dropped them.
 *
 * Reinstating a paused student into a session with no roster of its own used to
 * write one holding only that student, and the classroom edit form changed
 * `classroom.students` without touching rosters sessions already had. Either way
 * the student is still in the classroom and on the coach's register, while the
 * live room turns them away as "not on the student list". Anyone meant to be off
 * stays off: students who left, are paused or deactivated, or whose batch
 * enrolment starts after the class.
 */
export async function repairSessionRosterLockouts(options: { apply?: boolean; now?: Date } = {}): Promise<SessionRosterRepair> {
  const apply = options.apply === true;
  const from = pauseDayStart(options.now || new Date())!;
  const classrooms: any[] = await Classroom.find({
    isActive: { $ne: false },
    isSessionInstance: { $ne: true },
    isTestClassroom: { $ne: true },
    status: { $nin: ["completed", "cancelled"] },
    generatedSessions: { $elemMatch: { scheduledFor: { $gte: from }, "students.0": { $exists: true } } },
  });

  const memberIds = Array.from(new Set(classrooms.flatMap((classroom) => (classroom.students || []).map(idOf)).filter(Boolean)));
  const batchIds = Array.from(new Set(classrooms.flatMap((classroom) => (classroom.batches || []).map(idOf)).filter(Boolean)));
  const [paused, inactive, batches] = await Promise.all([
    pausedStudentIds(),
    memberIds.length ? User.find({ _id: { $in: memberIds }, isActive: false }).select("_id").lean() : Promise.resolve([]),
    batchIds.length ? Batch.find({ _id: { $in: batchIds } }).select("studentEnrollments").lean() : Promise.resolve([]),
  ]);
  const skip = new Set<string>([...Array.from(paused), ...(inactive as any[]).map((user) => idOf(user._id))]);
  const enrolmentsByBatch = new Map((batches as any[]).map((batch) => [idOf(batch._id), batch.studentEnrollments || []]));

  const result: SessionRosterRepair = {
    apply,
    classroomsScanned: classrooms.length,
    classroomsUpdated: 0,
    sessionsUpdated: 0,
    studentsRestored: 0,
    classrooms: [],
  };

  for (const classroom of classrooms) {
    const joinedAt = new Map<string, Date>();
    (classroom.batches || []).forEach((batchId: any) => {
      (enrolmentsByBatch.get(idOf(batchId)) || []).forEach((entry: any) => {
        const studentId = idOf(entry?.student);
        const enrolledAt = toDate(entry?.enrolledAt);
        if (!studentId || !enrolledAt) return;
        const known = joinedAt.get(studentId);
        if (!known || enrolledAt.getTime() < known.getTime()) joinedAt.set(studentId, enrolledAt);
      });
    });

    let sessions = 0;
    const restored = new Set<string>();
    (classroom.generatedSessions || []).forEach((session: any) => {
      const startsAt = toDate(session?.scheduledFor);
      if (!startsAt || startsAt.getTime() < from.getTime() || session?.actualEndedAt) return;
      if (CLOSED_SESSION_STATUSES.has(String(session?.status || ""))) return;
      const missing = studentsMissingFromSessionRoster(classroom, session, { skip, joinedAt });
      if (!missing.length) return;
      sessions += 1;
      missing.forEach((studentId) => restored.add(studentId));
      if (apply) session.students = [...session.students, ...missing.map((studentId) => new Types.ObjectId(studentId))];
    });

    if (!sessions) continue;
    result.classroomsUpdated += 1;
    result.sessionsUpdated += sessions;
    result.studentsRestored += restored.size;
    result.classrooms.push({ id: idOf(classroom._id), title: classroom.title || "", sessions, students: restored.size });
    if (apply) {
      await classroom.save();
      await syncClassroomSessionInstances(idOf(classroom._id)).catch(() => undefined);
    }
  }

  return result;
}

/**
 * Put the student back on the roster of every session from `fromDate` onwards in
 * the classrooms attached to the batch they are returning to.
 */
async function restoreToFutureSessions(studentId: string, batchId: string, fromDate: Date) {
  if (!batchId || !Types.ObjectId.isValid(batchId)) return 0;
  const classrooms: any[] = await Classroom.find({
    batches: new Types.ObjectId(batchId),
    isActive: { $ne: false },
    isSessionInstance: { $ne: true },
    status: { $nin: ["completed", "cancelled"] },
  });
  let updated = 0;

  for (const classroom of classrooms) {
    let changed = false;
    const roster = (classroom.students || []).map(idOf);
    if (!roster.includes(studentId)) {
      classroom.students = [...roster, studentId];
      changed = true;
    }
    (classroom.generatedSessions || []).forEach((session: any) => {
      const startsAt = toDate(session?.scheduledFor);
      if (!startsAt || startsAt.getTime() < fromDate.getTime() || session?.actualEndedAt) return;
      // A session with no roster of its own already includes every classroom
      // member; appending to it would leave this student alone on the list.
      const next = sessionRosterWithStudent(session, studentId);
      if (!next) return;
      session.students = next;
      changed = true;
    });
    if (changed) {
      await classroom.save();
      await syncClassroomSessionInstances(idOf(classroom._id)).catch(() => undefined);
      updated += 1;
    }
  }
  return updated;
}

/**
 * Move every unsettled invoice dated on or after the pause so it comes due the
 * day after the student is expected back, rather than falling due during a break
 * they are not being taught through. Paid invoices and dues already outstanding
 * before the pause are left alone - the student still owes those.
 *
 * The anchor here is provisional, taken from the booked restart date; `resumeStudent`
 * redoes it against the day the student actually came back. The original due
 * dates are recorded on the pause so that redo never compounds, and so the whole
 * thing can be undone if the pause was a mistake.
 */
async function shiftUpcomingInvoices(studentId: string, fromDate: Date, anchor: Date, actor?: PauseActor) {
  const invoices: any[] = await Invoice.find({
    student: new Types.ObjectId(studentId),
    status: { $in: SHIFTABLE_INVOICE_STATUSES },
    dueDate: { $gte: fromDate },
  }).sort({ dueDate: 1 });

  const newDueDates = anchoredDueDates(
    invoices.map((invoice: any) => new Date(invoice.dueDate)),
    anchor
  );

  const shifted: any[] = [];
  for (const [index, invoice] of invoices.entries()) {
    const originalDueDate = new Date(invoice.dueDate);
    const dueDate = newDueDates[index];
    invoice.dueDate = dueDate;
    // An overdue invoice whose new due date is in the future is not overdue any
    // more; it goes back to simply unpaid.
    if (invoice.status === "overdue" && dueDate.getTime() > Date.now()) invoice.status = "unpaid";
    invoice.notes = [invoice.notes, `Due date moved to ${dueDate.toLocaleDateString("en-IN")} because the student was paused.`]
      .filter(Boolean)
      .join(" ");
    await invoice.save();
    shifted.push({
      invoice: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      title: invoice.title,
      originalDueDate,
      dueDate,
      totalAmount: invoice.totalAmount,
      type: invoice.type,
    });
    await recordActivity({
      actor: actor?.id,
      targetUser: studentId,
      type: "fees.invoice.due_date_shifted",
      label: `Moved invoice ${invoice.invoiceNumber || ""} to ${dueDate.toLocaleDateString("en-IN")} after pausing the student`.trim(),
      entityType: "Invoice",
      entityId: invoice._id.toString(),
      metadata: { invoiceNumber: invoice.invoiceNumber, originalDueDate, dueDate, anchor, source: "student_pause" },
    });
  }
  return shifted;
}

/**
 * Re-anchor the moved invoices on the day after the student actually restarted.
 * Worked out from each invoice's original due date, so re-running it - or a
 * restart date that changes - never compounds the earlier move.
 */
async function reshiftInvoices(pause: any, anchor: Date, actor?: PauseActor) {
  const entries = (pause.shiftedInvoices || []).filter((entry: any) => entry?.originalDueDate);
  const newDueDates = anchoredDueDates(
    entries.map((entry: any) => new Date(entry.originalDueDate)),
    anchor
  );
  for (const [index, entry] of entries.entries()) {
    const invoice: any = await Invoice.findById(entry.invoice);
    if (!invoice || invoice.status === "paid" || invoice.status === "cancelled") continue;
    const dueDate = newDueDates[index];
    invoice.dueDate = dueDate;
    if (invoice.status === "overdue" && dueDate.getTime() > Date.now()) invoice.status = "unpaid";
    await invoice.save();
    entry.dueDate = dueDate;
    pause.markModified?.("shiftedInvoices");
    await recordActivity({
      actor: actor?.id,
      targetUser: idOf(pause.student),
      type: "fees.invoice.due_date_shifted",
      label: `Set invoice ${invoice.invoiceNumber || ""} due ${dueDate.toLocaleDateString("en-IN")} after the student restarted`.trim(),
      entityType: "Invoice",
      entityId: invoice._id.toString(),
      metadata: { invoiceNumber: invoice.invoiceNumber, originalDueDate: entry.originalDueDate, dueDate, anchor, source: "student_pause_resume" },
    });
  }
  return entries.length;
}

/** Put shifted invoices back on their original dates - used when a pause is cancelled by mistake. */
async function restoreShiftedInvoices(pause: any) {
  let restored = 0;
  for (const entry of pause.shiftedInvoices || []) {
    const invoice: any = await Invoice.findById(entry.invoice);
    if (!invoice || invoice.status === "paid" || !entry.originalDueDate) continue;
    invoice.dueDate = new Date(entry.originalDueDate);
    await invoice.save();
    restored += 1;
  }
  // Pauses recorded before invoices were shifted rather than voided still carry
  // a voided list, so those are put back the old way.
  for (const entry of pause.voidedInvoices || []) {
    const invoice: any = await Invoice.findById(entry.invoice);
    if (!invoice || invoice.status !== "cancelled") continue;
    invoice.status = entry.previousStatus || "unpaid";
    await invoice.save();
    restored += 1;
  }
  return restored;
}

export type PauseStudentInput = {
  studentId: string;
  batchId?: string;
  pausedFrom?: string | Date;
  pausedUntil: string | Date;
  expectedRestartDate?: string | Date;
  reason?: string;
  reasonCategory?: string;
  actor: PauseActor;
};

export async function pauseStudent(input: PauseStudentInput) {
  const studentId = String(input.studentId || "");
  if (!Types.ObjectId.isValid(studentId)) throw new Error("Select a valid student.");

  const student: any = await User.findOne({ _id: studentId, role: "student" }).select("name email batches isActive").lean();
  if (!student) throw new Error("Student not found.");
  if (student.isActive === false) throw new Error("This student account is deactivated. Reactivate the account before pausing it from a batch.");
  if (await StudentPause.exists({ student: new Types.ObjectId(studentId), status: "active" })) {
    throw new Error("This student is already paused. Resume the existing pause before starting a new one.");
  }

  const pausedFrom = pauseDayStart(input.pausedFrom) || pauseDayStart(new Date())!;
  const pausedUntil = pauseDayEnd(input.pausedUntil);
  if (!pausedUntil) throw new Error("Enter the date the pause runs until.");
  if (pausedUntil.getTime() < pausedFrom.getTime()) throw new Error("The pause end date cannot be before the pause start date.");
  const expectedRestartDate = pauseDayStart(input.expectedRestartDate) || null;

  const batchId = input.batchId && Types.ObjectId.isValid(input.batchId)
    ? input.batchId
    : idOf((student.batches || [])[0]);
  const batch: any = batchId && Types.ObjectId.isValid(batchId) ? await Batch.findById(batchId).select("name").lean() : null;

  const assignment: any = await FeeAssignment.findOne({ student: new Types.ObjectId(studentId) }).populate("plan").lean();
  // Billing waits for the student. The provisional due date is the day after the
  // restart the academy booked - `expectedRestartDate` when one was agreed, the
  // day the pause runs to otherwise; `resumeStudent` redoes it against the day
  // they actually came back.
  const shiftedInvoices = await shiftUpcomingInvoices(
    studentId,
    pausedFrom,
    dueDateAfterRestart(expectedRestartDate || pausedUntil),
    input.actor
  );

  const pause: any = await StudentPause.create({
    student: new Types.ObjectId(studentId),
    batch: batch?._id,
    batchName: batch?.name || "",
    status: "active",
    pausedFrom,
    pausedUntil,
    expectedRestartDate,
    reason: input.reason?.trim() || "",
    reasonCategory: isPauseReason(input.reasonCategory) ? input.reasonCategory : undefined,
    pausedAt: new Date(),
    pausedBy: input.actor?.id,
    pausedByName: input.actor?.name || "",
    pausedByRole: input.actor?.role || "",
    shiftedInvoices,
    feeSnapshot: assignment
      ? {
          assignment: assignment._id,
          plan: assignment.plan?._id,
          planName: assignment.plan?.name || "",
          planType: assignment.type,
          billingStartDate: assignment.billingStartDate,
          firstDueDate: assignment.firstDueDate,
        }
      : undefined,
  });

  await User.updateOne(
    { _id: studentId },
    { $set: { isPaused: true, pausedUntil, pauseExpectedRestartDate: expectedRestartDate, pauseRecord: pause._id } }
  );

  const sessionsUpdated = await removeFromFutureSessions(studentId, pausedFrom);
  // A pause empties a one-student batch, so the batch and its classrooms are
  // paused too rather than left on the coach's board with nobody in them.
  // Nothing is cancelled: resuming re-dates the waiting classes from the
  // restart day, and cancelling the pause puts everything back as it was.
  const { classroomsPaused, batchesPaused } = await pauseEmptyGroupsForStudent(studentId, {
    pausedFrom,
    pausedUntil,
    actor: input.actor,
  });
  await StudentPause.updateOne(
    { _id: pause._id },
    { $set: { pausedGroups: { batches: batchesPaused.map((group) => group.id), classrooms: classroomsPaused.map((group) => group.id) } } }
  ).catch(() => undefined);

  await Notification.create({
    user: studentId,
    type: "batch_pause",
    title: "Your classes are paused",
    message: `Your classes are paused until ${pausedUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}. No fees will be billed for the paused period.`,
    metadata: { pause: pause._id.toString(), pausedUntil, expectedRestartDate },
  }).catch(() => undefined);

  await recordActivity({
    actor: input.actor?.id,
    targetUser: studentId,
    type: "student.pause.started",
    label: `Paused ${student.name} from ${batch?.name || "classes"} until ${pausedUntil.toLocaleDateString("en-IN")}`,
    entityType: "StudentPause",
    entityId: pause._id.toString(),
    metadata: {
      batch: idOf(batch?._id),
      batchName: batch?.name || "",
      pausedFrom,
      pausedUntil,
      expectedRestartDate,
      shiftedInvoices: shiftedInvoices.length,
      classroomsUpdated: sessionsUpdated,
      classroomsPaused: classroomsPaused.length,
      batchesPaused: batchesPaused.length,
      reason: input.reason || "",
    },
  });

  // Fire-and-forget: a messaging failure must not undo a completed pause.
  void notifyPauseStarted(pause, student).catch((error) => console.error("Pause start notice failed", error));
  // Batch membership stays through a pause, so the coaches are still findable here.
  void notifyCoachesStudentPaused(pause).catch((error) => console.error("Pause coach notice failed", error));

  return { pause, shiftedInvoices, classroomsUpdated: sessionsUpdated, classroomsPaused, batchesPaused };
}

export type UpdatePauseInput = {
  pauseId: string;
  pausedUntil?: string | Date;
  expectedRestartDate?: string | Date;
  reason?: string;
  reasonCategory?: string;
  actor: PauseActor;
};

export async function updatePause(input: UpdatePauseInput) {
  const pause: any = await StudentPause.findById(input.pauseId);
  if (!pause) throw new Error("Pause record not found.");
  if (pause.status !== "active") throw new Error("Only a running pause can be edited.");

  if (input.pausedUntil !== undefined) {
    const pausedUntil = pauseDayEnd(input.pausedUntil);
    if (!pausedUntil) throw new Error("Enter a valid pause end date.");
    if (pausedUntil.getTime() < new Date(pause.pausedFrom).getTime()) {
      throw new Error("The pause end date cannot be before the pause start date.");
    }
    pause.pausedUntil = pausedUntil;
  }
  if (input.expectedRestartDate !== undefined) {
    pause.expectedRestartDate = pauseDayStart(input.expectedRestartDate);
  }
  if (input.reason !== undefined) pause.reason = input.reason.trim();
  if (input.reasonCategory !== undefined) pause.reasonCategory = isPauseReason(input.reasonCategory) ? input.reasonCategory : undefined;
  await pause.save();

  await User.updateOne(
    { _id: pause.student },
    { $set: { pausedUntil: pause.pausedUntil, pauseExpectedRestartDate: pause.expectedRestartDate || null } }
  );

  await recordActivity({
    actor: input.actor?.id,
    targetUser: idOf(pause.student),
    type: "student.pause.updated",
    label: `Updated pause dates for ${pause.batchName || "student"}`,
    entityType: "StudentPause",
    entityId: pause._id.toString(),
    metadata: { pausedUntil: pause.pausedUntil, expectedRestartDate: pause.expectedRestartDate },
  });
  return pause;
}

export type ResumeStudentInput = {
  pauseId: string;
  batchId?: string;
  nextInvoiceDate: string | Date;
  restartDate?: string | Date;
  note?: string;
  actor: PauseActor;
};

/**
 * Put a paused student back into a batch and restart billing. The caller decides
 * the date of the first invoice after the break; the fee plan's own cycle runs on
 * from there, so every later invoice lands on that day of the month.
 */
export async function resumeStudent(input: ResumeStudentInput) {
  const pause: any = await StudentPause.findById(input.pauseId);
  if (!pause) throw new Error("Pause record not found.");
  if (pause.status !== "active") throw new Error("This pause has already been closed.");

  const studentId = idOf(pause.student);
  const student: any = await User.findOne({ _id: studentId, role: "student" }).select("name batches isActive").lean();
  if (!student) throw new Error("Student not found.");

  const nextInvoiceDate = pauseDayEnd(input.nextInvoiceDate);
  if (!nextInvoiceDate) throw new Error("Choose the date of the first invoice after the restart.");
  const restartDate = pauseDayStart(input.restartDate) || pauseDayStart(new Date())!;

  const targetBatchId = input.batchId && Types.ObjectId.isValid(input.batchId) ? input.batchId : idOf(pause.batch);
  const targetBatch: any = targetBatchId && Types.ObjectId.isValid(targetBatchId)
    ? await Batch.findById(targetBatchId).select("name students studentEnrollments").lean()
    : null;
  if (targetBatchId && !targetBatch) throw new Error("The selected batch no longer exists.");

  // Move the student across batches when the return batch is a different one.
  const previousBatchId = idOf(pause.batch);
  if (targetBatch) {
    if (previousBatchId && previousBatchId !== targetBatchId) {
      await Batch.updateOne(
        { _id: previousBatchId },
        { $pull: { students: new Types.ObjectId(studentId), studentEnrollments: { student: new Types.ObjectId(studentId) } } }
      );
      await User.updateOne({ _id: studentId }, { $pull: { batches: new Types.ObjectId(previousBatchId) } });
    }
    await Batch.updateOne({ _id: targetBatch._id }, { $addToSet: { students: new Types.ObjectId(studentId) } });
    const alreadyEnrolled = (targetBatch.studentEnrollments || []).some((entry: any) => idOf(entry?.student) === studentId);
    if (!alreadyEnrolled) {
      await Batch.updateOne(
        { _id: targetBatch._id },
        { $push: { studentEnrollments: { student: new Types.ObjectId(studentId), enrolledAt: restartDate } } }
      );
    }
    await User.updateOne({ _id: studentId }, { $addToSet: { batches: targetBatch._id } });
  }

  await User.updateOne(
    { _id: studentId },
    { $set: { isPaused: false }, $unset: { pausedUntil: 1, pauseExpectedRestartDate: 1, pauseRecord: 1 } }
  );

  // Restart the groups first: `restoreToFutureSessions` only looks at running
  // classrooms, and it is the resume that re-dates the waiting classes onto the
  // schedule from the restart day.
  const { classroomsResumed, batchesResumed } = await resumeGroupsForStudent(studentId, { restartDate, actor: input.actor });
  // Redo the move against the real restart date: the outstanding invoice comes
  // due the day after the student is back.
  const invoicesShifted = await reshiftInvoices(pause, dueDateAfterRestart(restartDate), input.actor);
  const classroomsUpdated = targetBatch ? await restoreToFutureSessions(studentId, idOf(targetBatch._id), restartDate) : 0;

  // Restart the billing cycle from the chosen date and raise that first invoice.
  const invoice: any = await restartBilling({ studentId, studentName: student.name, nextInvoiceDate, restartDate, actor: input.actor });

  pause.status = "resumed";
  pause.restartDate = restartDate;
  pause.resumedAt = new Date();
  pause.resumedBy = input.actor?.id;
  pause.resumedByName = input.actor?.name || "";
  pause.resumeBatch = targetBatch?._id;
  pause.resumeBatchName = targetBatch?.name || "";
  pause.nextInvoiceDate = nextInvoiceDate;
  pause.resumeInvoice = invoice?._id;
  pause.resumeInvoiceNumber = invoice?.invoiceNumber || "";
  pause.resumeNote = input.note?.trim() || "";
  await pause.save();

  await Notification.create({
    user: studentId,
    type: "batch_pause",
    title: "Welcome back - your classes have restarted",
    message: `You are back in ${targetBatch?.name || "your batch"}. Your next invoice is dated ${nextInvoiceDate.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`,
    metadata: { pause: pause._id.toString(), batch: idOf(targetBatch?._id), nextInvoiceDate },
  }).catch(() => undefined);

  await recordActivity({
    actor: input.actor?.id,
    targetUser: studentId,
    type: "student.pause.resumed",
    label: `Reinstated ${student.name} into ${targetBatch?.name || "classes"}`,
    entityType: "StudentPause",
    entityId: pause._id.toString(),
    metadata: {
      batch: idOf(targetBatch?._id),
      batchName: targetBatch?.name || "",
      previousBatch: previousBatchId,
      batchChanged: Boolean(previousBatchId && targetBatchId && previousBatchId !== targetBatchId),
      restartDate,
      nextInvoiceDate,
      invoice: invoice?._id?.toString?.() || "",
      invoiceNumber: invoice?.invoiceNumber || "",
      classroomsUpdated,
      classroomsResumed: classroomsResumed.length,
      batchesResumed: batchesResumed.length,
      invoicesShifted,
      note: input.note || "",
    },
  });

  void notifyStudentResumed(pause, student, restartDate).catch((error) => console.error("Resume notice failed", error));
  void notifyCoachesStudentResumed(pause, restartDate).catch((error) => console.error("Resume coach notice failed", error));

  await resolvePauseReinstateTask(pause._id, input.actor?.id);
  return { pause, invoice, classroomsUpdated, classroomsResumed, batchesResumed, invoicesShifted };
}

/**
 * Re-anchor the student's fee plan to the restart date and raise the first
 * invoice of the new cycle. Monthly plans bill from that date onwards; credit
 * plans get a fresh recharge invoice due on it.
 */
async function restartBilling(input: { studentId: string; studentName?: string; nextInvoiceDate: Date; restartDate: Date; actor: PauseActor }) {
  const assignment: any = await FeeAssignment.findOne({ student: new Types.ObjectId(input.studentId) });
  if (!assignment) return null;
  const plan: any = await FeePlan.findById(assignment.plan).lean();
  if (!plan) return null;

  assignment.billingStartDate = input.nextInvoiceDate;
  assignment.firstDueDate = input.nextInvoiceDate;
  assignment.history = [
    ...(assignment.history || []),
    `${new Date().toISOString()} | ${plan.name} | ${assignment.type} | Billing restarted after pause, first invoice ${input.nextInvoiceDate.toLocaleDateString("en-IN")}`,
  ];
  await assignment.save();

  const existing = await Invoice.exists({
    student: new Types.ObjectId(input.studentId),
    assignment: assignment._id,
    dueDate: input.nextInvoiceDate,
    status: { $ne: "cancelled" },
  });
  if (existing) return null;

  // A pause moves the student's unpaid invoices past the break instead of
  // voiding them, so one of those is usually already waiting when they come
  // back. Raising another here would bill the same month twice.
  const pending = await Invoice.exists({
    student: new Types.ObjectId(input.studentId),
    status: { $in: SHIFTABLE_INVOICE_STATUSES },
    dueDate: { $gte: input.restartDate },
  });
  if (pending) return null;

  const isCredits = assignment.type === "credits";
  return createInvoice({
    student: input.studentId,
    plan: plan._id.toString(),
    assignment: assignment._id.toString(),
    type: isCredits ? "credits" : "monthly",
    title: isCredits
      ? `${plan.name} credit recharge`
      : `${plan.name} - ${input.nextInvoiceDate.toLocaleString("en-IN", { month: "long", year: "numeric" })}`,
    ...planPriceForAssignment(plan, assignment),
    issueDate: input.nextInvoiceDate,
    dueDate: input.nextInvoiceDate,
    credits: isCredits ? Number(plan.credits || 0) : 0,
    notes: "Generated when the student was reinstated after a pause",
    invoiceMode: plan.gstMode || "non_gst",
    gstPercentage: Number(plan.gstPercentage || 0),
    activity: {
      actor: input.actor?.id,
      source: "manual_admin",
      label: `Generated the first invoice after reinstating ${input.studentName || "the student"}`,
    },
  });
}

export type CancelPauseInput = {
  pauseId: string;
  reason?: string;
  restoreInvoices?: boolean;
  actor: PauseActor;
};

/** Undo a pause that should not have been recorded, without restarting billing. */
export async function cancelPause(input: CancelPauseInput) {
  const pause: any = await StudentPause.findById(input.pauseId);
  if (!pause) throw new Error("Pause record not found.");
  if (pause.status !== "active") throw new Error("This pause has already been closed.");

  const studentId = idOf(pause.student);
  const restored = input.restoreInvoices === false ? 0 : await restoreShiftedInvoices(pause);
  const restoreFrom = pauseDayStart(new Date())!;

  await User.updateOne(
    { _id: studentId },
    { $set: { isPaused: false }, $unset: { pausedUntil: 1, pauseExpectedRestartDate: 1, pauseRecord: 1 } }
  );
  // Cancelling means the pause should never have happened, so the classes go
  // back where they were: resuming from the original pause start leaves every
  // waiting session on the date it already had.
  const { classroomsResumed, batchesResumed } = await resumeGroupsForStudent(studentId, {
    restartDate: pauseDayStart(pause.pausedFrom) || restoreFrom,
    reschedule: false,
    actor: input.actor,
  });
  const classroomsUpdated = pause.batch ? await restoreToFutureSessions(studentId, idOf(pause.batch), restoreFrom) : 0;

  pause.status = "cancelled";
  pause.cancelledAt = new Date();
  pause.cancelledBy = input.actor?.id;
  pause.cancelledByName = input.actor?.name || "";
  pause.cancelReason = input.reason?.trim() || "";
  await pause.save();

  await recordActivity({
    actor: input.actor?.id,
    targetUser: studentId,
    type: "student.pause.cancelled",
    label: `Cancelled the pause for ${pause.batchName || "student"}`,
    entityType: "StudentPause",
    entityId: pause._id.toString(),
    metadata: {
      invoicesRestored: restored,
      classroomsUpdated,
      classroomsResumed: classroomsResumed.length,
      batchesResumed: batchesResumed.length,
      reason: input.reason || "",
    },
  });

  await cancelPauseReinstateTask(pause._id);
  // The coaches were told the student was away; tell them it is off. A pause
  // cancelled before it began leaves the student due back on its start day.
  const pauseStart = pauseDayStart(pause.pausedFrom);
  const backOn = pauseStart && pauseStart.getTime() > restoreFrom.getTime() ? pauseStart : restoreFrom;
  void notifyCoachesStudentResumed(pause, backOn).catch((error) => console.error("Cancel pause coach notice failed", error));
  return { pause, invoicesRestored: restored, classroomsUpdated, classroomsResumed, batchesResumed };
}
