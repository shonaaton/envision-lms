import { notFound, redirect } from "next/navigation";
import { redirectToLogin } from "@/lib/redirectToLogin";
import { auth } from "@/lib/auth";
import { resolveAuthorizedChessStudent } from "@/lib/chess/access";
import { loadReviewGame } from "@/lib/chess/reviewStore";
import { GameReviewClient } from "@/components/chess/GameReviewClient";

export const dynamic = "force-dynamic";

/** Chess.com-style Game Review for one imported game. Students, their coaches and admins. */
export default async function GameReviewPage({ params, searchParams }: { params: { gameId: string }; searchParams: { studentId?: string } }) {
  const session = await auth();
  if (!session?.user) redirectToLogin();
  const role = (session.user as any).role;
  const access = await resolveAuthorizedChessStudent(role === "student" ? null : searchParams.studentId, "games");
  if (!access) redirect("/dashboard?restricted=1");
  const game = await loadReviewGame(access.studentId, params.gameId);
  if (!game) notFound();
  const backHref =
    role === "student" ? "/chess-profile"
      : role === "instructor" ? `/instructor/students?studentId=${access.studentId}`
        : `/admin/player-analytics?studentId=${access.studentId}`;
  return <GameReviewClient game={game} backHref={backHref} studentId={role === "student" ? undefined : access.studentId} />;
}
