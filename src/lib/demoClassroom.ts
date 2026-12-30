import { trackMovedSessions } from "@/lib/sessionReminders";
import { academyTimeOfDay } from "@/lib/academyTime";
import { recordActivity } from "@/lib/activity";
import { demoClassroomCancelledReason } from "@/lib/demoReminderGuard";
import { actualSessionMinutes, scheduledPaymentMinutes } from "@/lib/teachingStats";
import { ensureDemoHomework } from "@/lib/demoHomework";
import { normalizeGoogleMeetUrl } from "@/lib/meetingUrl";
import { Booking } from "@/models/Booking";
import { Classroom } from "@/models/Classroom";
import { ClassroomSession } from "@/models/ClassroomLive";

/**
 * Cancel the demo classroom(s) belonging to closed demo bookings.
 *
 * Closing a demo used to update only the Booking, leaving its classroom sitting
 * in the schedule as an upcoming class for a lead that is no longer active - the
 * coach still saw it, and it still counted as upcoming work. Both close paths
 * (the Demo Center button and a CRM stage change) route through here so they
 * cannot drift apart again.
 *
 * Classrooms are cancelled rather than deleted so the history of what was
 * scheduled survives, and a delivered demo is never retroactively cancelled.
 */
const OPEN_SESSION_STATUSES = ["scheduled", "ongoing", "in_progress"];

/**
 * Whether a demo is booked rather than still waiting on an admin.
 *
 * The Demo Center sorts a booking into Booked/Upcoming on this rule, so editing
 * one has to consult the same rule to decide whether the edit is a reschedule or
 * an assignment. When the two were written out separately, saving a new time
 * pushed a confirmed demo back into Requested and the admin had to approve it a
 * second time to get it back.
 */
export function isConfirmedDemo(booking: { status?: string; demoStatus?: string } | null | undefined) {
  return booking?.demoStatus === "CLASSROOM_CREATED" || booking?.status === "confirmed";
}

export async function cancelDemoClassrooms(input: { bookingIds: Array<unknown>; reason?: string }) {
  const bookingIds = (input.bookingIds || []).filter(Boolean);
  if (!bookingIds.length) return { cancelled: 0 };

  // A demo classroom can be reached either way round: the booking points at the
  // classroom, and the classroom points back at the booking. Older records may
  // only have one of the two, so match on both.
  const bookings: any[] = await Booking.find({ _id: { $in: bookingIds } })
    .select("classroom")
    .lean();
  const classroomIds = bookings.map((booking) => booking.classroom).filter(Boolean);

  const result = await Classroom.updateMany(
    {
      $or: [{ demoBooking: { $in: bookingIds } }, ...(classroomIds.length ? [{ _id: { $in: classroomIds } }] : [])],
      // Never reopen or retroactively cancel a demo that already happened.
      status: { $nin: ["completed", "cancelled"] },
    },
    {
      $set: {
        status: "cancelled",
        isActive: false,
        "generatedSessions.$[session].status": "cancelled",
      },
    },
    { arrayFilters: [{ "session.status": { $in: OPEN_SESSION_STATUSES } }] }
  );

  return { cancelled: result.modifiedCount ?? 0 };
}

/**
 * Demo stages that are still before the class. Only these are closed when the
 * classroom is cancelled: a demo that was taught, missed or converted keeps the
 * outcome it already has.
 */
const PRE_CLASS_DEMO_STATUSES = ["REQUESTED", "COACH_ASSIGNED", "APPROVED", "CLASSROOM_CREATED", "RESCHEDULE_REQUESTED"];

/** The classroom-page actions that cancel a class. */
export function isClassroomCancelAction(action: unknown, classOutcome?: unknown) {
  const name = String(action || "");
  if (["cancel_class", "cancel_series", "cancel_session"].includes(name)) return true;
  return name === "mark_session_outcome" && String(classOutcome || "") === "cancelled";
}

/**
 * The reverse of `cancelDemoClassrooms`: the demo was cancelled from the
 * classroom page, so move its booking to Demo Closed the way the Demo Center
 * "Close" button does.
 *
 * Cancelling a class there used to change only the Classroom. The booking stayed
 * "confirmed", so the demo sat in Booked/Upcoming on the Demo Center and in the
 * CRM's "Demo Booked" stage for a class that was no longer on. Only acts once
 * the classroom has no class left to hold, and only on a demo still before its
 * class. The update goes through `findOneAndUpdate`, so the Booking hook moves
 * the CRM stage just as a Demo Center close does.
 */
