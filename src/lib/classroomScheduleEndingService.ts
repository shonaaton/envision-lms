import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import {
  isNextClassroomFor,
  scheduleEndingState,
  upcomingClassesLeft,
  suggestedNextStartDate,
  type ScheduleEndingState,
} from "@/lib/classroomScheduleEnding";
import {
  raiseClassroomScheduleEndingTask,
  resolveClassroomScheduleEndingTask,
  SCHEDULE_ENDING_REFERENCE,
} from "@/lib/tasks/taskTriggers";
import { OPEN_TASK_STATUSES } from "@/lib/tasks/taskRules";
import { Batch } from "@/models/Batch";
import { Classroom } from "@/models/Classroom";
import { InternalTask } from "@/models/InternalTask";

/**
 * Database side of "schedule ending" (rules in classroomScheduleEnding.ts):
 * which classrooms are running out with no next classroom, the hourly sweep
 * that gives Muktara a task for each, and the warning the classroom list
 * shows. Reachable from instrumentation - keep imports to models and pure
 * libs (see instrumentation-edge-compile).
 */

/** What the classroom list sends with an item that needs a next classroom. */
export type ScheduleEndingInfo = {
  classesLeft: number;
  lastClassAt: string;
  suggestedStartDate: string;
  /** See ScheduleEndingState.topicsUncovered. */
  topicsUncovered: number | null;
  /** The task was cancelled or closed by hand without a next classroom. */
  taskClosed?: { status: string; reason: string } | null;
};

const RUNNING_SERIES_FILTER = {
  classroomType: "series",
  status: { $nin: ["completed", "cancelled"] },
  isActive: { $ne: false },
  isPaused: { $ne: true },
  isSessionInstance: { $ne: true },
  isTestClassroom: { $ne: true },
  branch: null,
};

function idList(values: unknown): string[] {
  return (Array.isArray(values) ? values : []).map((value: any) => String(value?._id ?? value ?? "")).filter(Boolean);
}

function objectIds(values: string[]) {
  return values.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
}

/**
 * The classrooms out of `classrooms` that are running out of classes and have
 * no next classroom yet. One extra query, for every candidate "next" at once.
 */
export async function classroomsNeedingNextClassroom(classrooms: any[], now = new Date()) {
  const ending = classrooms
    .map((classroom) => ({ classroom, state: scheduleEndingState(classroom, now) }))
    .filter((row): row is { classroom: any; state: ScheduleEndingState } => Boolean(row.state));
  if (!ending.length) return [];

  const batchIds = new Set<string>();
  const studentIds = new Set<string>();
  for (const { classroom } of ending) {
    const batches = idList(classroom.batches);
    if (batches.length) batches.forEach((id) => batchIds.add(id));
    else idList(classroom.students).forEach((id) => studentIds.add(id));
  }
  const or: any[] = [];
  if (batchIds.size) or.push({ batches: { $in: objectIds(Array.from(batchIds)) } });
  if (studentIds.size) or.push({ students: { $in: objectIds(Array.from(studentIds)) } });
  if (!or.length) return ending;

  await dbConnect();
  const candidates: any[] = await Classroom.find({
    _id: { $nin: ending.map(({ classroom }) => classroom._id) },
    status: { $nin: ["completed", "cancelled"] },
    isActive: { $ne: false },
    isSessionInstance: { $ne: true },
    isTestClassroom: { $ne: true },
    classroomType: { $ne: "demo" },
    $or: or,
  })
    .select("classroomType status isActive batches students classDate startDate generatedSessions.scheduledFor generatedSessions.status")
    .lean();

  return ending.filter(({ classroom, state }) => !candidates.some((candidate) => isNextClassroomFor(classroom, candidate, state.lastClassAt)));
}

/**
 * The warning for each classroom in a list, keyed by classroom id. Only staff
 * and coaches are shown it.
 */
export async function scheduleEndingInfoFor(classrooms: any[], now = new Date()) {
  const result = new Map<string, ScheduleEndingInfo>();
  const needing = await classroomsNeedingNextClassroom(classrooms, now);
  if (!needing.length) return result;
  const tasks: any[] = await InternalTask.find({
    referenceType: SCHEDULE_ENDING_REFERENCE,
    referenceId: { $in: needing.map(({ classroom }) => classroom._id) },
  })
    .select("referenceId status cancelReason")
    .lean();
  const taskById = new Map(tasks.map((task) => [String(task.referenceId), task]));
  for (const { classroom, state } of needing) {
    const task = taskById.get(String(classroom._id));
    const closedByHand = task && !OPEN_TASK_STATUSES.includes(task.status);
    result.set(String(classroom._id), {
      classesLeft: state.classesLeft,
      lastClassAt: state.lastClassAt.toISOString(),
      suggestedStartDate: suggestedNextStartDate(state.lastClassAt).toISOString(),
      topicsUncovered: state.topicsUncovered,
      taskClosed: closedByHand ? { status: String(task.status), reason: String(task.cancelReason || "") } : null,
    });
  }
  return result;
}

/**
 * Hourly: a "Create next classroom" task for Muktara for every classroom
 * running out with nothing after it, and the open ones settled once a next
 * classroom exists, classes were added, or the course was closed.
 */
export async function processScheduleEndingSweep(now = new Date()) {
  await dbConnect();
  const running: any[] = await Classroom.find(RUNNING_SERIES_FILTER)
    .select("title classroomType status isActive isPaused isSessionInstance isTestClassroom branch batches students courseName levelName sessionPlan generatedSessions.scheduledFor generatedSessions.status generatedSessions.durationMinutes generatedSessions.topicName generatedSessions.summary.topicCompleted")
    .lean();
  const needing = await classroomsNeedingNextClassroom(running, now);
  const needingIds = new Set(needing.map(({ classroom }) => String(classroom._id)));

  const batchIds = Array.from(new Set(needing.flatMap(({ classroom }) => idList(classroom.batches))));
  const batches: any[] = batchIds.length ? await Batch.find({ _id: { $in: objectIds(batchIds) } }).select("name").lean() : [];
  const batchName = new Map(batches.map((batch) => [String(batch._id), String(batch.name || "")]));

  let open = 0;
  for (const { classroom, state } of needing) {
    const task = await raiseClassroomScheduleEndingTask({
      classroom,
      classesLeft: state.classesLeft,
      lastClassAt: state.lastClassAt,
      topicsUncovered: state.topicsUncovered,
      batchNames: idList(classroom.batches).map((id) => batchName.get(id) || "").filter(Boolean),
    });
    if (task) open += 1;
  }

  // Settle the open ones that no longer apply.
  const openTasks: any[] = await InternalTask.find({ referenceType: SCHEDULE_ENDING_REFERENCE, status: { $in: OPEN_TASK_STATUSES } })
    .select("referenceId")
    .lean();
  const runningById = new Map(running.map((classroom) => [String(classroom._id), classroom]));
  let settled = 0;
  for (const task of openTasks) {
    const id = String(task.referenceId);
    if (needingIds.has(id)) continue;
    const classroom = runningById.get(id);
    const note = !classroom
      ? "The classroom was closed, completed or removed."
      : scheduleEndingState(classroom, now)
        ? "A next classroom was created for this batch."
        : upcomingClassesLeft(classroom, now) === 0
          ? "The schedule ended more than a week ago without a next classroom."
          : "More classes were added to this classroom.";
    await resolveClassroomScheduleEndingTask(id, note);
    settled += 1;
  }

  return { checked: running.length, needing: needing.length, open, settled };
}
