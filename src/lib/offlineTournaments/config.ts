import { z } from "zod";
import { exactNationalNumber, exactPhoneNumberProblem } from "@/lib/phoneCountryCodes";

/**
 * Offline (in-venue) tournaments: the academy's own over-the-board events such
 * as the ECA Invitational. Entirely separate from the online Tournaments
 * section (lib/tournament): no pairings, no games, just the event, its seats,
 * a public registration form with a UPI payment proof, and the messages.
 *
 * Pure rules only (no database), so the form, the API and the tests share them.
 */

export const OFFLINE_TOURNAMENT_STATUSES = ["draft", "open", "closed"] as const;
export type OfflineTournamentStatus = (typeof OFFLINE_TOURNAMENT_STATUSES)[number];

export const FIELD_MODES = ["off", "optional", "required"] as const;
export type FieldMode = (typeof FIELD_MODES)[number];

/** Category, lunch and branch: asked only when the list has choices, then compulsory or not. */
export const CHOICE_MODES = ["required", "optional"] as const;
export type ChoiceMode = (typeof CHOICE_MODES)[number];

const optionList = z
  .array(z.string().trim().max(80))
  .max(30)
  .transform((items) => Array.from(new Set(items.filter(Boolean))));

/** The organisers' own questions. */
export const QUESTION_TYPES = [
  { value: "text", label: "Short answer" },
  { value: "paragraph", label: "Paragraph" },
  { value: "choice", label: "Pick one" },
  { value: "checkboxes", label: "Tick any" },
  { value: "yesno", label: "Yes / No" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number]["value"];
export const MAX_QUESTIONS = 20;

const questionSchema = z
  .object({
    id: z.string().trim().regex(/^[a-z0-9]{4,24}$/, "Invalid question id."),
    text: z.string().trim().min(1, "Every question needs its text.").max(200),
    help: z.string().trim().max(200).default(""),
    type: z.enum(QUESTION_TYPES.map((item) => item.value) as [QuestionType, ...QuestionType[]]),
    options: optionList.default([]),
    required: z.boolean().default(false),
  })
  .superRefine((value, ctx) => {
    if ((value.type === "choice" || value.type === "checkboxes") && value.options.length < 2) {
      ctx.addIssue({ code: "custom", path: ["options"], message: `The question "${value.text}" needs at least 2 choices.` });
    }
  });
export type CustomQuestion = z.infer<typeof questionSchema>;
export type QuestionAnswer = { id: string; question: string; type: QuestionType; answer: string };

/** The payment screenshot limit the organisers asked for. */
export const SCREENSHOT_MAX_BYTES = 3 * 1024 * 1024;
export const SCREENSHOT_ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf";

/** Who is emailed about every registration unless the event names others (user, 2026-12-17). */
export const DEFAULT_NOTIFY_EMAILS = ["sayantanchandra12@gmail.com", "sayanthsbose@gmail.com"];

/** The branch question's choices on the 7th ECA Invitational form. */
export const DEFAULT_BRANCH_OPTIONS = ["Bowbazar", "Haridevpur", "New Alipore", "Jodhpur Park", "Online Student", "Special Invitation"];
export const DEFAULT_LUNCH_OPTIONS = ["Veg", "Non-Veg"];

const emailList = z
  .array(z.string().trim().toLowerCase().max(120))
  .max(10)
  .transform((items) => Array.from(new Set(items.filter(Boolean))))
  .refine((items) => items.every((item) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item)), "Every admin email must be a valid address.");

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick the tournament date.");

