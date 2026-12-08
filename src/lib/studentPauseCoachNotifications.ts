import "server-only";

import { formatAcademyDateTime } from "@/lib/academyTime";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { studentCoachGroups } from "@/lib/studentDiscontinuedNotifications";
import { sendWhatsAppAutomationTemplate, whatsappRecipientName } from "@/lib/whatsappAutomationEvents";
import { Notification } from "@/models/Fee";
import { User } from "@/models/User";

/**
 * Tells every coach teaching a student when that student goes on a break and
 * when they come back: in-app, by email and on WhatsApp.
 *
 * Until this existed only the family heard about a pause. A coach of a group
 * batch got nothing at all - the student simply vanished from the register -
 * and a 1:1 coach only got a bell notice that the batch was paused.
 *
 * The coach is told the dates and which of their classes are affected. Never
 * the reason or anything about fees: those stay between the academy and the
 * family.
 */

function idOf(value: any) {
  return value?._id?.toString?.() ?? value?.toString?.() ?? "";
}

function dayLabel(value: any) {
  return formatAcademyDateTime(new Date(value), { hour: undefined, minute: undefined });
}

type Kind = "paused" | "resumed";

async function notifyCoaches(input: {
  kind: Kind;
  studentId: string;
  pauseId: string;
  title: (student: string) => string;
  lines: (coach: string, student: string, groups: string) => string[];
  templateName: string;
  templateParams: (coach: string, student: string, groups: string) => string[];
}) {
  const groups = await studentCoachGroups(input.studentId);
  if (!groups.size) return { sent: 0 };
  const student: any = await User.findById(input.studentId).select("name username role").lean();
  if (!student || student.role !== "student") return { sent: 0 };
  const coaches: any[] = await User.find({ _id: { $in: Array.from(groups.keys()) }, isActive: { $ne: false } })
    .select("_id name email phone countryCode username role")
    .lean();

  const studentName = String(student.name || student.username || "A student").trim();
  let sent = 0;

  for (const coach of coaches) {
    const coachId = idOf(coach._id);
    const groupLabel = (groups.get(coachId) || []).join(", ");
    if (!groupLabel) continue;
    const coachName = String(coach.name || "Coach");
    const title = input.title(studentName);
    const message = [`Hello ${coachName},`, "", ...input.lines(coachName, studentName, groupLabel), "", "Regards,", "Team Envision Chess Academy"].join("\n");
    const metadata = {
      kind: `student_${input.kind}_coach`,
      recipientType: "coach",
      coachId,
      studentId: input.studentId,
      pauseId: input.pauseId,
      groups: groups.get(coachId),
      href: "/classrooms",
      notificationDedupKey: `student_${input.kind}_coach:${input.pauseId}:${coachId}`,
    };

    await Notification.create({ user: coach._id, type: `student_${input.kind}`, title, message, metadata })
      .catch((error: unknown) => console.error(`Student ${input.kind} coach notification failed`, error));

    if (coach.email) {
      await sendAutomationEmail({ to: String(coach.email), subject: `${title}: ${groupLabel}`, message, metadata: { ...metadata, userId: coachId } })
        .catch((error: unknown) => console.error(`Student ${input.kind} coach email failed`, error));
    }

    await sendWhatsAppAutomationTemplate({
      user: coach,
      templateName: input.templateName,
      bodyParameters: input.templateParams(whatsappRecipientName(coach, "Coach"), studentName, groupLabel),
      metadata,
    }).catch((error: unknown) => console.error(`Student ${input.kind} coach WhatsApp failed`, error));
    sent += 1;
  }
  return { sent };
}

/** The student has started a break. Call after the pause is saved. */
export async function notifyCoachesStudentPaused(pause: any) {
  const from = dayLabel(pause.pausedFrom);
  const back = dayLabel(pause.expectedRestartDate || pause.pausedUntil);
  return notifyCoaches({
    kind: "paused",
    studentId: idOf(pause.student),
    pauseId: idOf(pause._id),
    title: (student) => `${student} is on a break`,
    lines: (_coach, student, groups) => [
      `${student} is taking a break from classes from ${from} and is expected back on ${back}.`,
      "",
      `Affected: ${groups}`,
      "",
      "They have been taken off your upcoming classes until they return. We will let you know when they restart.",
    ],
    templateName: "student_paused_coach",
    templateParams: (coach, student, groups) => [coach, student, from, back, groups],
  });
}

/**
 * The student is back - resumed, or the pause was cancelled. Call after the
 * student has been put back into their batch, so the coaches found are the ones
 * teaching them from now on.
 */
export async function notifyCoachesStudentResumed(pause: any, restartDate: Date) {
  const restart = dayLabel(restartDate);
  return notifyCoaches({
    kind: "resumed",
    studentId: idOf(pause.student),
    pauseId: idOf(pause._id),
    title: (student) => `${student} is back`,
    lines: (_coach, student, groups) => [
      `${student} is back from their break and restarts classes on ${restart}.`,
      "",
      `Classes: ${groups}`,
      "",
      "They are on your upcoming classes again from that date.",
    ],
    templateName: "student_resumed_coach",
    templateParams: (coach, student, groups) => [coach, student, restart, groups],
  });
}
