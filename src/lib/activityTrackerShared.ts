import { Types } from "mongoose";
import { branchAccountIds, onlineActivityFilter } from "@/lib/branch/hideFromOnline";
import { User } from "@/models/User";

/**
 * Modules on the Activity Tracker, checked in order: the first pattern that
 * matches an activity type names its module. Staff desk work (rescheduling,
 * substitutions, retention, tournament details, tasks, leave...) comes first so
 * it is not swallowed by the broad "classroom" / "coach" buckets below.
 */
export const ACTIVITY_MODULES: Array<{ key: string; label: string; pattern: RegExp }> = [
  { key: "rescheduling", label: "Rescheduling", pattern: /(rescheduled|time_changed|pushed_forward|permanent_timing_changed|exam_break_shifted|holiday_shifted|holiday_restored)$/ },
  { key: "substitution", label: "Substitution", pattern: /^classroom\.coach\.(reassigned|permanent_change)$|coach_changed$|coach_assigned$/ },
  { key: "tournament_details", label: "Tournament Details", pattern: /^retention\.tournament_details\./ },
  { key: "retention", label: "Retention", pattern: /^retention\./ },
  { key: "tasks", label: "Tasks", pattern: /^task\./ },
  { key: "leave", label: "Leave", pattern: /^leave\./ },
  { key: "feedback", label: "Monthly Feedback", pattern: /^feedback\./ },
  { key: "class_monitor", label: "Class Monitor", pattern: /^class_monitor\./ },
  { key: "ptm", label: "PTM", pattern: /^ptm\./ },
  { key: "demos", label: "Demos", pattern: /^demo\./ },
  { key: "sales", label: "Sales", pattern: /^sales/ },
  { key: "coach_pay", label: "Coach Pay", pattern: /^coachPay\./ },
  { key: "students", label: "Students", pattern: /^student\./ },
  { key: "attendance", label: "Attendance", pattern: /attendance/ },
  { key: "classrooms", label: "Classrooms", pattern: /classroom/ },
  { key: "homework", label: "Homework", pattern: /homework/ },
  { key: "pgn", label: "PGN Library", pattern: /pgn/ },
  { key: "tournaments", label: "Tournaments", pattern: /^tournament\.(?!game\.|joined$|external_join$)/ },
  { key: "practice", label: "Chess Practice", pattern: /tournament|tactics|king_hunt|play_vs_computer|square_trainer|square/ },
  { key: "booking", label: "Self Booking", pattern: /booking/ },
  { key: "fees", label: "Fees", pattern: /payment|invoice|fees|credit/ },
  { key: "users", label: "Users", pattern: /user/ },
  { key: "ask_coach", label: "Ask Coach", pattern: /coach/ },
];

export function moduleLabel(type?: string) {
  const safe = String(type || "activity");
  return ACTIVITY_MODULES.find((item) => item.pattern.test(safe))?.label || "General";
}

export const ROLE_FILTERS: Array<[string, string]> = [
  ["", "All roles"],
  ["staff", "Admins + sub-admins"],
  ["admin", "Admin"],
  ["sub-admin", "Sub-admin"],
  ["instructor", "Coach"],
  ["student", "Student"],
];

const rolesFor = (value: string) => (value === "staff" ? ["admin", "sub-admin"] : [value]);

export function roleMatches(filter: string, roles: string[]) {
  return !filter || rolesFor(filter).some((role) => roles.includes(role));
}

export type ActivityFilterInput = {
  userType?: string;
  userId?: string;
  type?: string;
  module?: string;
  from?: string;
  to?: string;
};

/**
 * The Mongo filter for the tracker. Person, role and module go into the query
 * itself: filtering them after the newest-N cut let student practice crowd a
 * sub-admin's work out of the window.
 */
