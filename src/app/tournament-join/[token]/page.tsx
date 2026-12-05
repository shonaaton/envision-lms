import { dbConnect } from "@/lib/db";
import { Tournament } from "@/models/Tournament";
import { randomUUID } from "crypto";
import { notFound, redirect } from "next/navigation";
import Script from "next/script";
import { CalendarClock, Clock3, Swords, Trophy, Users } from "lucide-react";
import { cookies } from "next/headers";
import { getTournamentGuestUsername } from "@/lib/tournamentGuests";
import { getTurnstileSiteKey } from "@/lib/humanVerification";
import { formatAcademyDateTime } from "@/lib/academyTime";
import { isFinishedStatus, isPlayingStatus } from "@/lib/tournamentEngine";
import { tournamentRuleSections } from "@/lib/tournament/rules";
import { lateEntryOpen } from "@/lib/tournament/lichessRules";
import { formatTimeControl, resolveTimeControl } from "@/lib/tournament/timeControl";
import { GuestRegistrationForm } from "./GuestRegistrationForm";
import { academyLogoUrl } from "@/lib/branding";

export const dynamic = "force-dynamic";

/** Why a new guest cannot register right now, or "" when they can. */
function registrationClosedMessage(tournament: any) {
  const expiresAt = tournament.externalInvite?.expiresAt;
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return "Registration has closed.";
  if (isFinishedStatus(tournament.status) || tournament.status === "cancelled") return "This tournament is over.";
  if (tournament.type === "arena" && tournament.arenaEndsAt && new Date(tournament.arenaEndsAt).getTime() <= Date.now()) return "This tournament is over.";
  if (isPlayingStatus(tournament.status) && !lateEntryOpen(tournament)) return "The tournament has started and late entry is closed.";
  return "";
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">
        <span className="text-accent" aria-hidden>
          {icon}
        </span>
        {label}
      </div>
      <div className="mt-0.5 font-semibold text-white">{value}</div>
    </div>
  );
}

export default async function ExternalTournamentJoinPage({ params }: { params: { token: string } }) {
  await dbConnect();
  const tournament: any = await Tournament.findOne({ "externalInvite.enabled": true, "externalInvite.token": params.token })
    .select("-adminActions -chatMessages -roundsData -standings -finalSnapshot")
    .lean();
  if (!tournament) notFound();

  const cookieStore = await cookies();
  const joinedGuest = getTournamentGuestUsername(cookieStore, params.token);
  if (
    joinedGuest &&
    (tournament.externalParticipants || []).some((player: any) => String(player.username || "").toLowerCase() === joinedGuest.toLowerCase())
  ) {
    redirect(`/tournament-join/${params.token}/play`);
  }

  const turnstileSiteKey = getTurnstileSiteKey();
  const playerCount = (tournament.participants?.length || 0) + (tournament.externalParticipants?.length || 0);
  const closed = registrationClosedMessage(tournament);
  const live = isPlayingStatus(tournament.status);

  return (
    <div className="relative min-h-screen overflow-hidden bg-brand-900 px-4 py-8 text-white sm:py-12">
      {turnstileSiteKey ? <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" /> : null}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(138,63,174,0.55),transparent_60%),radial-gradient(ellipse_at_bottom_right,rgba(253,231,90,0.12),transparent_55%)]" />
      <div aria-hidden className="tournament-checker pointer-events-none absolute inset-0 opacity-[0.05]" />
      <div className="relative mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={academyLogoUrl(600)} alt="Envision Chess Academy" className="h-12 w-auto" />
        </div>
        <div className="overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/40">
          <div className="relative overflow-hidden bg-gradient-to-br from-brand-700 via-brand-500 to-brand-400 px-5 py-6 sm:px-7">
            <div aria-hidden className="tournament-checker pointer-events-none absolute inset-0 opacity-[0.08]" />
            <div aria-hidden className="pointer-events-none absolute -right-4 -top-8 select-none text-[8rem] leading-none text-white/[0.07]">♚</div>
            <div className="relative">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-brand-900">
                <Trophy size={12} aria-hidden /> {live ? "Live tournament" : "Tournament invitation"}
              </p>
              <h1 className="mt-3 break-words text-2xl font-semibold leading-tight sm:text-3xl">{tournament.name}</h1>
              {tournament.description ? <p className="mt-1.5 text-sm text-white/75">{tournament.description}</p> : null}
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Fact icon={<CalendarClock size={13} />} label={live ? "Started" : "Starts"} value={`${formatAcademyDateTime(tournament.startAt)} IST`} />
                <Fact
                  icon={<Swords size={13} />}
                  label="Format"
                  value={tournament.type === "arena" ? `Arena, ${tournament.arenaDurationMinutes} min` : `Swiss, ${tournament.rounds} rounds`}
                />
                <Fact icon={<Clock3 size={13} />} label="Time control" value={formatTimeControl(resolveTimeControl(tournament))} />
                <Fact icon={<Users size={13} />} label="Players registered" value={String(playerCount)} />
              </div>
            </div>
          </div>
          <div className="bg-white p-5 text-slate-950 sm:p-7">
        {live && !closed ? (
          <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            The tournament is live. You can still join{tournament.type === "arena" ? " and start playing straight away." : " from the next round."}
          </p>
        ) : null}

        <GuestRegistrationForm
          token={params.token}
          accessMode={String(tournament.externalInvite?.accessMode || "private")}
          registrationKey={randomUUID()}
          turnstileSiteKey={turnstileSiteKey}
          rules={tournamentRuleSections(tournament)}
          registrationClosedMessage={closed}
        />
          </div>
        </div>
        <p className="mt-5 text-center text-xs text-white/50">Envision Chess Academy · Online chess coaching for every level</p>
      </div>
    </div>
  );
}
