import { zonedDateTime } from "@/lib/academyTime";
import { dateKeyIn } from "@/lib/demoTimeSlots";

/**
 * The WhatsApp nurture sequence for Demo Leads CRM leads (2026-12-02, user:
 * "the system to nurturing including automated whats app campaigns of 5-6
 * messages, send portal guides and other images and pdfs").
 *
 * Who: form leads routed as nurture (wants to understand the programme first)
 * or long nurture (only exploring), per the Form Optimization guide; any other
 * lead when a salesperson starts it from the CRM. What: six MARKETING
 * templates, each with an image or PDF header and two quick replies, "Book
 * assessment" (tells the salesperson, ends the sequence) and "Stop updates".
 *
 * Pure rules here (steps, timing, button payloads), so they can be tested; the
 * sending lives in src/lib/demoNurture.ts.
 */

export type NurtureMediaKind = "image" | "document";

export type NurtureStep = {
  key: string;
  template: string;
  /** What the step is about, for the CRM. */
  title: string;
  media: NurtureMediaKind;
  /** The file in public/book-free-demo-class/nurture/ sent unless an admin uploaded another. */
  defaultFile: string;
  /** The name WhatsApp shows under a PDF. */
  documentName?: string;
  /** Hours after the sequence starts (nurture). Long nurture doubles them. */
  afterHours: number;
};

export const NURTURE_MEDIA_BASE_PATH = "/book-free-demo-class/nurture";

export const NURTURE_STEPS: readonly NurtureStep[] = [
  { key: "programme", template: "demo_nurture_programme", title: "How the programme works", media: "image", defaultFile: "programme.jpg", afterHours: 3 },
  {
    key: "portal_guide",
    template: "demo_nurture_portal_guide",
    title: "Student portal guide (PDF)",
    media: "document",
    defaultFile: "portal-guide.pdf",
    documentName: "Envision Chess Academy - Student Portal Guide.pdf",
    afterHours: 24,
  },
  { key: "coaches", template: "demo_nurture_coaches", title: "Meet the coaches", media: "image", defaultFile: "coaches.jpg", afterHours: 48 },
  { key: "learning_path", template: "demo_nurture_learning_path", title: "The learning path", media: "image", defaultFile: "learning-path.jpg", afterHours: 96 },
  { key: "results", template: "demo_nurture_results", title: "Student achievements", media: "image", defaultFile: "results.jpg", afterHours: 144 },
  { key: "book", template: "demo_nurture_book", title: "Book the assessment (last message)", media: "image", defaultFile: "assessment.jpg", afterHours: 216 },
] as const;

export const NURTURE_TEMPLATES = NURTURE_STEPS.map((step) => step.template);

export function nurtureStep(key?: string | null) {
  return NURTURE_STEPS.find((step) => step.key === key) || null;
}

/** Marketing messages go out only in daytime, India time. */
export const NURTURE_SEND_FROM = "10:00";
export const NURTURE_SEND_UNTIL_HOUR = 20;
/** Never two messages within this long, however late a sequence (re)starts. */
export const NURTURE_MIN_GAP_MS = 20 * 3600_000;
/** A lead that waited longer than this for its first message (campaign off at the time) is not started. */
export const NURTURE_START_EXPIRES_MS = 21 * 24 * 3600_000;

export function stepOffsetMs(index: number, tier?: string | null) {
  const step = NURTURE_STEPS[index];
  if (!step) return null;
  return step.afterHours * 3600_000 * (tier === "long_nurture" ? 2 : 1);
}

/** The time, at or after `at`, that falls inside the IST sending window. */
export function withinSendingWindow(at: Date) {
  const day = dateKeyIn("Asia/Kolkata", at);
  const opens = zonedDateTime(day, NURTURE_SEND_FROM, "Asia/Kolkata");
  const closes = zonedDateTime(day, `${String(NURTURE_SEND_UNTIL_HOUR).padStart(2, "0")}:00`, "Asia/Kolkata");
  if (at.getTime() < opens.getTime()) return opens;
  if (at.getTime() < closes.getTime()) return at;
  const next = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + 1, 12)).toISOString().slice(0, 10);
  return zonedDateTime(next, NURTURE_SEND_FROM, "Asia/Kolkata");
}

/**
 * When step `index` is due: its offset from the start, but never sooner than
 * the minimum gap after the previous message, and always in the sending window.
 * Null when the sequence has no step `index`.
 */
export function nurtureDueAt(index: number, startedAt: Date, tier: string | null | undefined, lastSentAt: Date | null, now = new Date()) {
  const offset = stepOffsetMs(index, tier);
  if (offset === null) return null;
  let at = startedAt.getTime() + offset;
  if (lastSentAt) at = Math.max(at, lastSentAt.getTime() + NURTURE_MIN_GAP_MS);
  // An overdue step goes now, but still only inside the sending window.
  return withinSendingWindow(new Date(Math.max(at, now.getTime())));
}

/** Stages after which the sequence stops: the family has had the demo, enrolled, gone, or moved to a centre. */
export const NURTURE_STOP_STAGES = ["demo_taken", "converted", "lost", "offline"] as const;

export function nurtureStopsAtStage(stage?: string | null) {
  return (NURTURE_STOP_STAGES as readonly string[]).includes(String(stage || ""));
}

// ---------------------------------------------------------------------------
// Quick replies on every nurture message
// ---------------------------------------------------------------------------

const BOOK_PREFIX = "nurture_book:";
const STOP_PREFIX = "nurture_stop:";

export function nurtureButtonPayloads(leadId: string) {
  return { book: `${BOOK_PREFIX}${leadId}`, stop: `${STOP_PREFIX}${leadId}` };
}

/** What a quick-reply payload asks for, or null when it is not a nurture button. */
export function parseNurturePayload(payload?: string | null): { action: "book" | "stop"; leadId: string } | null {
  const raw = String(payload || "").trim();
  const action = raw.startsWith(BOOK_PREFIX) ? "book" : raw.startsWith(STOP_PREFIX) ? "stop" : null;
  if (!action) return null;
  const leadId = raw.slice((action === "book" ? BOOK_PREFIX : STOP_PREFIX).length);
  return /^[a-f0-9]{24}$/i.test(leadId) ? { action, leadId } : null;
}

/** The first name the messages greet, and the child's name, never empty (Meta refuses an empty value). */
export function nurtureGreeting(lead: { name?: string | null; childName?: string | null }) {
  const parent = String(lead.name || "").trim().split(/\s+/)[0] || "there";
  const child = String(lead.childName || "").trim().split(/\s+/)[0] || "your child";
  return [parent, child];
}