export const offlineTournamentSchema = z
  .object({
    title: z.string().trim().min(3, "Please give the tournament a name.").max(140),
    tagline: z.string().trim().max(80).default(""),
    date: isoDate,
    reportingTime: z.string().trim().max(40).default(""),
    venue: z.string().trim().max(200).default(""),
    // A Google Maps (or any map) link for the venue; https only.
    venueMapUrl: z
      .string()
      .trim()
      .max(500)
      .regex(/^(https:\/\/\S+)?$/, "The location link must start with https:// (copy it from Google Maps → Share).")
      .default(""),
    description: z.string().trim().max(6000).default(""),
    posterUrl: z.string().trim().max(300).regex(/^(\/uploads\/events\/[\w.-]+)?$/, "Please upload the poster again.").default(""),
    seats: z.coerce.number().int("Seats must be a whole number.").min(1, "Seats must be at least 1.").max(5000),
    entryFee: z.coerce.number().int("Entry fee must be in whole rupees.").min(0).max(1_000_000),
    upiId: z.string().trim().max(80).default(""),
    upiName: z.string().trim().max(80).default(""),
    categories: optionList.default([]),
    lunchOptions: optionList.default([]),
    branchOptions: optionList.default([]),
    dobMode: z.enum(FIELD_MODES).default("required"),
    fideIdMode: z.enum(FIELD_MODES).default("optional"),
    fideRatingMode: z.enum(FIELD_MODES).default("optional"),
    // "off" hides the question but keeps its choices for later.
    categoryMode: z.enum(FIELD_MODES).default("required"),
    lunchMode: z.enum(FIELD_MODES).default("required"),
    branchMode: z.enum(FIELD_MODES).default("required"),
    emailMode: z.enum(CHOICE_MODES).default("required"),
    screenshotMode: z.enum(CHOICE_MODES).default("required"),
    questions: z.array(questionSchema).max(MAX_QUESTIONS, `At most ${MAX_QUESTIONS} questions.`).default([]),
    whatsappGroupLink: z.string().trim().max(300).default(""),
    confirmationMessage: z.string().trim().max(3000).default(""),
    notifyEmails: emailList.default(DEFAULT_NOTIFY_EMAILS),
    status: z.enum(OFFLINE_TOURNAMENT_STATUSES).default("draft"),
    closesAt: z.string().trim().max(40).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.entryFee > 0 && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(value.upiId)) {
      ctx.addIssue({ code: "custom", path: ["upiId"], message: "Please enter the UPI ID the entry fee is paid to (like name@okhdfcbank)." });
    }
    if (value.entryFee > 0 && !value.upiName) {
      ctx.addIssue({ code: "custom", path: ["upiName"], message: "Please enter the name the UPI account is in." });
    }
    if (value.whatsappGroupLink && !/^https:\/\/(chat\.whatsapp\.com|wa\.me|whatsapp\.com)\//i.test(value.whatsappGroupLink)) {
      ctx.addIssue({ code: "custom", path: ["whatsappGroupLink"], message: "The WhatsApp group link should start with https://chat.whatsapp.com/" });
    }
  });

export type OfflineTournamentInput = z.infer<typeof offlineTournamentSchema>;

export function slugify(text: string) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/** The settings the public form needs to know which questions to ask. */
export type RegistrationRules = {
  categories: string[];
  lunchOptions: string[];
  branchOptions: string[];
  dobMode: FieldMode;
  fideIdMode: FieldMode;
  fideRatingMode: FieldMode;
  categoryMode?: FieldMode;
  lunchMode?: FieldMode;
  branchMode?: FieldMode;
  emailMode?: ChoiceMode;
  questions?: CustomQuestion[];
  entryFee: number;
};

export type RegistrationValues = {
  name: string;
  countryCode: string;
  phone: string;
  email: string;
  dob: string;
  category: string;
  fideId: string;
  fideRating: number | null;
  lunch: string;
  branch: string;
  answers: QuestionAnswer[];
};

type CheckResult = { ok: true; values: RegistrationValues } | { ok: false; field: string; error: string };

