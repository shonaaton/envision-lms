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

function toState(doc: any): BotControlState {
  const usernames: Record<string, string> = {};
  const raw = doc?.usernames instanceof Map ? Object.fromEntries(doc.usernames) : doc?.usernames || {};
  for (const [id, name] of Object.entries(raw)) if (name) usernames[id] = String(name);
  return {
    mode: (["on", "paused", "stopped"].includes(doc?.mode) ? doc.mode : "on") as BotMode,
    auto: Boolean(doc?.auto),
    reason: String(doc?.reason || ""),
    changedAt: doc?.changedAt ? new Date(doc.changedAt).getTime() : null,
    changedByName: String(doc?.changedByName || ""),
    usernames,
    loadedAt: Date.now(),
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Give each bot a `Name@ENV` user ID that no account holds, case-insensitively,
 * as generateUsername would (`Kabir@ENV`, then `Kabir2@ENV`, ...). Resolved once
 * and stored, so a bot keeps its ID; new accounts skip the stored ones.
 */
async function resolveUsernames(current: Record<string, string>) {
  const next = { ...current };
  let changed = false;
  for (const bot of TOURNAMENT_BOTS) {
    if (next[bot.id]) continue;
    const taken = new Set(Object.values(next).map((name) => name.toLowerCase()));
    for (let attempt = 1; attempt < 100; attempt += 1) {
      const candidate = botUsernameCandidate(bot, attempt);
      if (taken.has(candidate.toLowerCase())) continue;
      const exists = await User.exists({ username: new RegExp(`^${escapeRegex(candidate)}$`, "i") });
      if (exists) continue;
      next[bot.id] = candidate;
      changed = true;
      break;
    }
  }
  return { usernames: next, changed };
}

export async function refreshBotControl() {
  let doc: any = await BotControl.findOne({ key: CONTROL_KEY }).lean();
  if (!doc) {
    await BotControl.updateOne({ key: CONTROL_KEY }, { $setOnInsert: { key: CONTROL_KEY, mode: "on" } }, { upsert: true });
    doc = await BotControl.findOne({ key: CONTROL_KEY }).lean();
  }
  const state = toState(doc);
  if (TOURNAMENT_BOTS.some((bot) => !state.usernames[bot.id])) {
    const resolved = await resolveUsernames(state.usernames);
    if (resolved.changed) {
      const set: Record<string, string> = {};
      for (const [id, name] of Object.entries(resolved.usernames)) set[`usernames.${id}`] = name;
      await BotControl.updateOne({ key: CONTROL_KEY }, { $set: set });
      state.usernames = resolved.usernames;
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
