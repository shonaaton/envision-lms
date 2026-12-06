import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import TournamentBotsClient from "@/components/tournaments/TournamentBotsClient";

export const dynamic = "force-dynamic";

export default async function TournamentBotsPage() {
  // Gated here, not only in a layout: Next renders the page alongside its layout.
  const session = await auth();
  if ((session?.user as any)?.role !== "admin") redirect("/dashboard");
  return <TournamentBotsClient />;
}
