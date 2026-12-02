/**
 * The vocabulary of the free demo form: read by the public form, the API
 * validator and the sales inbox, so a label changes in one place.
 */

export const DEMO_REQUEST_KIND = "demo_request";

/**
 * Only requests the family actually submitted, for every query that lists or
 * hands out leads.
 *
 * Since 2026-11-12 the form is not submitted until the WhatsApp code is entered.
 * The details are saved when the parent presses "Submit details" (so the code
 * has something to check against and "Change number" keeps them), but carry
 * `awaitingCode` until the code is right or could not be sent at all. Requests
 * saved before then have no flag and stay listed, verified or not.
 */
export const SUBMITTED_DEMO_REQUEST = { awaitingCode: { $ne: true } } as const;

/** Where the form sends a family once their request is in, and the sessionStorage key that carries it there. */
export const DEMO_THANKS_PATH = "/book-free-demo-class/thank-you";
export const DEMO_THANKS_STORAGE_KEY = "envision:demo-request";

export const DEMO_AGE_GROUPS = [
  { value: "5-8", label: "5–8 years" },
  { value: "9-12", label: "9–12 years" },
  { value: "13-15", label: "13–15 years" },
  { value: "16-17", label: "16–17 years" },
] as const;

/**
 * The child's level, as the assessment form asks it since 2026-12-02 (the
 * Form Optimization guide). The labels are the parent's words; `short` is for
 * the CRM's narrow columns.
 */
export const DEMO_CHILD_LEVELS = [
  { value: "complete_beginner", label: "Complete beginner", short: "Complete beginner" },
  { value: "knows_rules", label: "Knows the basic rules and moves", short: "Knows the rules" },
  { value: "full_game", label: "Can play a full game", short: "Plays a full game" },
  { value: "plays_regularly", label: "Plays regularly / has coaching experience", short: "Plays regularly" },
  { value: "tournament_player", label: "Participates in tournaments / has a rating", short: "Tournaments / rated" },
] as const;

/** Levels the form offered before. Saved requests still carry them. */
const RETIRED_CHILD_LEVELS: Record<string, string> = {
  beginner: "Beginner",
  advanced: "Advanced",
  // 2026-11-10 to 2026-12-02.
  fresher: "Fresher",
  intermediate: "Intermediate",
  plays_tournaments: "Plays tournaments",
  fide_rated: "FIDE rated",
};

export const DEMO_AGE_GROUP_VALUES = DEMO_AGE_GROUPS.map((item) => item.value) as [string, ...string[]];
export const DEMO_CHILD_LEVEL_VALUES = DEMO_CHILD_LEVELS.map((item) => item.value) as [string, ...string[]];

export function demoAgeGroupLabel(value?: string | null) {
  return DEMO_AGE_GROUPS.find((item) => item.value === value)?.label || "Not specified";
}

/** The CRM's (short) name for a level; retired levels keep their old names. */
export function demoChildLevelLabel(value?: string | null) {
  return DEMO_CHILD_LEVELS.find((item) => item.value === value)?.short || RETIRED_CHILD_LEVELS[String(value)] || "Not specified";
}

// ---------------------------------------------------------------------------
// Qualification questions (2026-12-02, Form Optimization guide, user: "in
// question number 8 remove the third question", so fee comfort has two answers).
// ---------------------------------------------------------------------------

export const DEMO_GOALS = [
  { value: "extracurricular", label: "Learn chess as a structured extracurricular activity", short: "Structured activity" },
  { value: "strategic_thinking", label: "Build chess skills and improve strategic thinking", short: "Skills + strategic thinking" },
  { value: "tournaments", label: "Prepare for tournaments and competitions", short: "Tournament prep" },
  { value: "competitive", label: "Develop towards competitive chess", short: "Competitive chess" },
] as const;

/** The prices here are the published starting fees the form discloses before submit. */
export const DEMO_STARTING_FEE = "₹3,000";
export const DEMO_COACHING_FORMATS = [
  { value: "group", label: "Group coaching — ₹3,000 per month", short: "Group (₹3,000/mo)" },
  { value: "individual", label: "Individual coaching — ₹4,000 per month", short: "Individual (₹4,000/mo)" },
  { value: "recommend", label: "I would like the team to recommend a suitable option", short: "Team to recommend" },
] as const;

export const DEMO_FEE_COMFORT = [
  { value: "comfortable", label: `Yes, I am comfortable with fees starting at ${DEMO_STARTING_FEE} per month.`, short: "Comfortable with fees" },
  { value: "understand_first", label: "I would like to understand the programme and what is included before deciding.", short: "Wants details first" },
] as const;

export const DEMO_START_TIMELINES = [
  { value: "asap", label: "As soon as a suitable programme is recommended", short: "As soon as possible" },
  { value: "within_7_days", label: "Within the next 7 days", short: "Within 7 days" },
  { value: "within_30_days", label: "Within the next 30 days", short: "Within 30 days" },
  { value: "exploring", label: "I am only exploring options at the moment", short: "Only exploring" },
] as const;

type Choice = { value: string; label: string; short: string };
const valuesOf = (list: readonly Choice[]) => list.map((item) => item.value) as [string, ...string[]];
const shortOf = (list: readonly Choice[], value?: string | null) => list.find((item) => item.value === value)?.short || "";

