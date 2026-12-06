import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { TournamentGame } from "@/models/TournamentGame";
import { TOURNAMENT_BOTS, engineLabel } from "@/lib/tournament/bots/roster";
import { botPlayerKey } from "@/lib/tournament/bots/keys";
import { botDisplayName, refreshBotControl, setBotMode } from "@/lib/tournament/bots/control";
import { botDriverStatus, resignAllBotGames } from "@/lib/tournament/bots/driver";
import { HEALTH_LIMITS } from "@/lib/tournament/bots/health";
import { texelInstalled } from "@/lib/engine/texel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

async function requireAdmin() {
  const session = await auth();
  if (!session?.user || (session.user as any).role !== "admin") return null;
  return session;
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await dbConnect();
  const control = await refreshBotControl();
  const since = new Date(Date.now() - 30 * DAY_MS);

  const bots = await Promise.all(
    TOURNAMENT_BOTS.map(async (bot) => {
      const username = control.usernames[bot.id] || "";
      const key = username ? botPlayerKey(username) : "";
      if (!key) return { ...bot, displayName: botDisplayName(bot), username, engineLabel: engineLabel(bot), live: 0, wins: 0, draws: 0, losses: 0 };
      const [live, finished] = await Promise.all([
        TournamentGame.countDocuments({ status: "active", $or: [{ whiteKey: key }, { blackKey: key }] }),
        TournamentGame.find(
          { status: "completed", termination: { $ne: "bye" }, endedAt: { $gte: since }, $or: [{ whiteKey: key }, { blackKey: key }] },
          "result winnerKey"
        ).lean(),
      ]);
      let wins = 0;
      let draws = 0;
      let losses = 0;
      for (const game of finished as any[]) {
        if (game.result === "1/2-1/2") draws += 1;
        else if (game.winnerKey === key) wins += 1;
        else losses += 1;
      }
      return { ...bot, displayName: botDisplayName(bot), username, engineLabel: engineLabel(bot), live, wins, draws, losses };
    })
  );

  const status = botDriverStatus();
  return NextResponse.json(
    {
      control: { mode: control.mode, auto: control.auto, reason: control.reason, changedAt: control.changedAt, changedByName: control.changedByName },
      bots,
      health: { ...status.health, fast: status.fast, inFlight: status.inFlight, limits: HEALTH_LIMITS },
      texelInstalled: texelInstalled(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** `{ action: "on" | "pause" | "stop" }` */
export async function POST(req: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await dbConnect();
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || "");
  const byId = String((session.user as any).id || "");
  const byName = String((session.user as any).name || "Admin");

  if (action === "on") {
    await setBotMode({ mode: "on", auto: false, reason: "Switched on by an admin.", byId, byName });
    return NextResponse.json({ ok: true });
  }
  if (action === "pause") {
    await setBotMode({ mode: "paused", auto: false, reason: "Paused by an admin.", byId, byName });
    return NextResponse.json({ ok: true });
  }
  if (action === "stop") {
    await setBotMode({ mode: "stopped", auto: false, reason: "Stopped by an admin: live bot games resigned.", byId, byName });
    const resigned = await resignAllBotGames();
    return NextResponse.json({ ok: true, resigned });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
