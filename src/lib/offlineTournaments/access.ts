import "server-only";

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canAccessFeature } from "@/lib/featureAccess";

/**
 * Offline Tournaments is for admins and sub-admins, through the
 * `offlineTournaments` feature key (Feature Access can narrow it). Permissions:
 * view, create, edit, delete, approve (payment checks + cancelling a
 * registration) and export (the participants Excel).
 */
export type OfflineTournamentActor = { id: string; name: string };

export async function getOfflineTournamentActor(permission = "view"): Promise<OfflineTournamentActor | null> {
  const session = await auth();
  const user = session?.user as any;
  if (!user?.id || (user.role !== "admin" && user.role !== "sub-admin")) return null;
  if (!(await canAccessFeature("offlineTournaments", user, permission))) return null;
  return { id: String(user.id), name: String(user.name || "Admin") };
}

export const forbidden = () => NextResponse.json({ error: "You don't have access to do this in Offline Tournaments." }, { status: 403 });

export function errorMessage(error: unknown, fallback = "Something went wrong.") {
  const issues = (error as any)?.issues;
  if (Array.isArray(issues) && issues.length) return String(issues[0]?.message || fallback);
  return error instanceof Error && error.message ? error.message : fallback;
}
