/**
 * The academy's seven house players.
 *
 * They play tournaments so that nobody sits out: the five regulars join every
 * Arena and Swiss event (unless the event's "Bots play" switch is off), and the
 * two standbys step in only when a student would otherwise have nobody to play
 * - alone in an Arena, or the odd one out of a Swiss round.
 *
 * Students see them as ordinary players. Their user IDs follow the portal's
 * `Name@ENV` form; the actual ID is resolved once against the User collection
 * (lib/tournament/bots/identity.ts) so it never matches a real account, and
 * new accounts skip the IDs the bots hold.
 *
 * Pure data: safe to import from the pairing engine and from client code.
 */

export type BotEngine = "rookie" | "texel" | "maia";
export type BotRole = "regular" | "standby";

export type BotProfile = {
  id: string;
  displayName: string;
  /** First name the `Name@ENV` user ID is built from. */
  idBase: string;
  gender: "male" | "female";
  engine: BotEngine;
  /** Strength the engine is set to (Texel UCI_Elo, Maia net). */
  elo: number;
  /** Rating shown in the standings and used for pairing. */
  shownRating: number;
  role: BotRole;
};

export const TOURNAMENT_BOTS: readonly BotProfile[] = [
  { id: "b1", displayName: "Reyansh Sharma", idBase: "Reyansh", gender: "male", engine: "rookie", elo: 300, shownRating: 300, role: "regular" },
  { id: "b2", displayName: "Ishita Das", idBase: "Ishita", gender: "female", engine: "texel", elo: 600, shownRating: 600, role: "regular" },
  { id: "b3", displayName: "Vihaan Reddy", idBase: "Vihaan", gender: "male", engine: "texel", elo: 1000, shownRating: 1000, role: "regular" },
  { id: "b4", displayName: "Ananya Iyer", idBase: "Ananya", gender: "female", engine: "texel", elo: 1000, shownRating: 1000, role: "regular" },
  { id: "b5", displayName: "Kabir Mehta", idBase: "Kabir", gender: "male", engine: "maia", elo: 1100, shownRating: 1100, role: "regular" },
  { id: "b6", displayName: "Diya Banerjee", idBase: "Diya", gender: "female", engine: "rookie", elo: 300, shownRating: 300, role: "standby" },
  { id: "b7", displayName: "Arjun Nair", idBase: "Arjun", gender: "male", engine: "texel", elo: 600, shownRating: 600, role: "standby" },
] as const;

export const REGULAR_BOTS = TOURNAMENT_BOTS.filter((bot) => bot.role === "regular");
export const STANDBY_BOTS = TOURNAMENT_BOTS.filter((bot) => bot.role === "standby");

export function botById(id: string | null | undefined) {
  return TOURNAMENT_BOTS.find((bot) => bot.id === id) || null;
}

/** `Kabir@ENV`, `Kabir2@ENV`, ... in the order generateUsername would try them. */
export function botUsernameCandidate(bot: BotProfile, attempt: number) {
  return attempt <= 1 ? `${bot.idBase}@ENV` : `${bot.idBase}${attempt}@ENV`;
}

export function engineLabel(bot: BotProfile) {
  if (bot.engine === "rookie") return "Rookie (~300)";
  if (bot.engine === "maia") return `Maia ${bot.elo}`;
  return `Texel ${bot.elo}`;
}
