import { BotControl } from "@/models/BotControl";
import { User } from "@/models/User";
import { TOURNAMENT_BOTS, botUsernameCandidate, type BotProfile } from "@/lib/tournament/bots/roster";

/**
 * The bots' global switch, held in memory so the pairing code can read it
 * without a database trip. The bot sweeper refreshes it every few seconds; an
 * admin change updates it at once in this process.
 */

export type BotMode = "on" | "paused" | "stopped";

export type BotControlState = {
  mode: BotMode;
  auto: boolean;
  reason: string;
  changedAt: number | null;
  changedByName: string;
  usernames: Record<string, string>;
  displayNames: Record<string, string>;
  loadedAt: number;
};

const CONTROL_KEY = "tournament-bots";

declare global {
  // eslint-disable-next-line no-var
  var _botControl: BotControlState | undefined;
}

/**
 * Until the first load the bots stay out: a server that cannot read the switch
 * must not seat them in an event an admin has just switched off.
 */
export function botControl(): BotControlState {
  return (
    globalThis._botControl || {
      mode: "paused",
      auto: false,
      reason: "not loaded",
      changedAt: null,
      changedByName: "",
      usernames: {},
      displayNames: {},
      loadedAt: 0,
    }
  );
}

/** Bots may take new boards. */
export function botsActive() {
  const state = botControl();
  return state.loadedAt > 0 && state.mode === "on";
}

/** Bots may take new boards in this event. */
export function botsAllowedIn(tournament: any) {
  return botsActive() && tournament?.bots?.enabled !== false;
}

export function botUsername(bot: BotProfile) {
  return botControl().usernames[bot.id] || "";
}

/** The name the bot took; until resolved, its first option. */
export function botDisplayName(bot: BotProfile) {
  return botControl().displayNames[bot.id] || bot.names[0].displayName;
}

function plainMap(value: any) {
  const raw = value instanceof Map ? Object.fromEntries(value) : value || {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(raw)) if (entry) out[key] = String(entry);
  return out;
}

function toState(doc: any): BotControlState {
  const usernames = plainMap(doc?.usernames);
  const displayNames = plainMap(doc?.displayNames);
  return {
    mode: (["on", "paused", "stopped"].includes(doc?.mode) ? doc.mode : "on") as BotMode,
    auto: Boolean(doc?.auto),
    reason: String(doc?.reason || ""),
    changedAt: doc?.changedAt ? new Date(doc.changedAt).getTime() : null,
    changedByName: String(doc?.changedByName || ""),
    usernames,
    displayNames,
    loadedAt: Date.now(),
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Give each bot a name and `Name@ENV` user ID. It takes the first of its name
 * options whose first name no account uses, in a user ID (`Vihaan@ENV`,
 * `Vihaan2@ENV`, ...) or in the account's name, case-insensitively, so a bot
 * never looks like a second Vihaan. If every option is taken, it falls back to
 * the next free number on its first option, as generateUsername would.
 * Resolved once and stored; new accounts then skip the stored IDs.
 */
async function firstNameInUse(base: string) {
  const escaped = escapeRegex(base);
  return Boolean(
    await User.exists({
      $or: [{ username: new RegExp(`^${escaped}\\d*@ENV$`, "i") }, { name: new RegExp(`^\\s*${escaped}(\\s|$)`, "i") }],
    })
  );
}

async function resolveNames(current: { usernames: Record<string, string>; displayNames: Record<string, string> }) {
  const usernames = { ...current.usernames };
  const displayNames = { ...current.displayNames };
  let changed = false;
  for (const bot of TOURNAMENT_BOTS) {
    if (usernames[bot.id]) continue;
    const takenBases = new Set(
      Object.values(usernames).map((name) => name.replace(/\d*@ENV$/i, "").toLowerCase())
    );
    let chosen: { username: string; displayName: string } | null = null;
    for (const option of bot.names) {
      if (takenBases.has(option.idBase.toLowerCase())) continue;
      if (await firstNameInUse(option.idBase)) continue;
      chosen = { username: botUsernameCandidate(option, 1), displayName: option.displayName };
      break;
    }
    if (!chosen) {
      const first = bot.names[0];
      for (let attempt = 2; attempt < 100 && !chosen; attempt += 1) {
        const candidate = botUsernameCandidate(first, attempt);
        if (Object.values(usernames).some((name) => name.toLowerCase() === candidate.toLowerCase())) continue;
        if (await User.exists({ username: new RegExp(`^${escapeRegex(candidate)}$`, "i") })) continue;
        chosen = { username: candidate, displayName: first.displayName };
      }
    }
    if (!chosen) continue;
    usernames[bot.id] = chosen.username;
    displayNames[bot.id] = chosen.displayName;
    changed = true;
  }
  return { usernames, displayNames, changed };
}

export async function refreshBotControl() {
  let doc: any = await BotControl.findOne({ key: CONTROL_KEY }).lean();
  if (!doc) {
    await BotControl.updateOne({ key: CONTROL_KEY }, { $setOnInsert: { key: CONTROL_KEY, mode: "on" } }, { upsert: true });
    doc = await BotControl.findOne({ key: CONTROL_KEY }).lean();
  }
  const state = toState(doc);
  if (TOURNAMENT_BOTS.some((bot) => !state.usernames[bot.id])) {
    const resolved = await resolveNames(state);
    if (resolved.changed) {
      const set: Record<string, string> = {};
      for (const [id, name] of Object.entries(resolved.usernames)) set[`usernames.${id}`] = name;
      for (const [id, name] of Object.entries(resolved.displayNames)) set[`displayNames.${id}`] = name;
      await BotControl.updateOne({ key: CONTROL_KEY }, { $set: set });
      state.usernames = resolved.usernames;
      state.displayNames = resolved.displayNames;
    }
  }
  globalThis._botControl = state;
  return state;
}

export async function setBotMode(input: { mode: BotMode; auto: boolean; reason: string; byId?: string; byName?: string }) {
  const changedAt = new Date();
  await BotControl.updateOne(
    { key: CONTROL_KEY },
    {
      $set: {
        mode: input.mode,
        auto: input.auto,
        reason: input.reason,
        changedAt,
        changedByName: input.byName || (input.auto ? "Health guard" : ""),
        ...(input.byId ? { changedBy: input.byId } : {}),
      },
      $setOnInsert: { key: CONTROL_KEY },
    },
    { upsert: true }
  );
  return refreshBotControl();
}
