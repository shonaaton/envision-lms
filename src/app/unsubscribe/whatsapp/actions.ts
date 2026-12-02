"use server";

import { headers } from "next/headers";
import { dbConnect } from "@/lib/db";
import { optOutToken } from "@/lib/messagingOptOutRules";
import { canonicalPhoneNumber, exactNationalNumber, exactPhoneNumberProblem } from "@/lib/phoneCountryCodes";
import { consumeRateLimit, getClientIp } from "@/lib/requestSecurity";
import { issueWhatsAppOtp, maskRecipient, verifyWhatsAppOtp } from "@/lib/whatsappOtp";

/**
 * "Manage WhatsApp messages" without a link (2026-12-02): the parent types the
 * number, we send a WhatsApp code to it, and the right code opens that number's
 * signed page. So nobody can switch messages off, or on, for someone else.
 */
const reference = (digits: string) => `messaging-opt-out:${digits}`;

export type LookupState =
  | { step: "number"; error?: string }
  | { step: "code"; digits: string; sentTo: string; error?: string }
  | { step: "done"; token: string };

export async function sendOptOutCode(_: LookupState, formData: FormData): Promise<LookupState> {
  const countryCode = String(formData.get("countryCode") || "91").replace(/\D/g, "");
  const phone = String(formData.get("phone") || "").replace(/\D/g, "");
  const problem = exactPhoneNumberProblem(phone, countryCode);
  if (problem) return { step: "number", error: problem };
  const ip = getClientIp(headers());
  if (!consumeRateLimit(`messaging-opt-out:ip:${ip}`, 10, 60 * 60 * 1000).allowed) return { step: "number", error: "Too many requests. Please try again in an hour." };
  const national = exactNationalNumber(phone, countryCode);
  const digits = canonicalPhoneNumber(national, countryCode);
  await dbConnect();
  const result = await issueWhatsAppOtp({ reference: reference(digits), phone: national, countryCode });
  if (result.status === "throttled") return { step: "number", error: `Too many codes for this number. Try again in ${result.retryInMinutes} minutes.` };
  if (result.status === "failed") return { step: "number", error: "We could not send a WhatsApp code to this number. Check it and try again." };
  return { step: "code", digits, sentTo: maskRecipient(result.recipient, countryCode) };
}

export async function checkOptOutCode(_: LookupState, formData: FormData): Promise<LookupState> {
  const digits = String(formData.get("digits") || "").replace(/\D/g, "");
  const sentTo = String(formData.get("sentTo") || "");
  const code = String(formData.get("code") || "");
  if (!digits) return { step: "number" };
  await dbConnect();
  const result = await verifyWhatsAppOtp({ reference: reference(digits), code });
  if (result.status === "verified") return { step: "done", token: optOutToken(digits) };
  if (result.status === "wrong") return { step: "code", digits, sentTo, error: `That code is not right. ${result.attemptsLeft} ${result.attemptsLeft === 1 ? "try" : "tries"} left.` };
  return { step: "number", error: "That code has expired. Request a new one." };
}

/** One form state for both steps: the hidden "intent" field says which one this is. */
export async function optOutLookup(state: LookupState, formData: FormData): Promise<LookupState> {
  return formData.get("intent") === "check" ? checkOptOutCode(state, formData) : sendOptOutCode(state, formData);
}
