import { NextResponse } from "next/server";
import { validateRegistration } from "@/lib/offlineTournaments/config";
import { sendResubmittedMessages } from "@/lib/offlineTournaments/messages";
import { removeScreenshot, saveScreenshot, ScreenshotError, type StoredScreenshot } from "@/lib/offlineTournaments/screenshotFiles";
import { DuplicateRegistrationError, EditLinkError, getRegistrationForEdit, resubmitRegistration } from "@/lib/offlineTournaments/service";
import { consumeRateLimit, getClientIp, jsonRateLimitHeaders } from "@/lib/requestSecurity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A player sends their form again from the private link in the rejection
 * email. Same checks as registering; the payment goes back to "to check" and
 * the organisers are asked to verify again.
 */
export async function POST(req: Request) {
  let stored: StoredScreenshot | null = null;
  try {
    const ip = getClientIp(req.headers);
    const limit = consumeRateLimit(`offline-tournament-resubmit:ip:${ip}`, 12, 15 * 60 * 1000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429, headers: jsonRateLimitHeaders(limit) });
    const form = await req.formData().catch(() => null);
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(form?.get("payload") || "{}"));
    } catch {
      return NextResponse.json({ error: "Please fill in the form and try again." }, { status: 400 });
    }
    const token = String(payload.token || "");
    const found = await getRegistrationForEdit(token);
    if (!found) return NextResponse.json({ error: "This link has expired or was already used. Please contact the organisers." }, { status: 410 });
    const { event } = found;

    const checked = validateRegistration(event, payload);
    if (!checked.ok) return NextResponse.json({ error: checked.error, field: checked.field }, { status: 400 });
    const file = form?.get("screenshot");
    const hasFile = file instanceof File && file.size > 0;
    if (event.entryFee > 0 && event.screenshotMode === "required" && !hasFile && !found.registration.screenshot) {
      return NextResponse.json({ error: "Please upload the screenshot of your UPI payment.", field: "screenshot" }, { status: 400 });
    }
    if (hasFile) stored = await saveScreenshot(file as File);

    const { event: fresh, registration } = await resubmitRegistration({ token, values: checked.values, screenshot: stored, ip, userAgent: String(req.headers.get("user-agent") || "") });
    stored = null;
    const messages = fresh ? await sendResubmittedMessages(fresh, registration).catch(() => null) : null;
    return NextResponse.json({ ok: true, regNo: registration.regNo, name: registration.name, email: registration.email, whatsappGroupLink: "", emailSent: Boolean(messages?.participantEmail), whatsappSent: false, confirmed: false });
  } catch (error) {
    if (stored) await removeScreenshot(stored.storedName);
    if (error instanceof ScreenshotError) return NextResponse.json({ error: error.message, field: "screenshot" }, { status: 400 });
    if (error instanceof DuplicateRegistrationError) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof EditLinkError) return NextResponse.json({ error: error.message }, { status: 410 });
    console.error("[offline-tournaments] resubmit failed", error);
    return NextResponse.json({ error: "Could not send your form. Please try again." }, { status: 500 });
  }
}
