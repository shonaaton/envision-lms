import { describe, expect, it } from "vitest";
import { gameDateBounds, gameListQuery, tournamentGameQuery, tournamentTimeCategory } from "./gameListFilter";

// 12 Dec 2026, 00:30 IST = 11 Dec 19:00 UTC: UTC is still "yesterday".
const NOW = new Date("2026-12-11T19:00:00.000Z");

describe("game list filters", () => {
  it("today and yesterday follow India's midnight", () => {
    expect(gameDateBounds("today", NOW).from!.toISOString()).toBe("2026-12-11T18:30:00.000Z");
    const y = gameDateBounds("yesterday", NOW);
    expect(y.from!.toISOString()).toBe("2026-12-10T18:30:00.000Z");
    expect(y.to!.toISOString()).toBe("2026-12-11T18:30:00.000Z");
  });

  it("last 7 days counts today as one of the seven", () => {
    expect(gameDateBounds("7d", NOW).from!.toISOString()).toBe("2026-12-05T18:30:00.000Z");
  });

  it("a custom range includes the whole last day", () => {
    const b = gameDateBounds("custom", NOW, { from: "2026-12-01", to: "2026-12-03" });
    expect(b.from!.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(b.to!.toISOString()).toBe("2026-12-03T18:30:00.000Z");
    expect(gameDateBounds("custom", NOW, { from: "junk" })).toEqual({ from: null, to: null });
  });

  it("builds a query and ignores unknown values", () => {
    const q = gameListQuery({ range: "all", platform: "CHESS_COM", timeControl: "nope", result: "win", color: "black", opponent: "a.b" }, NOW);
    expect(q).toEqual({ platform: "CHESS_COM", result: "win", studentColor: "black", opponentUsername: { $regex: "a\\.b", $options: "i" } });
  });

  it("tournament games: a win as either colour, finished, with moves", () => {
    const q = tournamentGameQuery("S1", { range: "today", result: "win", opponent: "ana", timeControl: "blitz" }, NOW);
    expect(q.status).toBe("completed");
    expect(q.termination).toEqual({ $nin: ["bye", "abandoned"] });
    expect(q.startedAt.$gte.toISOString()).toBe("2026-12-11T18:30:00.000Z");
    expect(q.initialClockMs).toEqual({ $gte: 180_000, $lt: 600_000 });
    expect(q.$or).toEqual([
      { whiteUser: "S1", result: "1-0", blackName: { $regex: "ana", $options: "i" } },
      { blackUser: "S1", result: "0-1", whiteName: { $regex: "ana", $options: "i" } },
    ]);
    expect(tournamentGameQuery("S1", { range: "all", color: "black", result: "loss" }).$or).toEqual([{ blackUser: "S1", result: "1-0" }]);
    expect(tournamentTimeCategory(5 * 60_000)).toBe("blitz");
  });
});
