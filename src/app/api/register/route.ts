import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";
import { dbConnect } from "@/lib/db";
import { User, createUserWithUsername } from "@/models/User";
import { registerSchema } from "@/lib/validation";
import { sendWelcomeEmail } from "@/lib/welcomeEmail";
import { consumeRateLimit, getClientIp, jsonRateLimitHeaders } from "@/lib/requestSecurity";
import { notifyDemoAccountCreated } from "@/lib/demoWorkflow";
import { flagDuplicateAccount } from "@/lib/duplicateAccounts";
import { canonicalEmail } from "@/lib/identityMatch";
import { isValidObjectId } from "mongoose";
import { DEMO_REQUEST_KIND } from "@/lib/demoRequest";
import { exactNationalNumber } from "@/lib/phoneCountryCodes";
import { registerClearedAt, studentLevelFromChildLevel } from "@/lib/registerLead";
import { ContactMessage } from "@/models/ContactMessage";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rateIp = getClientIp(req.headers);
    const ipLimit = consumeRateLimit(`register:ip:${rateIp}`, 8, 15 * 60 * 1000);
    // Keyed on the inbox rather than the string typed, so respelling a Gmail
    // address with dots or a +tag does not hand out a fresh quota.
    const emailKey = canonicalEmail(String(body?.email || ""));
    const emailLimit = emailKey ? consumeRateLimit(`register:email:${emailKey}`, 3, 60 * 60 * 1000) : null;
    if (!ipLimit.allowed || (emailLimit && !emailLimit.allowed)) {
      const limited = !ipLimit.allowed ? ipLimit : emailLimit!;
      return NextResponse.json(
        { error: "Too many registration attempts. Please wait a little and try again." },
        { status: 429, headers: jsonRateLimitHeaders(limited) }
      );
    }
    const data = registerSchema.parse(body);
    await dbConnect();
    const exists = await User.findOne({ email: data.email.toLowerCase() });
    if (exists) return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    // A phone number already on file no longer stops the signup. Siblings share
    // one, and the family that is genuinely opening a second demo account was
    // getting through anyway by respelling the email. The account is created and
    // flagged for the Demo Center instead - see src/lib/duplicateAccounts.ts.
    if (!data.acceptedPrivacy || !data.acceptedTerms || !data.acceptedRefund) {
      return NextResponse.json({ error: "Please accept the academy policies to continue." }, { status: 400 });
    }

    // Since 2026-12-08 an account is made only for a WhatsApp number that
    // /api/register/otp has just checked, and from the lead that check saved
    // (src/lib/registerLead.ts). The lead is what puts the family in the CRM.
    const leadId = String(body?.demoRequestId || "");
    const phone = exactNationalNumber(data.phone, data.countryCode || "");
    const lead: any = isValidObjectId(leadId)
      ? await ContactMessage.findOne({ _id: leadId, kind: DEMO_REQUEST_KIND, countryCode: data.countryCode, phone }).select("childLevel registerVerifiedAt registerOtpFailedAt").lean()
      : null;
    // Claimed in one step, so one code makes one account: a sibling's sign-up on the same number needs its own.
    const claimed =
      lead && registerClearedAt(lead)
        ? await ContactMessage.updateOne(
            { _id: lead._id, registerVerifiedAt: lead.registerVerifiedAt ?? null, registerOtpFailedAt: lead.registerOtpFailedAt ?? null },
            { $unset: { registerVerifiedAt: 1, registerOtpFailedAt: 1 } },
          )
        : null;
    if (!claimed?.modifiedCount) {
      return NextResponse.json({ error: "Please verify your WhatsApp number again to create the account." }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const now = new Date();
    const user: any = await createUserWithUsername({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash,
      role: "student",
      accountStatus: "demo",
      demoExpiresAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
      demoLimits: { playComputer: 3, squareTrainer: 3, tacticsTrainer: 3, kingHunt: 3, analysisBoard: 0 },
      demoUsage: { playComputer: 0, squareTrainer: 0, tacticsTrainer: 0, kingHunt: 0, analysisBoard: 0 },
      phone,
      countryCode: data.countryCode,
      parentName: data.parentName,
      city: data.city,
      country: data.country,
      studentLevel: data.level || studentLevelFromChildLevel(lead.childLevel),
      acceptedPrivacyAt: now,
      acceptedTermsAt: now,
      acceptedRefundAt: now,
      tags: ["demo"],
    });
    const welcomeEmail = await sendWelcomeEmail({
      name: user.name,
      email: user.email,
      phone: user.phone,
      countryCode: user.countryCode,
      username: user.username,
      role: "student",
      accountKind: "demo",
      request: req,
    });
    await notifyDemoAccountCreated(user).catch((error) => console.error("Demo account notification failed", error));
    await flagDuplicateAccount(user).catch((error) => console.error("Duplicate account check failed", error));
    await ContactMessage.updateOne(
      { _id: lead._id },
      {
        $addToSet: { registeredUsers: user._id },
        $push: { leadLog: { kind: "note", text: `Demo account created: ${user.name} (${user.email}, username ${user.username})`, byName: "System", at: new Date() } },
      },
    ).catch((error) => console.error("Lead not linked to the new demo account", error));
    return NextResponse.json({
      id: user._id.toString(),
      type: "demo_student",
      welcomeEmailDelivered: welcomeEmail.delivered,
    });
  } catch (err: any) {
    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      return NextResponse.json({ error: firstIssue?.message || "Please check the registration form and try again." }, { status: 400 });
    }
    return NextResponse.json({ error: err.message ?? "Bad request" }, { status: 400 });
  }
}
