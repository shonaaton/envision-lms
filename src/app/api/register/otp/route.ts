import { isValidObjectId } from "mongoose";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/db";
import { DEMO_REQUEST_KIND } from "@/lib/demoRequest";
import { announceDemoRequest } from "@/lib/demoRequestLead";
import { registerCodeReference } from "@/lib/registerLead";
import { consumeRateLimit, getClientIp, jsonRateLimitHeaders } from "@/lib/requestSecurity";
import { issueWhatsAppOtp, verifyWhatsAppOtp } from "@/lib/whatsappOtp";
import { ContactMessage } from "@/models/ContactMessage";

export const dynamic = "force-dynamic";

/** Checks /register's WhatsApp code, or sends a fresh one. See src/lib/registerLead.ts. */
export async function POST(req: Request) {
  try {
    const limit = consumeRateLimit(`register-otp:ip:${getClientIp(req.headers)}`, 30, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429, headers: jsonRateLimitHeaders(limit) });
    }

    const body = await req.json().catch(() => ({}));
    const id = String(body?.id || "");
    if (!isValidObjectId(id)) return NextResponse.json({ error: "Please submit the form again." }, { status: 400 });

    await dbConnect();
    const lead: any = await ContactMessage.findOne({ _id: id, kind: DEMO_REQUEST_KIND }).select("phone countryCode whatsappVerifiedAt announcedAt").lean();
    if (!lead) return NextResponse.json({ error: "Please submit the form again." }, { status: 404 });
    const reference = registerCodeReference(id);

    if (body?.action === "resend") {
      const otp = await issueWhatsAppOtp({ reference, phone: lead.phone, countryCode: lead.countryCode });
      if (otp.status === "throttled") {
        return NextResponse.json({ error: `Too many codes were sent to this number. Please try again in ${otp.retryInMinutes} minutes.` }, { status: 429 });
      }
      if (otp.status === "failed") {
        console.error("[register] WhatsApp code not resent", otp.reason);
        const isNewLead = !lead.whatsappVerifiedAt && !lead.announcedAt;
        await ContactMessage.updateOne(
          { _id: id },
          { $set: { registerOtpFailedAt: new Date(), ...(isNewLead ? { otpFailedAt: new Date() } : {}) }, ...(isNewLead ? { $unset: { awaitingCode: 1 } } : {}) },
        );
        if (isNewLead) void announceDemoRequest(id, req).catch((error) => console.error("[register] announce failed", error));
        return NextResponse.json({ ok: true, otpSent: false });
      }
      return NextResponse.json({ ok: true, otpSent: true, resendInSeconds: otp.resendInSeconds });
    }

    const result = await verifyWhatsAppOtp({ reference, code: String(body?.code || "") });
    if (result.status === "expired") return NextResponse.json({ error: "This code has expired. Please ask for a new one." }, { status: 400 });
    if (result.status === "wrong") {
      const left = result.attemptsLeft === 1 ? "1 try" : `${result.attemptsLeft} tries`;
      return NextResponse.json({ error: `That code is not right. You have ${left} left.` }, { status: 400 });
    }

    const now = new Date();
    // A new lead becomes a submitted one here, exactly as the campaign form's code makes it.
    const firstVerification = !lead.whatsappVerifiedAt;
    await ContactMessage.updateOne(
      { _id: id },
      firstVerification ? { $set: { registerVerifiedAt: now, whatsappVerifiedAt: now }, $unset: { awaitingCode: 1 } } : { $set: { registerVerifiedAt: now } },
    );
    void announceDemoRequest(id, req).catch((error) => console.error("[register] announce failed", error));
    return NextResponse.json({ ok: true, verified: true });
  } catch (error) {
    console.error("[register] code check failed", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
