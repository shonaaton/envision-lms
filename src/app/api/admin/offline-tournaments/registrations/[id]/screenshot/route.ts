import { getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { readScreenshot } from "@/lib/offlineTournaments/screenshotFiles";
import { getRegistrationScreenshot } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function contentDisposition(name: string) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** A player's payment screenshot, to staff with Offline Tournaments access only. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("view"))) return new Response("Forbidden", { status: 403 });
  const screenshot = await getRegistrationScreenshot(params.id);
  if (!screenshot) return new Response("Not found", { status: 404 });
  const data = await readScreenshot(screenshot.storedName);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": screenshot.mimeType || "application/octet-stream",
      "Content-Length": String(data.length),
      "Content-Disposition": contentDisposition(screenshot.name || "payment-screenshot"),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
    },
  });
}
