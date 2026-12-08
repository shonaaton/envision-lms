/**
 * /register as a lead form (2026-12-08, user: "this page should have all the
 * questions of the form, OTP verification, the leads should go to the CRM, and
 * it should track where they are coming from").
 *
 * The flow:
 *   1. /api/register/start saves the answers as a Demo Leads CRM lead (the same
 *      ContactMessage the campaign form makes, `leadEntry: "register"`) and
 *      sends a WhatsApp code.
 *   2. /api/register/otp checks it. The right code makes a new lead a submitted
 *      one (owner, call task, welcome WhatsApp) exactly as the campaign form does.
 *   3. /api/register creates the demo account, but only for a number cleared in
 *      step 2 a short while ago.
 *
 * A number that is already a lead keeps its lead, owner and answers: the family
 * still gets an account, and the lead gets a note saying so.
 */

export const REGISTER_LEAD_ENTRY = "register";

/** The WhatsApp code's own key, so a register code can never verify (or be verified by) the campaign form's. */
export function registerCodeReference(leadId: string) {
  return `register:${leadId}`;
}

/** How long after the code a family has to finish creating the account. */
export const REGISTER_CLEARANCE_MS = 2 * 60 * 60 * 1000;

/** Whether this lead's number was checked (or could not be, because WhatsApp refused the send) recently enough to create an account. */
export function registerClearedAt(lead: { registerVerifiedAt?: Date | string | null; registerOtpFailedAt?: Date | string | null }, now = Date.now()) {
  const times = [lead.registerVerifiedAt, lead.registerOtpFailedAt].map((value) => (value ? new Date(value).getTime() : 0));
  return times.some((at) => at > 0 && now - at <= REGISTER_CLEARANCE_MS);
}

/**
 * The portal's level for a new demo account, from the form's answer. The coach
 * places the child properly at the demo; this is only a starting point.
 */
export function studentLevelFromChildLevel(childLevel?: string | null) {
  switch (childLevel) {
    case "complete_beginner":
      return "absolute_beginner";
    case "knows_rules":
    case "full_game":
      return "beginner";
    case "plays_regularly":
      return "intermediate";
    case "tournament_player":
      return "advanced";
    default:
      return "not_set";
  }
}
