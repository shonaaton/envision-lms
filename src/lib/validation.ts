import { z } from "zod";
import { COURSE_TIER_ENUM, COURSE_TIER_ENUM_WITH_MIXED_AND_BLANK } from "@/lib/courseTiers";
import { exactPhoneNumberProblem, phoneNumberProblem } from "@/lib/phoneCountryCodes";
import { CONTACT_INTEREST_VALUES } from "@/lib/contactEnquiries";
import {
  DEMO_AGE_GROUP_VALUES,
  DEMO_CHILD_LEVEL_VALUES,
  DEMO_COACHING_FORMAT_VALUES,
  DEMO_FEE_COMFORT_VALUES,
  DEMO_GOAL_VALUES,
  DEMO_START_TIMELINE_VALUES,
} from "@/lib/demoRequest";

const optionalText = (max: number) => z.preprocess((value) => (value == null || value === "" ? undefined : value), z.string().max(max).optional());

export const registerSchema = z.object({
  name: z.string().min(2).max(80),
  parentName: optionalText(80),
  email: z.string().email(),
  password: z.string().min(8).max(72),
  // Student demo signup only; staff apply through /careers.
  role: z.literal("student").default("student"),
  countryCode: optionalText(8),
  // Required: the signup form already enforces a phone number, and a lead
  // without one can neither be matched nor created in the CRM, so it would never
  // reach the sales pipeline. Length stays loose so international numbers pass.
  phone: z.string().trim().min(6, "Please enter a phone number.").max(40),
  city: optionalText(80),
  country: optionalText(80),
  level: z.preprocess((value) => (value == null || value === "" ? undefined : value), z.enum(["absolute_beginner", "beginner", "intermediate", "advanced", "federated"]).optional()),
  acceptedPrivacy: z.boolean().default(false),
  acceptedTerms: z.boolean().default(false),
  acceptedRefund: z.boolean().default(false),
}).superRefine((value, context) => {
  // Checked against the dialling code the form collected, because the two are
  // only meaningful together: "9162903499998" is a fine string and an impossible
  // +91 number. A signup that gets past this point is messaged for the life of
  // the lead, so a typo here is a lead nobody can reach.
  const problem = phoneNumberProblem(value.phone, value.countryCode);
  if (problem) context.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: problem });
});

export const loginSchema = z.object({
  email: z.string().min(2),
  password: z.string().min(1),
});

export const addUserSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  countryCode: optionalText(8),
  phone: optionalText(40),
  password: z.string().min(8).max(72).optional(), // auto-generated if omitted
  role: z.enum(["student", "instructor", "admin", "sub-admin"]),
  accessRole: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  accountStatus: z.enum(["demo", "enrolled", "coach_applicant", "approved", "rejected"]).optional(),
  tags: z.array(z.string()).default([]),
  batches: z.array(z.string()).default([]),
  fideId: z.string().optional(),
  rating: z.number().int().min(0).max(3500).default(0),
  notes: z.string().optional(),
});

export const batchSchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().optional(),
  coach: z.string().optional(),
  students: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  level: z.enum(COURSE_TIER_ENUM).default("beginner"),
  capacity: z.number().int().min(1).max(100).default(8),
});

/**
 * Editable fields on an existing batch.
 *
 * Deliberately not `batchSchema.partial()`. The closure and pause trail
 * (`isActive`, `closedAt`, `closedForStudents`, `isPaused`, `pausedUntil`,
 * `pausedForStudents`) and the `studentEnrollments` join dates are owned by the
 * closure, pause and enrolment flows, which keep them in step with the matching
 * `StudentPause` record and the batch's classrooms. A batch paused through a
 * plain edit has no pause record behind it and can never be resumed, so those
 * fields are not editable here at any cost.
 *
 * `.strict()` rather than a silent drop: an unknown key means the caller and
 * this list have drifted apart, and failing loudly is how that gets noticed.
 */
