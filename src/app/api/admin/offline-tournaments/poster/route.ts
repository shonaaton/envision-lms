import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { forbidden, getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { extensionForImageType, saveUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;

/** The event poster for an offline tournament: public, served from /uploads/events/<file>. */
export async function POST(req: Request) {
  if (!(await getOfflineTournamentActor("edit")) && !(await getOfflineTournamentActor("create"))) return forbidden();
  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
  const extension = extensionForImageType(file.type);
  if (!extension) return NextResponse.json({ error: "Use a JPG, PNG, WEBP or GIF image." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Keep the poster under 5 MB." }, { status: 400 });
  const filename = `poster-${Date.now()}-${randomBytes(4).toString("hex")}${extension}`;
  const posterUrl = await saveUpload("events", filename, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ posterUrl });
}
