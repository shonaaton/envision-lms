import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canAccessFeature } from "@/lib/featureAccess";
import { dbConnect } from "@/lib/db";
import { Tournament } from "@/models/Tournament";
import { recordActivity } from "@/lib/activity";
import { stopTournamentSeries } from "@/lib/tournament/series";

export const dynamic = "force-dynamic";

/**
 * Stop a recurring tournament: no more events are created. Events that
 * already exist (up to 3 days ahead) stay; cancel or delete them on their own.
 */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const session = await auth();
  if (!session?.user || !(await canAccessFeature("tournaments", session.user as any, "create"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await dbConnect();
  const tournament: any = await Tournament.findById(params.id).select("name series").lean();
  if (!tournament?.series) return NextResponse.json({ error: "This tournament does not repeat." }, { status: 404 });
  const stopped = await stopTournamentSeries(tournament.series, String((session.user as any).id));
  if (!stopped) return NextResponse.json({ error: "This series has already stopped." }, { status: 409 });
  await recordActivity({
    actor: (session.user as any).id,
    type: "tournament.series_stopped",
    label: `Stopped repeating ${tournament.name}`,
    entityType: "Tournament",
    entityId: String(tournament._id),
    metadata: { seriesId: String(tournament.series) },
  });
  return NextResponse.json({ ok: true });
}
