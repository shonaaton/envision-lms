import { Tournament } from "@/models/Tournament";
import { TournamentGame } from "@/models/TournamentGame";
import { dbConnect } from "@/lib/db";
import { applyGameMove, completeGame, estimateClock, MoveConflictError } from "@/lib/tournamentEngine";
import { queueGameCompleted } from "@/lib/tournamentLifecycle";
import { notifyAdmins } from "@/lib/tournamentNotifications";
import { playerSeen } from "@/lib/tournament/presence";
import { TOURNAMENT_BOTS, REGULAR_BOTS, type BotProfile } from "@/lib/tournament/bots/roster";
import { botPlayerKey } from "@/lib/tournament/bots/keys";
import { botControl, botsAllowedIn, refreshBotControl, setBotMode } from "@/lib/tournament/bots/control";
import { chooseBotMove } from "@/lib/tournament/bots/engines";
import { botsFastMode, currentHealth, nextHealthState, recordEngineMs, sampleHealth, setHealthState } from "@/lib/tournament/bots/health";
import { setBotTurnListener } from "@/lib/tournament/bots/turnHook";

/**
 * Plays the house players' moves.
 *
 * Two ways in: the engine's doorbell (turnHook.ts) after every move and new
 * board, which makes bots answer within a human-like pause; and a sweep every
 * 2 s (instrumentation.ts) that catches anything the doorbell missed - after a
 * restart, say - keeps the regulars showing online, runs the health guard and
 * carries out "Stop now".
 *
 * One process, so the in-flight set lives on globalThis like the rest of the
 * tournament runtime state.
 */

const CONTROL_REFRESH_MS = 10_000;
const PRESENCE_EVERY_MS = 10_000;
const PLAYING = ["live", "playing"];

/** Game fields a move needs; never the PGN. */
const GAME_FIELDS =
  "tournament source status turn ply fen startFen moveHistorySAN moveHistoryUCI whiteKey blackKey whiteName blackName whiteClockMs blackClockMs whiteIncrementMs blackIncrementMs incrementMs initialClockMs lastMoveAt startedAt createdAt roundNumber result drawOfferBy firstMoveDeadlineAt";

type DriverState = { inFlight: Set<string>; lastControlAt: number; lastPresenceAt: number; started: boolean };

declare global {
  // eslint-disable-next-line no-var
  var _botDriver: DriverState | undefined;
}

function driver(): DriverState {
  return (globalThis._botDriver ??= { inFlight: new Set(), lastControlAt: 0, lastPresenceAt: 0, started: false });
}

/** Player key -> bot, from the stored user IDs. */
function botKeyMap() {
  const map = new Map<string, BotProfile>();
  const usernames = botControl().usernames;
  for (const bot of TOURNAMENT_BOTS) {
    const username = usernames[bot.id];
    if (username) map.set(botPlayerKey(username), bot);
  }
  return map;
}

function botToMove(game: any, keys = botKeyMap()) {
  const key = game?.turn === "w" ? game.whiteKey : game?.turn === "b" ? game.blackKey : "";
  return key ? keys.get(key) || null : null;
}

/**
 * A human-like pause before the move. At most 1/50 of the bot's remaining
 * clock (so a long bullet game never runs it out: each move spends a shrinking
 * share), capped at 2.5 s, and always far inside the first-move window.
 */
export function thinkDelayMs(input: { ply: number; clockMs: number; fast: boolean; random?: () => number }) {
  const random = input.random || Math.random;
  let high: number;
  if (input.ply < 2) high = 1_500;
  else high = Math.max(40, Math.min(2_500, input.clockMs / 50));
  const low = input.ply < 2 ? 500 : high / 3;
  const delay = low + random() * (high - low);
  return Math.round(input.fast ? delay / 2 : delay);
}

function scheduleBotTurn(game: any) {
  const id = String(game?._id || "");
  const state = driver();
  if (!id || state.inFlight.has(id)) return;
  if (!botToMove(game)) return;
  state.inFlight.add(id);
  const ply = Number(game.ply || 0);
  const clocks = estimateClock(game);
  const clockMs = game.turn === "w" ? clocks.whiteClockMs : clocks.blackClockMs;
  const delay = thinkDelayMs({ ply, clockMs, fast: botsFastMode() });
  const timer = setTimeout(() => {
    void playTurn(id, ply)
      .catch((error) => console.error(`[bots] turn failed on ${id}`, error))
      .finally(() => state.inFlight.delete(id));
  }, delay);
  (timer as any).unref?.();
}

