/**
 * The bots' health guard: if they strain the server, they ease off, then stop.
 *
 * Measured every few seconds by the bot sweeper:
 *  - load per CPU (1-minute load average / cores);
 *  - event-loop delay p99 (a blocked loop delays every student's move);
 *  - how long a bot took to choose a move (p90 of the recent ones), which
 *    grows when Texel searches queue up.
 *
 * Soft strain, held for SOFT_HOLD_MS: bots go to "fast" mode (shorter searches,
 * Rookie on the one-ply heuristic). Hard strain, held for HARD_HOLD_MS: bots are
 * paused (they finish their games, take no new ones) and admins are told. An
 * automatic pause lifts after RESUME_AFTER_MS healthy; a pause or stop an admin
 * made never lifts by itself.
 *
 * nextHealthState is pure (health.test.ts); sampling lives below it.
 */

export const HEALTH_LIMITS = {
  softLoadPerCpu: 1.2,
  hardLoadPerCpu: 1.8,
  hardLoopP99Ms: 500,
  softEngineMs: 3_000,
  hardEngineMs: 8_000,
  SOFT_HOLD_MS: 30_000,
  HARD_HOLD_MS: 60_000,
  RESUME_AFTER_MS: 10 * 60_000,
};

export type HealthSample = { at: number; loadPerCpu: number; loopP99Ms: number; engineP90Ms: number };

export type HealthState = {
  softSince: number | null;
  hardSince: number | null;
  healthySince: number | null;
  fast: boolean;
  last: HealthSample | null;
};

export const INITIAL_HEALTH: HealthState = { softSince: null, hardSince: null, healthySince: null, fast: false, last: null };

export type HealthAction = { type: "pause"; reason: string } | { type: "resume" } | null;

export function strainOf(sample: HealthSample, limits = HEALTH_LIMITS) {
  const hard: string[] = [];
  const soft: string[] = [];
  if (sample.loadPerCpu > limits.hardLoadPerCpu) hard.push(`load ${sample.loadPerCpu.toFixed(2)} per CPU`);
  else if (sample.loadPerCpu > limits.softLoadPerCpu) soft.push(`load ${sample.loadPerCpu.toFixed(2)} per CPU`);
  if (sample.loopP99Ms > limits.hardLoopP99Ms) hard.push(`event loop p99 ${Math.round(sample.loopP99Ms)} ms`);
  if (sample.engineP90Ms > limits.hardEngineMs) hard.push(`bot moves taking ${Math.round(sample.engineP90Ms)} ms`);
  else if (sample.engineP90Ms > limits.softEngineMs) soft.push(`bot moves taking ${Math.round(sample.engineP90Ms)} ms`);
  return { hard, soft };
}

export function nextHealthState(
  previous: HealthState,
  sample: HealthSample,
  control: { mode: "on" | "paused" | "stopped"; auto: boolean },
  limits = HEALTH_LIMITS
): { state: HealthState; action: HealthAction } {
  const now = sample.at;
  const { hard, soft } = strainOf(sample, limits);
  const strained = hard.length > 0 || soft.length > 0;
  const state: HealthState = {
    hardSince: hard.length ? previous.hardSince ?? now : null,
    softSince: strained ? previous.softSince ?? now : null,
    healthySince: strained ? null : previous.healthySince ?? now,
    fast: previous.fast,
    last: sample,
  };
  state.fast = state.softSince !== null && now - state.softSince >= limits.SOFT_HOLD_MS;

  let action: HealthAction = null;
  if (control.mode === "on" && state.hardSince !== null && now - state.hardSince >= limits.HARD_HOLD_MS) {
    action = { type: "pause", reason: `Server under strain for ${Math.round((now - state.hardSince) / 1000)} s: ${hard.join(", ")}` };
  } else if (
    control.mode === "paused" &&
    control.auto &&
    state.healthySince !== null &&
    now - state.healthySince >= limits.RESUME_AFTER_MS
  ) {
    action = { type: "resume" };
  }
  return { state, action };
}

/* ------------------------------------------------------------------ */
/* Sampling (Node only)                                                */
/* ------------------------------------------------------------------ */

// Lazily loaded: reachable from instrumentation.ts, which is also compiled for Edge.
const nodeRequire = (name: string) => eval("require")(name);

declare global {
  // eslint-disable-next-line no-var
  var _botHealth: { histogram?: any; engineMs: number[]; state: HealthState } | undefined;
}

function store() {
  return (globalThis._botHealth ??= { engineMs: [], state: INITIAL_HEALTH });
}

/** The driver reports how long each bot took to choose a move. */
export function recordEngineMs(ms: number) {
  const list = store().engineMs;
  list.push(ms);
  if (list.length > 30) list.splice(0, list.length - 30);
}

function p90(values: number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))];
}

export function sampleHealth(now = Date.now()): HealthSample {
  const s = store();
  let loadPerCpu = 0;
  let loopP99Ms = 0;
  try {
    const os = nodeRequire("os");
    loadPerCpu = Number(os.loadavg()[0] || 0) / Math.max(1, os.cpus().length);
    if (!s.histogram) {
      s.histogram = nodeRequire("perf_hooks").monitorEventLoopDelay({ resolution: 20 });
      s.histogram.enable();
    }
    loopP99Ms = Number(s.histogram.percentile(99) || 0) / 1e6;
    s.histogram.reset();
  } catch {
    // Sampling is best effort; with no numbers the guard simply sees no strain.
  }
  return { at: now, loadPerCpu, loopP99Ms, engineP90Ms: p90(s.engineMs) };
}

export function currentHealth() {
  return store().state;
}

export function setHealthState(state: HealthState) {
  store().state = state;
}

/** Fast mode: set by the guard under soft strain. */
export function botsFastMode() {
  return store().state.fast;
}