const text = (value: unknown, max = 120) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** Age on the given day from a YYYY-MM-DD birth date. */
export function ageOn(dob: string, onDate: string) {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [y, m, d] = onDate.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

/**
 * Checks a public registration against the event's questions. The screenshot
 * is checked separately (it is a file), as is the seat count (it needs the DB).
 */
export function validateRegistration(rules: RegistrationRules, raw: Record<string, unknown>, today = new Date().toISOString().slice(0, 10)): CheckResult {
  const name = text(raw.name, 100);
  if (name.length < 2) return { ok: false, field: "name", error: "Please enter the player's full name." };

  const countryCode = /^\+\d{1,4}$/.test(String(raw.countryCode || "")) ? String(raw.countryCode) : "+91";
  const phoneProblem = exactPhoneNumberProblem(raw.phone, countryCode);
  if (phoneProblem) return { ok: false, field: "phone", error: phoneProblem };
  const phone = exactNationalNumber(raw.phone, countryCode);

  const email = text(raw.email, 120).toLowerCase();
  if (!email && rules.emailMode === "optional") {
    // Left blank on purpose: no confirmation email then.
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, field: "email", error: "Please enter a valid email address." };

  let dob = "";
  if (rules.dobMode !== "off") {
    dob = text(raw.dob, 10);
    if (!dob && rules.dobMode === "required") return { ok: false, field: "dob", error: "Please enter the player's date of birth." };
    if (dob) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(`${dob}T00:00:00Z`))) return { ok: false, field: "dob", error: "Please enter a valid date of birth." };
      if (dob >= today) return { ok: false, field: "dob", error: "The date of birth must be in the past." };
      if (ageOn(dob, today) > 110) return { ok: false, field: "dob", error: "Please check the year of birth." };
    }
  }

  let category = "";
  if (rules.categories.length && rules.categoryMode !== "off") {
    category = text(raw.category, 80);
    if (!category && rules.categoryMode === "optional") category = "";
    else if (!rules.categories.includes(category)) return { ok: false, field: "category", error: "Please choose a category." };
  }

  let fideId = "";
  if (rules.fideIdMode !== "off") {
    fideId = String(raw.fideId ?? "").replace(/\s+/g, "");
    if (!fideId && rules.fideIdMode === "required") return { ok: false, field: "fideId", error: "Please enter the FIDE ID." };
    if (fideId && !/^\d{4,12}$/.test(fideId)) return { ok: false, field: "fideId", error: "A FIDE ID is a number, like 46678131." };
  }

  let fideRating: number | null = null;
  if (rules.fideRatingMode !== "off") {
    const rawRating = String(raw.fideRating ?? "").trim();
    if (!rawRating && rules.fideRatingMode === "required") return { ok: false, field: "fideRating", error: "Please enter the FIDE rating (0 if unrated)." };
    if (rawRating) {
      const rating = Number(rawRating);
      if (!Number.isInteger(rating) || rating < 0 || rating > 3500) return { ok: false, field: "fideRating", error: "Please enter the FIDE rating as a number (0 if unrated)." };
      fideRating = rating;
    }
  }

  let lunch = "";
  if (rules.lunchOptions.length && rules.lunchMode !== "off") {
    lunch = text(raw.lunch, 80);
    if (!lunch && rules.lunchMode === "optional") lunch = "";
    else if (!rules.lunchOptions.includes(lunch)) return { ok: false, field: "lunch", error: "Please choose a lunch option." };
  }

  let branch = "";
  if (rules.branchOptions.length && rules.branchMode !== "off") {
    branch = text(raw.branch, 80);
    if (!branch && rules.branchMode === "optional") branch = "";
    else if (!rules.branchOptions.includes(branch)) return { ok: false, field: "branch", error: "Please choose a branch." };
  }

  const answers: QuestionAnswer[] = [];
  const given = (raw.answers && typeof raw.answers === "object" ? raw.answers : {}) as Record<string, unknown>;
  for (const question of rules.questions || []) {
    const field = `q_${question.id}`;
    const value = given[question.id];
    let answer = "";
    if (question.type === "checkboxes") {
      const picked = (Array.isArray(value) ? value : []).map((item) => String(item)).filter((item) => question.options.includes(item));
      answer = Array.from(new Set(picked)).join(", ");
    } else if (question.type === "paragraph") {
      answer = String(value ?? "").trim().slice(0, 2000);
    } else {
      answer = text(value, 300);
    }
    if (!answer) {
      if (question.required) return { ok: false, field, error: question.type === "checkboxes" || question.type === "choice" || question.type === "yesno" ? `Please answer: ${question.text}` : `Please fill in: ${question.text}` };
      continue;
    }
    if (question.type === "choice" && !question.options.includes(answer)) return { ok: false, field, error: `Please choose an answer for: ${question.text}` };
    if (question.type === "yesno" && answer !== "Yes" && answer !== "No") return { ok: false, field, error: `Please answer Yes or No: ${question.text}` };
    if (question.type === "number" && !/^-?\d+(\.\d+)?$/.test(answer)) return { ok: false, field, error: `Please enter a number for: ${question.text}` };
    if (question.type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(answer) || Number.isNaN(Date.parse(`${answer}T00:00:00Z`)))) return { ok: false, field, error: `Please enter a valid date for: ${question.text}` };
    answers.push({ id: question.id, question: question.text, type: question.type, answer });
  }

  return { ok: true, values: { name, countryCode, phone, email, dob, category, fideId, fideRating, lunch, branch, answers } };
}

