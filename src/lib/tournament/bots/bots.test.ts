import { describe, expect, it, vi } from "vitest";
import { Chess } from "chess.js";
import { REGULAR_BOTS, STANDBY_BOTS, TOURNAMENT_BOTS, botById, botUsernameCandidate } from "./roster";
import { arenaPoolIncludes, standbyArenaMatches, swissBotField, STANDBY_MAX_WAIT_MS, STANDBY_MIN_WAIT_MS } from "./pairingRules";
import { HEALTH_LIMITS, INITIAL_HEALTH, nextHealthState, strainOf } from "./health";
import { botsInTournament, removedPlayerKeys } from "./keys";

vi.mock("@/lib/engine/texel", () => ({
  texelInstalled: () => false,
  texelBestMove: vi.fn(),
  texelBotLoad: () => ({ running: 0, waiting: 0 }),
}));

describe("roster", () => {
  it("has the agreed mix: 2 Rookie, 2 Texel 600, 2 Texel 1000, 1 Maia 1100", () => {
    const mix = TOURNAMENT_BOTS.map((bot) => `${bot.engine}${bot.engine === "rookie" ? "" : bot.elo}`).sort();
    expect(mix).toEqual(["maia1100", "rookie", "rookie", "texel1000", "texel1000", "texel600", "texel600"]);
    expect(REGULAR_BOTS).toHaveLength(5);
    expect(STANDBY_BOTS).toHaveLength(2);
    expect(new Set(TOURNAMENT_BOTS.map((bot) => bot.gender))).toEqual(new Set(["male", "female"]));
  });

  it("builds user IDs the way generateUsername does", () => {
    const kabir = botById("b5")!;
    expect(botUsernameCandidate(kabir.names[0], 1)).toBe("Kabir@ENV");
    expect(botUsernameCandidate(kabir.names[0], 2)).toBe("Kabir2@ENV");
    const bases = TOURNAMENT_BOTS.flatMap((bot) => bot.names.map((name) => name.idBase.toLowerCase()));
    expect(new Set(bases).size).toBe(bases.length);
  });
});

describe("tournament keys", () => {
  const tournament = {
    externalParticipants: [
      { username: "Kabir@ENV", botId: "b5" },
      { username: "guest one" },
    ],
    adminActions: [{ action: "participant.removed", metadata: { playerKey: "external:diya@env" } }],
  };

  it("finds seated bots by player key, ignoring guests", () => {
    const bots = botsInTournament(tournament);
    expect(Array.from(bots.keys())).toEqual(["external:kabir@env"]);
  });

  it("remembers players an admin removed", () => {
    expect(removedPlayerKeys(tournament).has("external:diya@env")).toBe(true);
  });
});

describe("arena pool", () => {
  const bots = new Map([
    ["external:kabir@env", botById("b5")!],
    ["external:diya@env", botById("b6")!],
  ]);

  it("needs humans present, takes regulars without a socket, keeps standbys out", () => {
    const present = new Set(["user:a"]);
    expect(arenaPoolIncludes("user:a", { present, bots, botsAllowed: true })).toBe(true);
    expect(arenaPoolIncludes("user:b", { present, bots, botsAllowed: true })).toBe(false);
    expect(arenaPoolIncludes("external:kabir@env", { present, bots, botsAllowed: true })).toBe(true);
    expect(arenaPoolIncludes("external:diya@env", { present, bots, botsAllowed: true })).toBe(false);
  });

  it("benches every bot when bots may not play", () => {
    expect(arenaPoolIncludes("external:kabir@env", { present: new Set(["external:kabir@env"]), bots, botsAllowed: false })).toBe(false);
  });
});

describe("standby in an Arena", () => {
  const now = 100_000;

  it("waits at least the minimum before pairing a lone student", () => {
    const early = standbyArenaMatches({
      leftoverHumans: [{ playerKey: "user:a", since: now - STANDBY_MIN_WAIT_MS + 1 }],
      freeStandbys: ["external:diya@env"],
      lastOpponents: new Map(),
      now,
      waitMs: 0,
    });
    expect(early).toEqual([]);
    const due = standbyArenaMatches({
      leftoverHumans: [{ playerKey: "user:a", since: now - STANDBY_MIN_WAIT_MS }],
      freeStandbys: ["external:diya@env"],
      lastOpponents: new Map(),
      now,
      waitMs: 0,
    });
    expect(due).toEqual([{ human: "user:a", standby: "external:diya@env" }]);
  });

  it("serves the longest wait first and avoids an immediate rematch", () => {
    const matches = standbyArenaMatches({
      leftoverHumans: [
        { playerKey: "user:late", since: now - 9_000 },
        { playerKey: "user:early", since: now - 20_000 },
      ],
      freeStandbys: ["external:diya@env", "external:arjun@env"],
      lastOpponents: new Map([["user:early", "external:diya@env"]]),
      now,
      waitMs: 0,
    });
    expect(matches).toEqual([
      { human: "user:early", standby: "external:arjun@env" },
      { human: "user:late", standby: "external:diya@env" },
    ]);
  });

  it("uses the event's own wait when it is longer", () => {
    const matches = standbyArenaMatches({
      leftoverHumans: [{ playerKey: "user:a", since: now - 10_000 }],
      freeStandbys: ["external:diya@env"],
      lastOpponents: new Map(),
      now,
      waitMs: 15_000,
    });
    expect(matches).toEqual([]);
  });

  it("never makes a lone student wait longer than 15 s, whatever the event's wait", () => {
    const matches = standbyArenaMatches({
      leftoverHumans: [{ playerKey: "user:a", since: now - STANDBY_MAX_WAIT_MS }],
      freeStandbys: ["external:diya@env"],
      lastOpponents: new Map(),
      now,
      waitMs: 50_000,
    });
    expect(matches).toHaveLength(1);
  });
});

