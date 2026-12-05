import { buildPgn } from "@/lib/tournament/chessRules";
import { tournamentPgnTimeControl } from "@/lib/tournamentEngine";

/**
 * PGN is rebuilt from the recorded move history rather than read from the
 * stored `pgn` field. Games played before that rebuild stored only their last
 * move, so trusting the field would export broken games.
 */
export function tournamentGamePgn(game: any, tournament: any) {
  try {
    return buildPgn(game.moveHistorySAN, {
      event: `${tournament.name || "Tournament"} (${game.source === "arena" ? "Arena" : "Swiss"})`,
      round: game.roundNumber || "-",
      white: game.whiteName || "?",
      black: game.blackName || "Bye",
      result: game.result || "*",
      termination: game.termination || undefined,
      timeControl: tournamentPgnTimeControl(tournament),
      startFen: game.startFen || null,
      date: game.startedAt || game.createdAt,
    });
  } catch {
    // A game whose history will not replay still exports its moves as text,
    // rather than being silently dropped from the download.
    return [
      `[Event "${tournament.name || "Tournament"}"]`,
      `[White "${game.whiteName || "?"}"]`,
      `[Black "${game.blackName || "Bye"}"]`,
      `[Result "${game.result || "*"}"]`,
      "",
      `${(game.moveHistorySAN || []).join(" ") || "*"} ${game.result || "*"}`,
    ].join("\n");
  }
}

/** Games worth a PGN: something was played. Byes and abandoned boards have no moves. */
export function isExportableGame(game: any) {
  return game?.termination !== "bye" && (game?.moveHistorySAN?.length || 0) > 0;
}

export function slugForFile(value: string) {
  return (
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "tournament"
  );
}