export const DEMO_GOAL_VALUES = valuesOf(DEMO_GOALS);
export const DEMO_COACHING_FORMAT_VALUES = valuesOf(DEMO_COACHING_FORMATS);
export const DEMO_FEE_COMFORT_VALUES = valuesOf(DEMO_FEE_COMFORT);
export const DEMO_START_TIMELINE_VALUES = valuesOf(DEMO_START_TIMELINES);

export const demoGoalLabel = (value?: string | null) => shortOf(DEMO_GOALS, value);
export const demoCoachingFormatLabel = (value?: string | null) => shortOf(DEMO_COACHING_FORMATS, value);
export const demoFeeComfortLabel = (value?: string | null) => shortOf(DEMO_FEE_COMFORT, value);
export const demoStartTimelineLabel = (value?: string | null) => shortOf(DEMO_START_TIMELINES, value);

/**
 * Lead routing (guide section 3):
 *
 * - priority: comfortable with the fees and not only exploring. Personal
 *   WhatsApp / phone follow-up and demo scheduling.
 * - nurture: wants to understand the programme first. Programme details, class
 *   format, coaches and fees go out on WhatsApp before the demo ask.
 * - long_nurture: only exploring. Useful programme information over a longer
 *   time; not an immediate sale.
 *
 * `urgent` (starting at once or within 7 days) raises the follow-up whatever
 * the tier. A lead with no fee answer (older form, added by hand) has no tier.
 */
export const DEMO_LEAD_TIERS = [
  { value: "priority", label: "Priority" },
  { value: "nurture", label: "Nurture" },
  { value: "long_nurture", label: "Long nurture" },
] as const;
export type DemoLeadTier = (typeof DEMO_LEAD_TIERS)[number]["value"];

export function demoLeadTier(answers: { feeComfort?: string | null; startTimeline?: string | null }): { tier: DemoLeadTier | ""; urgent: boolean } {
  const urgent = answers.startTimeline === "asap" || answers.startTimeline === "within_7_days";
  if (!answers.feeComfort && !answers.startTimeline) return { tier: "", urgent };
  if (answers.startTimeline === "exploring") return { tier: "long_nurture", urgent };
  if (answers.feeComfort === "comfortable") return { tier: "priority", urgent };
  return { tier: "nurture", urgent };
}

export function demoLeadTierLabel(value?: string | null) {
  return DEMO_LEAD_TIERS.find((item) => item.value === value)?.label || "";
}

/**
 * How a family reached the academy when a salesperson adds their lead by hand
 * in the Demo Leads CRM (2026-11-13, user: "there is no way to manually add
 * leads"). Form leads carry ad tags instead; see src/lib/leadSource.ts.
 */
export const MANUAL_LEAD_SOURCES = [
  { value: "phone_call", label: "Phone call" },
  { value: "whatsapp", label: "WhatsApp message" },
  { value: "walk_in", label: "Walk-in" },
  { value: "referral", label: "Referral (parent or student)" },
  { value: "social_message", label: "Social media message" },
  { value: "event", label: "Event or school visit" },
  { value: "other", label: "Other" },
] as const;

export type ManualLeadSource = (typeof MANUAL_LEAD_SOURCES)[number]["value"];

export function manualLeadSourceLabel(value?: string | null) {
  return MANUAL_LEAD_SOURCES.find((item) => item.value === value)?.label || "Other";
}

/**
 * Where a form lead has got to in the Demo Leads CRM (/sales/leads).
 * A lead saved before the CRM existed has no stage and reads as "new".
 */
export const DEMO_LEAD_STAGES = [
  { value: "new", label: "New lead" },
  { value: "qualified", label: "Qualified" },
  { value: "demo_taken", label: "Demo taken" },
  { value: "converted", label: "Converted" },
  { value: "lost", label: "Lost" },
  /** A family for a Kolkata centre (2026-11-24): `offlineBranch` says which. Bowbazar's also sit in its Lead Center. */
  { value: "offline", label: "Offline lead" },
] as const;

export type DemoLeadStage = (typeof DEMO_LEAD_STAGES)[number]["value"];
export const DEMO_LEAD_STAGE_VALUES = DEMO_LEAD_STAGES.map((item) => item.value) as [DemoLeadStage, ...DemoLeadStage[]];

export function demoLeadStage(value?: string | null): DemoLeadStage {
  return DEMO_LEAD_STAGE_VALUES.find((stage) => stage === value) || "new";
}

export function demoLeadStageLabel(value?: string | null) {
  const stage = demoLeadStage(value);
  return DEMO_LEAD_STAGES.find((item) => item.value === stage)!.label;
}

/**
 * What each CRM stage tells Meta (2026-11-16, user: "qualified is a qualified
 * lead, convert is a purchase with the invoice value and lost is lead lost";
 * "demo taken is a lead who has taken demo"). Sent once per lead per stage, from
 * the server, to the campaign pixel's dataset. "new" sends nothing: the form's
 * own Lead already said it.
 */
export const DEMO_LEAD_META_EVENTS: Partial<Record<DemoLeadStage, string>> = {
  qualified: "QualifiedLead",
  demo_taken: "DemoTaken",
  converted: "Purchase",
  lost: "LeadLost",
};

/** One id per lead and stage, so a repeated send is counted once. */
export function demoLeadStageEventId(id: string, stage: DemoLeadStage) {
  return `demo_lead_${id}_${stage}`;
}

/** The Meta event id shared by the browser pixel and the server event, so one lead counts once. */
export function demoRequestEventId(id: string) {
  return `demo_request_${id}`;
}