describe("Swiss field", () => {
  const bots = new Map([
    ["external:r1", botById("b1")!],
    ["external:r2", botById("b2")!],
    ["external:s1", botById("b6")!],
  ]);

  it("adds a seated standby to an odd field", () => {
    const result = swissBotField({ availableKeys: ["user:a", "external:r1", "external:r2", "external:s1"], bots, botsAllowed: true });
    expect(result).toEqual({ keys: ["user:a", "external:r1", "external:r2", "external:s1"], needsStandby: false });
  });

  it("leaves the standby out of an even field", () => {
    const result = swissBotField({ availableKeys: ["user:a", "user:b", "external:r1", "external:r2", "external:s1"], bots, botsAllowed: true });
    expect(result.keys).toEqual(["user:a", "user:b", "external:r1", "external:r2"]);
  });

  it("asks for a standby to be seated when none is", () => {
    const result = swissBotField({ availableKeys: ["user:a", "external:r1", "external:r2"], bots, botsAllowed: true });
    expect(result).toEqual({ keys: ["user:a", "external:r1", "external:r2"], needsStandby: true });
  });

  it("drops every bot when bots may not play", () => {
    const result = swissBotField({ availableKeys: ["user:a", "user:b", "user:c", "external:r1", "external:s1"], bots, botsAllowed: false });
    expect(result).toEqual({ keys: ["user:a", "user:b", "user:c"], needsStandby: false });
  });
});

describe("health guard", () => {
  const calm = (at: number) => ({ at, loadPerCpu: 0.3, loopP99Ms: 20, engineP90Ms: 300 });
  const hot = (at: number) => ({ at, loadPerCpu: 2.5, loopP99Ms: 30, engineP90Ms: 400 });
  const warm = (at: number) => ({ at, loadPerCpu: 1.4, loopP99Ms: 30, engineP90Ms: 400 });

  it("classifies strain", () => {
    expect(strainOf(calm(0))).toEqual({ hard: [], soft: [] });
    expect(strainOf(warm(0)).soft).toHaveLength(1);
    expect(strainOf(hot(0)).hard).toHaveLength(1);
    expect(strainOf({ at: 0, loadPerCpu: 0, loopP99Ms: 900, engineP90Ms: 0 }).hard).toHaveLength(1);
  });

  it("goes to fast mode after sustained soft strain", () => {
    let state = INITIAL_HEALTH;
    state = nextHealthState(state, warm(0), { mode: "on", auto: false }).state;
    expect(state.fast).toBe(false);
    const step = nextHealthState(state, warm(HEALTH_LIMITS.SOFT_HOLD_MS), { mode: "on", auto: false });
    expect(step.state.fast).toBe(true);
    expect(step.action).toBeNull();
  });

  it("pauses after sustained hard strain, and not before", () => {
    let state = INITIAL_HEALTH;
    let step = nextHealthState(state, hot(0), { mode: "on", auto: false });
    expect(step.action).toBeNull();
    state = step.state;
    step = nextHealthState(state, hot(HEALTH_LIMITS.HARD_HOLD_MS - 1), { mode: "on", auto: false });
    expect(step.action).toBeNull();
    step = nextHealthState(step.state, hot(HEALTH_LIMITS.HARD_HOLD_MS), { mode: "on", auto: false });
    expect(step.action?.type).toBe("pause");
  });

  it("a blip resets the clock", () => {
    let step = nextHealthState(INITIAL_HEALTH, hot(0), { mode: "on", auto: false });
    step = nextHealthState(step.state, calm(30_000), { mode: "on", auto: false });
    step = nextHealthState(step.state, hot(40_000), { mode: "on", auto: false });
    step = nextHealthState(step.state, hot(70_000), { mode: "on", auto: false });
    expect(step.action).toBeNull();
  });

  it("lifts its own pause after 10 healthy minutes", () => {
    let step = nextHealthState(INITIAL_HEALTH, calm(0), { mode: "paused", auto: true });
    step = nextHealthState(step.state, calm(HEALTH_LIMITS.RESUME_AFTER_MS - 1), { mode: "paused", auto: true });
    expect(step.action).toBeNull();
    step = nextHealthState(step.state, calm(HEALTH_LIMITS.RESUME_AFTER_MS), { mode: "paused", auto: true });
    expect(step.action).toEqual({ type: "resume" });
  });

  it("never lifts a pause or stop an admin made", () => {
    let step = nextHealthState(INITIAL_HEALTH, calm(0), { mode: "paused", auto: false });
    step = nextHealthState(step.state, calm(HEALTH_LIMITS.RESUME_AFTER_MS * 3), { mode: "paused", auto: false });
    expect(step.action).toBeNull();
    step = nextHealthState(step.state, calm(HEALTH_LIMITS.RESUME_AFTER_MS * 4), { mode: "stopped", auto: false });
    expect(step.action).toBeNull();
  });
});

