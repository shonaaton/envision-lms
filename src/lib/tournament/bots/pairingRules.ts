import type { BotProfile } from "@/lib/tournament/bots/roster";

/**
 * Where the house players fit into pairing. Pure, so the rules are tested on
 * their own (pairingRules.test.ts).
 */

/**
 * A student alone in an Arena gets a standby after the event's own wait
 * (lila waitSeconds, so a pool can build up first), but never sooner than 8 s
 * and never later than 15 s: in a 10-minute Arena lila would make them wait 50 s.
 */
export const STANDBY_MIN_WAIT_MS = 8_000;
export const STANDBY_MAX_WAIT_MS = 15_000;

/**
 * Arena: who may be paired by the normal Lichess pass.
 * Humans need to be present; regular bots are "present" whenever bots may play
 * in this event; standbys never enter the normal pass (they come in only
 * through standbyArenaMatches).
 */
export function arenaPoolIncludes(key: string, input: { present: Set<string>; bots: Map<string, BotProfile>; botsAllowed: boolean }) {
  const bot = input.bots.get(key);
  if (!bot) return input.present.has(key);
  return input.botsAllowed && bot.role === "regular";
}

/**
 * Arena: humans the normal pass left waiting too long, matched with free
 * standbys. Longest-waiting human first; a standby is not given the human it
 * just played if another standby is free.
 */
export function standbyArenaMatches(input: {
  leftoverHumans: Array<{ playerKey: string; since: number }>;
  freeStandbys: string[];
  lastOpponents: Map<string, string>;
  now: number;
  waitMs: number;
}) {
  const wait = Math.min(STANDBY_MAX_WAIT_MS, Math.max(STANDBY_MIN_WAIT_MS, input.waitMs));
  const humans = input.leftoverHumans.filter((human) => input.now - human.since >= wait).sort((a, b) => a.since - b.since);
  const free = [...input.freeStandbys];
  const matches: Array<{ human: string; standby: string }> = [];
  for (const human of humans) {
    if (!free.length) break;
    const fresh = free.findIndex((standby) => input.lastOpponents.get(human.playerKey) !== standby);
    const index = fresh >= 0 ? fresh : 0;
    matches.push({ human: human.playerKey, standby: free[index] });
    free.splice(index, 1);
  }
  return matches;
}

/**
 * Swiss: the field for the next round. Bots leave it when they may not play.
 * A standby makes up an odd field (so nobody takes a bye) and stays out of an
 * even one. Returns the keys to pair and, when the field is odd and no standby
 * is seated yet, which standby to seat.
 */
export function swissBotField(input: {
  availableKeys: string[];
  bots: Map<string, BotProfile>;
  botsAllowed: boolean;
}) {
  const core = input.availableKeys.filter((key) => {
    const bot = input.bots.get(key);
    return !bot || (input.botsAllowed && bot.role === "regular");
  });
  const standbys = input.botsAllowed ? input.availableKeys.filter((key) => input.bots.get(key)?.role === "standby") : [];
  if (core.length % 2 === 0 || !input.botsAllowed) return { keys: core, needsStandby: false };
  if (standbys.length) return { keys: [...core, standbys[0]], needsStandby: false };
  return { keys: core, needsStandby: true };
}
