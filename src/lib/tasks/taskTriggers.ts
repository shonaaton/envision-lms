import "server-only";

import { formatAcademyDateTime } from "@/lib/academyTime";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import { contactInterestLabel } from "@/lib/contactEnquiries";
import {
  demoAgeGroupLabel,
  demoChildLevelLabel,
  demoCoachingFormatLabel,
  demoFeeComfortLabel,
  demoGoalLabel,
  demoLeadTierLabel,
  demoStartTimelineLabel,
  manualLeadSourceLabel,
} from "@/lib/demoRequest";
import { demoSlotLabel } from "@/lib/demoRequestSlots";
import { leadSourceLine } from "@/lib/leadSource";
import {
  cancelAutoTask,
  ensureAutoTask,
  reassignAutoTasks,
  resolveAutoTask,
  resolveAutoTasksWhere,
  type AutoTaskInput,
} from "@/lib/tasks/taskService";
import { dbConnect } from "@/lib/db";
import { loginIdentifierFilter } from "@/lib/loginIdentity";
import { OPEN_TASK_STATUSES } from "@/lib/tasks/taskRules";
import { notifyTaskCreated } from "@/lib/tasks/taskNotifications";
import { InternalTask } from "@/models/InternalTask";
import { User } from "@/models/User";

export function raisePtmApprovalTask(ptm: any) {
  return raise({ kind: "ptm_approval", referenceType: "PtmApproval", referenceId: ptm._id, assignedTo: ptm.coach,
    title: `Approve PTM — ${ptm.studentName}`, details: `Preferred: ${when(ptm.preferredAt)}. ${ptm.preferredNote || ""}\nTopic: ${ptm.reason}`,
    actionHref: "/ptm?tab=requested", dueAt: new Date(new Date(ptm.createdAt).getTime() + 48 * 3600_000) });
}
export function resolvePtmApprovalTask(id: unknown, by?: unknown) { return settle("PtmApproval", id, by, "PTM reviewed."); }
export function raisePtmScheduleTask(ptm: any) {
  return raise({ kind: "ptm_schedule", referenceType: "PtmSchedule", referenceId: ptm._id, pool: "admins",
    title: `Confirm PTM timing & add Meet link — ${ptm.studentName} with ${ptm.coachName}`,
    details: `Preferred: ${when(ptm.preferredAt)}. ${ptm.preferredNote || ""}\nTopic: ${ptm.reason}`,
    actionHref: `/ptm?tab=to_schedule&id=${idOf(ptm)}` });
}
export function resolvePtmScheduleTask(id: unknown, by?: unknown) { return settle("PtmSchedule", id, by, "PTM scheduled."); }
export async function cancelPtmTasks(id: unknown, reason: string) { await withdraw("PtmApproval", id, reason); await withdraw("PtmSchedule", id, reason); }

/**
 * An approved coach leave: each class on it is rescheduled or given a
 * substitute. Assigned to the leave scheduler (Muktara) when there is one,
 * otherwise left in the admins' pool. Settled by `syncLeaveCoverage` once every
 * class is taught by someone else, cancelled or moved off the day. `reopen` is
 * passed only when classes were added to the leave after the task closed. The
 * admins already hear of the leave by email and WhatsApp, so a pool task stays
 * quiet; an assigned one tells its assignee.
 */
export function raiseLeaveSubstitutionTask(leave: any, options: { reopen?: boolean; assignedTo?: string | null } = {}) {
  const sessions: any[] = [...(leave.sessions || [])].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  if (!sessions.length) return Promise.resolve(null);
  const assignee = options.assignedTo || null;
  return raise({
    kind: "leave_substitution", referenceType: "LeaveSubstitution", referenceId: leave._id, priority: "high",
    ...(assignee ? { assignedTo: assignee, pool: null } : { pool: "admins" as const }),
    title: `Reschedule or cover classes — ${leave.applicantName || "Coach"} on leave ${when(leave.startsAt).split(",")[0] || leave.dateKey}`,
    details: [
      `${leave.applicantName || "The coach"} has approved ${leave.type === "full_day" ? "full-day" : "half-day"} leave on ${leave.dateKey}.`,
      "Reschedule each class to another day, or assign a substitute on the classroom:",
      ...sessions.map((s) => `• ${when(s.start)} — ${s.title || "Class"}`),
      "This task closes on its own once every class is handled.",
    ].join("\n"),
    actionHref: `/leave?id=${idOf(leave)}`, dueAt: sessions[0]?.start ? new Date(sessions[0].start) : null,
    metadata: { leaveId: idOf(leave), applicantId: idOf(leave.applicant) }, reopenIfClosed: Boolean(options.reopen), notify: Boolean(assignee),
  });
}
export function resolveLeaveSubstitutionTask(id: unknown, by?: unknown, note = "Every class on the leave is covered.") { return settle("LeaveSubstitution", id, by, note); }
export function cancelLeaveSubstitutionTask(id: unknown, reason: string) { return withdraw("LeaveSubstitution", id, reason); }

/**
 * One function per app event that should put work in someone's Tasks list,
 * and one per event that settles it. Every function here swallows its own
 * failure: a task is bookkeeping, and must never break the real action it
 * rides on (the same rule as `recordActivity`).
 */

function idOf(value: any): string {
  if (!value) return "";
  return String(value._id ?? value);
}

function nameOf(value: any, fallback: string) {
  return String(value?.name || value?.username || fallback);
}

function when(value: unknown) {
  try {
    return value ? formatAcademyDateTime(value as Date, { timeZoneName: "short" }) : "";
  } catch {
    return "";
  }
}

async function raise(input: AutoTaskInput) {
  try {
    return await ensureAutoTask(input);
  } catch (error) {
    console.error(`[tasks] could not raise ${input.kind}`, error);
    return null;
  }
}

async function settle(referenceType: string, referenceId: unknown, by?: unknown, note?: string) {
  try {
    return await resolveAutoTask(referenceType, referenceId, { by, note });
  } catch (error) {
    console.error(`[tasks] could not resolve ${referenceType}`, error);
    return null;
  }
}

async function settleWhere(kind: string, match: Record<string, string>, by?: unknown, note?: string) {
  try {
    return await resolveAutoTasksWhere(kind, match, { by, note });
  } catch (error) {
    console.error(`[tasks] could not resolve ${kind}`, error);
    return 0;
  }
}

