import { Tournament } from "@/models/Tournament";
import { lateEntryOpen } from "@/lib/tournament/lichessRules";
import { REGULAR_BOTS, type BotProfile } from "@/lib/tournament/bots/roster";
import { botPlayerKey, removedPlayerKeys, seatedBotIds } from "@/lib/tournament/bots/keys";
import { botDisplayName, botsAllowedIn, botUsername } from "@/lib/tournament/bots/control";

/**
 * Seating the house players in an event.
 *
 * Bots are external participants (guests) with a `botId`, so every guest path
 * applies unchanged: no Glicko rating (only member-vs-member games are rated),
 * no member rewards, and no email or WhatsApp (they have neither).
 */

const PENDING = ["created", "registration_open", "starting_soon", "upcoming"];
const PLAYING = ["live", "playing"];

function isOpenEvent(tournament: any) {
  const status = String(tournament?.status || "");
  if (!PENDING.includes(status) && !PLAYING.includes(status)) return false;
  if (tournament.type === "arena" && tournament.arenaEndsAt && new Date(tournament.arenaEndsAt).getTime() <= Date.now()) return false;
  return true;
}

/**
 * Seat these bots in one guarded write. Returns how many were added. A bot
 * whose user ID somehow matches a seated guest is skipped (guests cannot type
 * "@", so this is belt and braces).
 */
export async function seatBots(tournamentId: string, bots: BotProfile[], note: string) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const tournament: any = await Tournament.findById(tournamentId)
      .select("status type arenaEndsAt externalParticipants.username externalParticipants.botId adminActions.action adminActions.metadata __v")
      .lean();
    if (!tournament || !isOpenEvent(tournament)) return 0;
    const seated = seatedBotIds(tournament);
    const takenKeys = new Set((tournament.externalParticipants || []).map((entry: any) => botPlayerKey(entry.username)));
    const removed = removedPlayerKeys(tournament);
    const now = new Date();
    const queued = tournament.type === "arena" && PLAYING.includes(String(tournament.status));
    const add = bots
      .filter((bot) => !seated.has(bot.id))
      .map((bot) => ({ bot, username: botUsername(bot) }))
      .filter(({ username }) => username && !takenKeys.has(botPlayerKey(username)) && !removed.has(botPlayerKey(username)));
    if (!add.length) return 0;

    const saved = await Tournament.updateOne(
      { _id: tournament._id, __v: tournament.__v ?? { $exists: false } },
      {
        $push: {
          externalParticipants: { $each: add.map(({ bot, username }) => ({ username, displayName: botDisplayName(bot), botId: bot.id, joinedAt: now })) },
          participantStates: {
            $each: add.map(({ username }) => ({
              playerKey: botPlayerKey(username),
              status: queued ? "queued" : "joined",
              joinedAt: now,
              queuedAt: queued ? now : undefined,
              lastSeenAt: now,
            })),
          },
          standings: {
            $each: add.map(({ bot, username }) => ({
              playerKey: botPlayerKey(username),
              externalUsername: username,
              displayName: botDisplayName(bot),
              rating: bot.shownRating,
            })),
          },
          adminActions: {
            action: "bots.seated",
            note: `${note}: ${add.map(({ bot }) => botDisplayName(bot)).join(", ")}.`,
            metadata: { bots: add.map(({ bot }) => bot.id) },
            createdAt: now,
          },
        },
        $inc: { __v: 1 },
      }
    );
    if (saved.modifiedCount) return add.length;
    await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 40));
  }
  return 0;
}

/**
 * The five regulars join every open event that allows bots: before the start,
 * or later while late entry is open. Returns how many were seated.
 */
export async function ensureRegularBots(tournament: any) {
  if (!botsAllowedIn(tournament) || !isOpenEvent(tournament)) return 0;
  if (!lateEntryOpen(tournament)) return 0;
  const seated = seatedBotIds(tournament);
  const removed = removedPlayerKeys(tournament);
  const missing = REGULAR_BOTS.filter((bot) => !seated.has(bot.id) && botUsername(bot) && !removed.has(botPlayerKey(botUsername(bot))));
  if (!missing.length) return 0;
  return seatBots(String(tournament._id), missing, "House players joined");
}

/**
 * The event's "Bots play" switch was turned off before the start: take the
 * bots back out, so they neither count towards the start nor show in the list.
 * After the start they stay in the table with what they scored, unpaired.
 */
export async function unseatBotsBeforeStart(tournament: any) {
  if (tournament?.bots?.enabled !== false) return 0;
  if (!PENDING.includes(String(tournament.status || ""))) return 0;
  const bots = (tournament.externalParticipants || []).filter((entry: any) => entry?.botId);
  if (!bots.length) return 0;
  const keys = bots.map((entry: any) => botPlayerKey(entry.username));
  const result = await Tournament.updateOne(
    { _id: tournament._id, status: { $in: PENDING } },
    {
      $pull: {
        externalParticipants: { botId: { $exists: true, $ne: null } },
        participantStates: { playerKey: { $in: keys } },
        standings: { playerKey: { $in: keys } },
      },
      $inc: { __v: 1 },
    }
  );
  return result.modifiedCount ? bots.length : 0;
}