export const batchUpdateSchema = z
  .object({
    name: z.string().min(2).max(80),
    description: z.string().max(2000),
    // "" is the "No coach" option in the edit form, and unassigns the coach.
    coach: z.union([z.literal(""), z.string().regex(/^[a-f\d]{24}$/i)]),
    students: z.array(z.string().regex(/^[a-f\d]{24}$/i)),
    tags: z.array(z.string().max(40)),
    level: z.enum(COURSE_TIER_ENUM),
    capacity: z.number().int().min(1).max(100),
  })
  .partial()
  .strict();

export const classroomSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().optional(),
  level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  feePerMonth: z.number().int().min(0).default(0),
  meetingProvider: z.enum(["chessplay", "lichess", "zoom", "meet", "other"]).default("chessplay"),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  frequency: z.enum(["weekly", "biweekly", "custom"]).default("weekly"),
  repeatEvery: z.number().int().min(1).default(1),
  daysOfWeek: z
    .array(
      z.object({
        day: z.number().int().min(0).max(6),
        slots: z
          .array(
            z.object({
              startTime: z.string(),
              durationMinutes: z.number().int().min(15).default(60),
            })
          )
          .default([]),
      })
    )
    .default([]),
  endCondition: z.enum(["on_date", "after_n_sessions", "never"]).default("on_date"),
  endAfterSessions: z.number().int().min(1).optional(),
  coach: z.string().optional(),
  students: z.array(z.string()).default([]),
  batches: z.array(z.string()).default([]),
});

const assignmentActivityTypeSchema = z.enum([
  "solve_position",
  "quiz",
  "written_answer",
  "play_computer",
  "find_best_move",
  "find_combination",
  "study_pgn",
  "analyze_position",
  "endgame_practice",
  "opening_practice",
]);

const assignmentQuizOptionSchema = z.object({
  id: z.string(),
  text: z.string(),
  correct: z.boolean().default(false),
});

const assignmentActivityItemSchema = z.object({
  id: z.string(),
  title: z.string().optional(),
  question: z.string().optional(),
  positionFen: z.string().optional(),
  options: z.array(assignmentQuizOptionSchema).default([]),
  multipleCorrect: z.boolean().default(false),
  explanation: z.string().optional(),
  expectedAnswer: z.string().optional(),
  answerText: z.string().optional(),
  fen: z.string().optional(),
  solution: z.array(z.string()).default([]),
  pgn: z.string().optional(),
  pgnTitle: z.string().optional(),
  pgnSourceId: z.string().optional(),
  source: z.any().optional(),
  correctAnswers: z.array(z.number().int().min(0)).default([]),
  points: z.number().int().min(0).default(1),
});

const assignmentActivitySchema = z.object({
  type: assignmentActivityTypeSchema,
  title: z.string().min(1).default("Untitled activity"),
  instructions: z.string().optional(),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  points: z.number().int().min(0).default(1),
  timeLimitMinutes: z.number().int().min(0).default(0),
  topic: z.string().optional(),
  opening: z.string().optional(),
  endgame: z.string().optional(),
  tacticalTheme: z.string().optional(),
  tags: z.array(z.string()).default([]),
  fen: z.string().optional(),
  solution: z.array(z.string()).default([]),
  pgn: z.string().optional(),
  pgnTitle: z.string().optional(),
  pgnSourceId: z.string().optional(),
  source: z.any().optional(),
  items: z.array(assignmentActivityItemSchema).default([]),
  quiz: z
    .object({
      question: z.string().optional(),
      options: z.array(assignmentQuizOptionSchema).default([]),
      correctAnswers: z.array(z.number().int().min(0)).default([]),
      multipleCorrect: z.boolean().default(false),
      explanation: z.string().optional(),
      positionFen: z.string().optional(),
      expectedAnswer: z.string().optional(),
    })
    .optional(),
  computer: z
    .object({
      strength: z.string().default("beginner"),
      rating: z.number().int().min(0).max(3500).optional(),
      side: z.enum(["white", "black", "random"]).default("white"),
      objective: z.string().optional(),
      timeControl: z
        .object({
          type: z.enum(["untimed", "fixed", "increment"]).default("untimed"),
          minutes: z.number().int().min(0).default(0),
          increment: z.number().int().min(0).default(0),
        })
        .optional(),
      completion: z.string().optional(),
      requiredMoves: z.number().int().min(0).optional(),
    })
    .optional(),
});

