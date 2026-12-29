import { isPgnQuiz } from "@/lib/homeworkAnswerKey";
import { parsePgnPuzzle } from "@/lib/pgnPuzzle";

/**
 * Mistakes and hints across every board of a homework, each counted once: PGN
 * puzzles and the game against the computer. The browser's own totals are not
 * added, because they are the sum of these same results.
 */
export function boardAttemptTotals(activities: any[], activityResults: Record<string, any>) {
  let mistakes = 0;
  let hintsUsed = 0;
  for (const activity of activities) {
    const itemIds = isPgnQuiz(activity)
      ? (activity.items || []).map((item: any) => item.id)
      : activity.type === "play_computer" ? ["play_computer"] : [];
    for (const itemId of itemIds) {
      const result = activityResults[`${activity._id}:${itemId}`];
      mistakes += Number(result?.mistakes) || 0;
      hintsUsed += Number(result?.hintsUsed) || 0;
    }
  }
  return { mistakes, hintsUsed };
}

/**
 * Whether the recorded moves really play the puzzle through: the student's
 * correct moves and the replies, in order, must be the whole solution. The
 * browser says "solved"; this is what the server believes.
 */
export function boardIsSolved(pgn: unknown, result: any) {
  if (!result?.solved) return false;
  const history: any[] = Array.isArray(result.moveHistory) ? result.moveHistory : [];
  const played = history.filter((entry) => entry?.by === "auto" || (entry?.by === "student" && entry.note === "Correct move")).map((entry) => entry.san);
  const line = parsePgnPuzzle(String(pgn || "")).moves.map((move) => move.san);
  return played.length === line.length && line.every((san, index) => san === played[index]);
}
