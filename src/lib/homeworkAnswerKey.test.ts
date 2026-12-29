import { describe, expect, it } from "vitest";
import { withoutAnswerKey } from "./homeworkAnswerKey";

const homework = {
  _id: "hw",
  title: "Forks",
  puzzles: [{ _id: "p", fen: "fen", solution: ["Nf7"] }],
  activities: [
    {
      _id: "a",
      type: "quiz",
      source: { negativePoints: 1 },
      quiz: { question: "Q", correctAnswers: [1], explanation: "SECRET", options: [{ id: "x", text: "X", correct: true }] },
      items: [{
        id: "1", question: "Best move?", points: 2, positionFen: "fen",
        options: [{ id: "a", text: "Nf7", correct: true }, { id: "b", text: "Qh5", correct: false }],
        correctAnswers: [0], explanation: "SECRET", pgn: "SECRET",
      }],
    },
    { _id: "w", type: "written_answer", items: [{ id: "1", question: "Why?", expectedAnswer: "SECRET", answerText: "SECRET" }] },
    { _id: "s", type: "study_pgn", source: { kind: "pgn_quiz" }, items: [{ id: "1", pgnTitle: "Open game", pgn: "1. e4 e5 2. Nf3", solution: ["SECRET"], source: { san: "SECRET", folder: "Week 1" } }] },
  ],
};

describe("withoutAnswerKey", () => {
  const visible: any = withoutAnswerKey(homework);

  it("leaves no answers in what the student receives", () => {
    expect(JSON.stringify(visible)).not.toMatch(/SECRET|"correct"|correctAnswers|"solution"|"pgn"|Nf3/);
  });

  it("keeps everything needed to answer", () => {
    expect(visible.activities[0].items[0]).toEqual({
      id: "1", question: "Best move?", points: 2, positionFen: "fen",
      options: [{ id: "a", text: "Nf7" }, { id: "b", text: "Qh5" }],
    });
    expect(visible.activities[1].items[0].question).toBe("Why?");
    expect(visible.activities[2].items[0]).toEqual({
      id: "1", pgnTitle: "Open game", source: { folder: "Week 1" },
      puzzle: { start: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", moveCount: 3 },
    });
  });

  it("does not change the original", () => {
    expect((homework.activities[0].items[0] as any).options[0]).toHaveProperty("correct", true);
  });
});
