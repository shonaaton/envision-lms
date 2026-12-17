import { NextResponse } from "next/server";
import { validateRegistration } from "@/lib/offlineTournaments/config";
import { sendRegistrationMessages } from "@/lib/offlineTournaments/messages";
import { removeScreenshot, saveScreenshot, ScreenshotError, type StoredScreenshot } from "@/lib/offlineTournaments/screenshotFiles";
import { DuplicateRegistrationError, SeatError, getPublicTournament, registerPlayer } from "@/lib/offlineTournaments/service";
import { consumeRateLimit, getClientIp, jsonRateLimitHeaders } from "@/lib/requestSecurity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * "Register" on /offline-tournaments/[slug]. Multipart: `payload` (JSON of the
 * form) and `screenshot` (the UPI payment proof, required when there is an
 * entry fee, 3 MB max). Takes a seat atomically, then sends the confirmation
 * email + WhatsApp and the organisers' notice.
 */
export async function POST(req: Request) {
  let stored: StoredScreenshot | null = null;
  try {
    const ip = getClientIp(req.headers);
    const limit = consumeRateLimit(`offline-tournament-register:ip:${ip}`, 12, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429, headers: jsonRateLimitHeaders(limit) });
    }
    const form = await req.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "Please fill in the form and try again." }, { status: 400 });
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(form.get("payload") || "{}"));
    } catch {
      return NextResponse.json({ error: "Please fill in the form and try again." }, { status: 400 });
    }
    // A filled honeypot is a bot: answer like a success so it stops.
    if (payload.website) return NextResponse.json({ ok: true });

    const event = await getPublicTournament(String(payload.slug || ""));
    if (!event) return NextResponse.json({ error: "This tournament was not found." }, { status: 404 });
    if (event.state === "full") return NextResponse.json({ error: "Sorry, all seats are filled and registration is closed." }, { status: 410 });
    if (event.state !== "open") return NextResponse.json({ error: "Registration for this tournament is closed." }, { status: 410 });

    const checked = validateRegistration(event, payload);
    if (!checked.ok) return NextResponse.json({ error: checked.error, field: checked.field }, { status: 400 });

    const file = form.get("screenshot");
    const hasFile = file instanceof File && file.size > 0;
    if (event.entryFee > 0 && event.screenshotMode === "required" && !hasFile) {
      return NextResponse.json({ error: "Please upload the screenshot of your UPI payment.", field: "screenshot" }, { status: 400 });
    }
    if (hasFile) stored = await saveScreenshot(file as File);

    const { tournament, registration } = await registerPlayer({
      tournamentId: event.id,
      values: checked.values,
      screenshot: stored,
      entryFee: event.entryFee,
      ip,
      userAgent: String(req.headers.get("user-agent") || ""),
    });
    stored = null; // owned by the registration now

    // The full event (with the group link and notes) for the messages.
    const { getTournamentForAdmin } = await import("@/lib/offlineTournaments/service");
    const full = (await getTournamentForAdmin(tournament.id)) || tournament;
    const messages = await sendRegistrationMessages(full, registration).catch((error) => {
      console.error("[offline-tournaments] messages failed", error);
      return null;
    });

    return NextResponse.json({
      ok: true,
      regNo: registration.regNo,
      name: registration.name,
      email: registration.email,
      // Paid entries see the group link only once the payment is verified (in the confirmation email).
      confirmed: registration.paymentStatus === "not_needed",
      whatsappGroupLink: registration.paymentStatus === "not_needed" ? full.whatsappGroupLink : "",
      emailSent: Boolean(messages?.participantEmail),
      whatsappSent: Boolean(messages?.participantWhatsApp),
    });
  } catch (error: any) {
    if (stored) await removeScreenshot(stored.storedName);
    if (error instanceof ScreenshotError) return NextResponse.json({ error: error.message, field: "screenshot" }, { status: 400 });
    if (error instanceof SeatError) return NextResponse.json({ error: error.message }, { status: 410 });
    if (error instanceof DuplicateRegistrationError) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("[offline-tournaments] registration failed", error);
    return NextResponse.json({ error: "Could not complete your registration. Please try again." }, { status: 500 });
  }
}
