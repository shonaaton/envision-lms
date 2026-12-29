import { parsePgnPuzzle } from "@/lib/pgnPuzzle";

/**
 * Homework as a student may see it before handing it in: the questions without
 * the answer key. The full document goes out once they have submitted, because
 * the report shows the correct answers.
 *
 * A PGN quiz item loses its `pgn`, which is the solution, and gets the board to
 * draw instead (`puzzle`). /api/homework/<id>/move judges the moves.
 */

const ANSWER_FIELDS = ["solution", "correctAnswers", "expectedAnswer", "answerText", "explanation", "pgn"] as const;

export type PuzzleBoard = { start: string; moveCount: number };

export function puzzleBoard(pgn: unknown): PuzzleBoard {
  const puzzle = parsePgnPuzzle(String(pgn || ""));
  return { start: puzzle.start, moveCount: puzzle.moves.length };
}

export function isPgnQuiz(activity: any) {
  return activity?.type === "study_pgn" && activity?.source?.kind === "pgn_quiz";
}

function withoutAnswers(question: any) {
  if (!question || typeof question !== "object") return question;
  const visible = { ...question };
  for (const field of ANSWER_FIELDS) delete visible[field];
  if (visible.source && typeof visible.source === "object") {
    const { san: _san, variation: _variation, ...source } = visible.source;
    visible.source = source;
  }
  if (Array.isArray(visible.options)) {
    visible.options = visible.options.map((option: any) => {
      if (!option || typeof option !== "object") return option;
      const { correct: _correct, ...rest } = option;
      return rest;
    });
  }
  return visible;
}

/** `boards: false` skips reading every PGN, for lists that draw no boards. */
export function withoutAnswerKey<T extends Record<string, any>>(homework: T, { boards = true } = {}): T {
  return {
    ...homework,
    ...(homework.puzzles ? { puzzles: homework.puzzles.map(withoutAnswers) } : {}),
    ...(homework.activities ? {
      activities: homework.activities.map((activity: any) => {
        const visible = withoutAnswers(activity);
        const drawBoards = boards && isPgnQuiz(activity);
        if (visible?.items) {
          visible.items = activity.items.map((item: any) => ({
            ...withoutAnswers(item),
            ...(drawBoards ? { puzzle: puzzleBoard(item?.pgn) } : {}),
          }));
        }
        if (visible?.quiz) visible.quiz = withoutAnswers(visible.quiz);
        return visible;
      }),
    } : {}),
  };
}
