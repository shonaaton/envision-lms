import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import TournamentForm from "@/components/offlineTournaments/TournamentForm";
import { emptyTournament } from "@/lib/offlineTournaments/formDefaults";
import { getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { lastUsedPaymentAccount } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";

export default async function NewOfflineTournamentPage() {
  if (!(await getOfflineTournamentActor("create"))) redirect("/dashboard?restricted=1");
  const payment = await lastUsedPaymentAccount().catch(() => ({ upiId: "", upiName: "" }));
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/admin/offline-tournaments" className="inline-flex items-center gap-1 text-sm font-bold text-brand hover:underline">
        <ArrowLeft size={15} /> Offline Tournaments
      </Link>
      <h1 className="text-2xl font-black text-brand-900">Create an offline tournament</h1>
      <TournamentForm initial={emptyTournament(payment)} />
    </div>
  );
}