export async function buildActivityQuery(input: ActivityFilterInput) {
  const hiddenIds = await branchAccountIds();
  const and: Record<string, unknown>[] = [onlineActivityFilter(hiddenIds)];

  if (input.type) and.push({ type: input.type });
  const moduleDef = ACTIVITY_MODULES.find((item) => item.key === input.module);
  if (moduleDef) and.push({ type: { $regex: moduleDef.pattern.source } });

  const from = input.from ? new Date(String(input.from)) : null;
  const to = input.to ? new Date(String(input.to)) : null;
  if (to) to.setHours(23, 59, 59, 999);
  if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
    and.push({ occurredAt: { ...(from && !Number.isNaN(from.getTime()) ? { $gte: from } : {}), ...(to && !Number.isNaN(to.getTime()) ? { $lte: to } : {}) } });
  }

  if (input.userId && Types.ObjectId.isValid(input.userId)) {
    const id = new Types.ObjectId(input.userId);
    and.push({ $or: [{ actor: id }, { targetUser: id }] });
  }

  if (input.userType) {
    const ids = await User.distinct("_id", { role: { $in: rolesFor(input.userType) } });
    and.push({ $or: [{ actor: { $in: ids } }, { targetUser: { $in: ids } }] });
  }

  return { $and: and };
}

/** Module chosen on the page; JS check after the regex narrowing, since modules are first-match. */
export function moduleMatches(moduleKey: string | undefined, type?: string) {
  if (!moduleKey) return true;
  const label = ACTIVITY_MODULES.find((item) => item.key === moduleKey)?.label;
  return !label || moduleLabel(type) === label;
}

export function activityContext(item: any, batchNames: string) {
  const metadata = item.metadata || {};
  const parts = [
    metadata.courseName ? `Course: ${metadata.courseName}` : "",
    metadata.batchName && !batchNames.includes(String(metadata.batchName)) ? `Batch: ${metadata.batchName}` : "",
    metadata.source ? `Source: ${String(metadata.source).replace(/_/g, " ")}` : "",
    metadata.invoiceNumber ? `Invoice: ${metadata.invoiceNumber}` : "",
    typeof metadata.amount === "number" ? `Amount: ₹${(metadata.amount / 100).toLocaleString("en-IN")}` : "",
    typeof metadata.credits === "number" ? `${metadata.credits > 0 ? "+" : ""}${metadata.credits} credits` : "",
    typeof metadata.balanceAfter === "number" ? `Balance: ${metadata.balanceAfter}` : "",
    metadata.reason ? `Reason: ${metadata.reason}` : "",
    metadata.channel ? `Channel: ${String(metadata.channel).replace(/_/g, " ")}` : "",
    metadata.monthKey ? `Month: ${metadata.monthKey}` : "",
    typeof metadata.students === "number" ? `${metadata.students} students` : "",
    typeof metadata.durationMinutes === "number" && metadata.kind ? `Call: ${metadata.durationMinutes} min` : "",
    metadata.note ? `Note: ${String(metadata.note).slice(0, 120)}` : "",
    typeof metadata.accuracy === "number" ? `Accuracy: ${metadata.accuracy}%` : "",
    typeof metadata.xp === "number" ? `${metadata.xp} XP` : "",
    typeof metadata.coins === "number" ? `${metadata.coins} coins` : "",
    typeof metadata.timeSeconds === "number" ? `Time: ${metadata.timeSeconds}s` : "",
    typeof metadata.durationSeconds === "number" ? `Duration: ${metadata.durationSeconds}s` : "",
    metadata.solved !== undefined ? `Solved: ${metadata.solved ? "yes" : "no"}` : "",
    metadata.outcome ? `Outcome: ${String(metadata.outcome).replace(/_/g, " ")}` : "",
    metadata.previousStatus && metadata.status ? `${metadata.previousStatus} -> ${metadata.status}` : "",
    metadata.previousStartTime && metadata.startTime ? `${metadata.previousStartTime} -> ${metadata.startTime}` : "",
    typeof metadata.records === "number" ? `${metadata.records} records` : "",
    typeof metadata.totalScore === "number" ? `Score: ${metadata.totalScore}` : "",
    item.entityType ? String(item.entityType) : "",
  ].filter(Boolean);
  return parts.join(" - ") || batchNames || "-";
}
