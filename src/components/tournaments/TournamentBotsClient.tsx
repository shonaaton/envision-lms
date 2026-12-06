"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Bot, CirclePause, CirclePlay, Loader2, OctagonX } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type BotRow = {
  id: string;
  displayName: string;
  username: string;
  gender: "male" | "female";
  engineLabel: string;
  shownRating: number;
  role: "regular" | "standby";
  live: number;
  wins: number;
  draws: number;
  losses: number;
};

type Payload = {
  control: { mode: "on" | "paused" | "stopped"; auto: boolean; reason: string; changedAt: number | null; changedByName: string };
  bots: BotRow[];
  health: {
    fast: boolean;
    inFlight: number;
    last: { loadPerCpu: number; loopP99Ms: number; engineP90Ms: number; at: number } | null;
    limits: { softLoadPerCpu: number; hardLoadPerCpu: number; hardLoopP99Ms: number; softEngineMs: number; hardEngineMs: number };
  };
  texelInstalled: boolean;
};

const MODE_LABEL = { on: "Playing", paused: "Paused", stopped: "Stopped" } as const;
const MODE_STYLE = {
  on: "bg-emerald-50 text-emerald-700 border-emerald-200",
  paused: "bg-amber-50 text-amber-800 border-amber-200",
  stopped: "bg-red-50 text-red-700 border-red-200",
} as const;

function Meter({ label, value, unit, soft, hard }: { label: string; value: number; unit: string; soft?: number; hard: number }) {
  const level = value > hard ? "hard" : soft !== undefined && value > soft ? "soft" : "ok";
  return (
    <div className="rounded-lg border border-slate-100 p-3">
      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</div>
      <div
        className={cn(
          "mt-1 text-lg font-black tabular-nums",
          level === "hard" ? "text-red-600" : level === "soft" ? "text-amber-600" : "text-slate-900"
        )}
      >
        {unit === "" ? value.toFixed(2) : Math.round(value)}
        {unit && <span className="ml-0.5 text-xs font-bold text-slate-400">{unit}</span>}
      </div>
      <div className="text-[11px] text-slate-400">
        {soft !== undefined ? `eases off above ${soft}${unit}, ` : ""}pauses above {hard}
        {unit}
      </div>
    </div>
  );
}

export default function TournamentBotsClient() {
  const [data, setData] = useState<Payload | null>(null);
  const [busy, setBusy] = useState<string>("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/tournament-bots", { cache: "no-store" });
    if (response.ok) setData(await response.json());
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10_000);
    return () => clearInterval(timer);
  }, [load]);

  async function act(action: "on" | "pause" | "stop") {
    if (action === "stop" && !window.confirm("Stop the bots now? Every live bot game is resigned, so the student wins it.")) return;
    setBusy(action);
    try {
      const response = await fetch("/api/admin/tournament-bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error || "Could not change the bots.");
      toast.success(
        action === "on" ? "Bots are playing again." : action === "pause" ? "Bots paused: they finish their games and take no new ones." : `Bots stopped. ${body.resigned || 0} live game(s) resigned.`
      );
      await load();
    } catch (error: any) {
      toast.error(error?.message || "Could not change the bots.");
    } finally {
      setBusy("");
    }
  }

  const mode = data?.control.mode || "on";
  const last = data?.health.last;

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-brand/10 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand text-accent">
              <Bot size={22} />
            </span>
            <div>
              <h1 className="text-xl font-black text-slate-950">Tournament Bots</h1>
              <p className="text-sm text-slate-500">
                Five house players join every Arena and Swiss event. Two standbys step in when a student would sit out. Turn them off for one event
                with its &quot;Bots play&quot; switch.
              </p>
            </div>
          </div>
          {data && (
            <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-black", MODE_STYLE[mode])}>
              {MODE_LABEL[mode]}
              {data.control.auto && " (automatic)"}
            </span>
          )}
        </div>

        {data && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              {data.control.reason || "Playing."}
              {data.control.changedAt && (
                <span className="text-slate-400">
                  {" "}
                  · {data.control.changedByName || "System"}, {new Date(data.control.changedAt).toLocaleString()}
                </span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary h-10" disabled={mode === "on" || Boolean(busy)} onClick={() => act("on")}>
                {busy === "on" ? <Loader2 size={16} className="animate-spin" /> : <CirclePlay size={16} />} Switch on
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm font-bold text-amber-800 disabled:opacity-50"
                disabled={mode === "paused" || Boolean(busy)}
                onClick={() => act("pause")}
              >
                {busy === "pause" ? <Loader2 size={16} className="animate-spin" /> : <CirclePause size={16} />} Pause
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 text-sm font-bold text-red-700 disabled:opacity-50"
                disabled={mode === "stopped" || Boolean(busy)}
                onClick={() => act("stop")}
              >
                {busy === "stop" ? <Loader2 size={16} className="animate-spin" /> : <OctagonX size={16} />} Stop now
              </button>
            </div>
          </div>
        )}
      </section>

      {data && (
        <section className="rounded-lg border border-brand/10 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Activity size={18} className="text-brand" />
            <h2 className="text-base font-black text-slate-950">Server health</h2>
            {data.health.fast && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">Bots in fast mode</span>
            )}
            {!data.texelInstalled && (
              <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">Texel not installed: bots use the fallback</span>
            )}
          </div>
          {last ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Meter label="Load per CPU" value={last.loadPerCpu} unit="" soft={data.health.limits.softLoadPerCpu} hard={data.health.limits.hardLoadPerCpu} />
              <Meter label="Event loop p99" value={last.loopP99Ms} unit=" ms" hard={data.health.limits.hardLoopP99Ms} />
              <Meter label="Bot move time p90" value={last.engineP90Ms} unit=" ms" soft={data.health.limits.softEngineMs} hard={data.health.limits.hardEngineMs} />
            </div>
          ) : (
            <p className="text-sm text-slate-500">No sample yet. The guard measures every 10 seconds.</p>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Strain held for 30 s makes the bots think less. Hard strain held for 60 s pauses them and notifies admins; an automatic pause lifts after 10
            healthy minutes. A pause or stop made here never lifts by itself.
          </p>
        </section>
      )}

      <section className="overflow-hidden rounded-lg border border-brand/10 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-base font-black text-slate-950">House players</h2>
        </div>
        {!data ? (
          <div className="p-5 text-sm text-slate-500">Loading...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">Player</th>
                  <th className="px-4 py-2">User ID</th>
                  <th className="px-4 py-2">Engine</th>
                  <th className="px-4 py-2">Role</th>
                  <th className="px-4 py-2 text-right">Live</th>
                  <th className="px-4 py-2 text-right">W / D / L (30 days)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.bots.map((bot) => (
                  <tr key={bot.id}>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      {bot.displayName}
                      <span className="ml-1.5 text-xs font-normal text-slate-400">{bot.gender === "female" ? "girl" : "boy"}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{bot.username || "resolving..."}</td>
                    <td className="px-4 py-2.5 text-slate-700">{bot.engineLabel}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-bold",
                          bot.role === "regular" ? "bg-brand/10 text-brand" : "bg-slate-100 text-slate-600"
                        )}
                      >
                        {bot.role === "regular" ? "Joins every event" : "Standby"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{bot.live}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                      {bot.wins} / {bot.draws} / {bot.losses}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
