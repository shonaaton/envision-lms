import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CalendarCheck, CheckCircle2, Clock3, Copy, Repeat2, Download, GraduationCap, History, Link as LinkIcon, MessageSquareText, PlayCircle, RefreshCw, RotateCcw, Trash2, UserCheck, UserX, Users, XCircle } from "lucide-react";
import { auth } from "@/lib/auth";
import { canAccessFeature } from "@/lib/featureAccess";
import { dbConnect } from "@/lib/db";
import { academyDateTimeLocalInput, formatAcademyDateTime, parseAcademyDateTimeLocal } from "@/lib/academyTime";
import { notifyDemoConverted, notifyDemoMissed } from "@/lib/demoWorkflow";
import { canExportDemoAssessments } from "@/lib/demoAssessmentExport";
import { crmStagesForStudents, type StudentCrmStage } from "@/lib/crm/leadStage";
import { reconcileDemoStagesFromCrm } from "@/lib/crm/reconcile";
import { cancelLeadTasks, raiseDemoAssessmentTask, resolveConversionCallTasks } from "@/lib/tasks/taskTriggers";
import { withdrawDemoAssessment } from "@/lib/demoNotDelivered";
import { pendingDuplicateReviews, reviewDuplicateFlag } from "@/lib/duplicateAccounts";
import { duplicateReasonSummary } from "@/lib/identityMatch";
import { recordActivity } from "@/lib/activity";
import { cancelDemoClassrooms, isConfirmedDemo, markDemoClassroomDelivered, markDemoClassroomMissed, upsertDemoClassroom } from "@/lib/demoClassroom";
import { COURSE_TIER_LABELS } from "@/lib/courseTiers";
import { CURRICULUM_TIER_OPTIONS, curriculumLevels, curriculumSessionByNumber } from "@/lib/demoCurriculum";
import { bookDemoForAccount, bookReDemo, changeDemoCoach, coachClash, confirmDemoBooking } from "@/lib/demoScheduling";
import { deleteDemoRecords } from "@/lib/deleteDemoRecords";
import { normalizeGoogleMeetUrl, parseMeetingUrlInput } from "@/lib/meetingUrl";
import { PopupShell, PopupTrigger } from "@/components/HashPopup";
import {
  CALCULATION_POWER,
  ENDGAME_KNOWLEDGE,
  OVERALL_STRENGTH,
  POSITIONAL_SENSE,
  TACTICAL_STRENGTH,
  scaleLabel,
} from "@/lib/demoAssessmentScales";
import { Activity } from "@/models/Activity";
import { Booking } from "@/models/Booking";
import { Classroom } from "@/models/Classroom";
import { DemoFeedback } from "@/models/Onboarding";
import { User } from "@/models/User";
import { Course } from "@/models/Course";
import { Batch } from "@/models/Batch";
import {
  assignLeadOwnerManually,
  leadOwnersForStudents,
  demoOwnerRestriction,
  ownsDemoLead,
  salesOwnerOptions,
  syncDemoSalesOwners,
  type ResolvedLeadOwner,
  type SalesOwnerOption,
} from "@/lib/demoLeadOwner";

export const dynamic = "force-dynamic";

type DemoTab = "accounts" | "requested" | "upcoming" | "completed" | "missed" | "converted" | "closed" | "duplicates" | "assessments" | "history";
type DemoManagerSession = Awaited<ReturnType<typeof auth>> & { user: { id?: string; role?: string } };

const tabs: Array<{ id: DemoTab; label: string }> = [
  { id: "accounts", label: "Signed Up (No Demo)" },
  { id: "requested", label: "Requested" },
  { id: "upcoming", label: "Booked / Upcoming" },
  { id: "completed", label: "Completed" },
  { id: "missed", label: "No Shows/Missed" },
  { id: "converted", label: "Converted" },
  { id: "closed", label: "Demo Closed" },
  { id: "duplicates", label: "Duplicates" },
  { id: "assessments", label: "Assessments" },
  { id: "history", label: "History" },
];

// Everything the signup, closed and converted cards and the lead-owner / CRM
// lookups read from a demo or converted account - not the whole account.
// A card that starts showing another field needs it added here.
const DEMO_CENTER_STUDENT_FIELDS =
  "name username email phone countryCode parentName city country studentLevel createdAt demoExpiresAt accountStatus leadOwner demoLeadDisposition demoLeadDispositionAt demoLeadDispositionReason conversionSetup batches";

function contactNumber(record: { countryCode?: string; phone?: string }) {
  const phone = record.phone?.trim();
  if (!phone) return "No phone";
  return [record.countryCode, phone].map((part) => part?.trim()).filter(Boolean).join(" ");
}

// This page renders on the server, so a getTimezoneOffset()-based conversion
// would fill the picker with the *host's* wall clock - an 11:37 IST demo showed
// as 06:07 on a UTC server, and whatever the admin then typed was read back in
// that same host timezone. Both ends of the round trip are academy time now.
function toLocalInput(value?: string | Date) {
  return academyDateTimeLocalInput(value);
}

function demoStatusLabel(booking: any) {
  if (booking.demoStatus === "CLASSROOM_CREATED") return "Demo Scheduled";
  if (booking.demoStatus === "COACH_ASSIGNED") return "Coach Assigned";
  if (booking.demoStatus === "ASSESSMENT_PENDING") return "Assessment Pending";
  if (booking.demoStatus === "COMPLETED") return "Demo Done";
  if (booking.demoStatus === "STUDENT_NO_SHOW") return "Demo No Show";
  if (booking.demoStatus === "ABSENT") return "Demo Missed";
  if (booking.demoStatus === "CONVERTED") return "Converted";
  if (isDemoClosed(booking)) return "Demo Closed";
  return "Demo Requested";
}

const LEVEL_LABELS: Record<string, string> = {
  absolute_beginner: "Absolute Beginner",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  federated: "Federated",
  not_set: "Not set",
};

