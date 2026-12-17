import { notFound, redirect } from "next/navigation";
import ParticipantsClient from "@/components/offlineTournaments/ParticipantsClient";
import { auth } from "@/lib/auth";
import { getFeaturePermissionState } from "@/lib/featureAccess";
import { getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { getTournamentForAdmin, listRegistrations, publicRegistrationUrl } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";

export default async function OfflineTournamentPage({ params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("view"))) redirect("/dashboard?restricted=1");
  const tournament = await getTournamentForAdmin(params.id);
  if (!tournament) notFound();
  const session = await auth();
  const can = await getFeaturePermissionState("offlineTournaments", session?.user as any, ["edit", "delete", "approve", "export"]);
  return (
    <ParticipantsClient
      tournament={tournament}
      initialRegistrations={await listRegistrations(params.id)}
      publicUrl={publicRegistrationUrl(tournament.slug)}
      can={can}
    />
  );
}