export async function closeDemoBookingsForCancelledClassroom(input: { classroom: any; actorId?: string; reason?: string }) {
  const classroom = input.classroom;
  if (!classroom?._id || classroom.isSessionInstance) return { closed: 0 };
  if (classroom.classroomType !== "demo" && !classroom.demoBooking) return { closed: 0 };
  if (!demoClassroomCancelledReason(classroom)) return { closed: 0 };

  const bookings: any[] = await Booking.find({
    bookingType: "demo",
    $or: [{ classroom: classroom._id }, ...(classroom.demoBooking ? [{ _id: classroom.demoBooking }] : [])],
    demoStatus: { $in: PRE_CLASS_DEMO_STATUSES },
    status: { $ne: "cancelled" },
  })
    .select("_id student")
    .lean();

  const given = String(input.reason || "").trim();
  const reason = given ? `Demo class cancelled from the classroom page: ${given}` : "Demo class cancelled from the classroom page";
  let closed = 0;
  for (const booking of bookings) {
    // Re-checks the stage in the update itself, so a booking that moved on in
    // the meantime is left alone.
    const updated = await Booking.findOneAndUpdate(
      { _id: booking._id, demoStatus: { $in: PRE_CLASS_DEMO_STATUSES }, status: { $ne: "cancelled" } },
      { status: "cancelled", approvalStatus: "rejected", demoStatus: "CLOSED", cancellationReason: reason },
      { new: true }
    );
    if (!updated) continue;
    closed += 1;
    await recordActivity({
      actor: input.actorId,
      targetUser: String(booking.student || ""),
      type: "demo.booking.closed",
      label: "Moved demo to Demo Closed (class cancelled from the classroom)",
      entityType: "Booking",
      entityId: String(booking._id),
      metadata: { reason, source: "classroom", classroomId: String(classroom._id), event: "DEMO_CLOSED" },
    }).catch(() => undefined);
  }
  return { closed };
}

/**
 * Point a demo classroom's scheduled session at the approved time.
 *
 * A demo classroom holds one live session at a time, and that session - not the
 * classroom's own date - is what the join window, the live room and attendance
 * are keyed on. So a re-approval either moves the pending session, or, when the
 * previous one was already used, starts a fresh one.
 *
 * Rescheduling a missed demo MUST create a new session rather than revive the
 * old one: the old session's live room is ended and locked, and its attendance
 * record already exists, so reusing its id would hand the student and coach a
 * class they are bounced out of and an assessment that never opens. Reusing it
 * would also erase the record that the demo was missed.
 */
export function syncDemoSession(
  classroom: any,
  { start, startTimeLabel, durationMinutes }: { start: Date; startTimeLabel: string; durationMinutes: number }
) {
  const sessions = Array.isArray(classroom.generatedSessions) ? classroom.generatedSessions : [];
  const pending = sessions.find((item: any) => isPendingDemoSession(item));
  if (pending) {
    const clearRemindersOfMovedSessions = trackMovedSessions([pending]);
    pending.scheduledFor = start;
    pending.startTime = startTimeLabel;
    pending.durationMinutes = durationMinutes;
    pending.status = "scheduled";
    clearRemindersOfMovedSessions([pending]);
    return;
  }
  classroom.generatedSessions = [
    ...sessions,
    {
      sessionNumber: sessions.length + 1,
      topicName: "Demo assessment class",
      topicOrder: 0,
      scheduledFor: start,
      startTime: startTimeLabel,
      durationMinutes,
      status: "scheduled",
    },
  ];
}

/**
 * A session that has not been taught, attended or written off yet - the only
 * kind that can simply be moved to a new time.
 */
function isPendingDemoSession(session: any) {
  if (!session) return false;
  if (!["scheduled", "ongoing", "in_progress"].includes(String(session.status || ""))) return false;
  return !session.actualStartedAt && !session.actualEndedAt && !session.attendanceMarkedAt;
}