export const homeworkSchema = z.object({
  classroom: z.string(),
  title: z.string().min(2),
  description: z.string().optional(),
  instructions: z.string().optional(),
  assignedStudents: z.array(z.string()).default([]),
  assignedBatches: z.array(z.string()).default([]),
  assignAllStudents: z.boolean().default(false),
  dueAt: z.string().datetime().optional(),
  numberOfAttempts: z.number().int().min(1).default(1),
  timeLimitMinutes: z.number().int().min(0).default(0),
  activities: z.array(assignmentActivitySchema).default([]),
  puzzles: z
    .array(
      z.object({
        fen: z.string(),
        solution: z.array(z.string()).default([]),
        prompt: z.string().optional(),
        points: z.number().int().min(1).default(1),
      })
    )
    .default([]),
});

export const assignmentTemplateSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().optional(),
  instructions: z.string().optional(),
  course: z.string().optional(),
  courseName: z.string().optional(),
  level: z.enum(COURSE_TIER_ENUM_WITH_MIXED_AND_BLANK).default(""),
  levelName: z.string().optional(),
  topicName: z.string().min(1).max(160),
  activities: z.array(assignmentActivitySchema).default([]),
  puzzles: z
    .array(
      z.object({
        fen: z.string(),
        solution: z.array(z.string()).default([]),
        prompt: z.string().optional(),
        points: z.number().int().min(1).default(1),
      })
    )
    .default([]),
  numberOfAttempts: z.number().int().min(1).default(1),
  timeLimitMinutes: z.number().int().min(0).default(0),
  targetMode: z.enum(["classroom_batches", "all_class_students", "specific_batches", "specific_students"]).default("classroom_batches"),
  defaultBatches: z.array(z.string()).default([]),
  defaultStudents: z.array(z.string()).default([]),
  duePolicy: z
    .object({
      type: z.enum(["before_next_class", "days_after_class"]).default("before_next_class"),
      minutesBefore: z.number().int().min(0).default(1),
      daysAfterClass: z.number().int().min(1).default(7),
      noNextClassBehavior: z.enum(["assign_without_due", "skip"]).default("assign_without_due"),
    })
    .default({ type: "before_next_class", minutesBefore: 1, daysAfterClass: 7, noNextClassBehavior: "assign_without_due" }),
  autoAssign: z.boolean().default(true),
  isActive: z.boolean().default(true),
  linkStatus: z.enum(["linked", "needs_review", "unlinked"]).default("unlinked"),
  source: z
    .object({
      kind: z.enum(["manual", "pgn_import", "mcq_import"]).default("manual"),
      pgnIds: z.array(z.string()).default([]),
      fileNames: z.array(z.string()).default([]),
      importBatchId: z.string().optional(),
    })
    .optional(),
});

export const bookingSchema = z.object({
  instructor: z.string().optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  preferredDate: z.string().optional(),
  preferredTime: z.string().optional(),
  timezone: z.string().optional(),
  idempotencyKey: z.string().max(120).optional(),
  bookingType: z.enum(["demo", "credit_class", "regular"]).default("regular"),
  notes: z.string().max(1000).optional(),
});

/**
 * Website checkout pays invoices only, and the server takes the price from the
 * invoice. Anything else would be a purchase at a price the browser chose.
 */
export const orderSchema = z.object({
  purpose: z.literal("invoice"),
  refId: z.string().regex(/^[0-9a-f]{24}$/i, "Invoice required"),
});

