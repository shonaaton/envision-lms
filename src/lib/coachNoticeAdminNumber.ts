import { canonicalPhoneNumber } from "@/lib/phoneCountryCodes";

/**
 * The academy's shared admin WhatsApp number (user, 2026-12-29). It gets a copy
 * of the coach leave and substitute class messages. It is an office line rather
 * than a person's portal account, so it is set here or with
 * `COACH_NOTICE_ADMIN_WHATSAPP` (comma separated) instead of being looked up.
 */
const DEFAULT_ADMIN_NUMBERS = ["919230534867"];

export type AdminNumberRecipient = { userId: string; name: string; email: string; phone: string; countryCode: string };

/** The admin number(s), leaving out any that already belong to one of `alreadyNotified`. */
export function coachNoticeAdminNumbers(alreadyNotified: Array<{ phone?: string; countryCode?: string } | null | undefined> = []): AdminNumberRecipient[] {
  const configured = String(process.env.COACH_NOTICE_ADMIN_WHATSAPP || "").split(",").map((value) => value.trim()).filter(Boolean);
  const taken = new Set(alreadyNotified.map((person) => canonicalPhoneNumber(person?.phone, person?.countryCode)).filter(Boolean));
  const numbers = (configured.length ? configured : DEFAULT_ADMIN_NUMBERS).map((value) => canonicalPhoneNumber(value, "+91")).filter(Boolean);
  return Array.from(new Set(numbers))
    .filter((phone) => !taken.has(phone))
    .map((phone) => ({ userId: "", name: "Envision Admin", email: "", phone, countryCode: "" }));
}
