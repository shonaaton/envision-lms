import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, MapPin, Plus, Users } from "lucide-react";
import { getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { formatEventDate } from "@/lib/offlineTournaments/config";
import { listTournamentsForAdmin } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";

const STATE_STYLE: Record<string, { label: string; className: string }> = {
  open: { label: "Taking registrations", className: "bg-emerald-100 text-emerald-800" },
  full: { label: "Full", className: "bg-amber-100 text-amber-800" },
  closed: { label: "Closed", className: "bg-rose-100 text-rose-700" },
  draft: { label: "Draft", className: "bg-slate-100 text-slate-700" },
};

export default async function OfflineTournamentsPage() {
  if (!(await getOfflineTournamentActor("view"))) redirect("/dashboard?restricted=1");
  const tournaments = await listTournamentsForAdmin();
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-brand-900">Offline Tournaments</h1>
          <p className="text-sm text-slate-600">In-venue events: seats, entry fee, the public registration link and the participants list.</p>
        </div>
        <Link href="/admin/offline-tournaments/new" className="btn-primary inline-flex items-center gap-2">
          <Plus size={16} /> Create tournament
        </Link>
      </div>
      {!tournaments.length ? (
        <div className="card p-8 text-center text-sm text-slate-600">No offline tournaments yet. Create one to get its registration link.</div>
      ) : (
        <div className="grid gap-3">
          {tournaments.map((item) => {
            const state = STATE_STYLE[item.state] || STATE_STYLE.draft;
            return (
              <Link key={item.id} href={`/admin/offline-tournaments/${item.id}`} className="card card-hover flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-black text-brand-900">{item.title}</h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${state.className}`}>{state.label}</span>
                  </div>
                  <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1"><CalendarDays size={14} /> {formatEventDate(item.date)}</span>
                    {item.venue ? <span className="inline-flex items-center gap-1"><MapPin size={14} /> {item.venue}</span> : null}
                  </p>
                </div>
                <div className="text-right">
                  <p className="inline-flex items-center gap-1 text-lg font-black text-brand"><Users size={17} /> {item.seatsTaken} / {item.seats}</p>
                  <p className="text-xs text-slate-500">{item.entryFee > 0 ? `₹${item.entryFee} entry` : "Free entry"}</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