/**
 * The public contact form.
 *
 * `website` is a honeypot: a real person never sees the field, so anything in it
 * came from a bot. The phone check is the same one registration uses, because a
 * WhatsApp number that cannot be dialled makes the whole submission worthless.
 */
/**
 * The child's assessment form (2026-12-02, Form Optimization guide): every
 * qualification question is required, and so is the parent / guardian
 * confirmation. The class is online by definition, so `interest` is set by the
 * server, never chosen.
 */
const choice = (values: [string, ...string[]], message: string) => z.enum(values, { errorMap: () => ({ message }) });

const demoRequestFields = z.object({
  parentName: z.string().trim().min(2, "Please enter your full name.").max(80),
  countryCode: z.string().trim().min(1).max(8),
  phone: z.string().trim().min(6, "Please enter a valid WhatsApp number.").max(40),
  childName: z.string().trim().min(1, "Please enter your child's first name.").max(60),
  ageGroup: choice(DEMO_AGE_GROUP_VALUES, "Please choose your child's age."),
  childLevel: choice(DEMO_CHILD_LEVEL_VALUES, "Please choose your child's current chess level."),
  goal: choice(DEMO_GOAL_VALUES, "Please choose what you would like your child to achieve."),
  coachingFormat: choice(DEMO_COACHING_FORMAT_VALUES, "Please choose a coaching format."),
  feeComfort: choice(DEMO_FEE_COMFORT_VALUES, "Please tell us whether you are comfortable with the programme fees."),
  startTimeline: choice(DEMO_START_TIMELINE_VALUES, "Please tell us when you are looking to start."),
  /** Optional since 2026-12-02: the welcome WhatsApp and "Confirm call-back" use it when given. */
  preferredTime: optionalText(80),
  parentConfirmed: z.literal(true, {
    errorMap: () => ({ message: "Please confirm that you are the child's parent or legal guardian." }),
  }),
  sourcePath: optionalText(200),
  /** The browser's IANA timezone, so sales see the family's clock. Checked before it is saved. */
  timeZone: optionalText(64),
  /** Ad tags from the landing link. Cleaned by sanitizeLeadSource, never trusted as-is. */
  source: z.unknown().optional(),
  website: optionalText(200),
});

function exactPhoneCheck(value: { phone: string; countryCode: string }, context: z.RefinementCtx) {
  // Exact length, not the portal's looser check: the code goes to this number on WhatsApp.
  const problem = exactPhoneNumberProblem(value.phone, value.countryCode);
  if (problem) context.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: problem });
}

export const demoRequestSchema = demoRequestFields.superRefine(exactPhoneCheck);

/**
 * /register's first submit (2026-12-08): the assessment form's questions
 * (`childName` is the student's name) plus what a demo account needs on top.
 * The password is not here: it is only sent once the WhatsApp code is right.
 */
export const registerStartSchema = demoRequestFields
  .extend({
    email: z.string().trim().email("Please enter a valid email address.").max(120),
    city: z.string().trim().min(1, "Please enter the city.").max(80),
    country: z.string().trim().min(1, "Please select the country.").max(80),
  })
  .superRefine(exactPhoneCheck);

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(80),
  email: z.string().trim().email("Please enter a valid email address."),
  address: optionalText(300),
  countryCode: z.string().trim().min(1).max(8),
  phone: z.string().trim().min(6, "Please enter a valid WhatsApp number.").max(40),
  interest: z.enum(CONTACT_INTEREST_VALUES as [string, ...string[]], {
    errorMap: () => ({ message: "Please choose online classes or a centre." }),
  }),
  message: optionalText(2000),
  sourcePath: optionalText(200),
  website: optionalText(200),
}).superRefine((value, context) => {
  const problem = phoneNumberProblem(value.phone, value.countryCode);
  if (problem) context.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: problem });
});