async function playTurn(gameId: string, expectedPly: number) {
  const game: any = await TournamentGame.findById(gameId, GAME_FIELDS).lean();
  if (!game || game.status !== "active" || Number(game.ply || 0) !== expectedPly) return;
  const bot = botToMove(game);
  if (!bot) return;

  if (botControl().mode === "stopped") {
    await resignForBot(game, bot);
    return;
  }

  const clocks = estimateClock(game);
  const clockMs = game.turn === "w" ? clocks.whiteClockMs : clocks.blackClockMs;
  if (clockMs <= 0) return; // The lifecycle flags it.

  const started = Date.now();
  const move = await chooseBotMove({
    bot,
    startFen: game.startFen || null,
    moveHistorySAN: game.moveHistorySAN || [],
    clockMs,
    fast: botsFastMode(),
  });
  recordEngineMs(Date.now() - started);
  if (!move) return;

  try {
    const updated: any = await applyGameMove(game, move, { expectedPly });
    if (updated?.status === "completed") queueGameCompleted(String(updated.tournament), String(updated._id));
  } catch (error) {
    if (error instanceof MoveConflictError) return;
    throw error;
  }
}

async function resignForBot(game: any, bot: BotProfile) {
  const keys = botKeyMap();
  const botIsWhite = keys.get(game.whiteKey)?.id === bot.id;
  const otherIsBot = keys.has(botIsWhite ? game.blackKey : game.whiteKey);
  // Bot against bot: nobody to award, so the board is simply drawn off.
  const result = otherIsBot ? "1/2-1/2" : botIsWhite ? "0-1" : "1-0";
  const updated: any = await completeGame(game, {
    result,
    termination: otherIsBot ? "manual" : "resign",
    winnerKey: otherIsBot ? "" : botIsWhite ? game.blackKey : game.whiteKey,
  });
  if (updated?.status === "completed") queueGameCompleted(String(updated.tournament), String(updated._id));
}

/** Every live board where a bot is to move, or (when stopping) any live bot board. */
async function botBoards(all: boolean) {
  const keys = Array.from(botKeyMap().keys());
  if (!keys.length) return [];
  const filter = all
    ? { status: "active", $or: [{ whiteKey: { $in: keys } }, { blackKey: { $in: keys } }] }
    : { status: "active", $or: [{ whiteKey: { $in: keys }, turn: "w" }, { blackKey: { $in: keys }, turn: "b" }] };
  return TournamentGame.find(filter, GAME_FIELDS).lean();
}

async function stopEverything() {
  const boards: any[] = await botBoards(true);
  const keys = botKeyMap();
  for (const game of boards) {
    const bot = keys.get(game.whiteKey) || keys.get(game.blackKey);
    if (bot) await resignForBot(game, bot).catch((error) => console.error(`[bots] stop failed on ${game._id}`, error));
  }
  return boards.length;
}

/** Keep the regulars' online dots lit in the events they are playing. */
async function heartbeatPresence() {
  const tournaments: any[] = await Tournament.find(
    { status: { $in: PLAYING }, "externalParticipants.botId": { $exists: true } },
    "bots externalParticipants.username externalParticipants.botId"
  ).lean();
  const regularIds = new Set(REGULAR_BOTS.map((bot) => bot.id));
  for (const tournament of tournaments) {
    if (!botsAllowedIn(tournament)) continue;
    for (const participant of tournament.externalParticipants || []) {
      if (participant.botId && regularIds.has(participant.botId)) playerSeen(String(tournament._id), botPlayerKey(participant.username));
    }
  }
}

async function runHealthGuard() {
  const control = botControl();
  const { state, action } = nextHealthState(currentHealth(), sampleHealth(), { mode: control.mode, auto: control.auto });
  setHealthState(state);
  if (action?.type === "pause") {
    console.warn(`[bots] health guard paused the bots: ${action.reason}`);
    await setBotMode({ mode: "paused", auto: true, reason: action.reason });
    void notifyAdmins({
      type: "tournament.bots_paused",
      title: "Tournament bots paused",
      message: `The house players were paused automatically. ${action.reason}. They finish their current games and resume by themselves after 10 healthy minutes.`,
      href: "/admin/tournament-bots",
    });
  } else if (action?.type === "resume") {
    console.info("[bots] health guard resumed the bots");
    await setBotMode({ mode: "on", auto: false, reason: "Resumed automatically after 10 healthy minutes." });
  }
}

/** The scheduled sweep (every 2 s). */
export async function runBotSweep() {
  const state = driver();
  if (!state.started) {
    state.started = true;
    setBotTurnListener((game) => scheduleBotTurn(game));
  }
  await dbConnect();
  const now = Date.now();
  if (now - state.lastControlAt >= CONTROL_REFRESH_MS || !botControl().loadedAt) {
    await refreshBotControl();
    state.lastControlAt = now;
    await runHealthGuard();
  }

  if (botControl().mode === "stopped") {
    await stopEverything();
    return;
  }

  const boards: any[] = await botBoards(false);
  for (const game of boards) scheduleBotTurn(game);

  if (now - state.lastPresenceAt >= PRESENCE_EVERY_MS) {
    state.lastPresenceAt = now;
    await heartbeatPresence();
  }
}

/** For the admin page. */
export function botDriverStatus() {
  return { inFlight: driver().inFlight.size, health: currentHealth(), fast: botsFastMode() };
}

export { stopEverything as resignAllBotGames };
