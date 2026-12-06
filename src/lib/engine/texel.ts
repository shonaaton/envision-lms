// Node built-ins are loaded lazily: the tournament bots reach this file from
// instrumentation.ts, which is also compiled for Edge (see runtimeLogger.ts).
const nodeRequire = (name: string) => eval("require")(name);

/**
 * Texel (GPL-3, github.com/peterosterlund2/texel) on the server.
 *
 * It has no browser build, so the Dockerfile compiles it into /opt/texel. One
 * short-lived process per move keeps nothing resident on the VPS. Two pools
 * share the binary:
 *  - "play": Play vs Computer. Up to 3 at once; a full pool answers "busy" at
 *    once and the browser falls back to Stockfish.
 *  - "bots": tournament bots. Up to 2 at once; a full pool queues, because a
 *    bot cannot fall back to anything as good, and its clock is running anyway.
 */
export const TEXEL_PATH = process.env.TEXEL_PATH || "/opt/texel/texel";

type Pool = { limit: number; running: number; waiters: Array<() => void> };

declare global {
  // eslint-disable-next-line no-var
  var _texelPools: Record<"play" | "bots", Pool> | undefined;
}

function pools() {
  return (globalThis._texelPools ??= {
    play: { limit: 3, running: 0, waiters: [] },
    bots: { limit: 2, running: 0, waiters: [] },
  });
}

export class TexelBusyError extends Error {
  constructor() {
    super("Texel is busy");
    this.name = "TexelBusyError";
  }
}

export function texelInstalled() {
  return Boolean(nodeRequire("fs").existsSync(TEXEL_PATH));
}

/** How many bot searches are running and waiting; read by the health guard. */
export function texelBotLoad() {
  const pool = pools().bots;
  return { running: pool.running, waiting: pool.waiters.length };
}

function searchTexel(fen: string, elo: number | null, movetimeMs: number) {
  return new Promise<string>((resolve, reject) => {
    const child = nodeRequire("child_process").spawn(TEXEL_PATH, [], { stdio: ["pipe", "pipe", "ignore"] });
    let buffer = "";
    let settled = false;
    const finish = (error: Error | null, move?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.stdin.write("quit\n");
      } catch {
        // already gone
      }
      child.kill();
      if (error) reject(error);
      else resolve(move || "");
    };
    const timer = setTimeout(() => finish(new Error("Texel timed out")), movetimeMs + 5_000);
    child.on("error", (error: Error) => finish(error));
    child.on("exit", () => finish(new Error("Texel exited without a move")));
    child.stdin.on("error", () => undefined);
    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const match = buffer.match(/^bestmove\s+(\S+)/m);
      if (match) finish(null, match[1]);
    });
    const commands = [
      "uci",
      "setoption name Threads value 1",
      "setoption name Hash value 16",
      elo === null ? "setoption name UCI_LimitStrength value false" : "setoption name UCI_LimitStrength value true",
      ...(elo === null ? [] : [`setoption name UCI_Elo value ${elo}`]),
      "isready",
      "ucinewgame",
      `position fen ${fen}`,
      `go movetime ${movetimeMs}`,
    ];
    child.stdin.write(`${commands.join("\n")}\n`);
  });
}

async function acquire(name: "play" | "bots") {
  const pool = pools()[name];
  if (pool.running < pool.limit) {
    pool.running += 1;
    return;
  }
  if (name === "play") throw new TexelBusyError();
  await new Promise<void>((resolve) => pool.waiters.push(resolve));
  // The releasing search handed its slot straight over; running is unchanged.
}

function release(name: "play" | "bots") {
  const pool = pools()[name];
  const next = pool.waiters.shift();
  if (next) next();
  else pool.running = Math.max(0, pool.running - 1);
}

/**
 * Best move in UCI form ("e2e4", "e7e8q"). `elo` null = full strength,
 * otherwise Texel's UCI_Elo (it accepts roughly -625 to 2540).
 */
export async function texelBestMove(input: { fen: string; elo: number | null; movetimeMs: number; pool: "play" | "bots" }) {
  await acquire(input.pool);
  try {
    return await searchTexel(input.fen, input.elo, input.movetimeMs);
  } finally {
    release(input.pool);
  }
}
