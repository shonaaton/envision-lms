import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import { whatsappSession } from "@/lib/whatsappAccess";
import { submitLibraryTemplate } from "@/lib/whatsappTemplateLibrary";

export const dynamic = "force-dynamic";
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await whatsappSession("manage");
  if (!user || user.role === "instructor") return NextResponse.json({ error: "You need WhatsApp management access." }, { status: 403 });
  if (!Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: "Invalid draft." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  await dbConnect();
  const result = await submitLibraryTemplate(params.id, Number(body.revision), user.id);
  if (!result.ok) return NextResponse.json({ error: result.error, ...(result.uncertain !== undefined ? { uncertain: result.uncertain } : {}) }, { status: result.status });
  return NextResponse.json({ ok: true, template: result.template, message: "Submitted to Meta. Approval status will update after review." });
}
