import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Classroom } from "@/models/Classroom";
import { Course } from "@/models/Course";
import { buildGeneratedSessions, buildSessionPlan } from "@/lib/classroomSchedule";
import { syncClassroomSessionInstances } from "@/lib/classroomSessionInstances";
import { visibleClassroomFilter } from "@/lib/classroomVisibility";
import { classroomAsSeenByStudent } from "@/lib/classroomStudentExits";
import { canAccessFeature, isSuperAdminSession } from "@/lib/featureAccess";
import { coachClassroomQuery, limitClassroomToCoachSessions } from "@/lib/classroomCoachAccess";
import { User } from "@/models/User";
import { recordActivity } from "@/lib/activity";
import { sendCourseAssignedEmail } from "@/lib/studentCommunicationEmails";
import { normalizeGoogleMeetUrl } from "@/lib/meetingUrl";
import { classroomTier, isCourseTier } from "@/lib/courseTiers";
import { hasClassesLeftToTeach, isReadyToComplete, TERMINAL_SESSION_STATUSES } from "@/lib/classroomLifecycle";
import { notifyClassroomCoachAssigned } from "@/lib/classroomCoachNotifications";
import { scheduleEndingInfoFor } from "@/lib/classroomScheduleEndingService";

export const dynamic = "force-dynamic";

/**
 * Put back the only summary fields the classroom list needs:
 * `topicCompleted` (isReadyToComplete, on the server) and `classOutcome`
 * (the attendance-correction dialog on /classrooms). Read-only.
 */
async function attachListSummaryFields(classrooms: any[]) {
  if (!classrooms.length) return;
  const rows: any[] = await Classroom.aggregate([
    { $match: { _id: { $in: classrooms.map((classroom: any) => classroom._id) } } },
    {
      $project: {
        sessions: {
          $map: {
            input: { $ifNull: ["$generatedSessions", []] },
            as: "s",
            in: {
              _id: "$$s._id",
              hasSummary: { $ne: [{ $type: "$$s.summary" }, "missing"] },
              topicCompleted: "$$s.summary.topicCompleted",
              classOutcome: "$$s.summary.classOutcome",
            },
          },
        },
      },
    },
  ]);
  const bySession = new Map<string, any>();
  for (const row of rows) {
    for (const session of row.sessions || []) bySession.set(String(session._id), session);
  }
  for (const classroom of classrooms) {
    for (const session of classroom.generatedSessions || []) {
      const found = bySession.get(String(session._id));
      if (!found?.hasSummary) continue;
      const summary: Record<string, unknown> = {};
      if (found?.topicCompleted !== undefined) summary.topicCompleted = found.topicCompleted;
      if (found?.classOutcome !== undefined) summary.classOutcome = found.classOutcome;
      session.summary = summary;
    }
  }
}

/**
 * Last good staff list, kept in memory per filter. On the throttled Atlas Free
 * link the same read took 6.5 s and then 89 s a few minutes apart (2026-12-05),
 * which passed the page's time limit and showed "did not load" to sub-admins.
 * Every load still asks the database first; only if that has not answered in
 * STALE_FALLBACK_AFTER_MS does the last good copy go out instead, marked with
 * the X-Classroom-List-As-Of header so the page says it may be out of date. The
 * slow read keeps running and refreshes the copy when it lands.
 */
const STALE_FALLBACK_AFTER_MS = 20_000;
type StaffListCopy = { body: unknown[]; at: number };
const staffListCopies: Map<string, StaffListCopy> =
  ((globalThis as any).__staffClassroomListCopies ??= new Map<string, StaffListCopy>());

