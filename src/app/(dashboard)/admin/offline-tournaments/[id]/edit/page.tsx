import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import TournamentForm from "@/components/offlineTournaments/TournamentForm";
import { getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { getTournamentForAdmin } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";

export default async function EditOfflineTournamentPage({ params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("edit"))) redirect("/dashboard?restricted=1");
  const t = await getTournamentForAdmin(params.id);
  if (!t) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href={`/admin/offline-tournaments/${t.id}`} className="inline-flex items-center gap-1 text-sm font-bold text-brand hover:underline">
        <ArrowLeft size={15} /> {t.title}
      </Link>
      <h1 className="text-2xl font-black text-brand-900">Edit tournament</h1>
      <TournamentForm
        id={t.id}
        seatsTaken={t.seatsTaken}
        initial={{
          title: t.title,
          tagline: t.tagline,
          date: t.date,
          reportingTime: t.reportingTime,
          venue: t.venue,
          venueMapUrl: t.venueMapUrl,
          description: t.description,
          posterUrl: t.posterUrl,
          seats: t.seats,
          entryFee: t.entryFee,
          upiId: t.upiId,
          upiName: t.upiName,
          categories: t.categories,
          lunchOptions: t.lunchOptions,
          branchOptions: t.branchOptions,
          dobMode: t.dobMode,
          fideIdMode: t.fideIdMode,
          fideRatingMode: t.fideRatingMode,
          categoryMode: t.categoryMode,
          lunchMode: t.lunchMode,
          branchMode: t.branchMode,
          emailMode: t.emailMode,
          screenshotMode: t.screenshotMode,
          questions: t.questions,
          whatsappGroupLink: t.whatsappGroupLink,
          confirmationMessage: t.confirmationMessage,
          notifyEmails: t.notifyEmails,
          status: t.status,
          closesAt: t.closesAt,
        }}
      />
    </div>
  );
}
