import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Tournament } from "@/models/Tournament";
import { User } from "@/models/User";
import { cookies } from "next/headers";
import { getTournamentGuestUsername } from "@/lib/tournamentGuests";
import { playerKeyForExternal, playerKeyForUser, recalculateTournamentStandings, setTournamentPlayerState, syncArenaPairings } from "@/lib/tournamentEngine";
import { notifyAdmins } from "@/lib/tournamentNotifications";
import { sendTournamentRegistrationConfirmation } from "@/lib/tournamentReminders";
import { recordActivity } from "@/lib/activity";
import { lateEntryOpen } from "@/lib/tournament/lichessRules";
import { inactiveStudentMessage } from "@/lib/studentAccess";
import { emitTournamentUpdate } from "@/lib/tournamentSocketServer";
import { coachesCanPlay, isSwitchedStaffRole, memberCanPlayTournaments, roleCanPlayTournament, STAFF_WATCH_ONLY_MESSAGE, STUDENT_TOURNAMENT_BLOCKED_MESSAGE } from "@/lib/tournament/studentAccess";
import { forgetCachedTournaments } from "@/lib/popups/popupService";

export const dynamic = "force-dynamic";

function objectId(value: any) {
  return value?._id?.toString?.() ?? value?.toString?.() ?? "";
}

export async function POST(_: Request, { params }: { params: { id: string } }) {
  const session = await auth();
  await dbConnect();
  const tournament: any = await Tournament.findById(params.id);
  if (!tournament) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  if (["completed", "finished", "cancelled"].includes(String(tournament.status || ""))) {
    return NextResponse.json({ error: "This tournament is no longer joinable." }, { status: 400 });
  }
  const isPlaying = ["live", "playing"].includes(String(tournament.status || ""));
  // Players already in can always come back; only new entries are limited
  // (late-entry switch, and Lichess's Swiss round limit).
  const alreadyIn = session && (tournament.participants || []).some((player: any) => objectId(player) === String((session.user as any).id));
  if (!alreadyIn && !lateEntryOpen(tournament)) {
    return NextResponse.json(
      {
        error:
          tournament.lateJoiningAllowed === false
            ? "Late joining is disabled for this tournament."
            : "Entry is closed: new players can join a Swiss only until half of its rounds have started.",
      },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const guestToken = String(tournament.externalInvite?.token || "");
  const guestUsername = guestToken ? getTournamentGuestUsername(cookieStore, guestToken) : "";
  const guestJoined = guestUsername
    ? (tournament.externalParticipants || []).some((player: any) => String(player.username || "").toLowerCase() === guestUsername.toLowerCase())
    : false;

  let playerKey = "";
  // This route also brings a paused player back; only a first entry is a registration.
  let newlyRegistered = false;
  if (session) {
    const role = (session.user as any).role;
    const userId = String((session.user as any).id);
    if (role === "student") {
      const student = await User.findById(userId).select("role isActive").lean();
      if ((student as any)?.role !== "student" || (student as any)?.isActive === false) {
        return NextResponse.json({ error: inactiveStudentMessage }, { status: 403 });
      }
    }
    const eligible =
      role === "student" ||
      role === "admin" ||
      roleCanPlayTournament(role, tournament) ||
      tournament.access?.allActiveStudents ||
      (tournament.access?.users || []).map((id: any) => String(id)).includes(userId) ||
      (tournament.participants || []).some((player: any) => objectId(player) === userId);
    if (!eligible) return NextResponse.json({ error: "You are not eligible for this tournament." }, { status: 403 });
    // The tournament room is a dashboard page that sends anyone without
    // Tournaments view/join away; entering them would only get them paired
    // and forfeited (14 Nov 2026). See lib/tournament/studentAccess.ts.
    if (isSwitchedStaffRole(role) && !coachesCanPlay(tournament)) {
      return NextResponse.json({ error: STAFF_WATCH_ONLY_MESSAGE, code: "staff_watch_only" }, { status: 403 });
    }
    if (!(await memberCanPlayTournaments(session.user as any, tournament))) {
      return NextResponse.json({ error: STUDENT_TOURNAMENT_BLOCKED_MESSAGE, code: "tournaments_not_open" }, { status: 403 });
    }
    if (!(tournament.participants || []).some((player: any) => objectId(player) === userId)) {
      tournament.participants.push(userId);
      newlyRegistered = true;
    }
    playerKey = playerKeyForUser(userId);
  } else if (guestJoined) {
    playerKey = playerKeyForExternal(guestUsername);
  } else {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const queued = tournament.type === "arena" && isPlaying;
  setTournamentPlayerState(tournament, playerKey, queued ? "queued" : "joined");
  await recalculateTournamentStandings(tournament);
  tournament.adminActions = [...(tournament.adminActions || []), {
    actor: session ? (session.user as any).id : undefined,
    action: "participant.joined",
    note: session ? "Internal participant joined." : "External participant joined.",
    metadata: { playerKey },
    createdAt: new Date(),
  }];
  await tournament.save();
  if (newlyRegistered) forgetCachedTournaments();
  // The tournament document is saved above; pairing owns its own load and
  // save, so nothing here can overwrite what it commits.
  if (queued) await syncArenaPairings(String(tournament._id));
  if (session) {
    if (newlyRegistered) {
      void sendTournamentRegistrationConfirmation(tournament, { userId: String((session.user as any).id) });
    }
  } else {
    await notifyAdmins({
      type: "tournament.external_join",
      title: "External participant joined",
      message: `${guestUsername} joined ${tournament.name}.`,
      tournamentId: tournament._id.toString(),
      href: `/tournaments/${tournament._id}`,
    });
  }
  await recordActivity({
    actor: session ? (session.user as any).id : undefined,
    type: "tournament.joined",
    label: `${session ? "Internal" : "External"} participant joined ${tournament.name}`,
    entityType: "Tournament",
    entityId: tournament._id.toString(),
    metadata: { playerKey },
  });
  emitTournamentUpdate(tournament._id.toString(), "join");

  return NextResponse.json({ ok: true, registered: newlyRegistered });
}
