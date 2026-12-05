/**
 * Who may open a tournament and its games after the fact.
 *
 * Staff (admin, sub-admin, coach) review every game of every event: watching,
 * replaying and exporting PGNs. That is separate from playing, which for
 * coaches and sub-admins still needs the event's "Coaches can play" switch.
 */
export const GAME_REVIEW_ROLES = ["admin", "sub-admin", "instructor"];

export function canReviewAllGames(role: string | undefined | null) {
  return GAME_REVIEW_ROLES.includes(String(role || ""));
}

function objectId(value: any) {
  return value?._id?.toString?.() ?? value?.toString?.() ?? "";
}

/** Whether a signed-in member may open this tournament's pages and boards. */
export function memberCanViewTournament(role: string | undefined | null, userId: string, tournament: any) {
  if (!tournament) return false;
  if (canReviewAllGames(role)) return true;
  return Boolean(
    tournament.access?.allActiveStudents ||
      (tournament.access?.users || []).map((id: any) => String(id)).includes(String(userId)) ||
      (tournament.participants || []).some((player: any) => objectId(player) === String(userId))
  );
}
