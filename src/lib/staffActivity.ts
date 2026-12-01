import { Types } from "mongoose";
import { recordActivity } from "@/lib/activity";
import { User } from "@/models/User";

/**
 * Activity Tracker entries for staff desk work (retention, tasks, leave,
 * feedback, class monitor, PTM). Logged at the route after the write has
 * succeeded, so a failed save never shows up as done. Never throws.
 */
type StaffActivityInput = {
  actorId?: string | null;
  type: string;
  label: string;
  targetUserId?: unknown;
  entityType?: string;
  entityId?: unknown;
  metadata?: Record<string, unknown>;
};

function validId(value: unknown) {
  const id = value && typeof value === "object" && "_id" in (value as any) ? String((value as any)._id) : String(value ?? "");
  return Types.ObjectId.isValid(id) && /^[a-f0-9]{24}$/i.test(id) ? id : undefined;
}

export async function recordStaffActivity(input: StaffActivityInput) {
  try {
    await recordActivity({
      actor: validId(input.actorId),
      targetUser: validId(input.targetUserId),
      type: input.type,
      label: input.label.slice(0, 300),
      entityType: input.entityType,
      entityId: validId(input.entityId),
      metadata: input.metadata,
    });
  } catch {
    // Tracking never blocks the action.
  }
}

/** A person's display name, for labels like "Logged a call with Aarav's family". */
export async function userNameOf(id: unknown) {
  const userId = validId(id);
  if (!userId) return "";
  const user: any = await User.findById(userId).select("name username").lean().catch(() => null);
  return String(user?.name || user?.username || "");
}

/** Best-effort name of whoever a returned record is about (student, applicant, coach) or its title. */
export function subjectOf(record: any): string {
  if (!record || typeof record !== "object") return "";
  const candidates = [
    record.studentName,
    record.student?.name,
    record.applicantName,
    record.applicant?.name,
    record.user?.name,
    record.coachName,
    record.coach?.name,
    record.classroomTitle,
    record.title,
  ];
  return String(candidates.find((value) => typeof value === "string" && value.trim()) || "").trim();
}

export function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
