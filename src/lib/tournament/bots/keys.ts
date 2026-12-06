import { botById, type BotProfile } from "@/lib/tournament/bots/roster";

/** Same form as tournamentEngine.playerKeyForExternal, kept here to avoid an import cycle. */
export function botPlayerKey(username: string) {
  return `external:${String(username).trim().toLowerCase()}`;
}

/** The bots seated in this event, by player key. */
export function botsInTournament(tournament: any): Map<string, BotProfile> {
  const map = new Map<string, BotProfile>();
  for (const participant of tournament?.externalParticipants || []) {
    const bot = botById(participant?.botId);
    if (bot && participant.username) map.set(botPlayerKey(participant.username), bot);
  }
  return map;
}

/** Players an admin removed from this event: a bot among them is never seated again here. */
export function removedPlayerKeys(tournament: any) {
  return new Set<string>(
    (tournament?.adminActions || [])
      .filter((action: any) => action?.action === "participant.removed" && action?.metadata?.playerKey)
      .map((action: any) => String(action.metadata.playerKey))
  );
}

export function seatedBotIds(tournament: any) {
  return new Set<string>((tournament?.externalParticipants || []).map((participant: any) => participant?.botId).filter(Boolean));
}