/**
 * Write off a demo class that was never delivered.
 *
 * The coach closing the live room is the usual way a demo is marked as a no
 * show, but a demo nobody opened at all never reaches that flow - the class time
 * simply passes and the classroom sits in the schedule as upcoming forever, with
 * the lead still filed under Booked/Upcoming. This is the admin's equivalent: it
 * leaves the classroom in exactly the state the live-room close leaves it in, so
 * the two cannot drift apart.
 *
 * Stamping `attendanceMarkedAt` matters as much as the status: it is what makes
 * `syncDemoSession` start a fresh session on a re-approval instead of reviving
 * this one, which is how a rebooked demo gets a live room it can actually enter.
 */
export async function markDemoClassroomMissed(input: {
  classroomId: unknown;
  outcome: "student_no_show" | "absent";
  actorId?: string;
}) {
  if (!input.classroomId) return null;
  const classroom: any = await Classroom.findById(input.classroomId);
  if (!classroom) return null;
  const sessions = Array.isArray(classroom.generatedSessions) ? classroom.generatedSessions : [];
  const target = sessions.find((item: any) => isPendingDemoSession(item));
  if (!target) return classroom;
  const now = new Date();
  target.status = input.outcome;
  target.coachAttendanceStatus = input.outcome === "student_no_show" ? "student_no_show" : "absent";
  target.attendanceMarkedAt = now;
  target.actualEndedAt = target.actualEndedAt || now;
  target.teachingMinutes = 0;
  target.actualTeachingMinutes = 0;
  target.conductedBy = target.conductedBy || input.actorId;
  target.summary = {
    ...(target.summary || {}),
    classOutcome: input.outcome,
    topicCompleted: false,
    creditPolicy: "demo_no_charge",
    markedByAdmin: true,
  };
  const allDone = sessions.every((item: any) => !isPendingDemoSession(item));
  classroom.status = allDone ? "completed" : classroom.status;
  await classroom.save();

  // A room the coach opened and walked away from is still joinable, and a demo
  // already written off must not be re-entered - so close it the same way the
  // class-close flow does.
  await ClassroomSession.updateOne(
    { classroom: classroom._id, scheduledSessionId: String(target._id), status: { $ne: "ended" } },
    { $set: { status: "ended", endedAt: now, locked: true } }
  );
  return classroom;
}

/** The states `markDemoClassroomMissed` and the live class-close flow leave a written-off demo session in. */
const WRITTEN_OFF_DEMO_STATUSES = ["student_no_show", "absent", "missed", "abandoned"];

/**
 * Undo a demo write-off.
 *
 * Marking a demo missed is a one-way door everywhere else in the app, and the
 * only way back used to be editing the database by hand. It is an easy button to
 * hit by mistake - the outcome dropdown sits next to Close Demo on every card
 * whose slot has passed - and hitting it on a demo that really was taught costs
 * more than the wrong label: the session drops to zero teaching minutes and
 * lands in the coach-pay review queue, so the coach is not paid for a class they
 * delivered. This puts the class back the way the coach's "completed" close
 * would have left it.
 *
 * A demo the coach closed properly before the mis-click never reached
 * `markDemoClassroomMissed` (it only touches a session that is still pending),
 * so there is nothing to restore and this returns the classroom untouched. The
 * booking is corrected either way by the caller.
 */
export async function markDemoClassroomDelivered(input: { classroomId: unknown; actorId?: string }) {
  if (!input.classroomId) return null;
  const classroom: any = await Classroom.findById(input.classroomId);
  if (!classroom) return null;
  const sessions = Array.isArray(classroom.generatedSessions) ? classroom.generatedSessions : [];
  // Newest first: a demo that was written off, rebooked and written off again
  // has more than one, and the mis-marked one is the latest.
  const target = [...sessions].reverse().find((item: any) => WRITTEN_OFF_DEMO_STATUSES.includes(String(item.status || "")));
  if (!target) return classroom;
  const now = new Date();
  const restoredFrom = String(target.status || "");
  target.status = "completed";
  target.coachAttendanceStatus = "present";
  target.attendanceMarkedAt = now;
  target.actualStartedAt = target.actualStartedAt || target.scheduledFor || now;
  target.actualEndedAt = target.actualEndedAt || now;
  // The write-off zeroed both counters; a demo that was taught is paid work.
  target.teachingMinutes = scheduledPaymentMinutes(target, classroom);
  target.actualTeachingMinutes = actualSessionMinutes(target);
  target.conductedBy = target.conductedBy || input.actorId;
  target.summary = {
    ...(target.summary || {}),
    classOutcome: "completed",
    topicCompleted: true,
    creditPolicy: "demo_no_charge",
    markedByAdmin: true,
    restoredFrom,
    restoredAt: now,
    restoredBy: input.actorId,
  };
  const allDone = sessions.every((item: any) => !isPendingDemoSession(item));
  classroom.status = allDone ? "completed" : classroom.status;
  await classroom.save();
  // The live room stays ended and locked: the class really did happen, and
  // reopening it would hand the coach a room to re-enter for a finished demo.
  return classroom;
}

