import { canReviewAllGames } from "@/lib/tournament/reviewAccess";

function objectId(value: any) {
  return value?._id?.toString?.() ?? value?.toString?.() ?? "";
}

/** Whether a signed-in member may post in a tournament's chat: its players, and staff. */
export function memberCanChat(role: string | undefined | null, userId: string, tournament: any) {
  if (!userId) return false;
  if (canReviewAllGames(role)) return true;
  return (tournament?.participants || []).some((player: any) => objectId(player) === String(userId));
}

/** A guest's browser remembers a username; only one still registered here may post. */
export function guestIsRegistered(username: string, tournament: any) {
  const wanted = username.trim().toLowerCase();
  return Boolean(wanted) && (tournament?.externalParticipants || []).some((player: any) => String(player.username || "").toLowerCase() === wanted);
}
