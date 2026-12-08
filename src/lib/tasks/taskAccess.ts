import "server-only";

import { auth } from "@/lib/auth";
import { canAccessFeature } from "@/lib/featureAccess";
import type { TaskActor } from "@/lib/tasks/taskRecipients";
import { MANUAL_ASSIGNER_ROLES } from "@/lib/tasks/taskRules";

export const TASK_FEATURE_KEY = "taskManager";

export async function requireTaskAccess(permission: "view" | "create" | "edit" = "view") {
  const session = await auth();
  if (!session?.user) return null;
  const user = session.user as any;
  if (!["admin", "sub-admin", "instructor"].includes(user.role)) return null;
  // A coach handing a task to an admin needs only Tasks access: saved Feature
  // Access settings predate coaches being able to assign, and list just view/edit.
  const checked = permission === "create" && user.role === "instructor" ? "view" : permission;
  if (!(await canAccessFeature(TASK_FEATURE_KEY, user, checked))) return null;
  if (permission === "create" && !(MANUAL_ASSIGNER_ROLES as readonly string[]).includes(user.role)) return null;
  return session;
}

export function taskActorFromSession(session: any): TaskActor {
  const user = session?.user || {};
  return {
    id: String(user.id || ""),
    name: user.name || "",
    role: user.role || "",
    accessRoleId: user.accessRoleId || null,
    isSuperAdmin: Boolean(user.isSuperAdmin),
  };
}
