import { isValidTimeZone } from "@/lib/localTime/studentTimeZone";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { dbConnect } from "@/lib/db";
import { leadChannel, sanitizeLeadSource } from "@/lib/leadSource";
import { ONLINE_INTEREST } from "@/lib/contactEnquiries";
import { DEMO_REQUEST_KIND, demoLeadTier } from "@/lib/demoRequest";
import { announceDemoRequest } from "@/lib/demoRequestLead";
import { exactNationalNumber } from "@/lib/phoneCountryCodes";
import { REGISTER_LEAD_ENTRY, registerCodeReference } from "@/lib/registerLead";
import { consumeRateLimit, getClientIp, jsonRateLimitHeaders } from "@/lib/requestSecurity";
import { registerStartSchema } from "@/lib/validation";
import { issueWhatsAppOtp, maskRecipient } from "@/lib/whatsappOtp";
import { ContactMessage } from "@/models/ContactMessage";
import { User } from "@/models/User";

export const dynamic = "force-dynamic";

/**
 * /register's "Verify and create account": saves the answers as a Demo Leads
 * CRM lead and sends the WhatsApp code. See src/lib/registerLead.ts.
 */
export async function POST(req: Request) {
  try {
    const limit = consumeRateLimit(`register-start:ip:${getClientIp(req.headers)}`, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a few minutes and try again." },
        { status: 429, headers: jsonRateLimitHeaders(limit) },
      );
    }

    const data = registerStartSchema.parse(await req.json());
    // A filled honeypot is a bot: answer as if all went well and drop it.
    if (data.website) return NextResponse.json({ ok: true, id: "", otpSent: false, dropped: true });

    await dbConnect();
    const email = data.email.toLowerCase();
    // Asked before the code goes out, so a family is not sent a code for an account it cannot make.
    if (await User.exists({ email })) {
      return NextResponse.json({ error: "This email already has an account. Please sign in instead." }, { status: 409 });
    }

    const phone = exactNationalNumber(data.phone, data.countryCode);
    const source = sanitizeLeadSource(data.source);
    const route = demoLeadTier(data);
    const now = new Date();
    const sameNumber = { kind: DEMO_REQUEST_KIND, countryCode: data.countryCode, phone };
    const existing: any = await ContactMessage.findOne(sameNumber).sort({ createdAt: -1 }).select("whatsappVerifiedAt announcedAt email").lean();

    let id: string;
    let isNewLead: boolean;
    if (existing && (existing.whatsappVerifiedAt || existing.announcedAt)) {
      // Already a lead (campaign form, hand-added, an earlier sign-up). One lead per
      // number: its owner, stage and answers stay; sales is told they came back.
      id = String(existing._id);
      isNewLead = false;
      await ContactMessage.updateOne(
        { _id: existing._id },
        {
          ...(existing.email ? {} : { $set: { email } }),
          // A new sign-up needs its own code: an earlier one's clearance never carries over.
          $unset: { registerVerifiedAt: 1, registerOtpFailedAt: 1 },
          $push: {
            leadLog: {
              kind: "note",
              text: `Started a demo account on /register for ${data.childName} (${email})`,
              byName: "System",
              at: now,
            },
          },
        },
      );
    } else {
      const fields = {
        kind: DEMO_REQUEST_KIND,
        awaitingCode: true,
        leadEntry: REGISTER_LEAD_ENTRY,
        name: data.parentName,
        email,
        countryCode: data.countryCode,
        phone,
        childName: data.childName,
        ageGroup: data.ageGroup,
        childLevel: data.childLevel,
        goal: data.goal,
        coachingFormat: data.coachingFormat,
        feeComfort: data.feeComfort,
        startTimeline: data.startTimeline,
        leadTier: route.tier,
        leadUrgent: route.urgent,
        parentConfirmedAt: now,
        interest: ONLINE_INTEREST,
        preferredTime: data.preferredTime || "",
        message: `Demo account sign-up · ${data.city}, ${data.country}`,
        sourcePath: data.sourcePath || "/register",
        ...(isValidTimeZone(data.timeZone) ? { timeZone: data.timeZone } : {}),
        leadSource: source,
        leadChannel: leadChannel(source),
      };
      const lead: any =
        (existing &&
          (await ContactMessage.findOneAndUpdate(
            { _id: existing._id, whatsappVerifiedAt: null, announcedAt: null },
            { $set: fields, $unset: { registerVerifiedAt: 1, registerOtpFailedAt: 1 } },
            { new: true },
          ))) ||
        (await ContactMessage.create(fields));
      id = String(lead._id);
      isNewLead = true;
    }

    const otp = await issueWhatsAppOtp({ reference: registerCodeReference(id), phone, countryCode: data.countryCode });
    if (otp.status === "throttled") {
      return NextResponse.json({ error: `Too many codes were sent to this number. Please try again in ${otp.retryInMinutes} minutes.` }, { status: 429 });
    }
    if (otp.status === "failed") {
      // As on the campaign form: a WhatsApp fault must not lose the family. The
      // lead goes to sales unverified and the account can still be made.
      console.error("[register] WhatsApp code not sent", otp.reason);
      await ContactMessage.updateOne(
        { _id: id },
        { $set: { registerOtpFailedAt: new Date(), ...(isNewLead ? { otpFailedAt: new Date() } : {}) }, ...(isNewLead ? { $unset: { awaitingCode: 1 } } : {}) },
      );
      if (isNewLead) void announceDemoRequest(id, req).catch((error) => console.error("[register] announce failed", error));
      return NextResponse.json({ ok: true, id, otpSent: false });
    }

    return NextResponse.json({ ok: true, id, otpSent: true, sentTo: maskRecipient(otp.recipient, data.countryCode), resendInSeconds: otp.resendInSeconds });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Please check the form and try again." }, { status: 400 });
    }
    console.error("[register] start failed", error);
    return NextResponse.json({ error: "Could not save your details. Please try again." }, { status: 500 });
  }
}
