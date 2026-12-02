import { Batch } from "@/models/Batch";
import { Course } from "@/models/Course";
import { User } from "@/models/User";

export type TournamentAccessInput = {
  allActiveStudents?: boolean;
  includeInactiveStudents?: boolean;
  includeCoaches?: boolean;
  includeBranchStudents?: boolean;
  batchIds?: string[];
  studentIds?: string[];
  courseIds?: string[];
  levels?: string[];
};

/**
 * Who a tournament invites, from the create form's choices: the user ids for
 * `access.users` and the levels (picked levels plus the selected courses'
 * levels). Shared by the create form and the recurring-series job, so every
 * event in a series invites today's students, not the ones of the first event.
 */
export async function resolveTournamentAccess(input: TournamentAccessInput) {
  const batchIds = input.batchIds || [];
  const studentIds = input.studentIds || [];
  const courseIds = input.courseIds || [];
  const [activeStudents, inactiveStudents, coaches, batches, selectedStudents, selectedCourses, branchStudents] = await Promise.all([
    // Tournaments are shared with the offline branch: "all active students"
    // means every branch too (lib/branch/scope.ts hides them otherwise).
    input.allActiveStudents ? User.find({ role: "student", isActive: { $ne: false } }).setOptions({ allBranches: true }).select("_id").lean() : [],
    input.includeInactiveStudents ? User.find({ role: "student", isActive: false }).select("_id").lean() : [],
    input.includeCoaches ? User.find({ role: "instructor", isActive: { $ne: false } }).select("_id").lean() : [],
    batchIds.length ? Batch.find({ _id: { $in: batchIds } }).select("students").lean() : [],
    studentIds.length ? User.find({ _id: { $in: studentIds }, role: "student" }).select("_id").lean() : [],
    courseIds.length ? Course.find({ _id: { $in: courseIds } }).select("level").lean() : [],
    input.includeBranchStudents ? User.find({ role: "student", branch: "bowbazar", isActive: { $ne: false } }).select("_id").lean() : [],
  ]);
  const batchStudentIds = (batches as any[]).flatMap((batch) => (batch.students || []).map((id: any) => id.toString()));
  const courseLevels = (selectedCourses as any[]).map((course) => String(course.level || "")).filter((level) => level && level !== "mixed");
  const levels = Array.from(new Set([...(input.levels || []), ...courseLevels]));
  const levelStudents = levels.length ? await User.find({ role: "student", studentLevel: { $in: levels }, isActive: { $ne: false } }).select("_id").lean() : [];
  const users = Array.from(new Set(
    [...activeStudents, ...inactiveStudents, ...coaches, ...selectedStudents, ...levelStudents, ...branchStudents]
      .map((user: any) => user._id.toString())
      .concat(batchStudentIds)
  ));
  return { users, levels };
}