async function staffListWithFallback(key: string, read: () => Promise<unknown[]>) {
  const fresh = read().then((body) => {
    staffListCopies.set(key, { body, at: Date.now() });
    return body;
  });
  const copy = staffListCopies.get(key);
  if (!copy) return NextResponse.json(await fresh);
  // The fallback path stops listening, so a late failure must not go unhandled.
  fresh.catch(() => undefined);
  const timedOut = Symbol("timedOut");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const winner = await Promise.race([
    fresh,
    new Promise<typeof timedOut>((resolve) => { timer = setTimeout(() => resolve(timedOut), STALE_FALLBACK_AFTER_MS); }),
  ]).catch(() => timedOut).finally(() => clearTimeout(timer));
  if (winner !== timedOut) return NextResponse.json(winner);
  const latest = staffListCopies.get(key) || copy;
  return NextResponse.json(latest.body, { headers: { "X-Classroom-List-As-Of": new Date(latest.at).toISOString() } });
}

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await canAccessFeature("classrooms", session.user as any, "view"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await dbConnect();
  const userId = (session.user as any).id;
  const role = (session.user as any).role;
  const isSuperAdmin = await isSuperAdminSession(session.user as any);
  const visibleClassrooms = visibleClassroomFilter({ role, userId, isSuperAdmin });
  // Nobody's running list carries a closed or paused group. Closed ones were
  // switched off when their last attending student was deactivated and paused
  // ones are waiting for a student to come back, so leaving them here put
  // classes on the admin's board - and on the calendar for a date inside the
  // pause - for groups that nobody is teaching. Both states have their own tabs,
  // fed by /api/classrooms/closed, which is where they are reviewed and where
  // the reopen and restart live.
  const runningOnly = { isActive: { $ne: false }, isPaused: { $ne: true } };
  const filter = role === "admin" || role === "sub-admin"
    ? { isSessionInstance: { $ne: true }, ...runningOnly, ...visibleClassrooms }
    : role === "instructor"
      ? { ...coachClassroomQuery(userId), isSessionInstance: { $ne: true }, ...runningOnly, ...visibleClassrooms }
      : { students: userId, isSessionInstance: { $ne: true }, ...runningOnly, ...visibleClassrooms };
  // Each class's `summary` (above all its per-student `rows`) was half the bytes
  // of this list, and nothing reading it uses more than two small fields. On
  // the throttled Atlas link the full read took ~10 s on 2026-12-05, which with
  // populate passed the page's time limit and left /classrooms empty. The
  // summaries are left out here and only the two fields are put back below.
  // `removedSessions` is only shown on the closed list (its own route).
  const readList = async () => {
  const list = await Classroom.find(filter)
    .select("-generatedSessions.summary -removedSessions")
    .populate("coach instructor", "name email username")
    .populate("generatedSessions.substituteCoach generatedSessions.assignedCoach", "name email username")
    .populate("generatedSessions.students", "name email username isActive")
    .populate("students", "name email username isActive")
    .populate("batches", "name")
    .populate("course", "name category level")
    .sort({ classDate: 1, startDate: 1, createdAt: -1 })
    .lean();
  await attachListSummaryFields(list);
  // Derived rather than stored: it is a prompt to the admin ("every topic has
  // been taught, close this?"), and a stored flag would drift the moment a
  // session was rescheduled or a topic reopened.
  const withReadiness = list.map((item: any) => ({
    ...item,
    readyToComplete: item.status !== "completed" && item.status !== "cancelled" && isReadyToComplete(item),
    // Drives the "closes after its last class - N left" chip, and the count in
    // the close dialog.
    classesLeftToTeach: hasClassesLeftToTeach(item)
      ? (item.generatedSessions || []).filter(
          (item2: any) => !TERMINAL_SESSION_STATUSES.has(String(item2?.status || "scheduled").toLowerCase()),
        ).length
      : 0,
  }));
  // "Schedule ending - create the next classroom": staff and coaches only,
  // and never allowed to break the list.
  if (role !== "student") {
    try {
      const ending = await scheduleEndingInfoFor(withReadiness);
      for (const item of withReadiness) {
        const info = ending.get(String(item._id));
        if (info) item.scheduleEnding = info;
      }
    } catch (error) {
      console.error("[classrooms] schedule-ending check failed", error);
    }
  }
  return withReadiness;
  };
  if (role === "admin" || role === "sub-admin") {
    return staffListWithFallback(JSON.stringify(filter), readList);
  }
  const withReadiness = await readList();
  if (role === "instructor") {
    return NextResponse.json(withReadiness.map((item: any) => limitClassroomToCoachSessions(item, userId)));
  }
  if (role === "student") {
    // A classroom the student has moved on from stays in the list - the classes
    // they sat and the homework they were set are still theirs - but it is
    // trimmed to what happened before they left, so no Join button is offered
    // for a class the live route would only turn them away from.
    return NextResponse.json(
      withReadiness.map((item: any) => {
        const trimmed = classroomAsSeenByStudent(item, userId) as any;
        if (!trimmed.studentHasLeft) return trimmed;
        return { ...trimmed, readyToComplete: false, classesLeftToTeach: 0 };
      }),
    );
  }
  return NextResponse.json(withReadiness);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session || !(await canAccessFeature("classrooms", session.user as any, "create"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    await dbConnect();
    const raw = await req.json();
    const actorId = String((session.user as any).id || "");
    if ((session.user as any).role === "instructor" && String(raw.coach || "") !== actorId && !(await canAccessFeature("classrooms", session.user as any, "assign"))) {
      return NextResponse.json({ error: "You can only create a classroom assigned to yourself" }, { status: 403 });
    }
    const body = await normalizeClassroomPayload(raw, actorId);
    const created = await Classroom.create(body);
    await syncClassroomSessionInstances(String(created._id));
    await recordActivity({
      actor: actorId,
      type: "classroom.created",
      label: `Created classroom ${created.title}`,
      entityType: "Classroom",
      entityId: created._id.toString(),
      metadata: {
        title: created.title,
        classroomType: created.classroomType,
        coach: created.coach?.toString?.() || "",
        students: Array.isArray(created.students) ? created.students.length : 0,
        sessions: Array.isArray(created.generatedSessions) ? created.generatedSessions.length : 0,
        courseName: created.courseName || "",
        source: "manual_admin",
      },
    });
    await sendCourseAssignedEmail(created, req).catch((error) => console.error("Course assignment email failed", error));
    await notifyClassroomCoachAssigned({ classroom: created, reason: "classroom_created" }).catch((error) => console.error("Coach class assignment notification failed", error));
    return NextResponse.json(created);
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Bad request" }, { status: 400 });
  }
}

async function normalizeClassroomPayload(raw: any, actorId: string) {
  const classroomType = raw.classroomType === "series" ? "series" : "single";
  const seriesTopicMode = ["all", "selected", "none"].includes(raw.seriesTopicMode) ? raw.seriesTopicMode : "all";
  const meetingProvider = "meet";
  const title = String(raw.title || "").trim();
  if (!title) throw new Error("Class name is required.");

  const levelName = String(raw.levelName || "").trim();
  let topicName = String(raw.topicName || raw.customTopicName || "").trim();
  const durationMinutes = Math.max(15, Number(raw.durationMinutes || 60));
  const courseId = String(raw.course || "").trim() || undefined;
  const classCount = Math.max(1, Number(raw.classCount || 1));
  const selectedTopicNames = Array.isArray(raw.selectedTopicNames)
    ? raw.selectedTopicNames.map((name: any) => String(name || "").trim()).filter(Boolean)
    : [];
  if (!String(raw.coach || "").trim()) throw new Error("Select a coach for this classroom.");
  if (!(await User.exists({ _id: raw.coach, role: "instructor", isActive: { $ne: false } }))) throw new Error("The selected coach is not active.");
  if (classroomType === "single" && !String(raw.classDate || "").trim()) throw new Error("Select the class date.");
  if (classroomType === "single" && !String(raw.startTime || "").trim()) throw new Error("Select the class start time.");
  if (classroomType === "single" && Number.isNaN(new Date(raw.classDate).getTime())) throw new Error("Select a valid class date.");
  if (classroomType === "single" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(raw.startTime || ""))) throw new Error("Select a valid class start time.");

  let sessionPlan = Array.isArray(raw.sessionPlan) ? raw.sessionPlan : [];
  let courseName = String(raw.courseName || "").trim();
  let level = isCourseTier(raw.level) ? raw.level : "beginner";

  if (classroomType === "series" && !courseId) {
    throw new Error("Select a course and level for this series.");
  }
  if (classroomType === "series" && !levelName) {
    throw new Error("Select a course level for this series.");
  }

  if (courseId) {
    const course: any = await Course.findById(courseId).lean();
    if (classroomType === "series" && !course) {
      throw new Error("Select a valid course for this series.");
    }
    if (course) {
      courseName = course.name;
      level = classroomTier(course.level);
      const selectedLevel = (course.levels || []).find((item: any) => String(item.name) === levelName);
      if (classroomType === "series" && !selectedLevel) {
        throw new Error("Select a valid course level for this series.");
      }
      if (selectedLevel && classroomType === "series" && seriesTopicMode === "selected") {
        const namesInOrder = selectedTopicNames.length
          ? selectedTopicNames
          : sessionPlan.map((item: any) => String(item.topicName || "").trim()).filter(Boolean);
        if (namesInOrder.length !== classCount) {
          throw new Error(`Select exactly ${classCount} topic${classCount > 1 ? "s" : ""} for this series.`);
        }
        const selectedTopics = namesInOrder.map((name: string) => {
          const topic = (selectedLevel.topics || []).find((item: any) => String(item.name) === name);
          if (!topic) throw new Error(`Topic "${name}" is not available in ${String(selectedLevel.name || "the selected level")}.`);
          return topic;
        });
        sessionPlan = buildSessionPlan(selectedTopics.map((topic: any, index: number) => ({
          name: topic.name,
          order: index + 1,
        })));
        topicName = `${sessionPlan.length} selected topics`;
      } else if (selectedLevel && seriesTopicMode !== "none" && !sessionPlan.length) {
        sessionPlan = buildSessionPlan((selectedLevel.topics || []).map((topic: any, index: number) => ({
          name: topic.name,
          order: Number(topic.order ?? index),
        })));
      }
    }
  } else if (classroomType === "series" && seriesTopicMode === "selected") {
    throw new Error("Select a course and level before choosing selected topics.");
  }

  const daysOfWeek = Array.isArray(raw.daysOfWeek)
    ? raw.daysOfWeek
        .map((daySlot: any) => ({
          day: Number(daySlot.day),
          slots: Array.isArray(daySlot.slots)
            ? daySlot.slots
                .filter((slot: any) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(slot.startTime || "").trim()))
                .map((slot: any) => ({
                  startTime: String(slot.startTime || "").trim(),
                  durationMinutes: Math.max(15, Number(slot.durationMinutes || durationMinutes)),
                }))
            : [],
        }))
        .filter((daySlot: any) => Number.isInteger(daySlot.day) && daySlot.day >= 0 && daySlot.day <= 6 && daySlot.slots.length)
    : [];
  if (classroomType === "series" && !String(raw.startDate || "").trim()) throw new Error("Select the series start date.");
  if (classroomType === "series" && Number.isNaN(new Date(raw.startDate).getTime())) throw new Error("Select a valid series start date.");
  if (classroomType === "series" && !daysOfWeek.length) throw new Error("Add at least one day and time slot for the series.");
  if (classroomType === "series" && daysOfWeek.some((day: any) => new Set(day.slots.map((slot: any) => slot.startTime)).size !== day.slots.length)) {
    throw new Error("Remove duplicate time slots from the same day.");
  }
  if (classroomType === "series" && seriesTopicMode === "selected" && !sessionPlan.length) throw new Error("Select a course level with at least one topic for the series.");
  if (classroomType === "series" && seriesTopicMode === "none") {
    sessionPlan = [];
    topicName = `${courseName} - ${levelName}`;
  }
  if (classroomType === "series" && !sessionPlan.length && raw.endCondition === "course_complete") {
    raw.endCondition = "after_n_sessions";
  }
  if (classroomType === "series" && raw.endCondition === "on_date" && !String(raw.endDate || "").trim()) throw new Error("Select the series end date.");
  if (classroomType === "series" && raw.endCondition === "on_date" && Number.isNaN(new Date(raw.endDate).getTime())) throw new Error("Select a valid series end date.");
  if (classroomType === "series" && raw.endCondition === "on_date" && new Date(raw.endDate).getTime() < new Date(raw.startDate).getTime()) {
    throw new Error("The series end date must be on or after the start date.");
  }

  const generatedSessions = buildGeneratedSessions({
    classroomType,
    title,
    topicName,
    topicOrder: Number(raw.topicOrder || 0),
    classDate: raw.classDate,
    startTime: raw.startTime,
    durationMinutes,
    startDate: raw.startDate,
    endDate: raw.endDate,
    frequency: raw.frequency === "custom" ? "custom" : "weekly",
    daysOfWeek,
    endCondition: ["on_date", "after_n_sessions", "course_complete", "never"].includes(raw.endCondition) ? raw.endCondition : "on_date",
    endAfterSessions: Number(raw.endAfterSessions || 0) || undefined,
    sessionPlan,
  });
  if (!generatedSessions.length) throw new Error("The classroom schedule did not create any sessions. Check the dates, topics, days, and times.");

  const meetingUrl = String(raw.meetingUrl || "").trim();
  const normalizedMeetingUrl = meetingUrl ? normalizeGoogleMeetUrl(meetingUrl) : "";
  if (meetingUrl && !normalizedMeetingUrl) throw new Error("Add the exact Google Meet room link, not a generic Meet start link.");

  return {
    title,
    description: "",
    classroomType,
    status: "scheduled",
    level,
    levelName,
    topicName,
    topicOrder: Number(raw.topicOrder || 0),
    course: courseId,
    courseName,
    useCustomTopic: !!raw.useCustomTopic,
    meetingProvider,
    meetingUrl: normalizedMeetingUrl,
    coach: raw.coach || undefined,
    instructor: raw.coach || actorId,
    students: Array.isArray(raw.students) ? raw.students.filter(Boolean) : [],
    batches: Array.isArray(raw.batches) ? raw.batches.filter(Boolean) : [],
    classDate: raw.classDate ? new Date(raw.classDate) : undefined,
    startTime: raw.startTime ? String(raw.startTime) : undefined,
    durationMinutes,
    startDate: raw.startDate ? new Date(raw.startDate) : undefined,
    endDate: raw.endDate ? new Date(raw.endDate) : undefined,
    seriesTopicMode,
    frequency: raw.frequency === "custom" ? "custom" : "weekly",
    sessionsPerWeek: daysOfWeek.reduce((total: number, day: any) => total + day.slots.length, 0),
    repeatEvery: 1,
    daysOfWeek,
    endCondition: ["on_date", "after_n_sessions", "course_complete", "never"].includes(raw.endCondition) ? raw.endCondition : "on_date",
    endAfterSessions: Number(raw.endAfterSessions || 0) || undefined,
    sessionPlan,
    generatedSessions,
    feePerMonth: 0,
    isActive: true,
  };
}