async function withdraw(referenceType: string, referenceId: unknown, reason: string) {
  try {
    return await cancelAutoTask(referenceType, referenceId, reason);
  } catch (error) {
    console.error(`[tasks] could not cancel ${referenceType}`, error);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Sales & demos
// ---------------------------------------------------------------------------

/** The demo request task ("DemoBooking") already exists; confirming the demo settles it. */
export function resolveDemoRequestTask(bookingId: unknown, by?: unknown) {
  return settle("DemoBooking", bookingId, by, "Demo was confirmed.");
}

/** A demo account that never booked: the lead owner should call. Recurs if the lead goes quiet again. */
export function raiseLeadFollowUpTask(input: { student: any; ownerId: unknown; hours: number }) {
  const studentId = idOf(input.student);
  return raise({
    kind: "lead_follow_up",
    referenceType: "LeadFollowUp",
    referenceId: studentId,
    title: `Follow up: ${nameOf(input.student, "demo lead")} hasn't booked a demo`,
    details: `The demo account was created more than ${input.hours} hour(s) ago and no demo has been requested yet. Call the family and help them pick a slot.`,
    assignedTo: input.ownerId,
    pool: "sales",
    priority: "high",
    actionHref: "/dashboard",
    metadata: { studentId },
  });
}

/** Any new demo booking for a student settles their follow-up and rebook tasks. */
export async function resolveLeadTasksOnBooking(studentId: unknown, by?: unknown) {
  const id = idOf(studentId);
  if (!id) return;
  await settle("LeadFollowUp", id, by, "The student requested a demo.");
  await settleWhere("demo_rebook", { studentId: id }, by, "A new demo was booked.");
}

export function raiseDemoRebookTask(input: { booking: any; student: any; ownerId?: unknown; reason: string }) {
  const studentId = idOf(input.student || input.booking?.student);
  return raise({
    kind: "demo_rebook",
    referenceType: "DemoRebook",
    referenceId: idOf(input.booking),
    title: `Rebook demo for ${nameOf(input.student, "the student")}`,
    details: `The demo on ${when(input.booking?.startAt) || "the scheduled date"} was ${input.reason}. Contact the family and set up a new slot.`,
    assignedTo: input.ownerId || input.booking?.salesOwner,
    pool: "sales",
    priority: "high",
    actionHref: "/admin/demo-center",
    metadata: { studentId, bookingId: idOf(input.booking) },
  });
}

export function raiseConversionCallTask(input: { booking: any; student: any; ownerId?: unknown; level?: string }) {
  const studentId = idOf(input.student || input.booking?.student);
  return raise({
    kind: "demo_conversion_call",
    referenceType: "DemoConversionCall",
    referenceId: idOf(input.booking),
    title: `Conversion call: ${nameOf(input.student, "demo student")}`,
    details: `The coach has submitted the demo assessment${input.level ? ` (level: ${input.level})` : ""}. Share it with the family and discuss enrolment.`,
    assignedTo: input.ownerId || input.booking?.salesOwner,
    pool: "sales",
    priority: "high",
    actionHref: `/admin/demo-center`,
    metadata: { studentId, bookingId: idOf(input.booking) },
  });
}

/** Converting a student (portal or CRM) settles their conversion call. */
export function resolveConversionCallTasks(studentId: unknown, by?: unknown) {
  return settleWhere("demo_conversion_call", { studentId: idOf(studentId) }, by, "The student was converted.");
}

/** A lead closed as lost — nothing left to chase. */
export async function cancelLeadTasks(studentId: unknown, bookingIds: unknown[], reason: string) {
  await withdraw("LeadFollowUp", studentId, reason);
  for (const bookingId of bookingIds) {
    await withdraw("DemoRebook", bookingId, reason);
    await withdraw("DemoConversionCall", bookingId, reason);
  }
}

/** A lead owner changed by hand: their open sales tasks follow. */
export async function reassignLeadTasks(input: { studentId: unknown; bookingIds: unknown[]; ownerId: unknown }) {
  try {
    await reassignAutoTasks("LeadFollowUp", [input.studentId], input.ownerId);
    await reassignAutoTasks("DemoRebook", input.bookingIds, input.ownerId);
    await reassignAutoTasks("DemoConversionCall", input.bookingIds, input.ownerId);
  } catch (error) {
    console.error("[tasks] could not reassign lead tasks", error);
  }
}

export function raiseContactEnquiryTask(message: any) {
  return raise({
    kind: "contact_enquiry",
    referenceType: "ContactEnquiry",
    referenceId: idOf(message),
    title: `Reply to website enquiry from ${nameOf(message, "a visitor")}`,
    details: [message?.email && `Email: ${message.email}`, message?.phone && `Phone: ${message.phone}`, message?.message && `Message: ${String(message.message).slice(0, 1000)}`]
      .filter(Boolean)
      .join("\n"),
    pool: "sales",
    actionHref: "/sales/enquiries",
    metadata: { contactMessageId: idOf(message) },
  });
}

function demoRequestDetails(lead: any) {
  const manual = lead?.leadEntry === "manual";
  return [
    `WhatsApp: ${[lead?.countryCode, lead?.phone].filter(Boolean).join(" ")} (${manual ? "added by hand" : lead?.whatsappVerifiedAt ? "verified" : "not verified"})`,
    `Email: ${lead?.email || "Not given"}`,
    `Source: ${manual ? `Added by hand by ${lead?.addedByName || "a colleague"} (${manualLeadSourceLabel(lead?.manualSource)})` : leadSourceLine(lead?.leadSource)}`,
    ...(lead?.leadTier ? [`Lead type: ${demoLeadTierLabel(lead.leadTier)}${lead.leadUrgent ? " (wants to start within 7 days)" : ""}`] : []),
    ...(lead?.childName ? [`Child: ${lead.childName}`] : []),
    `Child's age: ${demoAgeGroupLabel(lead?.ageGroup)}`,
    `Child's level: ${demoChildLevelLabel(lead?.childLevel)}`,
    ...(lead?.goal ? [`Goal: ${demoGoalLabel(lead.goal)}`] : []),
    ...(lead?.coachingFormat ? [`Format: ${demoCoachingFormatLabel(lead.coachingFormat)}`] : []),
    ...(lead?.feeComfort ? [`Fees: ${demoFeeComfortLabel(lead.feeComfort)}`] : []),
    ...(lead?.startTimeline ? [`Start: ${demoStartTimelineLabel(lead.startTimeline)}`] : []),
    `Class preference: ${contactInterestLabel(lead?.interest)}`,
    `Convenient time to call: ${lead?.preferredTime || "Not given"}`,
    `Demo slot asked for: ${demoSlotLabel(lead?.demoSlotDate, lead?.demoSlotTime) || "Not chosen yet"}`,
  ].join("\n");
}

/**
 * Lead routing (Form Optimization guide, 2026-12-02): a priority lead (fine
 * with the fees) or one wanting to start within 7 days is a high-priority call;
 * a nurture lead is a normal one, while the WhatsApp nurture sequence sends the
 * programme details; a family only exploring is low. Older leads with no
 * answers stay high, as before.
 */
export function demoRequestTaskPriority(lead: any): "low" | "normal" | "high" {
  if (!lead?.leadTier || lead.leadTier === "priority" || lead.leadUrgent) return "high";
  return lead.leadTier === "long_nurture" ? "low" : "normal";
}

export function raiseDemoRequestTask(lead: any) {
  const tier = lead?.leadTier ? `${demoLeadTierLabel(lead.leadTier)}${lead.leadUrgent ? ", urgent" : ""}` : "";
  return raise({
    kind: "contact_enquiry",
    referenceType: "ContactEnquiry",
    referenceId: idOf(lead),
    title: `Call ${nameOf(lead, "a parent")} about their ${lead?.feeComfort ? "assessment enquiry" : "free demo request"}${tier ? ` (${tier})` : ""}`,
    details: demoRequestDetails(lead),
    // The lead's owner in the Demo Leads CRM. A lead nobody could be given goes to the sales pool.
    assignedTo: lead?.salesOwner || undefined,
    pool: "sales",
    priority: demoRequestTaskPriority(lead),
    actionHref: "/sales/leads",
    metadata: { contactMessageId: idOf(lead) },
  });
}

/**
 * The parent tapped "Book assessment" on a WhatsApp nurture message
 * (src/lib/demoNurture.ts): the lead's owner calls to fix the assessment.
 * Settled with the lead's other call tasks when a call is logged.
 */
export function raiseNurtureBookTask(lead: any) {
  return raise({
    kind: "contact_enquiry",
    referenceType: "DemoNurtureBook",
    referenceId: idOf(lead),
    title: `Call ${nameOf(lead, "a parent")}: tapped Book assessment on WhatsApp`,
    details: [`${nameOf(lead, "The parent")} asked to book the assessment from the nurture messages. Call them to fix a time.`, "", demoRequestDetails(lead)].join("\n"),
    assignedTo: lead?.salesOwner || undefined,
    pool: "sales",
    priority: "high",
    actionHref: `/sales/leads?lead=${idOf(lead)}`,
    metadata: { contactMessageId: idOf(lead) },
  });
}

/** A call was logged on the lead: the Book assessment task is done. */
export function settleNurtureBookTask(leadId: unknown, by?: unknown) {
  return settle("DemoNurtureBook", leadId, by, "Call logged in the Demo Leads CRM.");
}

/** The lead changed hands in the Demo Leads CRM: its open call task follows. */
export async function reassignDemoRequestTask(leadId: unknown, ownerId: unknown) {
  try {
    await reassignAutoTasks("ContactEnquiry", [leadId], ownerId, "Lead owner change");
  } catch (error) {
    console.error("[tasks] could not reassign the demo request task", error);
  }
}

/** The lead moved past "new", so somebody has spoken to the family. */
export function resolveDemoLeadCallTask(leadId: unknown, by?: unknown) {
  return settle("ContactEnquiry", leadId, by, "Lead moved on in the Demo Leads CRM.");
}

/** The lead was deleted from the Demo Leads CRM, so there is nobody left to call. */
export function cancelDemoLeadCallTask(leadId: unknown) {
  return withdraw("ContactEnquiry", leadId, "The lead was deleted from the Demo Leads CRM.");
}

/**
 * A call-back reminder a salesperson set in the Demo Leads CRM has come due.
 * Raised quietly: the reminder sweep sends its own email and bell notice,
 * worded as a reminder rather than "new task". Settled when a call is logged on
 * the lead, or by hand in Tasks.
 */
export function raiseDemoLeadReminderTask(reminder: any, lead: any) {
  const leadId = idOf(reminder?.lead);
  const phone = [lead?.countryCode, lead?.phone].filter(Boolean).join(" ");
  return raise({
    kind: "demo_lead_reminder",
    referenceType: "DemoLeadReminder",
    referenceId: idOf(reminder),
    title: `Reminder: call ${nameOf(lead, reminder?.leadName || "the parent")}${phone ? ` (${phone})` : ""}`,
    details: [
      `You asked to be reminded at ${when(reminder?.dueAt)}.`,
      reminder?.note ? `Your note: ${reminder.note}` : "",
      "Log the call as Picked up or Missed in the Demo Leads CRM and this task closes on its own.",
    ]
      .filter(Boolean)
      .join("\n"),
    assignedTo: reminder?.assignedTo,
    pool: "sales",
    priority: "high",
    dueAt: reminder?.dueAt ? new Date(reminder.dueAt) : null,
    actionHref: `/sales/leads?lead=${leadId}`,
    metadata: { leadId, reminderId: idOf(reminder) },
    notify: false,
  });
}

/** A call was logged on the lead: every reminder task that already fired for it is done. */
export function resolveDemoLeadReminderTasks(leadId: unknown, by?: unknown) {
  return settleWhere("demo_lead_reminder", { leadId: idOf(leadId) }, by, "A call was logged in the Demo Leads CRM.");
}

export function cancelDemoLeadReminderTask(reminderId: unknown, reason: string) {
  return withdraw("DemoLeadReminder", reminderId, reason);
}

export async function reassignDemoLeadReminderTasks(reminderIds: unknown[], ownerId: unknown) {
  try {
    await reassignAutoTasks("DemoLeadReminder", reminderIds, ownerId, "Lead owner change");
  } catch (error) {
    console.error("[tasks] could not reassign the demo lead reminder tasks", error);
  }
}

/**
 * The family picks a demo slot on the thank-you page, after the task above has
 * usually been raised, so the open task is rewritten to carry it.
 */
export async function refreshDemoRequestTask(lead: any) {
  try {
    await dbConnect();
    await InternalTask.updateOne(
      { referenceType: "ContactEnquiry", referenceId: lead?._id, status: { $in: OPEN_TASK_STATUSES } },
      // The title too: a salesperson may have corrected the parent's name in the CRM.
      { $set: { title: `Call ${nameOf(lead, "a parent")} about their free demo request`, details: demoRequestDetails(lead) } },
    );
  } catch (error) {
    console.error("[tasks] could not add the demo slot to the task", error);
  }
}

// ---------------------------------------------------------------------------
// Coaches
// ---------------------------------------------------------------------------

export function raiseDemoAssessmentTask(input: { booking: any; coachId: unknown; student?: any }) {
  const bookingId = idOf(input.booking);
  return raise({
    kind: "demo_assessment",
    referenceType: "DemoAssessment",
    referenceId: bookingId,
    title: `Fill demo assessment${input.student?.name ? ` for ${input.student.name}` : ""}`,
    details: "The demo class is done. Submit the assessment so sales can follow up with the family while the class is fresh.",
    assignedTo: input.coachId,
    pool: "admins",
    priority: "high",
    dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    actionHref: `/demo-feedback/${bookingId}`,
    metadata: { bookingId, studentId: idOf(input.student || input.booking?.student) },
  });
}

/** The demo was not delivered after all (no show / absent): there is nothing to assess. */
export function cancelDemoAssessmentTask(bookingId: unknown, reason: string) {
  return withdraw("DemoAssessment", bookingId, reason);
}

export function resolveDemoAssessmentTask(bookingId: unknown, by?: unknown) {
  return settle("DemoAssessment", bookingId, by, "Assessment submitted.");
}

export function raiseAttendanceTask(input: { classroom: any; session: any; coachId: unknown }) {
  const title = String(input.classroom?.title || input.classroom?.courseName || "class");
  return raise({
    kind: "attendance_unmarked",
    referenceType: "AttendanceSession",
    referenceId: idOf(input.session),
    title: `Mark attendance: ${title}`,
    details: `The class on ${when(input.session?.scheduledFor)} has ended and the register is still empty. Credits and the class summary depend on it.`,
    assignedTo: input.coachId,
    priority: "high",
    actionHref: "/attendance",
    metadata: { classroomId: idOf(input.classroom), sessionId: idOf(input.session) },
  });
}

export function resolveAttendanceTask(sessionId: unknown, by?: unknown) {
  return settle("AttendanceSession", sessionId, by, "Attendance was marked.");
}

export function raiseHomeworkReviewTask(input: { submission: any; homework: any; student: any; coachId: unknown }) {
  return raise({
    kind: "homework_review",
    referenceType: "HomeworkReview",
    referenceId: idOf(input.submission),
    title: `Review homework: ${String(input.homework?.title || "assignment")} — ${nameOf(input.student, "student")}`,
    details: "This submission has written answers that need a coach's review.",
    assignedTo: input.coachId,
    actionHref: `/homework/${idOf(input.homework)}`,
    metadata: { homeworkId: idOf(input.homework), studentId: idOf(input.student) },
    reopenIfClosed: true,
  });
}

export async function raiseSubstituteTask(input: { classroom: any; sessionId: unknown; scheduledFor?: unknown; coachId: unknown }) {
  const task = await raise({
    kind: "substitute_class",
    referenceType: "SubstituteSession",
    referenceId: input.sessionId,
    title: `Substitute class: ${String(input.classroom?.title || "class")}`,
    details: `You are covering this class${input.scheduledFor ? ` on ${when(input.scheduledFor)}` : ""}. Review the batch's recent topics before joining.`,
    assignedTo: input.coachId,
    dueAt: input.scheduledFor ? new Date(input.scheduledFor as any) : null,
    actionHref: `/classrooms/${idOf(input.classroom)}`,
    metadata: { classroomId: idOf(input.classroom), sessionId: idOf(input.sessionId) },
    reopenIfClosed: true,
  });
  // Substitute changed again: the task moves with it.
  if (task && idOf(task.assignedTo) !== idOf(input.coachId)) {
    await reassignAutoTasks("SubstituteSession", [input.sessionId], input.coachId).catch(() => 0);
  }
  // Arranging cover is what the "coach missing" alert asked for.
  await settle("CoachMissing", input.sessionId, undefined, "A substitute coach was assigned.");
  return task;
}

// ---------------------------------------------------------------------------
// Admins & sub-admins
// ---------------------------------------------------------------------------

export function raiseEnrolmentSetupTask(input: { booking?: any; student: any }) {
  const referenceId = idOf(input.booking) || idOf(input.student);
  return raise({
    kind: "enrolment_setup",
    referenceType: input.booking ? "DemoConversion" : "EnrolmentSetup",
    referenceId,
    title: `Complete enrolment setup for ${nameOf(input.student, "new student")}`,
    details: "The student has converted. Assign a course, batch, fee plan and start date.",
    pool: "admins",
    priority: "high",
    actionHref: "/admin/users",
    metadata: { studentId: idOf(input.student) },
  });
}

export function raiseDuplicateReviewTask(user: any, matches: number) {
  return raise({
    kind: "duplicate_review",
    referenceType: "DuplicateReview",
    referenceId: idOf(user),
    title: `Review possible duplicate account: ${nameOf(user, "new account")}`,
    details: `This signup shares contact details with ${matches} existing account(s). Decide whether it's a sibling or the same person.`,
    pool: "admins",
    actionHref: "/admin/demo-center?tab=duplicates",
    metadata: { userId: idOf(user) },
    reopenIfClosed: true,
  });
}

export function resolveDuplicateReviewTask(userId: unknown, by?: unknown) {
  return settle("DuplicateReview", userId, by, "Duplicate review was ruled on.");
}

export function raiseModerationTask(message: any, reasons: string[] = [], href = "/ask-coach") {
  return raise({
    kind: "ask_coach_moderation",
    referenceType: "AskCoachModeration",
    referenceId: idOf(message),
    title: "Moderate a flagged Ask Coach message",
    details: reasons.length ? `Flagged for: ${reasons.join(", ")}.` : "A message was flagged by the safety filter.",
    pool: "admins",
    priority: "high",
    actionHref: href,
    metadata: { messageId: idOf(message), conversationId: idOf(message?.conversation) },
  });
}

export function resolveModerationTask(messageId: unknown, by?: unknown, action?: string) {
  return settle("AskCoachModeration", messageId, by, action ? `Moderated: ${action}.` : undefined);
}

export function raiseCoachMissingTask(input: { classroom: any; session: any; coachName?: string }) {
  return raise({
    kind: "coach_missing",
    referenceType: "CoachMissing",
    referenceId: idOf(input.session),
    title: `Coach hasn't joined: ${String(input.classroom?.title || "class")}`,
    details: `${input.coachName || "The coach"} has not joined the class scheduled for ${when(input.session?.scheduledFor)}. Reach the coach or arrange a substitute.`,
    pool: "admins",
    priority: "high",
    actionHref: `/classrooms/${idOf(input.classroom)}`,
    metadata: { classroomId: idOf(input.classroom), sessionId: idOf(input.session) },
  });
}

export function resolveCoachMissingTask(sessionId: unknown, by?: unknown, note?: string) {
  return settle("CoachMissing", sessionId, by, note || "The coach joined the class.");
}

export function raiseNoShowRulingTask(input: { classroom: any; sessionId: unknown; outcome: string; scheduledFor?: unknown }) {
  return raise({
    kind: "no_show_ruling",
    referenceType: "NoShowRuling",
    referenceId: input.sessionId,
    title: `Rule on no-show: ${String(input.classroom?.title || "class")}`,
    details: `The class${input.scheduledFor ? ` on ${when(input.scheduledFor)}` : ""} ended as "${input.outcome.replace(/_/g, " ")}". Decide coach pay and student credits.`,
    pool: "admins",
    actionHref: "/coach-pay",
    metadata: { classroomId: idOf(input.classroom), sessionId: idOf(input.sessionId) },
  });
}

export function resolveNoShowRulingTask(sessionId: unknown, by?: unknown) {
  return settle("NoShowRuling", sessionId, by, "No-show ruling saved.");
}

/** A class ended as a coach no-show: an admin or sub-admin decides the fine and the free class. */
export function raiseCoachNoShowRulingTask(input: { classroom: any; sessionId: unknown; scheduledFor?: unknown; coachName?: string }) {
  return raise({
    kind: "coach_no_show_ruling",
    referenceType: "CoachNoShowRuling",
    referenceId: input.sessionId,
    title: `Coach missed a class: ${String(input.classroom?.title || "class")}`,
    details: `${input.coachName || "The coach"} did not take the class${input.scheduledFor ? ` on ${when(input.scheduledFor)}` : ""}. Decide whether to fine the coach and whether the next class is free, then the family and coach are messaged.`,
    pool: "admins",
    priority: "high",
    actionHref: "/coach-pay/coach-no-shows",
    metadata: { classroomId: idOf(input.classroom), sessionId: idOf(input.sessionId) },
  });
}

export function resolveCoachNoShowRulingTask(sessionId: unknown, by?: unknown) {
  return settle("CoachNoShowRuling", sessionId, by, "Coach no-show ruling saved.");
}

export async function raisePayProposalTask(input: { proposal: any; coachName?: string }) {
  let coachName = input.coachName;
  if (!coachName && input.proposal?.coach) {
    const coach: any = await User.findById(idOf(input.proposal.coach)).select("name username").lean().catch(() => null);
    coachName = coach ? nameOf(coach, "a coach") : undefined;
  }
  return raise({
    kind: "coach_pay_proposal",
    referenceType: "CoachPayProposal",
    referenceId: idOf(input.proposal),
    title: `Review pay proposal from ${coachName || "a coach"}`,
    details: `${
      input.proposal?.kind === "session"
        ? input.proposal?.payKind === "substitute"
          ? "Pay for a substitution class they covered."
          : "Pay for a class they took."
        : input.proposal?.kind === "coach_rate"
          ? "Proposed a rate for all their demo classes."
          : "Proposed rates for a classroom they teach."
    }${input.proposal?.note ? ` Note: ${String(input.proposal.note).slice(0, 500)}` : ""}`,
    pool: "admins",
    actionHref: "/coach-pay/proposals",
    metadata: { proposalId: idOf(input.proposal) },
  });
}

export function resolvePayProposalTask(proposalId: unknown, by?: unknown, decision?: string) {
  return settle("CoachPayProposal", proposalId, by, decision ? `Proposal ${decision}.` : "Proposal reviewed.");
}

export function cancelPayProposalTask(proposalId: unknown) {
  return withdraw("CoachPayProposal", proposalId, "The coach withdrew the proposal.");
}

/** A verified application from /careers, for the careers reviewer (Sayan Bose); the admin queue if nobody is found. */
export function raiseJobApplicationTask(application: any, reviewerId?: string | null) {
  return raise({
    kind: "job_application",
    referenceType: "JobApplication",
    referenceId: idOf(application),
    title: `Review application: ${nameOf(application, "new applicant")} for ${String(application?.postingTitle || "an opening")}`,
    details: "Someone applied through the Careers page. Shortlist, schedule an interview or reject.",
    ...(reviewerId ? { assignedTo: reviewerId, pool: null } : { pool: "admins" as const }),
    actionHref: `/admin/careers/applications?id=${idOf(application)}`,
    metadata: { applicationId: idOf(application) },
  });
}

/** Any decision on the application closes the review task. */
export function resolveJobApplicationTask(applicationId: unknown, by?: unknown, note?: string) {
  return settle("JobApplication", applicationId, by, note || "Application reviewed.");
}

// ---------------------------------------------------------------------------
// Invoices: Muktara's alone (moved from Saptarshi, user, 2026-11-03)
// ---------------------------------------------------------------------------

/** Payment chasing belongs to one person, not the admin queue. */
export const INVOICE_TASK_KINDS = ["invoice_overdue", "credits_exhausted"];

/** Email or portal user ID of the invoice task owner. */
export function invoiceTaskOwnerEmail() {
  return String(process.env.INVOICE_TASK_OWNER_EMAIL || "Muktara@ENV").trim();
}

/** The owner's account id, or "" if it is missing - then the task falls back to the admin queue rather than vanishing. */
async function invoiceTaskOwnerId() {
  try {
    await dbConnect();
    const owner: any = await User.findOne({ ...loginIdentifierFilter(invoiceTaskOwnerEmail()), isActive: { $ne: false } }).select("_id").lean();
    return owner ? String(owner._id) : "";
  } catch (error) {
    console.error("[tasks] could not resolve the invoice task owner", error);
    return "";
  }
}

/**
 * Hands every open "Chase payment" / "Credits exhausted" task that sits with
 * anyone else (or in a queue) to the invoice owner. Run from the hourly task sweep, so
 * tasks raised before this rule existed move over on the first run after
 * deploy. Silent: the reassigned tasks reach the owner in the daily digest
 * instead of one notice each.
 */
export async function moveInvoiceTasksToOwner() {
  try {
    const ownerId = await invoiceTaskOwnerId();
    if (!ownerId) return { moved: 0 };
    const result = await InternalTask.updateMany(
      { kind: { $in: INVOICE_TASK_KINDS }, status: { $in: OPEN_TASK_STATUSES }, assignedTo: { $ne: ownerId } },
      { $set: { assignedTo: ownerId, pool: null } }
    );
    return { moved: result.modifiedCount || 0 };
  } catch (error) {
    console.error("[tasks] could not move invoice tasks to their owner", error);
    return { moved: 0 };
  }
}

export async function raiseOverdueInvoiceTask(input: { invoice: any; student: any; daysOverdue: number }) {
  const ownerId = await invoiceTaskOwnerId();
  return raise({
    kind: "invoice_overdue",
    referenceType: "InvoiceOverdue",
    referenceId: idOf(input.invoice),
    title: `Chase payment: ${nameOf(input.student, "student")} — ${String(input.invoice?.invoiceNumber || "invoice")}`,
    details: `This invoice is ${input.daysOverdue} day(s) overdue. Contact the family about payment.`,
    ...(ownerId ? { assignedTo: ownerId } : { pool: "admins" as const }),
    priority: input.daysOverdue >= 7 ? "high" : "normal",
    actionHref: "/fees/invoices",
    metadata: { invoiceId: idOf(input.invoice), studentId: idOf(input.student) },
  });
}

/** Paying an invoice settles "chase payment" and, for a recharge, "credits exhausted". */
export async function resolveInvoiceTasks(invoice: any, by?: unknown) {
  await settle("InvoiceOverdue", invoice, by, "Invoice was paid.");
  const studentId = idOf(invoice?.student);
  if (studentId && (invoice?.type === "credits" || invoice?.credits)) await settle("CreditsExhausted", studentId, by, "Credits were recharged.");
}

export async function raiseCreditsExhaustedTask(input: { student: any; balance: number }) {
  const ownerId = await invoiceTaskOwnerId();
  return raise({
    kind: "credits_exhausted",
    referenceType: "CreditsExhausted",
    referenceId: idOf(input.student),
    title: `Credits exhausted: ${nameOf(input.student, "student")}`,
    details: `Credit balance is ${input.balance}. Arrange a recharge before the next class.`,
    ...(ownerId ? { assignedTo: ownerId } : { pool: "admins" as const }),
    priority: "high",
    actionHref: "/fees/credit-monitoring",
    metadata: { studentId: idOf(input.student) },
    reopenIfClosed: true,
  });
}

export function raisePauseReinstateTask(input: { pause: any; student: any }) {
  return raise({
    kind: "pause_reinstate",
    referenceType: "PauseReinstate",
    referenceId: idOf(input.pause),
    title: `Reinstate ${nameOf(input.student, "student")} after pause`,
    // Families most often drift away at the end of a pause, so the call comes first.
    details: `The pause ends on ${when(input.pause?.pausedUntil)}. Call the family to confirm they are coming back, then confirm the restart batch and reinstate the student so billing resumes correctly.`,
    pool: "admins",
    dueAt: input.pause?.pausedUntil ? new Date(input.pause.pausedUntil) : null,
    actionHref: "/admin/paused-students",
    metadata: { pauseId: idOf(input.pause), studentId: idOf(input.student) },
  });
}

export function resolvePauseReinstateTask(pauseId: unknown, by?: unknown) {
  return settle("PauseReinstate", pauseId, by, "Student was reinstated.");
}

export function cancelPauseReinstateTask(pauseId: unknown) {
  return withdraw("PauseReinstate", pauseId, "The pause was cancelled.");
}

// ---------------------------------------------------------------------------
// Retention
// ---------------------------------------------------------------------------

type RetentionReasonLine = { label: string; detail?: string };

function retentionDetails(level: string, reasons: RetentionReasonLine[]) {
  const lines = reasons.map((reason) => `• ${reason.label}${reason.detail ? ` - ${reason.detail}` : ""}`);
  return [
    level === "high" ? "Strong signs this family may leave." : "This family may be about to leave.",
    ...lines,
    "Call the family: ask how classes are going, listen, and log the call on the Retention page.",
  ].join("\n");
}

/**
 * One task per flag, not per student: a family who wobbles again months later
 * is a new conversation, and its own task keeps the old call notes apart.
 * Re-raised every day the flag stays open, which refreshes the reasons and
 * lifts the priority if it got worse.
 */
export async function raiseRetentionRiskTask(input: { flag: any; student: any; level: string; reasons: RetentionReasonLine[]; reopen?: boolean }) {
  const flagId = idOf(input.flag);
  const title = `${input.level === "high" ? "High risk" : "At risk"}: call ${nameOf(input.student, "student")}'s family`;
  const details = retentionDetails(input.level, input.reasons);
  const priority = input.level === "high" ? "high" as const : "normal" as const;
  const task = await raise({
    kind: "retention_risk",
    referenceType: "RetentionRisk",
    referenceId: flagId,
    title,
    details,
    pool: "admins",
    priority,
    actionHref: `/admin/retention?flag=${flagId}`,
    metadata: { flagId, studentId: idOf(input.student) },
    reopenIfClosed: Boolean(input.reopen),
  });
  // ensureAutoTask only writes on insert; keep an open task's reasons current.
  if (task && OPEN_TASK_STATUSES.includes(task.status) && (task.details !== details || task.priority !== priority)) {
    await InternalTask.updateOne({ _id: task._id }, { $set: { title, details, priority } }).catch((error: unknown) => console.error("[tasks] could not refresh retention task", error));
  }
  return task;
}

export function resolveRetentionRiskTask(flagId: unknown, by?: unknown, note = "Retention flag settled.") {
  return settle("RetentionRisk", flagId, by, note);
}

// ---------------------------------------------------------------------------
// Retention Center: family calls
// ---------------------------------------------------------------------------

const FAMILY_ACTION_TITLES: Record<string, string> = {
  timing_change: "Change class timing",
  batch_change: "Change batch",
  coach_concern: "Coach concern",
  fee_question: "Fee question",
  tech_issue: "Tech issue",
  rejoin: "Wants to rejoin",
  other: "Follow up",
};

/** "Call me on Thursday at 6": a reminder for the caller, closed by the family's next call that connects. */
export function raiseFamilyCallbackTask(input: { call: any; familyName: string; assignedTo?: unknown; familyKey: string; studentId: string }) {
  return raise({
    kind: "family_callback",
    referenceType: "FamilyCallback",
    referenceId: idOf(input.call),
    title: `Call back ${input.familyName}`,
    details: [`The family asked to be called back${input.call?.callbackAt ? ` at ${when(input.call.callbackAt)}` : ""}.`, input.call?.notes ? `Notes: ${String(input.call.notes).slice(0, 600)}` : ""].filter(Boolean).join("\n"),
    ...(input.assignedTo ? { assignedTo: input.assignedTo } : { pool: "admins" as const }),
    priority: "normal",
    dueAt: input.call?.callbackAt ? new Date(input.call.callbackAt) : null,
    actionHref: `/admin/retention/call/${input.studentId}?kind=callback`,
    metadata: { familyKey: input.familyKey, studentId: input.studentId, callId: idOf(input.call) },
  });
}

export function resolveFamilyCallbackTasks(familyKey: string, by?: unknown) {
  return settleWhere("family_callback", { familyKey }, by, "Spoke to the family.");
}

/**
 * Something the family raised on a call that someone else has to do. Fee
 * questions go to the invoice owner with the other money tasks; everything
 * else to the admins.
 */
export async function raiseFamilyCallActionTask(input: { call: any; itemId: unknown; type: string; note: string; familyName: string; studentId: string }) {
  const ownerId = input.type === "fee_question" ? await invoiceTaskOwnerId() : "";
  return raise({
    kind: "family_call_action",
    referenceType: "FamilyCallAction",
    // One task per action item, keyed on the item's own id.
    referenceId: input.itemId,
    title: `${FAMILY_ACTION_TITLES[input.type] || "Follow up"}: ${input.familyName}`,
    details: [input.note, `Raised on a call by ${input.call?.byName || "the retention team"}.`].filter(Boolean).join("\n"),
    ...(ownerId ? { assignedTo: ownerId } : { pool: "admins" as const }),
    priority: input.type === "rejoin" || input.type === "coach_concern" ? "high" : "normal",
    actionHref: `/admin/retention?tab=history&student=${input.studentId}`,
    metadata: { callId: idOf(input.call), studentId: input.studentId, actionType: input.type },
  });
}

// ---------------------------------------------------------------------------
// Monthly feedback
// ---------------------------------------------------------------------------

/**
 * One task per student report. Raised silently: the monthly sweep sends each
 * coach one summary ("12 reports due by 5 Oct") instead of one alert per task.
 */
export function raiseMonthlyFeedbackTask(input: { feedback: any; monthLabel: string; silent?: boolean }) {
  const feedbackId = idOf(input.feedback);
  return raise({
    kind: "monthly_feedback",
    referenceType: "MonthlyFeedback",
    referenceId: feedbackId,
    title: `Monthly feedback: ${nameOf({ name: input.feedback?.studentName }, "student")} (${input.monthLabel})`,
    details: "Rate this month's progress - it takes under a minute. An admin reviews it before it goes to the family.",
    assignedTo: input.feedback?.coach,
    priority: "normal",
    dueAt: input.feedback?.dueAt || null,
    actionHref: `/feedback?month=${input.feedback?.month}&open=${feedbackId}`,
    metadata: { feedbackId, month: input.feedback?.month, studentId: idOf(input.feedback?.student) },
    notify: !input.silent,
  });
}

export function resolveMonthlyFeedbackTask(feedbackId: unknown, by?: unknown, note = "Feedback submitted.") {
  return settle("MonthlyFeedback", feedbackId, by, note);
}

/** The report was withdrawn (e.g. the student attended too few classes), so the coach's task goes too. */
export function withdrawMonthlyFeedbackTask(feedbackId: unknown, reason: string) {
  return withdraw("MonthlyFeedback", feedbackId, reason);
}

/** The admin sent a report back: the coach's task comes back with the admin's note. */
export function reopenMonthlyFeedbackTask(input: { feedback: any; monthLabel: string; note: string }) {
  const feedbackId = idOf(input.feedback);
  return raise({
    kind: "monthly_feedback",
    referenceType: "MonthlyFeedback",
    referenceId: feedbackId,
    title: `Update feedback: ${nameOf({ name: input.feedback?.studentName }, "student")} (${input.monthLabel})`,
    details: `An admin asked for changes: ${input.note}`,
    assignedTo: input.feedback?.coach,
    priority: "high",
    dueAt: input.feedback?.dueAt || null,
    actionHref: `/feedback?month=${input.feedback?.month}&open=${feedbackId}`,
    metadata: { feedbackId, month: input.feedback?.month, studentId: idOf(input.feedback?.student) },
    reopenIfClosed: true,
  });
}

/** One pooled admin task per month while any report is waiting for approval. */
export function raiseFeedbackReviewTask(input: { cycle: any; monthLabel: string; waiting: number }) {
  return raise({
    kind: "monthly_feedback_review",
    referenceType: "MonthlyFeedbackReview",
    referenceId: idOf(input.cycle),
    title: `Approve monthly feedback (${input.monthLabel})`,
    details: `${input.waiting} report${input.waiting === 1 ? " is" : "s are"} waiting for approval before going to families.`,
    pool: "admins",
    priority: "normal",
    actionHref: `/feedback?month=${input.cycle?.month}&tab=submitted`,
    metadata: { month: input.cycle?.month },
    reopenIfClosed: true,
  });
}

export function resolveFeedbackReviewTask(cycleId: unknown, by?: unknown) {
  return settle("MonthlyFeedbackReview", cycleId, by, "Every submitted report has been reviewed.");
}

/**
 * Class Monitor: one task per class for the monitor (Saptarshi by default),
 * raised shortly before the class starts and closed automatically when its
 * form is submitted (lib/classMonitor). Raised silently - a busy day has dozens
 * of classes, and the daily digest already lists what is open.
 */
export function raiseClassMonitorTask(input: { report: any; ownerId: string | null; timing: string; reopen?: boolean }) {
  const report = input.report;
  const reportId = idOf(report);
  return raise({
    kind: "class_monitor",
    referenceType: "ClassMonitorReport",
    referenceId: reportId,
    title: `Monitor ${report.isDemo ? "demo class" : "class"}: ${report.className || "Class"} · ${input.timing}`,
    details: [
      `Coach: ${report.coachName || "—"}`,
      report.lessonPlanned ? `Lesson planned: ${report.lessonPlanned}` : "",
      "Fill the Class Monitor form for this class. The task closes itself once the form is submitted.",
    ].filter(Boolean).join("\n"),
    assignedTo: input.ownerId || undefined,
    pool: input.ownerId ? null : "admins",
    priority: "normal",
    dueAt: new Date(new Date(report.endAt).getTime() + 3 * 60 * 60_000),
    actionHref: `/class-monitor?date=${report.dateKey}&id=${reportId}`,
    metadata: { reportId, classroomId: idOf(report.classroom), sessionId: String(report.sessionId || ""), dateKey: report.dateKey },
    reopenIfClosed: Boolean(input.reopen),
    notify: false,
  });
}

export function resolveClassMonitorTask(reportId: unknown, by?: unknown) {
  return settle("ClassMonitorReport", reportId, by, "Class Monitor form submitted.");
}

export function withdrawClassMonitorTask(reportId: unknown, reason: string) {
  return withdraw("ClassMonitorReport", reportId, reason);
}

// ---------------------------------------------------------------------------
// Retention > Tournament details
// ---------------------------------------------------------------------------

/**
 * Who sends every family its monthly tournament details (Muktara, user,
 * 2026-11-21), and who is asked when a place has no tournament details yet
 * (Saptarshi). Each is an email or a portal user ID; a missing account falls
 * back to the admins' queue rather than losing the task.
 */
export function tournamentDetailsOwner() {
  return String(process.env.TOURNAMENT_DETAILS_OWNER || "Muktara@ENV").trim();
}
export function tournamentRequestOwner() {
  return String(process.env.TOURNAMENT_REQUEST_OWNER || "saptarshi2856@gmail.com").trim();
}

async function activeUserIdFor(identifier: string) {
  try {
    await dbConnect();
    const user: any = await User.findOne({ ...loginIdentifierFilter(identifier), isActive: { $ne: false } }).select("_id").lean();
    return user ? String(user._id) : "";
  } catch (error) {
    console.error(`[tasks] could not resolve ${identifier}`, error);
    return "";
  }
}

export async function raiseTournamentDetailsMonthTask(input: { referenceId: string; monthKey: string; monthLabel: string; students: number; dueAt: Date }) {
  const ownerId = await activeUserIdFor(tournamentDetailsOwner());
  return raise({
    kind: "tournament_details_month",
    referenceType: "TournamentDetailsMonth",
    referenceId: input.referenceId,
    title: `Send tournament details — ${input.monthLabel}`,
    details: [
      `Send each family the chess tournaments in their city and state for ${input.monthLabel} (${input.students} students right now).`,
      "Retention Center → Tournament details groups students by place: send one list per city, then tick them off.",
      "Missing a place's tournaments? Use \"Request from Saptarshi\" on that city.",
    ].join("\n"),
    ...(ownerId ? { assignedTo: ownerId } : { pool: "admins" as const }),
    dueAt: input.dueAt,
    actionHref: `/admin/retention?tab=tournaments&month=${input.monthKey}`,
    metadata: { monthKey: input.monthKey },
  });
}

export function resolveTournamentDetailsMonthTask(referenceId: string, by?: unknown) {
  return settle("TournamentDetailsMonth", referenceId, by, "Every student was sent this month's tournament details.");
}

export async function raiseTournamentRequestTask(input: { request: any; place: string; monthLabel: string; requesterName: string }) {
  const ownerId = await activeUserIdFor(tournamentRequestOwner());
  const request = input.request;
  return raise({
    kind: "tournament_details_request",
    referenceType: "TournamentDetailsRequest",
    referenceId: idOf(request),
    title: `Tournament details needed: ${input.place}`.slice(0, 200),
    details: [
      `${input.requesterName || "The retention team"} has no tournament details for ${input.place} (${input.monthLabel}).`,
      (request.students || []).length ? `${request.students.length} student(s) there are waiting.` : "",
      request.note ? `Note: ${request.note}` : "",
      "Open the request and reply with the tournaments; the reply goes straight back to the person who asked.",
    ].filter(Boolean).join("\n"),
    ...(ownerId ? { assignedTo: ownerId } : { pool: "admins" as const }),
    priority: "high",
    dueAt: new Date(Date.now() + 2 * 24 * 3600_000),
    actionHref: `/admin/retention?tab=tournaments&month=${request.monthKey}&request=${idOf(request)}`,
    metadata: { requestId: idOf(request), monthKey: request.monthKey },
  });
}

export function resolveTournamentRequestTask(requestId: unknown, by?: unknown) {
  return settle("TournamentDetailsRequest", requestId, by, "Tournament details were sent back.");
}

export function cancelTournamentRequestTask(requestId: unknown, reason: string) {
  return withdraw("TournamentDetailsRequest", requestId, reason);
}

// ---------------------------------------------------------------------------
// Tournament messages (Saptarshi)
// ---------------------------------------------------------------------------

/**
 * Every new tournament gives the tournament messages owner (Saptarshi, the
 * same TOURNAMENT_REQUEST_OWNER) three tasks, each its own record:
 *   1. send the first announcement - due a day after creation, or an hour
 *      before the start when that is sooner;
 *   2. send the 30-minute reminder - due 30 minutes before the start;
 *   3. send the 5-minute reminder - due 5 minutes before the start.
 * The reminder tasks are raised quietly and pinged at their due time by
 * `processDueTournamentMessagePings`, so the alert lands when the message is
 * due rather than days early. A reminder whose time has already passed when
 * the tournament is created is not raised.
 */
export const TOURNAMENT_MESSAGE_TASKS = [
  { key: "announce", referenceType: "TournamentAnnounce", minutesBefore: null, label: "Send tournament message" },
  { key: "reminder30", referenceType: "TournamentReminder30", minutesBefore: 30, label: "Send 30-min reminder" },
  { key: "reminder5", referenceType: "TournamentReminder5", minutesBefore: 5, label: "Send 5-min reminder" },
] as const;

const TOURNAMENT_TASK_TYPES = TOURNAMENT_MESSAGE_TASKS.map((task) => task.referenceType);

function tournamentTaskDue(spec: (typeof TOURNAMENT_MESSAGE_TASKS)[number], tournament: any, now = new Date()) {
  const start = new Date(tournament.startAt).getTime();
  if (spec.minutesBefore === null) {
    const due = Math.min(now.getTime() + 24 * 3600_000, start - 60 * 60_000);
    return new Date(Math.max(due, now.getTime()));
  }
  return new Date(start - spec.minutesBefore * 60_000);
}

function tournamentTaskDetails(spec: (typeof TOURNAMENT_MESSAGE_TASKS)[number], tournament: any) {
  const start = when(tournament.startAt);
  const base = String(resolvePublicAppUrl(undefined, { allowRequestHeaders: false }) || "").replace(/\/$/, "");
  const memberLink = `${base}/tournaments/${idOf(tournament)}`;
  const guestLink = tournament.externalInvite?.enabled && tournament.externalInvite?.token
    ? `${base}/tournament-join/${encodeURIComponent(String(tournament.externalInvite.token))}`
    : "";
  const link = guestLink || memberLink;
  const lead = spec.minutesBefore === null
    ? `Send the first message about ${tournament.name} to the students' and parents' groups.`
    : `Send the ${spec.minutesBefore}-minute reminder for ${tournament.name} (starts ${start}).`;
  const draft = spec.minutesBefore === null
    ? `♟️ ${tournament.name}\nStarts: ${start}\nFormat: ${tournament.type === "arena" ? `Arena, ${Number(tournament.arenaDurationMinutes || 0)} minutes` : `Swiss, ${Number(tournament.rounds || 0)} rounds`}\nRegister and play: ${link}`
    : `⏰ ${tournament.name} starts in ${spec.minutesBefore} minutes! Open the tournament page now and keep it open: ${link}`;
  return [lead, "", "Suggested message:", draft, "", `Portal page: ${memberLink}`, guestLink ? `Guest invite link: ${guestLink}` : ""]
    .filter((line, index, all) => line || all[index - 1] !== "")
    .join("\n")
    .trim();
}

export async function raiseTournamentMessageTasks(tournament: any, now = new Date()) {
  if (!tournament?._id || !tournament.startAt) return;
  if (["cancelled", "completed", "finished"].includes(String(tournament.status || ""))) return;
  const ownerId = await activeUserIdFor(tournamentRequestOwner());
  for (const spec of TOURNAMENT_MESSAGE_TASKS) {
    const dueAt = tournamentTaskDue(spec, tournament, now);
    if (spec.minutesBefore !== null && dueAt.getTime() <= now.getTime()) continue;
    await raise({
      kind: `tournament_${spec.key}`,
      referenceType: spec.referenceType,
      referenceId: idOf(tournament),
      title: `${spec.label} — ${tournament.name}`,
      details: tournamentTaskDetails(spec, tournament),
      ...(ownerId ? { assignedTo: ownerId } : { pool: "admins" as const }),
      priority: spec.minutesBefore === null ? "normal" : "high",
      dueAt,
      actionHref: `/tournaments/${idOf(tournament)}`,
      metadata: { tournamentId: idOf(tournament), minutesBefore: spec.minutesBefore },
      // The reminders are pinged when they fall due, not now.
      notify: spec.minutesBefore === null,
    });
  }
}

/**
 * A tournament moved to a new time or renamed: open tasks follow it (due
 * times, title, suggested message) and a reminder pinged for the old time is
 * pinged again. A reminder that did not exist because its time had passed is
 * raised now if the new time leaves room for it.
 */
export async function refreshTournamentMessageTasks(tournament: any, now = new Date()) {
  try {
    if (!tournament?._id) return;
    await dbConnect();
    for (const spec of TOURNAMENT_MESSAGE_TASKS) {
      const dueAt = tournamentTaskDue(spec, tournament, now);
      await InternalTask.updateOne(
        { referenceType: spec.referenceType, referenceId: tournament._id, status: { $in: OPEN_TASK_STATUSES } },
        {
          $set: {
            title: `${spec.label} — ${tournament.name}`.slice(0, 200),
            details: tournamentTaskDetails(spec, tournament).slice(0, 4000),
            dueAt,
            overdueNotifiedAt: null,
            "metadata.pingedAt": null,
          },
        }
      );
    }
    await raiseTournamentMessageTasks(tournament, now);
  } catch (error) {
    console.error("[tasks] could not refresh tournament message tasks", error);
  }
}

export async function cancelTournamentMessageTasks(tournamentId: unknown, reason: string) {
  for (const referenceType of TOURNAMENT_TASK_TYPES) await withdraw(referenceType, tournamentId, reason);
}

/**
 * Pings the owner when a 30- or 5-minute reminder task falls due (once each,
 * claimed on `metadata.pingedAt`). The hourly overdue sweep is too slow for a
 * message that has to go out within minutes. Runs every minute.
 */
export async function processDueTournamentMessagePings(now = new Date()) {
  await dbConnect();
  const due: any[] = await InternalTask.find({
    referenceType: { $in: ["TournamentReminder30", "TournamentReminder5"] },
    status: { $in: OPEN_TASK_STATUSES },
    dueAt: { $lte: new Date(now.getTime() + 60_000), $gte: new Date(now.getTime() - 30 * 60_000) },
    "metadata.pingedAt": { $in: [null] },
  }).limit(50).lean();
  let pinged = 0;
  for (const task of due) {
    const claimed = await InternalTask.updateOne(
      { _id: task._id, "metadata.pingedAt": { $in: [null] } },
      { $set: { "metadata.pingedAt": now } }
    );
    if (!claimed.modifiedCount) continue;
    await notifyTaskCreated(task, undefined, `due:${new Date(task.dueAt).getTime()}`).catch(() => undefined);
    pinged += 1;
  }
  return { pinged };
}

// ---------------------------------------------------------------------------
// Classroom schedule ending (Muktara, user, 2026-12-08)
// ---------------------------------------------------------------------------

/** Kind and referenceType of the "create the next classroom" task. */
export const SCHEDULE_ENDING_TASK_KIND = "classroom_schedule_ending";
export const SCHEDULE_ENDING_REFERENCE = "ClassroomScheduleEnding";

/**
 * Who creates a batch's next classroom when its schedule is running out
 * (Muktara). An email or portal user ID; a missing account falls back to the
 * admins' queue rather than losing the task.
 */
export function scheduleEndingTaskOwner() {
  return String(process.env.NEXT_CLASSROOM_TASK_OWNER || "Muktara@ENV").trim();
}

/**
 * A series classroom is down to its last classes (or just ran out) and the
 * batch has nothing booked after it. One task per classroom, keyed by its id;
 * the sweep settles it once a next classroom exists or classes are added.
 */
export async function raiseClassroomScheduleEndingTask(input: {
  classroom: any;
  classesLeft: number;
  lastClassAt: Date;
  /** Topics the booked classes will not cover; null = no topic plan. */
  topicsUncovered?: number | null;
  batchNames?: string[];
}) {
  const ownerId = await activeUserIdFor(scheduleEndingTaskOwner());
  const classroom = input.classroom;
  const batchIds = (classroom.batches || []).map((batch: any) => idOf(batch)).filter(Boolean);
  const who = input.batchNames?.length ? input.batchNames.join(", ") : classroom.title;
  const left = input.classesLeft === 0
    ? "Its last class was"
    : `${input.classesLeft} class${input.classesLeft === 1 ? "" : "es"} left; the last one is`;
  // Due the day before the last class, so the families hear about the next
  // course before the current one stops. Never due in the past.
  const dueAt = new Date(Math.max(new Date(input.lastClassAt).getTime() - 24 * 3600_000, Date.now() + 12 * 3600_000));
  const uncovered = Number(input.topicsUncovered || 0);
  // Level not finished by the classes booked → more classes in this classroom;
  // otherwise the level is done and the batch moves up to a new classroom.
  const addClasses = uncovered > 0;
  const level = classroom.levelName || classroom.courseName || "this level";
  return raise({
    kind: SCHEDULE_ENDING_TASK_KIND,
    referenceType: SCHEDULE_ENDING_REFERENCE,
    referenceId: idOf(classroom),
    title: (addClasses ? `Add classes to finish ${level} — ${who}` : `Create next classroom — ${who}`).slice(0, 200),
    details: [
      `"${classroom.title}"${classroom.courseName ? ` (${classroom.courseName}${classroom.levelName ? `, ${classroom.levelName}` : ""})` : ""} is running out of scheduled classes.`,
      `${left} ${when(input.lastClassAt)}.`,
      addClasses
        ? `${uncovered} topic${uncovered === 1 ? " is" : "s are"} not covered by the classes booked, so the level will not be finished. Use "Add classes" on the classroom: about ${uncovered} more class${uncovered === 1 ? "" : "es"} on the usual days and times, with the missing topics filled in.`
        : input.topicsUncovered === 0
          ? "Every topic of the level is covered by then, so the batch is ready to move up. Use \"Create next classroom\" on the classroom (it copies the batch, coach, students and timings) and pick the next level."
          : "Nothing is booked for this batch after that. Create the next classroom, or add classes to this one if the level is not finished.",
      "This task closes on its own once a next classroom exists or more classes are added.",
    ].join("\n"),
    ...(ownerId ? { assignedTo: ownerId } : { pool: "admins" as const }),
    priority: input.classesLeft <= 1 ? "high" : "normal",
    dueAt,
    actionHref: batchIds.length === 1 ? `/classrooms/groups/${batchIds[0]}` : "/classrooms",
    metadata: { classroomId: idOf(classroom), batchIds, lastClassAt: new Date(input.lastClassAt).toISOString(), classesLeft: input.classesLeft, topicsUncovered: input.topicsUncovered ?? null },
  });
}

export function resolveClassroomScheduleEndingTask(classroomId: unknown, note: string) {
  return settle(SCHEDULE_ENDING_REFERENCE, classroomId, undefined, note);
}