/** Levels are stored as snake_case enums; never show the raw value to an admin. */
function levelLabel(value?: string) {
  const key = String(value || "").trim();
  if (!key) return "";
  return COURSE_TIER_LABELS[key] || LEVEL_LABELS[key] || key.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Where the student picks the course up. Assessments filed before the syllabus
 * dropdown existed carry only a typed topic, so the session number is optional.
 */
function startingSessionLabel(feedback: any) {
  const topic = String(feedback?.recommendedStartingTopic || "").trim();
  if (!topic) return "";
  const number = Number(feedback?.recommendedStartingSession || 0);
  const subLevel = String(feedback?.recommendedSubLevel || "").trim();
  const session = number ? `Session ${number} - ${topic}` : topic;
  return subLevel ? `${subLevel}, ${session}` : session;
}

function titleCase(value?: string) {
  const key = String(value || "").trim();
  if (!key) return "";
  return key.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

/** A demo that has been taught: the assessment is either owed or already filed. */
function demoWasDelivered(booking: any) {
  return (
    ["ASSESSMENT_PENDING", "COMPLETED", "CONVERTED"].includes(String(booking?.demoStatus || "")) ||
    booking?.feedbackStatus === "submitted"
  );
}

/** A demo currently written off as never delivered - the only kind `markDemoDelivered` can undo. */
function demoWasWrittenOff(booking: any) {
  return ["STUDENT_NO_SHOW", "ABSENT"].includes(String(booking?.demoStatus || ""));
}

/**
 * A lead whose demo process is over without a conversion. `ON_HOLD` is the
 * retired Demo Hold status: it was folded into Demo Closed, so bookings parked
 * on it before then are read as closed rather than left in a tab that is gone.
 */
function isDemoClosed(booking: any) {
  return ["CLOSED", "CANCELLED", "ON_HOLD"].includes(String(booking?.demoStatus || "")) || booking?.status === "cancelled";
}

function classifyDemo(booking: any): DemoTab {
  // Archived wins over every other state so a deleted request leaves the working
  // tabs entirely, rather than lingering in Demo Closed or Requested.
  if (booking.archivedAt) return "history";
  if (booking.demoStatus === "CONVERTED") return "converted";
  if (isDemoClosed(booking)) return "closed";
  if (booking.demoStatus === "STUDENT_NO_SHOW" || booking.demoStatus === "ABSENT") return "missed";
  if (booking.demoStatus === "ASSESSMENT_PENDING") return "assessments";
  if (booking.feedbackStatus === "submitted" || booking.demoStatus === "COMPLETED") return "completed";
  if (isConfirmedDemo(booking)) return "upcoming";
  return "requested";
}

/**
 * Gate for the page and every action on it. When an action names a demo or a
 * lead (`booking` / `student` form fields), a salesperson may only act on one
 * assigned to them - the page never shows them anyone else's, and a hand-built
 * form post must not reach them either.
 */
async function requireDemoManager(permission = "edit", formData?: FormData): Promise<DemoManagerSession> {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (!["admin", "sub-admin"].includes(role)) redirect("/dashboard");
  if (!(await canAccessFeature("demoCenter", session!.user as any, permission))) redirect("/dashboard");
  if (formData) {
    const salesOwner = await demoOwnerRestriction((session!.user as any).id);
    const bookingId = String(formData.get("booking") || "");
    const studentId = String(formData.get("student") || "");
    if (salesOwner && !(await ownsDemoLead(salesOwner, { bookingId: bookingId || undefined, studentId: studentId || undefined }))) {
      demoCenterOutcome(String(formData.get("tab") || "requested"), "That demo is assigned to another salesperson.");
    }
  }
  return session as DemoManagerSession;
}

/**
 * Send the admin back to the Demo Center with something to read.
 *
 * These actions are plain `<form action={...}>` submissions, so a bare `return`
 * on a bad input - or an unreported coach clash - left the page
 * looking exactly as it did before. Pressing the button appeared to do nothing,
 * which is indistinguishable from "it saved but kept the old time".
 */
function demoCenterOutcome(tab: string, failure: string, success?: string): never {
  const query = new URLSearchParams({ tab });
  if (failure) query.set("error", failure);
  else if (success) query.set("ok", success);
  redirect(`/admin/demo-center?${query.toString()}`);
}

async function updateBookingRequest(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  const coach = String(formData.get("coach") || "");
  const startAt = parseAcademyDateTimeLocal(String(formData.get("startAt") || ""));
  const duration = Math.max(15, Number(formData.get("durationMinutes") || 30));
  const { url: meetingUrl, error: meetingUrlError } = parseMeetingUrlInput(formData.get("meetingUrl"));
  const tab = String(formData.get("tab") || "requested");
  if (!bookingId || !coach) return demoCenterOutcome(tab, "Choose a coach before saving.");
  if (Number.isNaN(startAt.getTime())) return demoCenterOutcome(tab, "Choose a valid date and time.");
  if (meetingUrlError) return demoCenterOutcome(tab, meetingUrlError);
  const booking: any = await Booking.findById(bookingId);
  if (!booking) return demoCenterOutcome(tab, "That demo request no longer exists.");
  const student: any = await User.findById(booking.student).select("name studentLevel").lean();
  const previousStartAt = booking.startAt;
  const previousEndAt = booking.endAt;
  const endAt = new Date(startAt.getTime() + duration * 60000);
  const clash = await coachClash(coach, startAt, endAt, bookingId);
  if (clash) return demoCenterOutcome(tab, clash);
  booking.instructor = coach;
  booking.assignedCoach = coach;
  booking.assignedCoachAt = new Date();
  booking.assignedCoachBy = actorId;
  booking.startAt = startAt;
  booking.endAt = endAt;
  booking.meetingUrl = meetingUrl;
  // Editing a demo that is already confirmed must not un-confirm it. Forcing
  // every save back to pending dropped the card out of Booked/Upcoming into
  // Requested, so the only route to a new time was to demote the demo and
  // re-approve it - and in between, the student and the coach still held a
  // classroom on the old slot. A confirmed demo stays confirmed and just moves.
  const alreadyConfirmed = isConfirmedDemo(booking);
  if (!alreadyConfirmed) {
    booking.approvalStatus = "pending_admin";
    booking.status = "pending";
    booking.demoStatus = "COACH_ASSIGNED";
  }
  booking.needsNewTime = false;
  if (previousStartAt && new Date(previousStartAt).getTime() !== startAt.getTime()) {
    booking.rescheduleCount = Number(booking.rescheduleCount || 0) + 1;
    booking.rescheduleHistory = [
      ...(Array.isArray(booking.rescheduleHistory) ? booking.rescheduleHistory : []),
      { fromStartAt: previousStartAt, fromEndAt: previousEndAt, toStartAt: startAt, toEndAt: endAt, reason: "Admin changed demo time", requestedBy: actorId, createdAt: new Date() },
    ];
  }
  // Assigning a coach - or moving an already-scheduled demo to a new time - is
  // what actually fixes the class, so the classroom is built or moved here as
  // well. Without this the coach and the student had nothing to open until an
  // admin pressed Approve, and a time change after approval left the classroom
  // sitting on the old slot.
  const classroom: any = await upsertDemoClassroom({
    booking,
    coachId: coach,
    studentId: booking.student,
    start: startAt,
    durationMinutes: duration,
    meetingUrl,
    studentName: student?.name,
    levelName: booking.level || student?.studentLevel,
  });
  if (classroom) booking.classroom = classroom._id;
  await booking.save();
  await recordActivity({ actor: actorId, type: "demo.booking.coach_assigned", label: alreadyConfirmed ? "Rescheduled a confirmed demo" : "Assigned coach to demo request", entityType: "Booking", entityId: bookingId, metadata: { coach, meetingUrl: Boolean(meetingUrl), classroom: classroom ? String(classroom._id) : "", event: "DEMO_COACH_ASSIGNED" } });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  // A confirmed demo that was just moved belongs in Booked/Upcoming, not back in
  // Requested - following it there is what tells the admin the change took.
  demoCenterOutcome(
    alreadyConfirmed ? "upcoming" : "requested",
    "",
    `Demo moved to ${formatAcademyDateTime(startAt)}.`
  );
}

async function approveBooking(formData: FormData) {
  "use server";
  const session = await requireDemoManager("approve", formData);
  const tab = String(formData.get("tab") || "requested");
  const result = await confirmDemoBooking({
    bookingId: String(formData.get("booking") || ""),
    coachId: String(formData.get("coach") || ""),
    start: parseAcademyDateTimeLocal(String(formData.get("startAt") || "")),
    durationMinutes: Math.max(15, Number(formData.get("durationMinutes") || 30)),
    meetingUrl: String(formData.get("meetingUrl") || "").trim(),
    actorId: String((session.user as any).id || ""),
  });
  if (!result.ok) return demoCenterOutcome(tab, result.error);
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  demoCenterOutcome("upcoming", "", `Demo confirmed for ${formatAcademyDateTime(result.start)}.`);
}

/** Hand a booked demo to another coach - see `changeDemoCoach`. The family is not notified. */
async function changeCoach(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  const tab = String(formData.get("tab") || "upcoming");
  const result = await changeDemoCoach({
    bookingId: String(formData.get("booking") || ""),
    coachId: String(formData.get("coach") || ""),
    reason: String(formData.get("reason") || "").trim(),
    actorId: String((session.user as any).id || ""),
  });
  if (!result.ok) return demoCenterOutcome(tab, result.error);
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  demoCenterOutcome(tab, "", "Coach changed. The new coach has been notified; the family was not.");
}

/** Assign Demo on a demo account that never sent a request - see `bookDemoForAccount`. */
async function scheduleDemoForAccount(formData: FormData) {
  "use server";
  const session = await requireDemoManager("approve", formData);
  const tab = String(formData.get("tab") || "requested");
  const result = await bookDemoForAccount({
    studentId: String(formData.get("student") || ""),
    coachId: String(formData.get("coach") || ""),
    start: parseAcademyDateTimeLocal(String(formData.get("startAt") || "")),
    durationMinutes: Math.max(15, Number(formData.get("durationMinutes") || 30)),
    meetingUrl: String(formData.get("meetingUrl") || "").trim(),
    actorId: String((session.user as any).id || ""),
  });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  if (!result.ok) return demoCenterOutcome(tab, result.error);
  demoCenterOutcome("upcoming", "", `Demo confirmed for ${formatAcademyDateTime(result.start)}.`);
}

/**
 * Re-demo: a fresh demo for a student whose earlier demo was already taught,
 * with a new coach and/or time - see `bookReDemo`. The earlier demo and its
 * assessment are left as they are.
 */
async function scheduleReDemo(formData: FormData) {
  "use server";
  const session = await requireDemoManager("approve", formData);
  const tab = String(formData.get("tab") || "completed");
  const result = await bookReDemo({
    fromBookingId: String(formData.get("booking") || ""),
    coachId: String(formData.get("coach") || ""),
    start: parseAcademyDateTimeLocal(String(formData.get("startAt") || "")),
    durationMinutes: Math.max(15, Number(formData.get("durationMinutes") || 30)),
    meetingUrl: String(formData.get("meetingUrl") || "").trim(),
    reason: String(formData.get("reason") || ""),
    actorId: String((session.user as any).id || ""),
  });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  if (!result.ok) return demoCenterOutcome(tab, result.error);
  demoCenterOutcome("upcoming", "", `Re-demo confirmed for ${formatAcademyDateTime(result.start)}. The earlier demo and its assessment are kept.`);
}

/**
 * A re-demo can follow a demo that was taught, for a lead that is still a demo
 * account, as long as one has not already been booked off this demo.
 */
function canBookReDemo(booking: any, accountStatus?: string) {
  if (!booking || booking.archivedAt || booking.reDemoBooking) return false;
  if (String(booking.demoStatus || "") === "CONVERTED") return false;
  return demoWasDelivered(booking) && accountStatus === "demo";
}

/**
 * Record a demo that was booked but never delivered.
 *
 * Marking the result is normally the coach's last act in the live classroom, but
 * a demo neither side opened never gets there: the slot passes, the lead stays
 * in Booked/Upcoming and No Shows/Missed stays empty, so nobody is prompted to
 * rebook or close it. This puts the booking in the same state the coach's close
 * flow would - back with admin, awaiting a new time - so the existing Assign /
 * Confirm Demo and Move to Demo Closed actions on the card take it from there.
 */
async function markDemoMissed(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  const tab = String(formData.get("tab") || "upcoming");
  const outcome = String(formData.get("outcome") || "") === "absent" ? "absent" : "student_no_show";
  const booking: any = await Booking.findById(bookingId).populate("student instructor assignedCoach");
  if (!booking) return demoCenterOutcome(tab, "That demo request no longer exists.");
  if (!isConfirmedDemo(booking)) return demoCenterOutcome(tab, "Only a confirmed demo can be marked as missed.");
  // A demo that was taught cannot retroactively have been missed. Without this a
  // mis-click on a completed demo silently zeroed the coach's teaching minutes
  // and sent the parent a "you missed your demo" message. A lead that went cold
  // after the demo belongs in Demo Closed, not here.
  if (demoWasDelivered(booking)) {
    return demoCenterOutcome(tab, "This demo was already delivered - use Move to Demo Closed if the lead is no longer active.");
  }
  await Booking.findByIdAndUpdate(booking._id, {
    status: "pending",
    approvalStatus: "pending_admin",
    demoStatus: outcome === "absent" ? "ABSENT" : "STUDENT_NO_SHOW",
    // The class was never taught, so there is nothing for a coach to assess.
    feedbackStatus: "not_required",
  });
  await withdrawDemoAssessment(booking._id, outcome === "absent" ? "Demo marked as absent." : "Demo marked as a no show.");
  const classroom = await markDemoClassroomMissed({ classroomId: booking.classroom, outcome, actorId }).catch((error) => {
    console.error("Demo classroom write-off failed", error);
    return null;
  });
  await notifyDemoMissed({ booking, student: booking.student, classroom }).catch((error) => console.error("Demo missed WhatsApp failed", error));
  await recordActivity({
    actor: actorId,
    targetUser: String(booking.student?._id || booking.student || ""),
    type: "demo.booking.missed",
    label: outcome === "absent" ? "Marked demo as missed" : "Marked demo as a student no show",
    entityType: "Booking",
    entityId: booking._id.toString(),
    metadata: { outcome, event: outcome === "absent" ? "DEMO_ABSENT" : "DEMO_STUDENT_NO_SHOW" },
  });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  demoCenterOutcome("missed", "", outcome === "absent" ? "Demo marked as missed." : "Demo marked as a no show.");
}

/**
 * Undo a no-show / missed marking on a demo that was actually delivered.
 *
 * Every other route out of No Shows/Missed is forward - rebook it, or close the
 * lead - so a demo marked missed by mistake had no way back at all: the card
 * stayed in the wrong tab, the lead sat in the CRM as DEMO_NO_SHOW, conversion
 * reporting counted it against us, and the coach's session was left at zero
 * teaching minutes in the pay review queue. This walks all four back together.
 *
 * Where the demo lands depends on the assessment, not on the admin: a demo with
 * a submitted assessment is Completed, and one without goes back to Assessment
 * Pending so the coach is still asked for the write-up.
 */
async function markDemoDelivered(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  const tab = String(formData.get("tab") || "missed");
  const booking: any = await Booking.findById(bookingId).populate("student");
  if (!booking) return demoCenterOutcome(tab, "That demo request no longer exists.");
  if (!demoWasWrittenOff(booking)) {
    return demoCenterOutcome(tab, "Only a demo marked as a no show or missed can be moved back to Completed.");
  }
  // The assessment is matched on the booking alone: it is keyed by booking and
  // classroom, and a demo written off before its classroom was linked would
  // otherwise look unassessed and lose the coach's write-up behind an
  // "Assessment Pending" button that reopens an already-filed form.
  const feedback: any = await DemoFeedback.findOne({ booking: booking._id }).select("status").lean();
  const assessed = String(feedback?.status || "") === "submitted";
  await Booking.findByIdAndUpdate(booking._id, {
    // The write-off sent the booking back to admin as unconfirmed; a delivered
    // demo is a confirmed, approved booking that has already happened.
    status: "confirmed",
    approvalStatus: "approved",
    demoStatus: assessed ? "COMPLETED" : "ASSESSMENT_PENDING",
    feedbackStatus: assessed ? "submitted" : "pending",
  });
  if (!assessed) await raiseDemoAssessmentTask({ booking, coachId: booking.assignedCoach || booking.instructor, student: booking.student });
  const classroom = await markDemoClassroomDelivered({ classroomId: booking.classroom, actorId }).catch((error) => {
    console.error("Demo classroom restore failed", error);
    return null;
  });
  // A demo written off before the coach ever closed the room has no assessment
  // record at all, and the Assessments tab is a list of those records - so
  // without a draft the restored demo would land in a tab that cannot show it.
  // This is the same draft the live class-close flow opens.
  if (!feedback && booking.classroom) {
    const coachId = booking.assignedCoach || booking.instructor;
    if (coachId) {
      await DemoFeedback.findOneAndUpdate(
        { booking: booking._id, classroom: booking.classroom },
        {
          $setOnInsert: {
            booking: booking._id,
            demoUser: booking.student?._id || booking.student,
            coach: coachId,
            classroom: booking.classroom,
            attendanceStatus: "present",
            status: "draft",
            studentName: booking.student?.name || "",
            demoStartAt: booking.startAt || undefined,
            extensibleData: { createdFrom: "admin_missed_marking_undone" },
          },
        },
        { upsert: true }
      ).catch((error: unknown) => console.error("Demo assessment draft creation failed", error));
    }
  }
  await recordActivity({
    actor: actorId,
    targetUser: String(booking.student?._id || booking.student || ""),
    type: "demo.booking.delivered",
    label: "Moved demo back to Completed",
    entityType: "Booking",
    entityId: booking._id.toString(),
    metadata: {
      previousStatus: String(booking.demoStatus || ""),
      assessed,
      classroom: classroom ? String(classroom._id) : "",
      event: "DEMO_MARKED_DELIVERED",
    },
  });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  demoCenterOutcome(
    assessed ? "completed" : "assessments",
    "",
    assessed
      ? "Demo moved back to Completed."
      : "Demo moved back to Completed - the coach's assessment is still pending."
  );
}

async function manageSignupLead(form: FormData) {
  "use server";
  const studentId = String(form.get("student") || "");
  const action = String(form.get("leadAction") || "");
  const previous = action === "restore" ? "archived" : action === "reopen" ? "closed" : null;
  const from = previous === "archived" ? "history" : previous === "closed" ? "closed" : "accounts";
  if (!/^[a-f\d]{24}$/i.test(studentId) || !["close", "archive", "restore", "reopen"].includes(action)) {
    return demoCenterOutcome(from, "Choose a valid signed-up lead.");
  }
  // Bind the ownership check to the account being changed, regardless of other posted fields.
  const scope = new FormData();
  scope.set("student", studentId);
  scope.set("tab", from);
  const session = await requireDemoManager("edit", scope);
  const actor = String(session.user.id);
  const reason = String(form.get("reason") || "").trim();
  if (!previous && (!reason || reason.length > 300)) return demoCenterOutcome(from, "Enter a reason of up to 300 characters.");
  await dbConnect();
  if (await Booking.exists({ student: studentId, bookingType: "demo", archivedAt: null, status: { $in: ["pending", "confirmed"] } })) return demoCenterOutcome(from, "This lead has an open demo booking. Manage it from the booking card.");
  const archived = action === "archive";
  const update = previous
    ? { $unset: { demoLeadDisposition: 1, demoLeadDispositionAt: 1, demoLeadDispositionBy: 1, demoLeadDispositionReason: 1 } }
    : { $set: { demoLeadDisposition: archived ? "archived" : "closed", demoLeadDispositionAt: new Date(), demoLeadDispositionBy: actor, demoLeadDispositionReason: reason } };
  const changed = await User.updateOne({ _id: studentId, role: "student", accountStatus: "demo", demoLeadDisposition: previous }, update);
  if (!changed.modifiedCount) return demoCenterOutcome(from, "This lead has changed. Refresh the list.");
  if (!previous) await cancelLeadTasks(studentId, [], reason);
  const label = previous ? "Restored signed-up lead" : archived ? "Moved signed-up lead to History" : "Closed signed-up lead";
  await recordActivity({ actor, targetUser: studentId, type: `demo.signup.${action}`, label, entityType: "User", entityId: studentId, metadata: { reason } });
  revalidatePath("/admin/demo-center");
  revalidatePath("/dashboard");
  return demoCenterOutcome(previous ? "accounts" : archived ? "history" : "closed", "", label + ".");
}

async function closeDemo(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  const reason = String(formData.get("reason") || "Other").trim();
  await Booking.findByIdAndUpdate(bookingId, { status: "cancelled", approvalStatus: "rejected", demoStatus: "CLOSED", cancellationReason: reason });
  // Cancel the demo classroom too, otherwise the coach keeps an upcoming class
  // on the schedule for a lead that is no longer being pursued.
  await cancelDemoClassrooms({ bookingIds: [bookingId], reason }).catch(() => undefined);
  await recordActivity({ actor: actorId, type: "demo.booking.closed", label: "Moved demo to Demo Closed", entityType: "Booking", entityId: bookingId, metadata: { reason, event: "DEMO_CLOSED" } });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
}

/**
 * Take a lead back out of Demo Closed - the parent came back after all. The old
 * slot went with its classroom, so it returns to Requested flagged for a new
 * time: the same state a CRM revival lands in.
 */
async function reopenDemo(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  const booking: any = await Booking.findById(bookingId);
  if (!booking || booking.archivedAt || !isDemoClosed(booking)) return demoCenterOutcome("closed", "That demo is no longer in Demo Closed.");
  const closedFor = String(booking.cancellationReason || booking.holdReason || "");
  booking.status = "pending";
  booking.approvalStatus = "pending_admin";
  booking.demoStatus = "REQUESTED";
  booking.feedbackStatus = "not_required";
  booking.needsNewTime = true;
  booking.reopenedAt = new Date();
  booking.reopenedFromStage = "Demo Closed";
  booking.previousCloseReason = closedFor || "No reason recorded";
  booking.cancellationReason = undefined;
  booking.heldAt = undefined;
  booking.heldBy = undefined;
  booking.holdReason = undefined;
  await booking.save();
  await recordActivity({ actor: actorId, targetUser: String(booking.student || ""), type: "demo.booking.reopened", label: "Reopened demo from Demo Closed", entityType: "Booking", entityId: bookingId, metadata: { previousCloseReason: closedFor, event: "DEMO_REOPENED" } });
  revalidatePath("/admin/demo-center");
  demoCenterOutcome("requested", "", "Reopened - the demo is back in Requested and needs a new time.");
}

/**
 * Remove a demo request from the working tabs without destroying it. The record
 * stays queryable for conversion reporting, and restoring is just clearing the
 * archive fields.
 */
async function archiveDemo(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  if (!bookingId) return;
  const reason = String(formData.get("archiveReason") || "").trim() || "Removed by admin";
  await Booking.findByIdAndUpdate(bookingId, { archivedAt: new Date(), archivedBy: actorId, archiveReason: reason });
  // An archived request must not leave a live class on a coach's schedule.
  await cancelDemoClassrooms({ bookingIds: [bookingId], reason }).catch(() => undefined);
  await recordActivity({
    actor: actorId,
    type: "demo.booking.archived",
    label: "Moved demo request to History",
    entityType: "Booking",
    entityId: bookingId,
    metadata: { reason, event: "DEMO_ARCHIVED" },
  });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
}

async function restoreDemo(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  if (!bookingId) return;
  await Booking.findByIdAndUpdate(bookingId, { $unset: { archivedAt: "", archivedBy: "", archiveReason: "" } });
  await recordActivity({
    actor: actorId,
    type: "demo.booking.restored",
    label: "Restored demo request from History",
    entityType: "Booking",
    entityId: bookingId,
    metadata: { event: "DEMO_RESTORED" },
  });
  revalidatePath("/admin/demo-center");
}

/**
 * Permanently delete an archived demo - for test runs and junk, where History
 * would only be clutter. Admins only, and only from History, so a real lead
 * always passes through the reversible archive first.
 */
async function deleteDemoPermanently(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  if ((session.user as any).role !== "admin") return demoCenterOutcome("history", "Only admins can permanently delete a demo.");
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const bookingId = String(formData.get("booking") || "");
  const booking: any = bookingId ? await Booking.findById(bookingId).select("bookingType archivedAt student").populate("student", "name").lean() : null;
  if (!booking || booking.bookingType !== "demo") return demoCenterOutcome("history", "That demo request no longer exists.");
  if (!booking.archivedAt) return demoCenterOutcome("history", "Move the demo to History before deleting it permanently.");
  const studentName = String(booking.student?.name || "Demo student");
  const summary = await deleteDemoRecords(bookingId, {
    includeAssessment: formData.get("includeAssessment") === "on",
    includeAccount: formData.get("includeAccount") === "on",
  });
  await recordActivity({
    actor: actorId,
    type: "demo.booking.deleted",
    label: `Permanently deleted demo for ${studentName}`,
    metadata: { ...summary, studentName, event: "DEMO_DELETED" },
  });
  revalidatePath("/admin/demo-center");
  revalidatePath("/classrooms");
  demoCenterOutcome(
    "history",
    "",
    `Deleted ${studentName}'s demo permanently${summary.accountDeleted ? ", along with the demo account" : ""}.`
  );
}

/**
 * `User.studentLevel` is a player rating band (it drives the puzzle trainer), not
 * a course tier, so a conversion maps the course onto the nearest band rather
 * than storing a tier the enum would reject.
 */
const STUDENT_LEVEL_FOR_TIER: Record<string, string> = {
  beginner: "beginner",
  intermediate: "intermediate",
  semi_pro: "advanced",
  pro: "advanced",
  masters: "advanced",
  masters_plus: "advanced",
};

/** "Intermediate · Level 2" from what a conversion saved. */
function conversionLevelLabel(setup: any) {
  const tier = levelLabel(setup?.recommendedLevel);
  return [tier, tier ? setup?.recommendedLevelName : ""].filter(Boolean).join(" · ");
}

/** The course + level the coach's assessment recommended, as the convert picker's value. */
function assessedCourseLevel(feedback?: any) {
  const tier = String(feedback?.recommendedCourseLevel || "");
  if (!CURRICULUM_TIER_OPTIONS.some((option) => option.value === tier)) return "";
  const levelName = curriculumSessionByNumber(tier, Number(feedback?.recommendedStartingSession || 0))?.levelName || "Level 1";
  return `${tier}|${levelName}`;
}

async function convertDemoStudent(formData: FormData) {
  "use server";
  const session = await requireDemoManager("convert", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const studentId = String(formData.get("student") || "");
  const bookingId = String(formData.get("booking") || "");
  const courseId = String(formData.get("course") || "");
  const batchId = String(formData.get("batch") || "");
  const startingDateText = String(formData.get("startingDate") || "");
  const course: any = courseId ? await Course.findById(courseId).select("name").lean() : null;
  // "intermediate|Level 2": the course tier and its sub-level from the syllabus.
  const [pickedTier = "", pickedLevelName = ""] = String(formData.get("courseLevel") || "").split("|").map((part) => part.trim());
  const tier = CURRICULUM_TIER_OPTIONS.some((option) => option.value === pickedTier) ? pickedTier : "";
  const levelName = tier && curriculumLevels(tier).some((level) => level.name === pickedLevelName) ? pickedLevelName : "";
  const studentLevel = STUDENT_LEVEL_FOR_TIER[tier] || "";
  const conversionSetup = {
    recommendedLevel: tier,
    recommendedLevelName: levelName,
    course: courseId || undefined,
    courseName: course?.name || String(formData.get("courseName") || "").trim(),
    classType: String(formData.get("classType") || "").trim(),
    startingDate: startingDateText ? new Date(startingDateText) : undefined,
    batch: batchId || undefined,
    convertedFromBooking: bookingId || undefined,
    convertedAt: new Date(),
    convertedBy: actorId,
  };
  await User.findByIdAndUpdate(studentId, {
    accountStatus: "enrolled",
    conversionSetup,
    ...(studentLevel ? { studentLevel } : {}),
    ...(batchId ? { $addToSet: { batches: batchId }, $pull: { tags: "demo" } } : { $pull: { tags: "demo" } }),
  });
  if (batchId) {
    await Batch.findByIdAndUpdate(batchId, {
      $addToSet: {
        students: studentId,
        studentEnrollments: { student: studentId, enrolledAt: conversionSetup.startingDate || conversionSetup.convertedAt },
      },
    });
  }
  if (bookingId) await Booking.findByIdAndUpdate(bookingId, { demoStatus: "CONVERTED" });
  const batch: any = batchId ? await Batch.findById(batchId).select("name").lean() : null;
  await notifyDemoConverted({
    studentId,
    bookingId,
    courseName: conversionSetup.courseName,
    batchId,
    batchName: batch?.name,
  }).catch((error) => console.error("Demo conversion WhatsApp failed", error));
  await resolveConversionCallTasks(studentId, actorId);
  await recordActivity({ actor: actorId, targetUser: studentId, type: "demo.student.converted", label: "Converted demo user to enrolled student", entityType: "User", entityId: studentId, metadata: { booking: bookingId || undefined, course: courseId || undefined, batch: batchId || undefined, classType: conversionSetup.classType || undefined, event: "DEMO_CONVERTED" } });
  revalidatePath("/admin/demo-center");
  revalidatePath("/admin/users");
}

async function extendDemoAccess(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  await dbConnect();
  const actorId = String((session.user as any).id || "");
  const studentId = String(formData.get("student") || "");
  const student: any = await User.findById(studentId).select("demoExpiresAt accountStatus").lean();
  if (!student || student.accountStatus !== "demo") return;
  const base = student.demoExpiresAt && new Date(student.demoExpiresAt).getTime() > Date.now() ? new Date(student.demoExpiresAt) : new Date();
  const demoExpiresAt = new Date(base.getTime() + 7 * 24 * 60 * 60 * 1000);
  await User.findByIdAndUpdate(studentId, { demoExpiresAt, $inc: { demoExtensionCount: 1 } });
  await recordActivity({ actor: actorId, targetUser: studentId, type: "demo.access.extended", label: "Extended demo access by 7 days", entityType: "User", entityId: studentId, metadata: { demoExpiresAt, event: "DEMO_ACCESS_EXTENDED" } });
  revalidatePath("/admin/demo-center");
}

/** Backfill: match every unassigned demo - done or pending - to its CRM salesperson. */
async function syncSalesOwners(formData: FormData) {
  "use server";
  const session = await requireDemoManager();
  const tab = String(formData.get("tab") || "requested");
  // An academy-wide backfill that notifies other salespeople's leads is not a sales action.
  if (await demoOwnerRestriction((session.user as any).id)) demoCenterOutcome(tab, "Only admins can sync with the CRM.");
  let result: Awaited<ReturnType<typeof syncDemoSalesOwners>>;
  let stages: Awaited<ReturnType<typeof reconcileDemoStagesFromCrm>>;
  try {
    result = await syncDemoSalesOwners();
    // Demos still open here whose lead is already Dead / No Response in Kraya.
    stages = await reconcileDemoStagesFromCrm();
  } catch (error) {
    console.error("CRM sync failed", error);
    demoCenterOutcome(tab, "Could not sync with the CRM. Try again.");
  }
  revalidatePath("/admin/demo-center");
  const parts = [
    stages.closed ? `Moved ${stages.closed} ${stages.closed === 1 ? "demo" : "demos"} to Demo Closed - the lead is closed in the CRM.` : "Every open demo matches its CRM stage.",
    `Matched ${result.assigned} of ${result.scanned} unassigned demos to a salesperson from the CRM.`,
    result.notified ? `${result.notified} upcoming ${result.notified === 1 ? "demo was" : "demos were"} sent to the salesperson.` : "",
    result.unmatched ? `${result.unmatched} have no salesperson in the CRM - pick one on the card.` : "",
  ];
  demoCenterOutcome(tab, "", parts.filter(Boolean).join(" "));
}

/** Manual salesperson pick for a lead the CRM did not tag, or tagged wrongly. */
async function assignSalesOwner(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  const tab = String(formData.get("tab") || "requested");
  let ownerName = "";
  try {
    ({ ownerName } = await assignLeadOwnerManually({
      studentId: String(formData.get("student") || ""),
      ownerId: String(formData.get("owner") || ""),
      actorId: String((session.user as any).id || ""),
    }));
  } catch (error: any) {
    demoCenterOutcome(tab, error?.message || "Could not update the salesperson.");
  }
  revalidatePath("/admin/demo-center");
  demoCenterOutcome(tab, "", ownerName ? `Salesperson set to ${ownerName}.` : "Manual salesperson cleared - the CRM assignment applies again.");
}

/**
 * Rule on a duplicate flag.
 *
 * Both outcomes leave both accounts standing. "Separate people" is the common
 * one - a second child on the same parent's phone - and clearing it takes the
 * card off the tab for good. "Confirmed duplicate" records the finding against
 * the newer account; deactivating or merging it stays a deliberate, separate
 * step in the user directory, because which of the two to keep is not something
 * this page can know.
 */
async function reviewDuplicate(formData: FormData) {
  "use server";
  const session = await requireDemoManager("edit", formData);
  const decision = String(formData.get("decision") || "") === "confirmed" ? "confirmed" : "cleared";
  let outcome: Awaited<ReturnType<typeof reviewDuplicateFlag>>;
  try {
    await dbConnect();
    outcome = await reviewDuplicateFlag({
      userId: String(formData.get("student") || ""),
      decision,
      actorId: String((session.user as any).id || ""),
      actorName: String((session.user as any).name || ""),
      note: String(formData.get("note") || "").trim(),
    });
  } catch (error: any) {
    demoCenterOutcome("duplicates", error?.message || "Could not save that decision.");
  }
  revalidatePath("/admin/demo-center");
  demoCenterOutcome(
    "duplicates",
    "",
    decision === "cleared"
      ? `${outcome.name} is marked as a separate person. The flag is cleared.`
      : `${outcome.name} is recorded as a duplicate. Deactivate or merge it from the user directory.`
  );
}

const ASSESSMENTS_PAGE_SIZE = 50;

export default async function DemoCenterPage({ searchParams }: { searchParams?: { tab?: string; error?: string; ok?: string; page?: string } }) {
  const session = await requireDemoManager("view");
  const canManageSignups = await canAccessFeature("demoCenter", session.user as any, "edit");
  const canConvertDemo = await canAccessFeature("demoCenter", session.user as any, "convert");
  // Booking a re-demo confirms a class, the same grant as Assign Demo.
  const canApproveDemo = await canAccessFeature("demoCenter", session.user as any, "approve");
  // Admins may convert before the coach submits the assessment - a saved draft is enough.
  const canConvertDraft = canConvertDemo && (session.user as any).role === "admin";
  await dbConnect();
  const activeTab = tabs.some((tab) => tab.id === searchParams?.tab) ? searchParams?.tab as DemoTab : "requested";
  const errorNotice = String(searchParams?.error || "").trim();
  const successNotice = String(searchParams?.ok || "").trim();
  // A salesperson sees only the demos and leads assigned to them; "" = sees all.
  const salesOwner = await demoOwnerRestriction((session.user as any).id);
  // Admins and the Marketing role - see canExportDemoAssessments.
  const canExportAssessments = await canExportDemoAssessments((session.user as any).id);
  const [allBookings, allDemoStudents, coaches, courses, batches, allConvertedStudents, studentsWithConvertedBooking, allDuplicateFlags] = await Promise.all([
    Booking.find({ bookingType: "demo", ...(salesOwner ? { $or: [{ salesOwner }, { salesOwner: null }] } : {}) }).populate("student instructor assignedCoach", "name email countryCode phone username accountStatus parentName city country studentLevel demoExpiresAt").sort({ createdAt: -1 }).limit(300).lean(),
    User.find({ role: "student", accountStatus: "demo" }).select(DEMO_CENTER_STUDENT_FIELDS).sort({ createdAt: -1 }).limit(300).lean(),
    User.find({ role: "instructor", isActive: true }, { name: 1, email: 1 }).sort({ name: 1 }).lean(),
    Course.find({ isActive: { $ne: false } }).select("name level").sort({ name: 1 }).lean(),
    Batch.find({ isActive: { $ne: false } }).select("name level").sort({ name: 1 }).lean(),
    User.find({ role: "student", "conversionSetup.convertedAt": { $exists: true } }).select(DEMO_CENTER_STUDENT_FIELDS).sort({ "conversionSetup.convertedAt": -1 }).limit(300).lean(),
    Booking.distinct("student", { bookingType: "demo", demoStatus: "CONVERTED" }),
    // Flagged accounts are not demo bookings, so they are fetched rather than
    // classified out of `bookings` - an account can be flagged before it has
    // ever asked for a class.
    pendingDuplicateReviews(),
  ]);
  // Unstamped demos and leads with no booking are matched to their live owner,
  // the same one the "Salesperson" field on each card shows.
  const scopeOwners = salesOwner
    ? await leadOwnersForStudents([...allBookings.map((booking: any) => booking.student), ...allDemoStudents, ...allConvertedStudents, ...allDuplicateFlags]).catch(() => new Map<string, ResolvedLeadOwner>())
    : null;
  const ownsStudent = (student: any) => !scopeOwners || scopeOwners.get(String(student?._id || student))?.userId === salesOwner;
  const bookings = salesOwner
    ? allBookings.filter((booking: any) => (booking.salesOwner ? String(booking.salesOwner) === salesOwner : ownsStudent(booking.student)))
    : allBookings;
  const demoStudents = allDemoStudents.filter(ownsStudent);
  const convertedStudents = allConvertedStudents.filter(ownsStudent);
  const duplicateFlags = allDuplicateFlags.filter(ownsStudent);
  const feedbackScope: Record<string, unknown> = salesOwner
    ? {
        $or: [
          { booking: { $in: bookings.map((booking: any) => booking._id) } },
          { demoUser: { $in: [...bookings.map((booking: any) => booking.student?._id || booking.student), ...demoStudents.map((student: any) => student._id), ...convertedStudents.map((student: any) => student._id)] } },
        ],
      }
    : {};
  // Two different questions, so two queries. The Assessments tab lists every
  // assessment ever written, a page at a time, so none drops off the end. The
  // cards on the other tabs only need the assessments behind the demos and
  // students they are actually showing - paging those would strip the summary
  // off any card whose assessment is not on the current page.
  const assessmentPage = Math.max(1, Math.floor(Number(searchParams?.page) || 1));
  const [assessmentTotal, feedback, cardFeedback] = await Promise.all([
    DemoFeedback.countDocuments(feedbackScope),
    activeTab === "assessments"
      ? DemoFeedback.find(feedbackScope)
          .populate("booking demoUser coach classroom", "startAt endAt demoStatus feedbackStatus archivedAt reDemoOf reDemoBooking name email title accountStatus")
          .sort({ submittedAt: -1, createdAt: -1 })
          .skip((assessmentPage - 1) * ASSESSMENTS_PAGE_SIZE)
          .limit(ASSESSMENTS_PAGE_SIZE)
          .lean()
      : Promise.resolve([] as any[]),
    DemoFeedback.find({
      $or: [
        { booking: { $in: bookings.map((booking: any) => booking._id) } },
        { demoUser: { $in: convertedStudents.map((student: any) => student._id) } },
      ],
    })
      .populate("booking demoUser coach classroom", "startAt endAt demoStatus feedbackStatus archivedAt reDemoOf reDemoBooking name email title accountStatus")
      .sort({ submittedAt: -1, createdAt: -1 })
      .lean(),
  ]);
  const assessmentPageCount = Math.max(1, Math.ceil(assessmentTotal / ASSESSMENTS_PAGE_SIZE));
  // The tabs are built from demo bookings, but a lead can be converted without
  // one - the CRM "Current Student" stage enrols a demo account that never
  // booked a class. Enrolment also drops it from the demo-account list below,
  // so without this it vanished from the Demo Center altogether.
  const convertedBookingStudents = new Set(studentsWithConvertedBooking.map((id: any) => String(id)));
  const convertedWithoutBooking = convertedStudents.filter((student: any) => !convertedBookingStudents.has(String(student._id)));
  // Signed-up demo accounts with no open demo request. Those Kraya has written
  // off (Dead, No Response, Lost...) leave the Signed Up (No Demo) tab for Demo
  // Closed; moving the lead back to a demo stage in Kraya brings it back.
  const bookedIds = new Set((await Booking.distinct("student", { bookingType: "demo", archivedAt: null, status: { $in: ["pending", "confirmed"] }, student: { $in: demoStudents.map((s: any) => s._id) } })).map(String));
  const signups = demoStudents.filter((s: any) => !bookedIds.has(String(s._id)));
  const archivedSignups = signups.filter((s: any) => s.demoLeadDisposition === "archived");
  const closedSignups = signups.filter((s: any) => s.demoLeadDisposition === "closed");
  const unrequestedAccounts = signups.filter((s: any) => !s.demoLeadDisposition);
  const accountCrmStages = await crmStagesForStudents(unrequestedAccounts).catch(() => new Map<string, StudentCrmStage>());
  const accountsWithoutRequest = unrequestedAccounts.filter((student: any) => !accountCrmStages.get(String(student._id))?.closed);
  const crmClosedAccounts = unrequestedAccounts.filter((student: any) => accountCrmStages.get(String(student._id))?.closed);
  const visibleBookings = activeTab === "assessments" || activeTab === "history" || activeTab === "duplicates" || activeTab === "accounts"
    ? []
    : bookings.filter((booking: any) => classifyDemo(booking) === activeTab);
  const counts = Object.fromEntries(tabs.map((tab) => [
    tab.id,
    tab.id === "assessments"
      ? assessmentTotal
      : tab.id === "duplicates"
        ? duplicateFlags.length
        : tab.id === "accounts"
          ? accountsWithoutRequest.length
          : bookings.filter((booking: any) => classifyDemo(booking) === tab.id).length + (tab.id === "converted" ? convertedWithoutBooking.length : 0) + (tab.id === "closed" ? crmClosedAccounts.length + closedSignups.length : tab.id === "history" ? archivedSignups.length : 0),
  ]));
  const feedbackByBooking = new Map(cardFeedback.map((item: any) => [String(item.booking?._id || item.booking), item]));
  // A converted student with no booking left can still have an assessment - the
  // booking goes when a demo account is deleted, the assessment does not - so
  // those cards look it up by student instead.
  const feedbackByStudent = new Map<string, any>();
  cardFeedback.forEach((item: any) => {
    const studentId = String(item.demoUser?._id || item.demoUser || "");
    if (studentId && !feedbackByStudent.has(studentId)) feedbackByStudent.set(studentId, item);
  });
  // The salesperson Kraya assigned each lead. Routed demos carry it; older demos
  // and unbooked accounts are resolved from the CRM mirror for the label.
  const [leadOwners, ownerOptions] = await Promise.all([
    leadOwnersForStudents([...bookings.map((booking: any) => booking.student), ...demoStudents, ...convertedWithoutBooking]).catch(() => new Map<string, ResolvedLeadOwner>()),
    salesOwnerOptions().catch(() => [] as SalesOwnerOption[]),
  ]);
  const ownerLabel = (name: string, source?: string) => (name ? `${name} · ${source === "manual" ? "set manually" : "from CRM"}` : "Unassigned");
  const salesOwnerOf = (booking: any) => {
    if (booking.salesOwner) return ownerLabel(String(booking.salesOwnerName || ""), booking.salesOwnerSource);
    const live = leadOwners.get(String(booking.student?._id || booking.student));
    return ownerLabel(live?.name || "", live?.source);
  };

  // The audit trail is only needed on the History tab, so it is not paid for on
  // every other page load.
  const archivedBookings = activeTab === "history" ? bookings.filter((booking: any) => Boolean(booking.archivedAt)) : [];
  const historyActivities: any[] = archivedBookings.length
    ? await Activity.find({ entityType: "Booking", entityId: { $in: archivedBookings.map((booking: any) => booking._id) } })
        .populate("actor", "name")
        .sort({ occurredAt: 1 })
        .limit(1000)
        .lean()
    : [];
  const activityByBooking = new Map<string, any[]>();
  for (const item of historyActivities) {
    const key = String(item.entityId);
    activityByBooking.set(key, [...(activityByBooking.get(key) || []), item]);
  }
  // Permanent delete is admin-only. A demo account can go with its demo only
  // while it is still a demo and has no other booking - see deleteDemoRecords.
  const canDeletePermanently = (session.user as any).role === "admin";
  const historyDemoStudentIds = canDeletePermanently
    ? archivedBookings.filter((booking: any) => booking.student?.accountStatus === "demo").map((booking: any) => booking.student._id)
    : [];
  const bookingsPerStudent = new Map<string, number>();
  if (historyDemoStudentIds.length) {
    const studentBookings: any[] = await Booking.find({ student: { $in: historyDemoStudentIds } }).select("student").lean();
    for (const item of studentBookings) bookingsPerStudent.set(String(item.student), (bookingsPerStudent.get(String(item.student)) || 0) + 1);
  }

  return (
    <div className="space-y-5 p-2 text-slate-950">
      <header>
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-600">
          <GraduationCap size={13} /> Demo Management
        </div>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-brand">Demo Center</h1>
        <p className="mt-1 max-w-3xl text-[13px] text-slate-500">Manage the full demo journey: requested time, coach assignment, demo classroom, assessment, conversion, and closed leads.</p>
        {canExportAssessments ? (
          <a href="/api/admin/demo-assessments/export?format=xlsx" className="btn-outline mt-3 inline-flex bg-white" download>
            <Download size={15} /> Download all leads, assessments &amp; journey (Excel)
          </a>
        ) : null}
        {salesOwner ? (
          <p className="mt-2 text-[12px] font-medium text-slate-500">Showing only the demos and leads assigned to you.</p>
        ) : (
          <form action={syncSalesOwners} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="tab" value={activeTab} />
            <button className="btn-outline bg-white"><RefreshCw size={15} /> Sync with CRM</button>
            <span className="text-[12px] text-slate-500">Moves demos whose lead is Dead or No Response in the CRM to Demo Closed, and assigns every demo to the salesperson on its CRM lead. Past demos are assigned without notifying anyone. The closed-lead check also runs by itself every hour.</span>
          </form>
        )}
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-px">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={`/admin/demo-center?tab=${tab.id}`}
            className={`min-w-fit border-b-2 px-3.5 py-2 text-[13px] font-medium transition ${
              activeTab === tab.id
                ? "border-brand text-brand"
                : "border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-800"
            }`}
          >
            {tab.label}
            <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] ${activeTab === tab.id ? "bg-brand/10 text-brand" : "bg-slate-100 text-slate-500"}`}>{counts[tab.id]}</span>
          </Link>
        ))}
      </nav>

      {activeTab === "duplicates" ? (
        <section className="grid gap-3">
          {errorNotice || successNotice ? (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm font-semibold ${errorNotice ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
            >
              {errorNotice || successNotice}
            </div>
          ) : null}
          <p className="text-[13px] leading-6 text-slate-500">
            Accounts opened against contact details another account already holds. Signups are never blocked on this - a second child on the same
            parent&apos;s phone or inbox is a real student - so each one waits here for a decision.
          </p>
          {duplicateFlags.map((student: any) => (
            <DuplicateCard key={student._id.toString()} student={student} />
          ))}
          {!duplicateFlags.length ? <Empty text="No accounts waiting on a duplicate decision." /> : null}
        </section>
      ) : activeTab === "accounts" ? (
        <section className="grid gap-3">
          {errorNotice || successNotice ? (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm font-semibold ${errorNotice ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
            >
              {errorNotice || successNotice}
            </div>
          ) : null}
          <p className="text-[13px] leading-6 text-slate-500">Signed-up demo accounts that have not booked a demo class yet. Use Assign Demo to book one for the family directly.</p>
          <div className="grid gap-3 md:grid-cols-2">
            {accountsWithoutRequest.map((student: any) => {
              const extendModalId = `extend-demo-account-${student._id.toString()}`;
              const assignDemoModalId = `assign-demo-account-${student._id.toString()}`;
              const accountExpired = student.demoExpiresAt && new Date(student.demoExpiresAt).getTime() < Date.now();
              return (
                <div key={student._id.toString()} className="rounded-lg border border-slate-200/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[15px] font-semibold tracking-tight text-slate-900">{student.name}</div>
                    <Tag tone={accountExpired ? "slate" : "emerald"}>
                      {student.demoExpiresAt ? formatAcademyDateTime(student.demoExpiresAt) : "No expiry"}{accountExpired ? " · expired" : ""}
                    </Tag>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
                    {student.parentName ? <><span>Parent: {student.parentName}</span><Dot /></> : null}
                    <a href={`mailto:${student.email}`} className="hover:text-brand">{student.email}</a>
                    <Dot />
                    <span>{contactNumber(student)}</span>
                  </div>
                  <dl className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-3">
                    <Field label="Chess level" value={levelLabel(student.studentLevel)} />
                    <Field label="Location" value={[student.city, student.country].filter(Boolean).join(", ")} />
                    <Field label="Signed up" value={student.createdAt ? formatAcademyDateTime(student.createdAt) : ""} />
                    <Field label="Salesperson" value={ownerLabel(leadOwners.get(String(student._id))?.name || "", leadOwners.get(String(student._id))?.source)} />
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canManageSignups && <SignupLeadActions id={String(student._id)} name={student.name || student.username} />}
                    <PopupTrigger id={assignDemoModalId} className="btn-primary">
                      <CheckCircle2 size={15} /> Assign Demo
                    </PopupTrigger>
                    <PopupTrigger id={extendModalId} className="btn-outline bg-white">
                      <Clock3 size={15} /> Extend Demo Validity
                    </PopupTrigger>
                    <SalesOwnerPicker studentId={student._id.toString()} manualOwnerId={student.leadOwner ? String(student.leadOwner) : ""} options={ownerOptions} tab={activeTab} />
                  </div>
                  <PopupShell id={assignDemoModalId} title="Assign a demo" subtitle={`${student.name || "Demo student"} · no demo requested yet`}>
                    <form key={`assign-demo-account-form-${student._id.toString()}`} action={scheduleDemoForAccount} autoComplete="off" className="grid gap-3">
                      <input type="hidden" name="student" value={student._id.toString()} />
                      <input type="hidden" name="tab" value={activeTab} />
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Coach</span>
                        <select name="coach" defaultValue="" autoComplete="off" className="input bg-white" required>
                          <option value="">Assign coach</option>
                          {coaches.map((coach: any) => <option key={coach._id.toString()} value={coach._id.toString()}>{coach.name}</option>)}
                        </select>
                      </label>
                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Date and time (IST)</span>
                          <input name="startAt" type="datetime-local" autoComplete="off" className="input bg-white" required />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Minutes</span>
                          <input name="durationMinutes" type="number" min={15} step={15} defaultValue={30} autoComplete="off" className="input bg-white" />
                        </label>
                      </div>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Google Meet link</span>
                        <span className="relative block">
                          <LinkIcon size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input name="meetingUrl" placeholder="Paste Google Meet link" autoComplete="off" className="input bg-white pl-9" />
                        </span>
                      </label>
                      <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-900">
                        This books and confirms the demo straight away: the demo classroom is created and the family, coach and salesperson are notified. The card moves to Booked / Upcoming.
                      </div>
                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <a href="#" className="btn-outline bg-white">Cancel</a>
                        <button className="btn-primary"><CheckCircle2 size={15} /> Book &amp; Confirm Demo</button>
                      </div>
                    </form>
                  </PopupShell>
                  <PopupShell id={extendModalId} title="Extend demo account validity" subtitle={`${student.name || "Demo student"} · Current expiry: ${student.demoExpiresAt ? formatAcademyDateTime(student.demoExpiresAt) : "No expiry set"}`}>
                    <form action={extendDemoAccess} className="grid gap-4">
                      <input type="hidden" name="student" value={student._id.toString()} />
                      <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-sm leading-6 text-emerald-900">
                        This adds 7 more days to the demo account without moving it into enrolled students.
                      </div>
                      <div className="flex justify-end gap-2">
                        <a href="#" className="btn-outline bg-white">Cancel</a>
                        <button className="btn-primary"><Clock3 size={15} /> Extend +7 Days</button>
                      </div>
                    </form>
                  </PopupShell>
                </div>
              );
            })}
          </div>
          {!accountsWithoutRequest.length ? <Empty text="No open sign-up leads without a demo request." /> : null}
        </section>
      ) : activeTab === "history" ? (
        <section className="grid gap-3">
          {(errorNotice || successNotice) && <p role="status" className="rounded-lg border bg-white p-3 text-sm">{errorNotice || successNotice}</p>}
          {archivedSignups.map((student: any) => <ManagedSignupCard key={String(student._id)} student={student} canEdit={canManageSignups} />)}
          {archivedBookings.map((booking: any) => (
            <HistoryCard
              key={booking._id.toString()}
              booking={booking}
              activities={activityByBooking.get(String(booking._id)) || []}
              canDelete={canDeletePermanently}
              canDeleteAccount={booking.student?.accountStatus === "demo" && bookingsPerStudent.get(String(booking.student?._id)) === 1}
            />
          ))}
          {!archivedBookings.length && !archivedSignups.length ? <Empty text="Nothing in History yet. Deleting a demo request moves it here." /> : null}
        </section>
      ) : activeTab !== "assessments" ? (
        <section className="grid gap-3">
          {errorNotice || successNotice ? (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm font-semibold ${errorNotice ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
            >
              {errorNotice || successNotice}
            </div>
          ) : null}
          {visibleBookings.map((booking: any) => (
            <DemoCard key={booking._id.toString()} booking={booking} activeTab={activeTab} coaches={coaches} courses={courses} batches={batches} feedback={feedbackByBooking.get(String(booking._id))} salesOwnerName={salesOwnerOf(booking)} salesOwnerManualId={booking.salesOwnerSource === "manual" ? String(booking.salesOwner || "") : ""} ownerOptions={ownerOptions} canConvertDemo={canConvertDemo} canConvertDraft={canConvertDraft} canApproveDemo={canApproveDemo} />
          ))}
          {activeTab === "converted"
            ? convertedWithoutBooking.map((student: any) => (
                <ConvertedStudentCard
                  key={student._id.toString()}
                  student={student}
                  batches={batches}
                  feedback={feedbackByStudent.get(String(student._id))}
                  salesOwnerName={ownerLabel(leadOwners.get(String(student._id))?.name || "", leadOwners.get(String(student._id))?.source)}
                />
              ))
            : null}
          {activeTab === "closed" && closedSignups.map((student: any) => <ManagedSignupCard key={String(student._id)} student={student} canEdit={canManageSignups} />)}
          {activeTab === "closed" && crmClosedAccounts.length ? (
            <>
              <h2 className="mt-2 text-sm font-semibold text-slate-900">Demo accounts closed in CRM</h2>
              <p className="-mt-2 text-[13px] text-slate-500">Signed up but never booked a demo, and Kraya has since moved the lead to a closed stage. Moving the lead back to a demo stage in Kraya returns it to Signed Up (No Demo).</p>
              <div className="grid gap-3 md:grid-cols-2">
                {crmClosedAccounts.map((student: any) => (
                  <CrmClosedAccountCard
                    key={student._id.toString()}
                    student={student}
                    crm={accountCrmStages.get(String(student._id))!}
                    salesOwnerName={ownerLabel(leadOwners.get(String(student._id))?.name || "", leadOwners.get(String(student._id))?.source)}
                  />
                ))}
              </div>
            </>
          ) : null}
          {!visibleBookings.length && !(activeTab === "converted" && convertedWithoutBooking.length) && !(activeTab === "closed" && (crmClosedAccounts.length || closedSignups.length)) ? <Empty text={`No demos in ${tabs.find((tab) => tab.id === activeTab)?.label || "this tab"}.`} /> : null}
        </section>
      ) : (
        <section className="grid gap-3">
          {errorNotice || successNotice ? (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm font-semibold ${errorNotice ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
            >
              {errorNotice || successNotice}
            </div>
          ) : null}
          {feedback.map((item: any) => (
            <article key={item._id.toString()} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-950">{item.demoUser?.name || item.studentName || "Demo student"}</div>
                  <div className="mt-1 text-sm text-slate-500">Coach: {item.coach?.name || item.coachName || "-"} · Recommended: {levelLabel(item.recommendedCourseLevel) || "-"}</div>
                  <div className="mt-1 text-xs font-bold uppercase text-slate-400">{item.status === "submitted" ? "Submitted" : "Draft / waiting for coach"}</div>
                  <div className="mt-1 text-sm text-slate-600">Overall: {scaleLabel(OVERALL_STRENGTH, item.overallStrength) || titleCase(item.studentEngagement) || "-"} · Format: {titleCase(item.coachRecommendation) || "-"} · Starts at: {startingSessionLabel(item) || "-"}</div>
                  <p className="mt-2 text-sm leading-6 text-slate-700">{item.salesAdminNotes || item.parentFacingSummary || item.assessmentNotes || "No notes for sales yet."}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {item.booking?.reDemoOf ? <Tag tone="slate"><Repeat2 size={11} /> Re-demo</Tag> : null}
                  {item.booking?.reDemoBooking ? <Tag tone="emerald"><Repeat2 size={11} /> Re-demo booked</Tag> : null}
                  {item.booking ? <Link href={`/demo-feedback/${item.booking?._id || item.booking}`} className="btn-outline bg-white">Open Assessment</Link> : <span className="text-xs font-semibold text-slate-400">Demo booking deleted</span>}
                  {canApproveDemo && canBookReDemo(item.booking, item.demoUser?.accountStatus) ? (
                    <ReDemoPopup
                      bookingId={String(item.booking._id)}
                      studentName={item.demoUser?.name || item.studentName || "Demo student"}
                      previousStartAt={item.booking.startAt}
                      previousCoachId={String(item.coach?._id || item.coach || "")}
                      previousCoachName={item.coach?.name || item.coachName || ""}
                      coaches={coaches}
                      tab="assessments"
                    />
                  ) : null}
                </div>
              </div>
              {/* The form needs the booking; the assessment does not. Show it in full here. */}
              {item.booking ? null : <AssessmentSummary feedback={item} />}
            </article>
          ))}
          {!assessmentTotal ? <Empty text="No submitted demo assessments yet." /> : null}
          {assessmentTotal > ASSESSMENTS_PAGE_SIZE ? (
            <nav className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-500">
              <span>
                Showing {(assessmentPage - 1) * ASSESSMENTS_PAGE_SIZE + 1}-{Math.min(assessmentPage * ASSESSMENTS_PAGE_SIZE, assessmentTotal)} of {assessmentTotal}
              </span>
              <div className="flex gap-2">
                {assessmentPage > 1 ? <Link href={`/admin/demo-center?tab=assessments&page=${assessmentPage - 1}`} className="btn-outline bg-white">Newer</Link> : null}
                {assessmentPage < assessmentPageCount ? <Link href={`/admin/demo-center?tab=assessments&page=${assessmentPage + 1}`} className="btn-outline bg-white">Older</Link> : null}
              </div>
            </nav>
          ) : null}
        </section>
      )}

    </div>
  );
}

function SignupLeadActions({ id, name }: { id: string; name: string }) {
  return <>{(["close", "archive"] as const).map(action => {
    const archive = action === "archive";
    const title = archive ? "Delete lead" : "Close lead";
    const popup = `signup-${action}-${id}`;
    return <div key={action}>
      <PopupTrigger id={popup} className="btn-outline bg-white text-rose-700">{title}</PopupTrigger>
      <PopupShell id={popup} title={title + " · " + name} subtitle={archive ? "Move this lead to History. You can restore it there." : "Move this lead to Demo Closed. You can reopen it there."}>
        <form action={manageSignupLead} className="grid gap-3">
          <input type="hidden" name="student" value={id} /><input type="hidden" name="leadAction" value={action} />
          <label>Reason<input required maxLength={300} name="reason" className="input mt-1" /></label>
          <button className="btn-primary">{title}</button>
        </form>
      </PopupShell>
    </div>;
  })}</>;
}

function ManagedSignupCard({ student, canEdit }: { student: any; canEdit: boolean }) {
  const archived = student.demoLeadDisposition === "archived";
  return <article className="rounded-lg border bg-white p-4">
    <b>{student.name || student.username}</b><p className="text-sm">{student.email}</p>
    <p className="my-2 text-sm">{archived ? "Deleted" : "Closed"} on {formatAcademyDateTime(student.demoLeadDispositionAt)} · {student.demoLeadDispositionReason}</p>
    {canEdit && <form action={manageSignupLead}>
      <input type="hidden" name="student" value={String(student._id)} />
      <input type="hidden" name="leadAction" value={archived ? "restore" : "reopen"} />
      <button className="btn-outline">{archived ? "Restore lead" : "Reopen lead"}</button>
    </form>}
  </article>;
}

function CrmClosedAccountCard({ student, crm, salesOwnerName }: { student: any; crm: StudentCrmStage; salesOwnerName: string }) {
  return (
    <div className="rounded-lg border border-slate-200/80 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[15px] font-semibold tracking-tight text-slate-900">{student.name}</div>
        <Tag tone="slate">Closed in CRM: {crm.stage}</Tag>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
        {student.parentName ? <><span>Parent: {student.parentName}</span><Dot /></> : null}
        <a href={`mailto:${student.email}`} className="hover:text-brand">{student.email}</a>
        <Dot />
        <span>{contactNumber(student)}</span>
      </div>
      <dl className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-3">
        <Field label="Signed up" value={student.createdAt ? formatAcademyDateTime(student.createdAt) : ""} />
        <Field label="Closed in CRM" value={crm.stageChangedAt ? formatAcademyDateTime(crm.stageChangedAt) : ""} />
        <Field label="Salesperson" value={salesOwnerName} />
      </dl>
    </div>
  );
}

function DemoCard({
  booking,
  activeTab,
  coaches,
  courses,
  batches,
  feedback,
  salesOwnerName = "",
  salesOwnerManualId = "",
  ownerOptions = [],
  canConvertDemo,
  canConvertDraft = false,
  canApproveDemo = false,
}: {
  booking: any;
  activeTab: DemoTab;
  coaches: any[];
  courses: any[];
  batches: any[];
  feedback?: any;
  salesOwnerName?: string;
  salesOwnerManualId?: string;
  ownerOptions?: SalesOwnerOption[];
  canConvertDemo: boolean;
  canConvertDraft?: boolean;
  canApproveDemo?: boolean;
}) {
  const student = booking.student || {};
  const assessmentIsDraft = booking.feedbackStatus !== "submitted" && String(feedback?.status || "") === "draft";
  const showConvert = canConvertDemo && (booking.feedbackStatus === "submitted" || (canConvertDraft && assessmentIsDraft && String(booking.demoStatus || "") !== "CONVERTED"));
  const startAt = toLocalInput(booking.startAt);
  const duration = Math.max(15, Math.round((new Date(booking.endAt).getTime() - new Date(booking.startAt).getTime()) / 60000) || 30);
  const isExpired = student.demoExpiresAt && new Date(student.demoExpiresAt).getTime() < Date.now();
  // A reopened demo still carries the slot, coach and meeting link from the run
  // that was closed. Those are history, not the current plan, so the live fields
  // read as pending and the old values move to their own block below.
  const awaitingNewTime = Boolean(booking.needsNewTime);
  // A confirmed demo whose slot has already gone by, still sitting in
  // Booked/Upcoming because nobody closed it in the live classroom.
  // `isConfirmedDemo` stays true for the whole life of a demo, including after
  // it has been taught, so a completed demo kept offering "Mark No Show /
  // Missed" right next to Close Demo - one slip and a delivered class was
  // written off. The prompt is only for a demo whose outcome is genuinely still
  // unrecorded.
  const demoWentUnmarked =
    isConfirmedDemo(booking) &&
    !awaitingNewTime &&
    !demoWasDelivered(booking) &&
    !demoWasWrittenOff(booking) &&
    new Date(booking.endAt || booking.startAt || 0).getTime() < Date.now();
  // The way back out of No Shows/Missed when the marking was the mistake.
  const demoWrittenOff = demoWasWrittenOff(booking);
  const demoClosed = isDemoClosed(booking);
  // Bookings parked on the retired Demo Hold status kept their reason there.
  const closedReason = booking.cancellationReason || (booking.demoStatus === "ON_HOLD" ? booking.holdReason : "");
  const cardId = booking._id.toString();
  const assignModalId = `assign-demo-${cardId}`;
  // Every demo card carries the same four scheduling fields, so a browser that
  // restores form values by position - which it does on a reload or a Back -
  // dropped the coach, slot and meeting link typed for the demo just booked into
  // the next demo's form, on top of that demo's own details. Keying the form to
  // the values it renders, and opting the fields out of restoration, keeps each
  // form showing the demo it belongs to.
  const assignFormKey = [cardId, booking.assignedCoach?._id || booking.instructor?._id || "", startAt, duration, booking.meetingUrl || ""].join("|");
  const extendModalId = `extend-demo-${cardId}`;
  const changeCoachModalId = `change-coach-${cardId}`;
  const currentCoachId = String(booking.assignedCoach?._id || booking.instructor?._id || "");
  // A booked demo that has not been taught or written off yet can be handed to
  // another coach without touching the slot or telling the family.
  const canChangeCoach = booking.status === "confirmed" && !awaitingNewTime && !demoWasDelivered(booking) && !demoWasWrittenOff(booking);
  return (
    <article className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-slate-900">{student.name || "Demo student"}</h2>
            <Tag tone="amber">{demoStatusLabel(booking)}</Tag>
            {booking.needsNewTime ? <Tag tone="rose">Needs a new time</Tag> : null}
            {booking.reDemoOf ? <Tag tone="slate"><Repeat2 size={11} /> Re-demo</Tag> : null}
            {booking.reDemoBooking ? <Tag tone="emerald"><Repeat2 size={11} /> Re-demo booked</Tag> : null}
            {booking.rescheduleCount ? (
              <Tag tone="slate"><History size={11} /> {booking.rescheduleCount} {booking.rescheduleCount === 1 ? "change" : "changes"}</Tag>
            ) : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
            {student.parentName ? <span>Parent: {student.parentName}</span> : null}
            {student.parentName ? <Dot /> : null}
            <a href={`tel:${[student.countryCode, student.phone].filter(Boolean).join("")}`} className="hover:text-brand">{contactNumber(student)}</a>
            {student.email ? <><Dot /><a href={`mailto:${student.email}`} className="hover:text-brand">{student.email}</a></> : null}
            {student.username ? <><Dot /><span className="text-slate-400">{student.username}</span></> : null}
          </div>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${isExpired ? "bg-rose-50 text-rose-700 ring-rose-200/70" : "bg-emerald-50 text-emerald-700 ring-emerald-200/70"}`}>
          Demo access {student.demoExpiresAt ? formatAcademyDateTime(student.demoExpiresAt) : "not set"}{isExpired ? " · expired" : ""}
        </span>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-3.5 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* requestedLocalDateTime/requestedIstDateTime are labels frozen when the
            parent submitted the form. Once an admin confirms a different slot
            they stop describing the class, so the scheduled time is read from
            startAt - the same field the classroom is built from - and the
            original request is kept beside it. */}
        <Field label="Scheduled (IST)" value={awaitingNewTime ? <Pending /> : formatAcademyDateTime(booking.startAt)} />
        <Field label="Requested" value={awaitingNewTime ? <Pending /> : booking.requestedLocalDateTime || formatAcademyDateTime(booking.startAt)} />
        <Field label="Duration" value={`${duration} minutes`} />
        <Field label="Submitted" value={booking.createdAt ? formatAcademyDateTime(booking.createdAt) : ""} />
        <Field label="Coach" value={awaitingNewTime ? <Pending text="To be reassigned" /> : booking.assignedCoach?.name || booking.instructor?.name || "Unassigned"} />
        <Field label="Salesperson" value={salesOwnerName || "Unassigned"} />
        <Field label="Chess level" value={levelLabel(booking.level || student.studentLevel)} />
        <Field label="Location" value={[student.city || booking.city, student.country || booking.country].filter(Boolean).join(", ")} />
        <Field label="Timezone" value={booking.requestedTimezone} />
        {/* The old meeting link points at a cancelled classroom, so it is hidden
            until the demo is confirmed again rather than offered as joinable. */}
        {booking.meetingUrl && !awaitingNewTime ? (
          <Field
            label="Meeting link"
            className="lg:col-span-2"
            value={normalizeGoogleMeetUrl(booking.meetingUrl)
              ? <a href={normalizeGoogleMeetUrl(booking.meetingUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline"><LinkIcon size={13} /> Join demo class</a>
              : <span className="text-rose-700">Not a Google Meet room link ({booking.meetingUrl}) - edit the demo to fix it</span>}
          />
        ) : null}
        {closedReason ? <Field label="Demo Closed reason" value={closedReason} className="lg:col-span-2" /> : null}
      </dl>

      {awaitingNewTime ? (
        <div className="mt-4 rounded-lg border border-slate-200/80 bg-slate-50/60 p-4">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
            <History size={12} /> Previous demo, before it was reopened
          </div>
          <dl className="mt-2.5 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Previous time" value={formatAcademyDateTime(booking.startAt)} />
            <Field label="Previous coach" value={booking.assignedCoach?.name || booking.instructor?.name} />
            <Field label="Reopened" value={booking.reopenedAt ? formatAcademyDateTime(booking.reopenedAt) : ""} />
            <Field label={["Demo Closed", "Demo Hold"].includes(booking.reopenedFromStage) ? "Revived from" : "Revived from CRM"} value={booking.reopenedFromStage} />
            {booking.previousCloseReason ? <Field label="Was closed because" value={booking.previousCloseReason} className="lg:col-span-2" /> : null}
          </dl>
        </div>
      ) : null}

      {booking.notes || booking.adminNote || booking.coachNote ? (
        <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4">
          {booking.notes ? <Note icon={<MessageSquareText size={13} />} label="Parent message" text={booking.notes} /> : null}
          {booking.adminNote ? <Note label="Admin note" text={booking.adminNote} /> : null}
          {booking.coachNote ? <Note label="Coach note" text={booking.coachNote} /> : null}
        </div>
      ) : null}

      <AssessmentSummary feedback={feedback} />
      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <PopupTrigger id={assignModalId} className="btn-primary">
          <CheckCircle2 size={15} /> Assign / Confirm Demo
        </PopupTrigger>
        {canChangeCoach ? (
          <PopupTrigger id={changeCoachModalId} className="btn-outline bg-white">
            <UserCheck size={15} /> Change Coach
          </PopupTrigger>
        ) : null}
        {booking.classroom ? <Link href={`/classrooms/${booking.classroom}`} className="btn-outline bg-white"><CalendarCheck size={15} /> Open Demo Classroom</Link> : null}
        {/* Both halves of "the demo was taught and the write-up is owed" are set
            together by the class-close flow, and the demo status is the half a
            no-show clears. Keying the prompt to it means demos approved before
            `feedbackStatus` stopped being armed at scheduling time do not keep
            asking for an assessment of a class that never happened. */}
        {booking.demoStatus === "ASSESSMENT_PENDING" && booking.classroom ? <Link href={`/demo-feedback/${booking._id}`} className="btn-outline bg-white"><Clock3 size={15} /> Assessment Pending</Link> : null}
        {showConvert ? (
          <form action={convertDemoStudent} className="grid w-full gap-2 rounded-lg border border-emerald-100 bg-emerald-50 p-3 xl:max-w-3xl">
            <div className="text-sm font-semibold text-emerald-950">Convert {student.name || "demo student"} to Student</div>
            {assessmentIsDraft ? <div className="text-[12px] font-medium text-amber-700">The coach&apos;s assessment is still a draft. Admins can convert now; the coach can still submit it afterwards.</div> : null}
            <input type="hidden" name="booking" value={booking._id.toString()} />
            <input type="hidden" name="student" value={String(student._id || booking.student)} />
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
              <select name="courseLevel" defaultValue={assessedCourseLevel(feedback)} required className="input bg-white" aria-label="Course and level">
                <option value="">Course &amp; level</option>
                {CURRICULUM_TIER_OPTIONS.map((option) => (
                  <optgroup key={option.value} label={option.label}>
                    {curriculumLevels(option.value).map((level) => (
                      <option key={level.name} value={`${option.value}|${level.name}`}>{option.label} · {level.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <select name="course" defaultValue="" className="input bg-white">
                <option value="">Course optional</option>
                {courses.map((course: any) => <option key={course._id.toString()} value={course._id.toString()}>{course.name}</option>)}
              </select>
              <select name="classType" defaultValue={feedback?.coachRecommendation || "group"} className="input bg-white">
                <option value="group">Group</option>
                <option value="individual">Individual</option>
                <option value="either">Either</option>
              </select>
              <input name="startingDate" type="date" className="input bg-white" />
              <select name="batch" defaultValue="" className="input bg-white">
                <option value="">Batch optional</option>
                {batches.map((batch: any) => <option key={batch._id.toString()} value={batch._id.toString()}>{batch.name}</option>)}
              </select>
            </div>
            <button className="btn-primary w-fit"><UserCheck size={15} /> Confirm Conversion</button>
          </form>
        ) : null}
        {canApproveDemo && canBookReDemo(booking, student.accountStatus) ? (
          <ReDemoPopup
            bookingId={cardId}
            studentName={student.name || "Demo student"}
            previousStartAt={booking.startAt}
            previousCoachId={currentCoachId}
            previousCoachName={booking.assignedCoach?.name || booking.instructor?.name || ""}
            coaches={coaches}
            tab={activeTab}
            defaultDuration={duration}
          />
        ) : null}
        <PopupTrigger id={extendModalId} className="btn-outline bg-white">
          <Clock3 size={15} /> Extend Demo Validity
        </PopupTrigger>
        <SalesOwnerPicker studentId={String(student._id || booking.student)} manualOwnerId={salesOwnerManualId} options={ownerOptions} tab={activeTab} />
        {demoWentUnmarked ? (
          <form action={markDemoMissed} className="flex flex-wrap gap-2">
            <input type="hidden" name="booking" value={booking._id.toString()} />
            <input type="hidden" name="tab" value={activeTab} />
            <select name="outcome" defaultValue="student_no_show" className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm">
              <option value="student_no_show">Student did not join</option>
              <option value="absent">Class did not happen</option>
            </select>
            <button className="btn-outline border-amber-200 bg-white text-amber-700"><UserX size={15} /> Mark No Show / Missed</button>
          </form>
        ) : null}
        {demoWrittenOff ? (
          <form action={markDemoDelivered}>
            <input type="hidden" name="booking" value={booking._id.toString()} />
            <input type="hidden" name="tab" value={activeTab} />
            <button className="btn-outline border-emerald-200 bg-white text-emerald-700" title="The demo was actually taught - undo the no show / missed marking">
              <RotateCcw size={15} /> Demo Was Delivered
            </button>
          </form>
        ) : null}
        {demoClosed ? (
          <form action={reopenDemo}>
            <input type="hidden" name="booking" value={booking._id.toString()} />
            <button className="btn-outline border-emerald-200 bg-white text-emerald-700" title="Back to Requested, flagged for a new time">
              <PlayCircle size={15} /> Reopen Demo
            </button>
          </form>
        ) : (
          <form action={closeDemo} className="flex flex-wrap gap-2">
            <input type="hidden" name="booking" value={booking._id.toString()} />
            <select name="reason" defaultValue="Not interested" className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm">
              <option>Student requested cancellation</option>
              <option>Unable to contact</option>
              <option>Not interested</option>
              <option>Parent asked to wait</option>
              <option>Fees / budget concerns</option>
              <option>Already joined another academy</option>
              <option>Duplicate lead</option>
              <option>Incorrect details</option>
              <option>Other</option>
            </select>
            <button className="btn-outline border-rose-200 bg-white text-rose-700"><XCircle size={15} /> Move to Demo Closed</button>
          </form>
        )}
        {/* Archive, not destroy - the record stays in History for reporting and
            can be restored. Closing reflects in the CRM; deleting does not. */}
        <form action={archiveDemo}>
          <input type="hidden" name="booking" value={booking._id.toString()} />
          <input type="hidden" name="archiveReason" value="Removed from Demo Center" />
          <button className="btn-outline bg-white text-slate-500"><Trash2 size={15} /> Delete</button>
        </form>
      </div>
      <PopupShell id={assignModalId} title="Assign coach and confirm demo" subtitle={`${student.name || "Demo student"} · ${booking.requestedLocalDateTime || formatAcademyDateTime(booking.startAt)}`}>
        <form key={assignFormKey} action={approveBooking} autoComplete="off" className="grid gap-3">
          <input type="hidden" name="booking" value={cardId} />
          <input type="hidden" name="tab" value={activeTab} />
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Coach</span>
            <select name="coach" defaultValue={booking.assignedCoach?._id?.toString() || booking.instructor?._id?.toString() || ""} autoComplete="off" className="input bg-white" required>
              <option value="">Assign coach</option>
              {coaches.map((coach: any) => <option key={coach._id.toString()} value={coach._id.toString()}>{coach.name}</option>)}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Final date and time</span>
              <input name="startAt" type="datetime-local" defaultValue={startAt} autoComplete="off" className="input bg-white" required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Minutes</span>
              <input name="durationMinutes" type="number" min={15} step={15} defaultValue={duration || 30} autoComplete="off" className="input bg-white" />
            </label>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Google Meet link</span>
            <span className="relative block">
              <LinkIcon size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input name="meetingUrl" defaultValue={booking.meetingUrl || ""} placeholder="Paste Google Meet link" autoComplete="off" className="input bg-white pl-9" />
            </span>
          </label>
          <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-900">
            Both buttons save the date and time above. Confirm books the class and creates or moves the classroom; Save for Review keeps an
            unconfirmed demo waiting for approval. A demo that is already confirmed stays confirmed either way.
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <a href="#" className="btn-outline bg-white">Cancel</a>
            <button formAction={updateBookingRequest} className="btn-outline bg-white"><RotateCcw size={15} /> Save for Review</button>
            <button formAction={approveBooking} className="btn-primary"><CheckCircle2 size={15} /> Save &amp; Confirm Demo</button>
          </div>
        </form>
      </PopupShell>
      {canChangeCoach ? (
        <PopupShell id={changeCoachModalId} title="Change demo coach" subtitle={`${student.name || "Demo student"} · ${formatAcademyDateTime(booking.startAt)} · Current coach: ${booking.assignedCoach?.name || booking.instructor?.name || "Unassigned"}`}>
          <form key={`${changeCoachModalId}|${currentCoachId}`} action={changeCoach} autoComplete="off" className="grid gap-3">
            <input type="hidden" name="booking" value={cardId} />
            <input type="hidden" name="tab" value={activeTab} />
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">New coach</span>
              <select name="coach" defaultValue="" autoComplete="off" className="input bg-white" required>
                <option value="">Choose coach</option>
                {coaches.filter((coach: any) => coach._id.toString() !== currentCoachId).map((coach: any) => <option key={coach._id.toString()} value={coach._id.toString()}>{coach.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Reason (internal, optional)</span>
              <input name="reason" placeholder="e.g. Coach unavailable" autoComplete="off" className="input bg-white" />
            </label>
            <div className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-xs font-semibold leading-5 text-sky-900">
              The time, meeting link and classroom stay the same. The new coach is notified and the previous coach is told they are off it. The family is not notified.
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <a href="#" className="btn-outline bg-white">Cancel</a>
              <button className="btn-primary"><UserCheck size={15} /> Change Coach</button>
            </div>
          </form>
        </PopupShell>
      ) : null}
      <PopupShell id={extendModalId} title="Extend demo account validity" subtitle={`${student.name || "Demo student"} · Current expiry: ${student.demoExpiresAt ? formatAcademyDateTime(student.demoExpiresAt) : "No expiry set"}`}>
        <form action={extendDemoAccess} className="grid gap-4">
          <input type="hidden" name="student" value={String(student._id || booking.student)} />
          <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-sm leading-6 text-emerald-900">
            This adds 7 more days to the demo account. The account stays separate from enrolled students until conversion.
          </div>
          <div className="flex justify-end gap-2">
            <a href="#" className="btn-outline bg-white">Cancel</a>
            <button className="btn-primary"><Clock3 size={15} /> Extend +7 Days</button>
          </div>
        </form>
      </PopupShell>
    </article>
  );
}

/**
 * An archived request plus everything that ever happened to it. The timeline is
 * built from the Activity entries the demo workflow already records, so History
 * shows the real sequence rather than a summary written after the fact.
 */
/**
 * One flagged account, side by side with what it matched.
 *
 * The older account's details are shown in full because that is the comparison
 * the admin is actually making - two Roonwals on one phone number is a sibling,
 * two Roonwals on one phone number and one inbox with the same first name is
 * usually not.
 */
function DuplicateCard({ student }: { student: any }) {
  const review = student.duplicateReview || {};
  const matches: any[] = review.matches || [];
  const noteId = `duplicate-note-${student._id.toString()}`;
  return (
    <article className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-slate-900">{student.name || "Unnamed account"}</span>
            <Tag tone="amber">{duplicateReasonSummary(review.reasons || [])}</Tag>
            {student.accountStatus ? <Tag tone="slate">{titleCase(student.accountStatus)}</Tag> : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
            <span>{student.username || "No user ID"}</span>
            <Dot />
            <a href={`mailto:${student.email}`} className="hover:text-brand">{student.email}</a>
            <Dot />
            <span>{contactNumber(student)}</span>
          </div>
        </div>
        <Field label="Signed up" value={student.createdAt ? formatAcademyDateTime(student.createdAt) : ""} />
      </div>

      <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50 p-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Already on file ({matches.length})
        </div>
        <ul className="mt-2 grid gap-2">
          {matches.map((match: any, index: number) => (
            <li key={String(match.user || index)} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-600">
              <span className="font-semibold text-slate-900">{match.name || "Unnamed"}</span>
              <Dot />
              <span>{match.username || "No user ID"}</span>
              <Dot />
              <span>{match.email || "No email"}</span>
              <Dot />
              <Tag tone="slate">{duplicateReasonSummary(match.reasons || [])}</Tag>
              {match.createdAt ? <><Dot /><span>Signed up {formatAcademyDateTime(match.createdAt)}</span></> : null}
            </li>
          ))}
          {!matches.length ? <li className="text-[13px] text-slate-500">The matching account has since been removed.</li> : null}
        </ul>
      </div>

      <form action={reviewDuplicate} className="mt-3 grid gap-2">
        <input type="hidden" name="student" value={student._id.toString()} />
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Note (optional)</span>
          <input id={noteId} name="note" placeholder="e.g. Younger brother, same parent&apos;s phone" className="input bg-white" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button name="decision" value="cleared" className="btn-primary"><Users size={15} /> Separate people - clear flag</button>
          <button name="decision" value="confirmed" className="btn-outline bg-white"><Copy size={15} /> Confirm duplicate</button>
          <Link
            href={`/admin/users?tab=${student.accountStatus === "demo" ? "demo" : "students"}&q=${encodeURIComponent(student.email || student.name || "")}`}
            className="btn-outline bg-white"
          >
            Open in user directory
          </Link>
        </div>
      </form>
    </article>
  );
}

function HistoryCard({ booking, activities, canDelete, canDeleteAccount }: { booking: any; activities: any[]; canDelete: boolean; canDeleteAccount: boolean }) {
  const student = booking.student || {};
  const deleteModalId = `delete-demo-${booking._id.toString()}`;
  return (
    <article className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-slate-900">{student.name || "Demo student"}</h2>
            <Tag tone="slate">Archived</Tag>
            <Tag tone="amber">{demoStatusLabel(booking)}</Tag>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
            {student.parentName ? <><span>Parent: {student.parentName}</span><Dot /></> : null}
            <span>{contactNumber(student)}</span>
            {student.email ? <><Dot /><span>{student.email}</span></> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={restoreDemo}>
            <input type="hidden" name="booking" value={booking._id.toString()} />
            <button className="btn-outline bg-white"><RotateCcw size={15} /> Restore</button>
          </form>
          {canDelete ? (
            <PopupTrigger id={deleteModalId} className="btn-outline border-rose-200 bg-white text-rose-700">
              <Trash2 size={15} /> Delete permanently
            </PopupTrigger>
          ) : null}
        </div>
      </div>
      {canDelete ? (
        <PopupShell id={deleteModalId} title="Delete this demo permanently?" subtitle={`${student.name || "Demo student"} · ${formatAcademyDateTime(booking.startAt)}`}>
          <form action={deleteDemoPermanently} className="grid gap-4">
            <input type="hidden" name="booking" value={booking._id.toString()} />
            <input type="hidden" name="tab" value="history" />
            <div className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm leading-6 text-rose-900">
              For test runs and junk requests. This removes the demo request, its demo classroom with attendance, homework and coach-pay records,
              the tasks raised about it and its history. It cannot be undone. The CRM is not updated - a lead already in Kraya stays there.
            </div>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" name="includeAssessment" className="mt-1" />
              <span>Also delete the coach&apos;s assessment. Leave this off for a real child - the assessment stays on the Assessments tab.</span>
            </label>
            {canDeleteAccount ? (
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" name="includeAccount" className="mt-1" />
                <span>Also delete the demo account{student.email ? ` (${student.email})` : ""}. It has no other bookings and was never converted.</span>
              </label>
            ) : null}
            <div className="flex justify-end gap-2">
              <a href="#" className="btn-outline bg-white">Cancel</a>
              <button className="btn-outline border-rose-300 bg-rose-600 text-white hover:bg-rose-700"><Trash2 size={15} /> Delete permanently</button>
            </div>
          </form>
        </PopupShell>
      ) : null}

      <dl className="mt-4 grid gap-x-6 gap-y-3.5 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Archived" value={booking.archivedAt ? formatAcademyDateTime(booking.archivedAt) : ""} />
        <Field label="Reason" value={booking.archiveReason} />
        <Field label="Scheduled time" value={formatAcademyDateTime(booking.startAt)} />
        <Field label="Coach" value={booking.assignedCoach?.name || booking.instructor?.name} />
        <Field label="Chess level" value={levelLabel(booking.level || student.studentLevel)} />
        <Field label="Submitted" value={booking.createdAt ? formatAcademyDateTime(booking.createdAt) : ""} />
        {booking.cancellationReason ? <Field label="Demo Closed reason" value={booking.cancellationReason} className="lg:col-span-2" /> : null}
      </dl>

      <div className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
          <History size={12} /> Full history
        </div>
        {activities.length ? (
          <ol className="mt-3 space-y-2.5">
            {activities.map((item: any) => (
              <li key={item._id.toString()} className="flex gap-2.5">
                <span aria-hidden className="mt-[7px] h-1.5 w-1.5 flex-none rounded-full bg-brand/40" />
                <div className="min-w-0">
                  <div className="text-[13px] text-slate-800">{item.label}</div>
                  <div className="text-[11px] text-slate-400">
                    {formatAcademyDateTime(item.occurredAt || item.createdAt)}
                    {item.actor?.name ? ` · ${item.actor.name}` : ""}
                    {item.metadata?.source === "crm" ? " · via CRM" : ""}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-[13px] text-slate-400">No recorded events for this request.</p>
        )}
      </div>
    </article>
  );
}

/**
 * Borderless label/value pair. The card already sits inside a bordered panel, so
 * boxing every value again is what made this page feel heavy.
 */
/**
 * Manual salesperson for a lead. The select only ever shows a manual pick - a
 * CRM-derived owner is shown in the Salesperson field instead - so saving an
 * untouched picker never quietly turns a CRM assignment into a manual one.
 */
function SalesOwnerPicker({ studentId, manualOwnerId, options, tab }: { studentId: string; manualOwnerId: string; options: SalesOwnerOption[]; tab: string }) {
  if (!options.length) return null;
  return (
    <form action={assignSalesOwner} className="flex flex-wrap gap-2">
      <input type="hidden" name="student" value={studentId} />
      <input type="hidden" name="tab" value={tab} />
      <select name="owner" defaultValue={manualOwnerId} aria-label="Salesperson" className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm">
        <option value="">Salesperson: use CRM</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>{option.name}{option.isSales ? "" : " (staff)"}</option>
        ))}
      </select>
      <button className="btn-outline bg-white"><UserCheck size={15} /> Set Salesperson</button>
    </form>
  );
}

/**
 * A converted student with no demo booking behind the conversion - usually a
 * lead the CRM moved to "Current Student" before a demo class was ever booked.
 * There is no class, coach or assessment to show, only the enrolment itself.
 */
function ConvertedStudentCard({ student, batches, feedback, salesOwnerName }: { student: any; batches: any[]; feedback?: any; salesOwnerName: string }) {
  const setup = student.conversionSetup || {};
  const batchIds = [setup.batch, ...(student.batches || [])].filter(Boolean).map((id: any) => String(id));
  const batchNames = [...new Set(batchIds)]
    .map((id) => batches.find((batch: any) => String(batch._id) === id)?.name)
    .filter(Boolean)
    .join(", ");
  return (
    <article className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold tracking-tight text-slate-900">{student.name || "Student"}</h2>
        <Tag tone="emerald">Converted</Tag>
        <Tag tone="slate">{setup.convertedBy ? "No demo booked" : "From CRM · no demo booked"}</Tag>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
        {student.parentName ? <><span>Parent: {student.parentName}</span><Dot /></> : null}
        <span>{contactNumber(student)}</span>
        {student.email ? <><Dot /><a href={`mailto:${student.email}`} className="hover:text-brand">{student.email}</a></> : null}
        {student.username ? <><Dot /><span className="text-slate-400">{student.username}</span></> : null}
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-3.5 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Converted" value={setup.convertedAt ? formatAcademyDateTime(setup.convertedAt) : ""} />
        <Field label="Signed up" value={student.createdAt ? formatAcademyDateTime(student.createdAt) : ""} />
        <Field label="Course" value={setup.courseName} />
        <Field label="Batch" value={batchNames} />
        <Field label="Starting date" value={setup.startingDate ? formatAcademyDateTime(setup.startingDate) : ""} />
        <Field label="Course level" value={conversionLevelLabel(setup) || levelLabel(student.studentLevel)} />
        <Field label="Salesperson" value={salesOwnerName} />
        <Field label="Location" value={[student.city, student.country].filter(Boolean).join(", ")} />
      </dl>
      <AssessmentSummary feedback={feedback} />
    </article>
  );
}

/**
 * "Send for Re-demo": book a second demo for the same student with a new coach
 * and time. The previous coach is listed but not preselected - the usual reason
 * for a re-demo is a different coach.
 */
function ReDemoPopup({
  bookingId,
  studentName,
  previousStartAt,
  previousCoachId,
  previousCoachName,
  coaches,
  tab,
  defaultDuration = 30,
}: {
  bookingId: string;
  studentName: string;
  previousStartAt?: string | Date;
  previousCoachId: string;
  previousCoachName: string;
  coaches: any[];
  tab: string;
  defaultDuration?: number;
}) {
  const modalId = `redemo-${bookingId}`;
  return (
    <>
      <PopupTrigger id={modalId} className="btn-outline border-sky-200 bg-white text-sky-700">
        <Repeat2 size={15} /> Send for Re-demo
      </PopupTrigger>
      <PopupShell
        id={modalId}
        title="Send for re-demo"
        subtitle={`${studentName} · Previous demo ${previousStartAt ? formatAcademyDateTime(previousStartAt) : ""}${previousCoachName ? ` with ${previousCoachName}` : ""}`}
      >
        <form key={`${modalId}-form`} action={scheduleReDemo} autoComplete="off" className="grid gap-3">
          <input type="hidden" name="booking" value={bookingId} />
          <input type="hidden" name="tab" value={tab} />
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Coach</span>
            <select name="coach" defaultValue="" autoComplete="off" className="input bg-white" required>
              <option value="">Choose coach</option>
              {coaches.map((coach: any) => (
                <option key={coach._id.toString()} value={coach._id.toString()}>
                  {coach.name}{coach._id.toString() === previousCoachId ? " (took the previous demo)" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">New date and time (IST)</span>
              <input name="startAt" type="datetime-local" autoComplete="off" className="input bg-white" required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Minutes</span>
              <input name="durationMinutes" type="number" min={15} step={15} defaultValue={defaultDuration} autoComplete="off" className="input bg-white" />
            </label>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Google Meet link</span>
            <span className="relative block">
              <LinkIcon size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input name="meetingUrl" placeholder="Paste Google Meet link" autoComplete="off" className="input bg-white pl-9" />
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Reason (internal, optional)</span>
            <input name="reason" maxLength={300} placeholder="e.g. Parent wants a different coach" autoComplete="off" className="input bg-white" />
          </label>
          <div className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-xs font-semibold leading-5 text-sky-900">
            This books and confirms a new demo for the same student: a new demo classroom is created and the family, coach and salesperson are notified.
            The earlier demo and its assessment stay as they are, and the new coach files their own assessment afterwards.
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <a href="#" className="btn-outline bg-white">Cancel</a>
            <button className="btn-primary"><Repeat2 size={15} /> Book &amp; Confirm Re-demo</button>
          </div>
        </form>
      </PopupShell>
    </>
  );
}

function Field({ label, value, className = "" }: { label: string; value?: ReactNode; className?: string }) {
  const isEmpty = value === null || value === undefined || value === "";
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">{label}</dt>
      <dd className={`mt-1 truncate text-[13px] ${isEmpty ? "text-slate-300" : "text-slate-800"}`}>{isEmpty ? "Not captured" : value}</dd>
    </div>
  );
}

function Tag({ tone, children }: { tone: "amber" | "slate" | "emerald" | "rose"; children: ReactNode }) {
  const tones = {
    amber: "bg-amber-50 text-amber-700 ring-amber-200/70",
    slate: "bg-slate-50 text-slate-600 ring-slate-200",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    rose: "bg-rose-50 text-rose-700 ring-rose-200/70",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tones[tone]}`}>
      {children}
    </span>
  );
}

function Dot() {
  return <span aria-hidden className="text-slate-300">·</span>;
}

/** A value that is deliberately not set yet, distinct from one never captured. */
function Pending({ text = "To be confirmed" }: { text?: string }) {
  return <span className="text-rose-600">{text}</span>;
}

function Note({ label, text, icon }: { label: string; text: string; icon?: ReactNode }) {
  return (
    <div className="rounded-lg bg-slate-50/80 px-3.5 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
        {icon} {label}
      </div>
      <p className="mt-1 whitespace-pre-wrap text-[13px] leading-6 text-slate-700">{text}</p>
    </div>
  );
}

/**
 * The coach assessment is what an admin actually decides conversion on, so it
 * belongs on the card rather than only in the Assessments tab.
 */
function AssessmentSummary({ feedback }: { feedback?: any }) {
  if (!feedback) return null;
  const ratings = [
    feedback.hasFideRating ? `FIDE ${feedback.fideRating || "rated"}` : "Not FIDE rated",
    feedback.chessComRating ? `Chess.com ${feedback.chessComRating}` : "",
    feedback.lichessRating ? `Lichess ${feedback.lichessRating}` : "",
  ].filter(Boolean).join(" · ");
  const salesPresent = feedback.salesPersonPresent ? feedback.salesPersonName || feedback.salesPerson?.name || "Yes" : "No";

  return (
    <div className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50/40 p-4">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-emerald-700">
        <UserCheck size={13} /> Coach assessment
      </div>
      <dl className="mt-2.5 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Course level" value={levelLabel(feedback.recommendedCourseLevel)} />
        <Field label="Starts at" value={startingSessionLabel(feedback)} />
        <Field label="Class type" value={titleCase(feedback.coachRecommendation)} />
        <Field label="Ratings" value={ratings} />
        <Field label="Calculation" value={scaleLabel(CALCULATION_POWER, feedback.calculationPower)} />
        <Field label="Tactics" value={scaleLabel(TACTICAL_STRENGTH, feedback.tacticalStrength)} />
        <Field label="Endgame" value={scaleLabel(ENDGAME_KNOWLEDGE, feedback.endgameKnowledge)} />
        <Field label="Positional" value={scaleLabel(POSITIONAL_SENSE, feedback.positionalSense)} />
        <Field label="Overall" value={scaleLabel(OVERALL_STRENGTH, feedback.overallStrength)} />
        <Field label="Sales present" value={salesPresent} />
        {/* Only for assessments filed before the form was rebuilt around graded scales. */}
        {feedback.chessLevel ? <Field label="Assessed level" value={levelLabel(feedback.chessLevel)} /> : null}
        {feedback.studentEngagement ? <Field label="Engagement" value={titleCase(feedback.studentEngagement)} /> : null}
      </dl>
      {feedback.salesAdminNotes || feedback.strengths || feedback.weaknesses || feedback.parentFacingSummary || feedback.coachComments ? (
        <div className="mt-3 grid gap-2">
          {feedback.salesAdminNotes ? <Note label="Notes for sales" text={feedback.salesAdminNotes} /> : null}
          {feedback.strengths ? <Note label="Strengths" text={feedback.strengths} /> : null}
          {feedback.weaknesses ? <Note label="Areas to work on" text={feedback.weaknesses} /> : null}
          {feedback.parentFacingSummary ? <Note label="Parent-facing summary" text={feedback.parentFacingSummary} /> : null}
          {feedback.coachComments ? <Note label="Coach comments" text={feedback.coachComments} /> : null}
        </div>
      ) : null}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">{text}</div>;
}