/**
 * Create or move the demo classroom that backs a demo booking.
 *
 * Both the student and the coach reach a demo class through a Classroom, not
 * through the Booking - the join button, the live room, attendance and the demo
 * homework all hang off it. It used to be built only when an admin approved the
 * demo, so assigning a coach left both sides with nothing to open, and changing
 * the time afterwards moved the booking while the classroom kept pointing at the
 * old slot. Every path that fixes a coach and a time for a demo now goes through
 * here instead, so the classroom always matches the booking.
 */
export async function upsertDemoClassroom(input: {
  booking: any;
  coachId: unknown;
  studentId: unknown;
  start: Date;
  durationMinutes: number;
  meetingUrl?: string;
  studentName?: string;
  levelName?: string;
  withHomework?: boolean;
}) {
  const { booking, coachId, studentId, start, durationMinutes } = input;
  if (!booking?._id || !coachId || !studentId || Number.isNaN(start.getTime())) return null;
  // Classroom.startTime is read back as academy wall-clock time, so it has to be
  // written in academy time - toTimeString() would record the server's timezone
  // and shift the student's join window by the server offset.
  const startTimeLabel = academyTimeOfDay(start);
  const meetingUrl = normalizeGoogleMeetUrl(input.meetingUrl);
  const studentName = input.studentName || booking.student?.name || "Student";

  let classroom: any = booking.classroom ? await Classroom.findById(booking.classroom) : null;
  if (!classroom) classroom = await Classroom.findOne({ demoBooking: booking._id });

  if (!classroom) {
    classroom = await Classroom.create({
      title: `${studentName} - Demo Class`,
      description: booking.notes || "Demo class.",
      classroomType: "demo",
      demoBooking: booking._id,
      status: "scheduled",
      level: "beginner",
      levelName: input.levelName || booking.level || booking.student?.studentLevel || "Demo",
      topicName: "Demo assessment class",
      meetingProvider: "meet",
      meetingUrl,
      coach: coachId,
      instructor: coachId,
      students: [studentId],
      classDate: start,
      startTime: startTimeLabel,
      durationMinutes,
      generatedSessions: [{
        sessionNumber: 1,
        topicName: "Demo assessment class",
        topicOrder: 0,
        scheduledFor: start,
        startTime: startTimeLabel,
        durationMinutes,
        status: "scheduled",
      }],
      isActive: true,
    });
  } else {
    classroom.classroomType = "demo";
    classroom.demoBooking = booking._id;
    // Revive it if closing the demo had cancelled it - scheduling here means the
    // class is going ahead again.
    classroom.status = "scheduled";
    classroom.isActive = true;
    classroom.coach = coachId;
    classroom.instructor = coachId;
    classroom.classDate = start;
    classroom.startTime = startTimeLabel;
    classroom.durationMinutes = durationMinutes;
    if (meetingUrl) classroom.meetingUrl = meetingUrl;
    if (!(classroom.students || []).some((student: any) => String(student) === String(studentId))) {
      classroom.students = [...(classroom.students || []), studentId];
    }
    // The scheduled session is what the join window is built from, so it has to
    // follow the new time too - otherwise the classroom shows the new time while
    // the join button still tracks the old one.
    syncDemoSession(classroom, { start, startTimeLabel, durationMinutes });
    await classroom.save();
  }

  if (input.withHomework !== false) {
    // The demo student should meet homework the same way an enrolled student
    // does, so the starter assignment follows the classroom rather than waiting
    // for a coach to build one before the demo.
    await ensureDemoHomework({
      classroomId: classroom._id,
      coachId,
      studentId,
      dueAt: new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000),
    }).catch((error) => console.error("Demo homework seeding failed", error));
  }

  return classroom;
}
