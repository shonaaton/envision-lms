import { getWhatsAppTemplateDefinition } from "@/lib/whatsappTemplateRegistry";

/**
 * Customer opt-out from promotional WhatsApp (2026-12-02), the pure part.
 *
 * "Promotional" is what Meta calls MARKETING: the nurture campaign, review
 * requests, marketing broadcasts. The weekly progress update also obeys the
 * opt-out (it always has). Class, fee, schedule and verification-code messages
 * never do: a family that opts out still needs to know when class is.
 */

const STOP_WORDS = new Set(["STOP", "UNSUBSCRIBE", "STOP UPDATES", "STOP ALL", "OPT OUT", "OPTOUT"]);
const START_WORDS = new Set(["START", "SUBSCRIBE", "START UPDATES", "UNSTOP", "OPT IN", "OPTIN"]);

/** A reply that is exactly a stop or start word (case, trailing "." or "!" and spacing ignored). */
export function optOutCommand(text: string): "stop" | "start" | null {
  const word = String(text || "").trim().toUpperCase().replace(/[.!]+$/, "").replace(/[\s-]+/g, " ");
  if (STOP_WORDS.has(word)) return "stop";
  if (START_WORDS.has(word)) return "start";
  return null;
}

/** Whether a registered template is promotional. Templates the registry does not know are judged by the caller. */
export function isPromotionalTemplate(name?: string, category?: string) {
  const known = category || (getWhatsAppTemplateDefinition(name) as { category?: string } | null)?.category || "";
  return String(known).toUpperCase() === "MARKETING";
}

/** The digits the opt-out list is keyed by: the full international number, no "+" or spaces. */
export function optOutDigits(value?: string) {
  const digits = String(value || "").replace(/\D/g, "").replace(/^00/, "");
  return /^\d{8,15}$/.test(digits) ? digits : "";
}

/** "919831248613" -> "+91 ••••••8613" style, without knowing the country code: keeps the last four. */
export function maskOptOutNumber(digits: string) {
  const clean = String(digits || "");
  if (clean.length <= 4) return clean;
  return `+${clean.slice(0, Math.max(1, clean.length - 10))} ${"•".repeat(Math.min(6, clean.length - 4))}${clean.slice(-4)}`;
}

// Lazy: the minute jobs reach this file, and instrumentation.ts is also compiled for Edge (no static Node built-ins).
function nodeCrypto(): typeof import("crypto") {
  return eval("require")("crypto");
}

function signature(digits: string) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "envision-messaging-opt-out";
  return nodeCrypto().createHmac("sha256", secret).update(`messaging-opt-out:${digits}`).digest("base64url").slice(0, 16);
}

/** The self-service link token for a number: the digits plus a signature, so nobody can walk other numbers. */
export function optOutToken(digits: string) {
  const clean = optOutDigits(digits);
  return clean ? `${clean}.${signature(clean)}` : "";
}

export function digitsFromOptOutToken(token?: string | null) {
  const [digits, sig] = String(token || "").split(".");
  if (!optOutDigits(digits) || digits !== optOutDigits(digits) || !sig) return "";
  const expected = Buffer.from(signature(digits));
  const given = Buffer.from(sig);
  return expected.length === given.length && nodeCrypto().timingSafeEqual(expected, given) ? digits : "";
}

export const OPT_OUT_PAGE_PATH = "/unsubscribe/whatsapp";

export function optOutPagePath(digits: string) {
  const token = optOutToken(digits);
  return token ? `${OPT_OUT_PAGE_PATH}/${token}` : OPT_OUT_PAGE_PATH;
}

export const OPT_OUT_SOURCE_LABELS: Record<string, string> = {
  whatsapp_stop: "Replied STOP on WhatsApp",
  whatsapp_button: "Tapped Stop updates",
  web: "Opted out on the website",
  staff: "Set by staff",
};