/** Whether the public form takes registrations now. */
export function registrationState(event: { status: string; seats: number; seatsTaken: number; closesAt?: string | Date | null; date: string }, now = new Date()) {
  if (event.status === "draft") return "draft" as const;
  if (event.status === "closed") return "closed" as const;
  if (event.closesAt && new Date(event.closesAt).getTime() <= now.getTime()) return "closed" as const;
  // Closes at the end of the tournament day, India time.
  if (new Date(`${event.date}T23:59:59+05:30`).getTime() < now.getTime()) return "closed" as const;
  if (event.seatsTaken >= event.seats) return "full" as const;
  return "open" as const;
}

/** "Sunday, 13 December 2026" for a YYYY-MM-DD date. */
export function formatEventDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${date}T00:00:00Z`));
}

/** "15 Dec 2004" for a YYYY-MM-DD date of birth. */
export function formatDob(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date || "";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00Z`));
}

/** A upi://pay intent for the entry fee, which UPI apps open with the amount filled in. */
export function eventUpiUri(input: { upiId: string; upiName: string; amount: number; note: string }) {
  const params = new URLSearchParams({
    pa: input.upiId,
    pn: input.upiName,
    am: Number(input.amount).toFixed(2),
    cu: "INR",
    tn: input.note.replace(/[^\w\s/-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 50),
  });
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}

/** A name for comparing: lower case, letters only, words sorted ("Dey Soham" = "soham  dey."). */
export function nameKey(name: string) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

export type DuplicateReason = "phone" | "email" | "fideId" | "name";
export type DuplicateMatch = { id: string; regNo: number; reasons: DuplicateReason[] };
export const DUPLICATE_REASON_LABEL: Record<DuplicateReason, string> = {
  phone: "same WhatsApp number",
  email: "same email",
  fideId: "same FIDE ID",
  name: "same name",
};

/**
 * Possible duplicates among a tournament's registrations, for a person to rule
 * on: siblings share a parent's number and inbox, so a match is a flag, never
 * a block. Cancelled registrations are left out.
 */
export function findDuplicates(rows: { id: string; regNo: number; status?: string; name: string; countryCode: string; phone: string; email: string; fideId: string }[]) {
  const active = rows.filter((row) => row.status !== "cancelled");
  const result = new Map<string, DuplicateMatch[]>();
  for (const a of active) {
    for (const b of active) {
      if (a.id === b.id) continue;
      const reasons: DuplicateReason[] = [];
      if (a.phone && a.phone === b.phone && a.countryCode === b.countryCode) reasons.push("phone");
      if (a.email && a.email.toLowerCase() === b.email.toLowerCase()) reasons.push("email");
      if (a.fideId && a.fideId === b.fideId) reasons.push("fideId");
      if (nameKey(a.name) && nameKey(a.name) === nameKey(b.name)) reasons.push("name");
      if (reasons.length) result.set(a.id, [...(result.get(a.id) || []), { id: b.id, regNo: b.regNo, reasons }]);
    }
  }
  return result;
}
