import { dbConnect } from "@/lib/db";
import { WhatsAppAutomationSetting } from "@/models/WhatsAppAutomationSetting";

/**
 * Templates that replace an approved one and so start switched off: the caller
 * keeps sending the old template until an admin turns the new one on in the
 * WhatsApp workspace, after Meta approves it. Every other template is on unless
 * switched off. The invoice_*_pay reminders left this list on 2026-11-02, once
 * Meta had approved them.
 */
export const OFF_UNTIL_ENABLED_TEMPLATES: ReadonlySet<string> = new Set<string>([
  // New-lead welcome + fee PDFs (2026-11-20): nothing is sent until Meta approves both and an admin switches them on.
  "demo_lead_welcome",
  "demo_lead_brochure",
  // WhatsApp nurture sequence (2026-12-02): MARKETING, off until Meta approves each one and an admin switches it on.
  "demo_nurture_programme",
  "demo_nurture_portal_guide",
  "demo_nurture_coaches",
  "demo_nurture_learning_path",
  "demo_nurture_results",
  "demo_nurture_book",
  // Careers (2026-11-24): off until Meta approves them; email goes out meanwhile.
  "career_application_received",
  "career_shortlisted",
  "career_interview_scheduled",
  "career_application_update",
  "career_hired",
  // Careers invites (2026-11-27): invite + reminders share it; email and the copied link work meanwhile.
  "career_invite",
  // Bowbazar fee receipt (2026-12-05): staff send it by hand from the receipt drawer until Meta approves it.
  "bowbazar_fee_receipt",
  // Ask Coach with the sender's name and message (2026-12-12): the shorter templates go out meanwhile (lib/askCoachWhatsApp.ts).
  "ask_coach_message_coach",
  "ask_coach_message_student",
  // Offline tournament registration (2026-12-17): the confirmation email goes out meanwhile.
  "offline_tournament_registered",
]);

export function defaultTemplateEnabled(templateName: string) {
  return !OFF_UNTIL_ENABLED_TEMPLATES.has(templateName);
}

export async function isWhatsAppAutomationTemplateEnabled(templateName: string) {
  const cleanName = String(templateName || "").trim();
  if (!cleanName) return false;
  await dbConnect();
  const setting: any = await WhatsAppAutomationSetting.findOne({ templateName: cleanName }).select("enabled").lean();
  return setting ? setting.enabled !== false : defaultTemplateEnabled(cleanName);
}