describe("bot moves", () => {
  it("every bot plays a legal move, with Texel missing (fallback chain)", async () => {
    const { chooseBotMove } = await import("./engines");
    const history = ["e4", "e5", "Nf3", "Nc6", "Bc4"];
    for (const bot of TOURNAMENT_BOTS) {
      const move = await chooseBotMove({ bot, moveHistorySAN: history, clockMs: 120_000 });
      const chess = new Chess();
      for (const san of history) chess.move(san);
      expect(() => chess.move({ from: move!.from, to: move!.to, promotion: move!.promotion || "q" })).not.toThrow();
    }
  }, 30_000);

  it("Maia plays from the real net on the server", async () => {
    const { chooseBotMove } = await import("./engines");
    const move = await chooseBotMove({ bot: botById("b5")!, moveHistorySAN: [], clockMs: 120_000 });
    expect(move?.via).toBe("maia");
    // The net's favourite openings (e4 13.1 > d4 12.1 > c4 10.0 at temperature 0).
    expect(["e2e4", "d2d4", "c2c4", "g1f3"]).toContain(`${move!.from}${move!.to}`);
  }, 30_000);

  it("Rookie blunders about 36% of the time", async () => {
    const { chooseBotMove, ROOKIE_BLUNDER_CHANCE } = await import("./engines");
    let randoms = 0;
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 400; i += 1) {
      const move = await chooseBotMove({ bot: botById("b1")!, moveHistorySAN: ["e4", "e5"], clockMs: 120_000, random });
      if (move?.via === "random") randoms += 1;
    }
    expect(randoms / 400).toBeGreaterThan(ROOKIE_BLUNDER_CHANCE - 0.07);
    expect(randoms / 400).toBeLessThan(ROOKIE_BLUNDER_CHANCE + 0.07);
  }, 30_000);

  it("takes mate in one when the engine is missing", async () => {
    const { chooseBotMove } = await import("./engines");
    // Scholar's mate set-up: Qxf7#.
    const move = await chooseBotMove({ bot: botById("b3")!, moveHistorySAN: ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6"], clockMs: 120_000 });
    expect(`${move!.from}${move!.to}`).toBe("h5f7");
  });
});

describe("think time", () => {
  it("first moves come well inside the 11 s first-move window", async () => {
    const { thinkDelayMs } = await import("./driver");
    expect(thinkDelayMs({ ply: 0, clockMs: 60_000, fast: false, random: () => 0.999 })).toBeLessThanOrEqual(1_500);
    expect(thinkDelayMs({ ply: 1, clockMs: 60_000, fast: false, random: () => 0.999 })).toBeLessThanOrEqual(1_500);
  });

  it("is quick in time trouble and halved in fast mode", async () => {
    const { thinkDelayMs } = await import("./driver");
    expect(thinkDelayMs({ ply: 30, clockMs: 10_000, fast: false, random: () => 0.999 })).toBeLessThanOrEqual(200);
    expect(thinkDelayMs({ ply: 30, clockMs: 600_000, fast: true, random: () => 0.999 })).toBeLessThanOrEqual(1_250);
  });

  it("a bot never thinks itself out of a 1-minute game, even over 100 moves", async () => {
    const { thinkDelayMs } = await import("./driver");
    const { texelMovetime } = await import("./engines");
    let clock = 60_000;
    for (let ply = 0; ply < 200; ply += 2) {
      // Worst case: the longest pause, the full engine search, and 40 ms for the database.
      const spent = ply < 2 ? 0 : thinkDelayMs({ ply, clockMs: clock, fast: false, random: () => 0.999 }) + texelMovetime(clock) + 40;
      clock -= spent;
      if (clock <= 0) break;
    }
    expect(clock).toBeGreaterThan(0);
  });
});
