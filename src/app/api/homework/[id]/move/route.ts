import { NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Homework } from "@/models/Homework";
import { canStudentAccessHomework } from "@/lib/homeworkAccess";
import { isPgnQuiz } from "@/lib/homeworkAnswerKey";
import { judgePuzzleMove, parsePgnPuzzle } from "@/lib/pgnPuzzle";

export const dynamic = "force-dynamic";

/**
 * Judges one move on a PGN homework board, or gives a hint for it, so the
 * solution never reaches the page. Nothing is stored: the board keeps its own
 * place in the line and its counts, and sends them when the homework is submitted.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const activityId = String(body?.activityId || "");
  const itemId = String(body?.itemId || "");
  const ply = Number(body?.ply);
  // The student moves first and every reply is played for them, so their turns are the even plies.
  if (!isValidObjectId(params.id) || !isValidObjectId(activityId) || !itemId || !Number.isInteger(ply) || ply < 0 || ply % 2) {
    return NextResponse.json({ error: "Invalid move" }, { status: 400 });
  }

  await dbConnect();
  const hw: any = await Homework.findById(params.id)
    .select({ classroom: 1, assignedStudents: 1, assignedBatches: 1, assignAllStudents: 1, createdAt: 1, activities: { $elemMatch: { _id: activityId } } })
    .lean();
  if (!hw) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if ((session.user as any).role === "student" && !(await canStudentAccessHomework(hw, (session.user as any).id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const activity = hw.activities?.[0];
  const item = isPgnQuiz(activity) ? (activity.items || []).find((entry: any) => String(entry.id) === itemId) : null;
  if (!item) return NextResponse.json({ error: "Position not found" }, { status: 404 });

  const puzzle = parsePgnPuzzle(String(item.pgn || ""));
  if (ply >= puzzle.moves.length) return NextResponse.json({ error: "This position is already solved" }, { status: 409 });
  if (body.hint === true) return NextResponse.json({ hint: puzzle.moves[ply].san });
  return NextResponse.json(judgePuzzleMove(puzzle, ply, {
    from: String(body.from || ""),
    to: String(body.to || ""),
    promotion: /^[qrbn]$/.test(String(body.promotion || "")) ? String(body.promotion) : undefined,
  }));
}
