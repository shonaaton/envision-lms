/**
 * The academy's seven house players.
 *
 * They play tournaments so that nobody sits out: the five regulars join every
 * Arena and Swiss event (unless the event's "Bots play" switch is off), and the
 * two standbys step in only when a student would otherwise have nobody to play
 * - alone in an Arena, or the odd one out of a Swiss round.
 *
 * Students see them as ordinary players. Each takes a name whose first name
 * no account uses, with a `Name@ENV` user ID, resolved once against the User
 * collection (lib/tournament/bots/control.ts); new accounts skip the IDs the
 * bots hold.
 *
 * Pure data: safe to import from the pairing engine and from client code.
 */

export type BotEngine = "rookie" | "texel" | "maia";
export type BotRole = "regular" | "standby";

export type BotName = {
  displayName: string;
  /** First name the `Name@ENV` user ID is built from. */
  idBase: string;
};

export type BotProfile = {
  id: string;
  /**
   * Names to choose from, in order. The first whose first name no account
   * already uses (in its user ID or its name) is taken, once, and stored
   * (lib/tournament/bots/control.ts), so a bot never shares a first name with
   * a real student. Every idBase is unique across the roster.
   */
  names: readonly BotName[];
  gender: "male" | "female";
  engine: BotEngine;
  /** Strength the engine is set to (Texel UCI_Elo, Maia net). */
  elo: number;
  /** Rating shown in the standings and used for pairing. */
  shownRating: number;
  role: BotRole;
};

const n = (displayName: string): BotName => ({ displayName, idBase: displayName.split(" ")[0] });

export const TOURNAMENT_BOTS: readonly BotProfile[] = [
  { id: "b1", names: [n("Reyansh Sharma"), n("Advait Kulkarni"), n("Shaurya Bhatt"), n("Ishaan Menon")], gender: "male", engine: "rookie", elo: 300, shownRating: 300, role: "regular" },
  { id: "b2", names: [n("Ishita Das"), n("Mehr Sengupta"), n("Tanvi Joshi"), n("Kiara Pillai")], gender: "female", engine: "texel", elo: 600, shownRating: 600, role: "regular" },
  { id: "b3", names: [n("Vihaan Reddy"), n("Atharv Deshpande"), n("Rudra Chatterjee"), n("Neel Bhardwaj")], gender: "male", engine: "texel", elo: 1000, shownRating: 1000, role: "regular" },
  { id: "b4", names: [n("Ananya Iyer"), n("Saanvi Hegde"), n("Aadhya Nair"), n("Riya Kapoor")], gender: "female", engine: "texel", elo: 1000, shownRating: 1000, role: "regular" },
  { id: "b5", names: [n("Kabir Mehta"), n("Ayaan Malhotra"), n("Dhruv Saxena"), n("Yuvraj Rao")], gender: "male", engine: "maia", elo: 1100, shownRating: 1100, role: "regular" },
  { id: "b6", names: [n("Diya Banerjee"), n("Myra Ghosh"), n("Navya Patil"), n("Prisha Bose")], gender: "female", engine: "rookie", elo: 300, shownRating: 300, role: "standby" },
  { id: "b7", names: [n("Arjun Nair"), n("Vivaan Mukherjee"), n("Krish Agarwal"), n("Aarush Pandey")], gender: "male", engine: "texel", elo: 600, shownRating: 600, role: "standby" },
] as const;

export const REGULAR_BOTS = TOURNAMENT_BOTS.filter((bot) => bot.role === "regular");
export const STANDBY_BOTS = TOURNAMENT_BOTS.filter((bot) => bot.role === "standby");

export function botById(id: string | null | undefined) {
  return TOURNAMENT_BOTS.find((bot) => bot.id === id) || null;
}

/** `Kabir@ENV`, `Kabir2@ENV`, ... in the order generateUsername would try them. */
export function botUsernameCandidate(name: BotName, attempt: number) {
  return attempt <= 1 ? `${name.idBase}@ENV` : `${name.idBase}${attempt}@ENV`;
}

export function engineLabel(bot: BotProfile) {
  if (bot.engine === "rookie") return "Rookie (~300)";
  if (bot.engine === "maia") return `Maia ${bot.elo}`;
  return `Texel ${bot.elo}`;
}
