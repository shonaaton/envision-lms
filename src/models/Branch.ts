import { Schema, model, models, type InferSchemaType } from "mongoose";
import { BRANCHES } from "@/lib/branch/scope";

/**
 * The offline branch portal (Bowbazar). Kept in its own collections so nothing
 * here reaches the online academy's attendance, invoices, accounts or reports.
 * Branch accounts themselves are `User` documents with `branch` set - see
 * lib/branch/scope.ts for how the online app is kept from seeing them.
 */

/**
 * A weekly class time. A slot is either online or offline, never mixed. Online
 * slots are the branch's online classes (Online Classes screen): they carry a
 * name and a coach, and several may run at the same time.
 */
const BranchSlotSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    name: String, // online classes: "Upasana's class"; centre slots go by their time
    coach: { type: Schema.Types.ObjectId, ref: "User" }, // online classes: who teaches it
    // 0 = Sunday ... 6 = Saturday, like Date#getDay.
    dayOfWeek: { type: Number, min: 0, max: 6, required: true },
    startTime: { type: String, required: true }, // "17:00", IST
    endTime: { type: String, required: true },
    mode: { type: String, enum: ["online", "offline"], default: "offline" },
    capacity: { type: Number, default: 7, min: 1, max: 50 },
    meetingUrl: String,
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
// One centre slot per day and time; online classes may share a time.
BranchSlotSchema.index(
  { branch: 1, dayOfWeek: 1, startTime: 1 },
  { unique: true, name: "offline_slot_time_unique", partialFilterExpression: { mode: "offline" } }
);
/** The index before online classes could share a time; dropped by ensureBranchSlotIndexes. */
export const OLD_SLOT_TIME_INDEX = "branch_1_dayOfWeek_1_startTime_1";

/**
 * The branch's record of one student: the family details the admission form
 * collects, the slots they sit in and what they pay. The login itself is the
 * linked `User`.
 */
/** A change to one month that is not billed yet. */
const BranchFeeMonthSchema = new Schema(
  {
    month: { type: String, required: true },
    amount: { type: Number, min: 0 }, // paise; unset = the regular fee
    waived: { type: Boolean, default: false },
    reason: String,
    setByName: String,
    setAt: Date,
  },
  { _id: false }
);

const BranchStudentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    name: { type: String, required: true },
    // The centre's own registration number ("ECA-2025-5347"), carried over from
    // the sheets it kept before the portal. Re-running the import matches on it.
    regNo: { type: String, index: true },
    slots: [{ type: Schema.Types.ObjectId, ref: "BranchSlot", index: true }],
    parentName: String,
    fatherName: String,
    motherName: String,
    phone: { type: String, index: true },
    email: { type: String, lowercase: true },
    address: String,
    school: String,
    dateOfBirth: Date,
    // Paise, like every amount in the app. Fixed per student: siblings and
    // old joiners can pay different amounts.
    monthlyFee: { type: Number, default: 0, min: 0 },
    // A standing discount on every monthly bill (siblings, scholarships).
    discount: {
      kind: { type: String, enum: ["percent", "flat"] },
      value: { type: Number, min: 0 }, // percent, or paise
      reason: String,
    },
    // One-time fee added to the first bill; set when the student joins.
    admissionFee: { type: Number, default: 0, min: 0 },
    // Set once the admission fee is on a bill, so coming back after a break never charges it again.
    admissionFeeBilledAt: Date,
    // How the family pays: a longer plan raises the whole period's bills at its start, at the plan's discount.
    feePlan: { type: String, enum: ["monthly", "quarterly", "half_yearly", "yearly"], default: "monthly" },
    // First month ("YYYY-MM") this student is billed for.
    feeStartMonth: { type: String, required: true },
    // Changes for months not billed yet, used when that month's bill is raised:
    // a different fee for one month, or the month waived.
    feeMonths: { type: [BranchFeeMonthSchema], default: undefined },
    // A new regular fee from a future month on. Becomes `monthlyFee` once that month is billed.
    feeChange: {
      from: String,
      amount: Number,
      setByName: String,
      setAt: Date,
    },
    admissionDate: { type: Date, default: Date.now },
    status: { type: String, enum: ["active", "inactive"], default: "active", index: true },
    inactiveSince: Date,
    inactiveReason: String,
    notes: String,
    // The academy course and level the student is on - the same syllabus as
    // online. Names are snapshots, so the page reads right if the course is renamed.
    course: { type: Schema.Types.ObjectId, ref: "Course", index: true },
    courseName: String,
    courseLevel: Schema.Types.ObjectId, // the level's _id inside the course
    courseLevelName: String,
    courseLevelSince: Date,
    // Topics staff marked done by hand: what a child learnt before the portal's
    // registers began. Counted as done beside the topics the registers show.
    topicsMarkedDone: [
      {
        _id: false,
        level: String, // the course level's id
        topic: String, // the topic's id
        name: String, // snapshot, so the record still reads if the syllabus changes
        markedAt: Date,
        markedByName: String,
      },
    ],
    // The admission form the family filled in, which holds their identity document.
    admission: { type: Schema.Types.ObjectId, ref: "BranchAdmission" },
    // When the family was last sent the welcome message with a set-password link.
    welcomeSentAt: Date,
    // One-to-one class credits left: bought in packs, one used per class taken.
    // Below zero means classes were taken before a pack was bought. The history
    // is BranchCreditEntry; this is only kept in step with it ($inc).
    classCredits: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
BranchStudentSchema.index({ branch: 1, status: 1, name: 1 });

const BranchPaymentSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 1 },
    // "other" is a payment carried over from the old fees report, which never
    // said how the family paid.
    mode: { type: String, enum: ["cash", "upi", "bank", "other"], required: true },
    paidAt: { type: Date, required: true },
    reference: String,
    note: String,
    collectedBy: { type: Schema.Types.ObjectId, ref: "User" },
    collectedByName: String,
    // "BB/26-27/0001", numbered per branch and financial year. Old carried-over payments have none.
    receiptNo: { type: String, index: true },
  },
  { timestamps: true }
);

/**
 * One month's fee for one student. Non-GST, no invoice number: these never
 * enter the online invoice series or the accounts dashboard.
 */
const BranchFeeBillSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true, index: true },
    month: { type: String, required: true, index: true }, // "YYYY-MM"
    amount: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    lateFee: { type: Number, default: 0, min: 0 },
    lateFeeAppliedAt: Date,
    admissionFee: { type: Number, default: 0, min: 0 },
    // The fee plan's discount on this month, apart from the student's own discount.
    planDiscount: { type: Number, default: 0, min: 0 },
    // One-off items added to the month: tournament entry, books, a chess set.
    charges: [
      {
        label: { type: String, required: true },
        // "classes" = a pack of one-to-one class credits (lib/branch/credits.ts).
        kind: { type: String, enum: ["tournament", "material", "exam", "event", "classes", "other"], default: "other" },
        amount: { type: Number, required: true, min: 1 },
        credits: Number, // "classes" only: how many classes the pack gave
        creditEntry: { type: Schema.Types.ObjectId, ref: "BranchCreditEntry" },
        note: String,
        addedBy: { type: Schema.Types.ObjectId, ref: "User" },
        addedByName: String,
        addedAt: { type: Date, default: Date.now },
      },
    ],
    payments: [BranchPaymentSchema],
    paidAmount: { type: Number, default: 0 },
    status: { type: String, enum: ["unpaid", "partial", "paid", "waived"], default: "unpaid", index: true },
    waivedReason: String,
    source: { type: String, enum: ["auto", "manual", "import"], default: "auto" },
    note: String,
  },
  { timestamps: true }
);
BranchFeeBillSchema.index({ student: 1, month: 1 }, { unique: true });

/** One student's line on a day's register. */
const BranchAttendanceRecordSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User" },
    // Snapshot: the register keeps reading right if the student is renamed or removed.
    name: String,
    status: { type: String, enum: ["present", "late", "absent", "excused"], required: true },
    // What was taught to this student. There is no classroom planning sessions
    // ahead, so this is the record of where each child has reached; matched
    // against their course level's topics in lib/branch/courses.ts.
    topic: String,
    // Shown to the family on the student's page.
    note: String,
    // Homework given on paper or by word of mouth, beside any portal homework.
    homeworkNote: String,
    // Sat in this slot for the day without being one of its members.
    guest: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * A slot's register for one day. Kept apart from the online `Attendance`
 * collection, so it never reaches online reports, pay or feedback.
 */
const BranchAttendanceSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    slot: { type: Schema.Types.ObjectId, ref: "BranchSlot", required: true },
    date: { type: String, required: true }, // "YYYY-MM-DD", academy calendar
    // Snapshot of the slot as it was that day; slot times can be edited later.
    slotLabel: String,
    mode: { type: String, enum: ["online", "offline"] },
    records: [BranchAttendanceRecordSchema],
    homework: [{ type: Schema.Types.ObjectId, ref: "Homework" }],
    // "studentId:templateId" pairs auto-shared from this register. A student
    // taken off auto-shared homework by hand is not given it again on re-save.
    autoShared: { type: [String], default: undefined },
    markedBy: { type: Schema.Types.ObjectId, ref: "User" },
    markedByName: String,
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByName: String,
  },
  { timestamps: true }
);
BranchAttendanceSchema.index({ slot: 1, date: 1 }, { unique: true });
BranchAttendanceSchema.index({ branch: 1, date: -1 });
BranchAttendanceSchema.index({ "records.student": 1, date: -1 });

/** A file a family uploaded with the admission form, kept outside the public uploads. */
const BranchAdmissionFileSchema = new Schema(
  {
    storedName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: Number,
  },
  { _id: false }
);

/**
 * An admission the centre started and the family completes from a link. The
 * link's token is stored only as a hash; sending it again makes a new one.
 */
const BranchAdmissionSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    status: { type: String, enum: ["sent", "submitted", "approved", "rejected", "cancelled"], default: "sent", index: true },
    // "new" makes a student on approval; "update" completes the record of the
    // student in `student`, who is already at the centre.
    kind: { type: String, enum: ["new", "update"], default: "new" },
    // What the centre knew when it sent the link.
    prefill: {
      name: String,
      parentName: String,
      phone: String,
      email: String,
      fatherName: String,
      motherName: String,
      school: String,
      dateOfBirth: String, // "YYYY-MM-DD"
      slots: [{ type: Schema.Types.ObjectId, ref: "BranchSlot" }],
      monthlyFee: { type: Number, default: 0 }, // paise
      feeStartMonth: String, // "YYYY-MM": the first month billed; empty = the month of approval
      note: String,
    },
    // What the family sent back.
    form: {
      name: String,
      dateOfBirth: String,
      school: String,
      parentName: String,
      fatherName: String,
      motherName: String,
      phone: String,
      email: String,
      address: String,
    },
    photo: BranchAdmissionFileSchema,
    idDocument: BranchAdmissionFileSchema,
    submittedAt: Date,
    sends: { type: Number, default: 1 },
    lastSentAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
    decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    decidedByName: String,
    decidedAt: Date,
    rejectReason: String,
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent" },
  },
  { timestamps: true }
);
BranchAdmissionSchema.index({ branch: 1, createdAt: -1 });

/**
 * A class-time change: one week's class moved to another slot that week, or a
 * slot given up for another for good. Asked for by the family and decided by
 * staff, or made directly by staff (then approved from the start).
 */
const BranchSlotChangeSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: "User" },
    studentName: String,
    type: { type: String, enum: ["week", "permanent"], required: true },
    // The class given up. Optional for a permanent change by a student with no slot yet.
    fromSlot: { type: Schema.Types.ObjectId, ref: "BranchSlot" },
    toSlot: { type: Schema.Types.ObjectId, ref: "BranchSlot", required: true },
    // One-week moves only: the class missed and the class attended instead, same week.
    fromDate: String,
    toDate: { type: String, index: true },
    // Snapshots, so the history reads right after slot times are edited.
    fromLabel: String,
    toLabel: String,
    reason: String,
    status: { type: String, enum: ["pending", "approved", "rejected", "cancelled"], default: "pending", index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: "User" },
    requestedByName: String,
    requestedByStaff: { type: Boolean, default: false },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    decidedByName: String,
    decidedAt: Date,
    decisionNote: String,
  },
  { timestamps: true }
);
BranchSlotChangeSchema.index({ branch: 1, status: 1, createdAt: -1 });
BranchSlotChangeSchema.index({ toSlot: 1, toDate: 1, status: 1 });
BranchSlotChangeSchema.index({ fromSlot: 1, fromDate: 1, status: 1 });

/** How the branch runs its fees and family messages. One per branch; everything starts off. */
const BranchSettingsSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, unique: true },
    admissionFee: { type: Number, default: 0, min: 0 }, // paise, suggested for each new student
    proRataFirstMonth: { type: Boolean, default: false },
    // Percent off each month for families paying a longer plan up front.
    planDiscounts: {
      quarterly: { type: Number, default: 0, min: 0, max: 100 },
      half_yearly: { type: Number, default: 0, min: 0, max: 100 },
      yearly: { type: Number, default: 0, min: 0, max: 100 },
    },
    lateFee: { type: Number, default: 0, min: 0 }, // paise; 0 = off
    lateFeeAfterDay: { type: Number, default: 10, min: 1, max: 28 },
    remindersEnabled: { type: Boolean, default: false },
    reminderDays: { type: [Number], default: [1, 5, 10] },
    receiptPrefix: { type: String, default: "BB" },
    parentReportEnabled: { type: Boolean, default: false },
    absenceAlertAfter: { type: Number, default: 3, min: 2, max: 10 },
    // Homework templates shared automatically from each saved register (on unless switched off).
    autoHomework: { type: Boolean, default: true },
    // One-to-one class packs offered for sale: "8 classes for ₹4,000".
    creditPacks: {
      type: [new Schema({ classes: { type: Number, required: true, min: 1 }, price: { type: Number, required: true, min: 0 }, label: String }, { _id: true })],
      default: undefined,
    },
    // Feature access: what managers and coaches may do. Unset means the defaults in lib/branch/rules.ts.
    roleAccess: { type: Schema.Types.Mixed, default: undefined },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

/** Running numbers (receipts), claimed atomically with $inc. */
const BranchCounterSchema = new Schema({ key: { type: String, required: true, unique: true }, seq: { type: Number, default: 0 } });

/** Someone waiting for a seat in a full slot - a new family or a current student wanting to move. */
const BranchWaitlistSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    slot: { type: Schema.Types.ObjectId, ref: "BranchSlot", required: true, index: true },
    name: { type: String, required: true },
    phone: String,
    note: String,
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent" },
    status: { type: String, enum: ["waiting", "placed", "removed"], default: "waiting", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
    closedAt: Date,
    // Families who joined from the public centre page.
    source: { type: String, enum: ["staff", "website"], default: "staff" },
    parentName: String,
    email: String,
    /** Last time the family was told a seat freed up; one message per day at most. */
    notifiedAt: Date,
    notifyCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/**
 * A family who asked about the centre on the public contact form. They are sent
 * the open slots and fees straight away; staff follow up and convert the lead
 * into an admission (which sends the admission form).
 */
const BranchLeadSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    name: { type: String, required: true },
    email: String,
    countryCode: String,
    phone: String, // ten digits for +91, else as typed
    address: String,
    message: String,
    contactMessage: { type: Schema.Types.ObjectId, ref: "ContactMessage" },
    /** The main portal's Offline Lead that was routed into this branch CRM. */
    offlineLead: { type: Schema.Types.ObjectId, ref: "OfflineLead" },
    /** "manual" = added by branch staff (walk-in, phone call); absent = website or CRM. */
    source: String,
    createdByName: String,
    status: { type: String, enum: ["new", "contacted", "converted", "closed"], default: "new", index: true },
    note: String,
    autoReply: { email: String, whatsapp: String, sentAt: Date },
    admission: { type: Schema.Types.ObjectId, ref: "BranchAdmission" },
    convertedAt: Date,
    updatedByName: String,
  },
  { timestamps: true }
);
BranchLeadSchema.index({ branch: 1, createdAt: -1 });
BranchLeadSchema.index({ offlineLead: 1 }, { unique: true, sparse: true });

/** One family message about one month: what the student did, as sent. */
const BranchMonthlyReportSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true },
    month: { type: String, required: true }, // "YYYY-MM"
    data: Schema.Types.Mixed,
    sentAt: Date,
    channels: [String],
  },
  { timestamps: true }
);
BranchMonthlyReportSchema.index({ student: 1, month: 1 }, { unique: true });

/** One fee reminder per student per day, claimed before sending so a restart never repeats it. */
const BranchReminderLogSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
    amount: Number,
    channels: [String],
    manual: { type: Boolean, default: false },
  },
  { timestamps: true }
);
BranchReminderLogSchema.index({ student: 1, date: 1 }, { unique: true });

/** A message from the centre to its families: everyone, some classes, or chosen students. */
const BranchAnnouncementSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    audience: { type: String, enum: ["all", "slots", "students"], default: "all" },
    slots: [{ type: Schema.Types.ObjectId, ref: "BranchSlot" }],
    students: [{ type: Schema.Types.ObjectId, ref: "BranchStudent" }],
    // The logins it reached, so a family's page can list what was sent to them.
    recipients: [{ type: Schema.Types.ObjectId, ref: "User", index: true }],
    emailed: { type: Number, default: 0 },
    kind: { type: String, enum: ["announcement", "holiday"], default: "announcement" },
    /**
     * "Send on WhatsApp": the announcement becomes its own Meta template
     * (WhatsAppTemplate library row). Once Meta approves it, the
     * branch_announcement_whatsapp job sends it once to each family the
     * audience reaches at that moment. Rules: announcementWhatsAppRules.ts.
     */
    whatsapp: {
      type: new Schema(
        {
          template: { type: Schema.Types.ObjectId, ref: "WhatsAppTemplate" },
          templateName: String,
          language: { type: String, default: "en" },
          // not_submitted | pending | approved | rejected | sending | sent
          status: { type: String, index: true },
          rejectionReason: { type: String, default: "" },
          submissionError: { type: String, default: "" },
          submittedAt: Date,
          approvedAt: Date,
          sendStartedAt: Date,
          sentAt: Date,
          lastCheckedAt: Date,
          counts: {
            type: new Schema({ sent: Number, failed: Number, unconfirmed: Number, noPhone: Number, sameFamily: Number }, { _id: false }),
            default: undefined,
          },
        },
        { _id: false }
      ),
      default: undefined,
    },
    archivedAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
  },
  { timestamps: true }
);
BranchAnnouncementSchema.index({ branch: 1, createdAt: -1 });

/**
 * One student's WhatsApp copy of an announcement. Created (claimed) before the
 * send, so a re-run of the job never sends twice. `sentPhone` is set only on
 * the row that owns the send to that number: a second child of the same family
 * hits the unique index and is recorded as `same_family` instead.
 */
const BranchAnnouncementSendSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true },
    announcement: { type: Schema.Types.ObjectId, ref: "BranchAnnouncement", required: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true },
    phone: String, // "91" + ten digits, or empty when the family has none
    sentPhone: String,
    // processing | sent | failed | unconfirmed | no_phone | same_family
    state: { type: String, required: true },
    error: { type: String, default: "" },
    messageId: { type: Schema.Types.ObjectId, ref: "WhatsAppMessage" },
    metaMessageId: String,
  },
  { timestamps: true }
);
BranchAnnouncementSendSchema.index({ announcement: 1, student: 1 }, { unique: true });
BranchAnnouncementSendSchema.index({ announcement: 1, sentPhone: 1 }, { unique: true, partialFilterExpression: { sentPhone: { $type: "string" } } });

/** A day the centre is closed: every class, or just some. Registers can't be taken for those classes. */
const BranchHolidaySchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    date: { type: String, required: true, index: true }, // "YYYY-MM-DD"
    slots: [{ type: Schema.Types.ObjectId, ref: "BranchSlot" }], // empty = the whole centre
    reason: { type: String, required: true },
    announcement: { type: Schema.Types.ObjectId, ref: "BranchAnnouncement" },
    cancelledAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
  },
  { timestamps: true }
);

/**
 * One date of a weekly online class that differs from the usual week: a
 * cancelled meeting, one moved to another day or time, an extra meeting, or
 * students added for that one meeting only (`guests`). Rules: classSessionRules.ts.
 */
const BranchClassSessionSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    slot: { type: Schema.Types.ObjectId, ref: "BranchSlot", required: true },
    kind: { type: String, enum: ["regular", "cancelled", "moved", "extra"], required: true },
    date: { type: String, required: true }, // "YYYY-MM-DD": the day it meets (cancelled: the day it would have)
    fromDate: String, // moved: the usual date it replaces
    startTime: String, // moved / extra
    endTime: String,
    guests: [{ type: Schema.Types.ObjectId, ref: "BranchStudent" }],
    reason: String,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
    updatedByName: String,
  },
  { timestamps: true }
);
BranchClassSessionSchema.index({ slot: 1, date: 1 }, { unique: true });
BranchClassSessionSchema.index({ slot: 1, fromDate: 1 });
BranchClassSessionSchema.index({ branch: 1, date: 1 });
BranchClassSessionSchema.index({ guests: 1, date: 1 });

/** A student's result or milestone, kept by the centre and shown on the student's page. */
const BranchAchievementSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true, index: true },
    studentName: String,
    title: { type: String, required: true }, // the tournament or milestone
    result: { type: String, required: true }, // "1st place", "Rated 1450"
    level: { type: String, enum: ["Centre", "District", "State", "National", "International", "Rating", "Other"], default: "Other" },
    date: String, // "YYYY-MM-DD"
    note: String,
    imageUrl: String,
    showOnPortal: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
  },
  { timestamps: true }
);
BranchAchievementSchema.index({ branch: 1, date: -1 });


/**
 * One line of the branch's cashbook: an expense, or income that is not a fee
 * collected in the portal (those are read live from the fee bills). Imported
 * lines keep the account statement's own wording; `sourceKey` lets the import
 * run again without adding a line twice.
 */
const BranchCashEntrySchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    date: { type: String, required: true }, // "YYYY-MM-DD", academy calendar
    kind: { type: String, enum: ["income", "expense"], required: true },
    amount: { type: Number, required: true, min: 0 }, // paise
    description: { type: String, required: true },
    category: { type: String, required: true, default: "other" },
    // On the statement's fee rows and fee corrections.
    regNo: String,
    month: String, // "YYYY-MM"
    note: String,
    source: { type: String, enum: ["import", "manual"], required: true },
    sourceKey: String,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
    updatedByName: String,
  },
  { timestamps: true }
);
BranchCashEntrySchema.index({ branch: 1, date: -1 });
BranchCashEntrySchema.index({ branch: 1, sourceKey: 1 }, { unique: true, partialFilterExpression: { sourceKey: { $type: "string" } } });

/**
 * The homework auto-share log: one line per student per register, saying what
 * the topic sent them or why nothing went. Bowbazar's own, so the online
 * automation log never shows branch classes. A line is re-written on every
 * register save; `resolvedAt` marks a miss that staff fixed by hand.
 */
const BranchHomeworkLogSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true },
    register: { type: Schema.Types.ObjectId, ref: "BranchAttendance", required: true },
    slot: { type: Schema.Types.ObjectId, ref: "BranchSlot", required: true },
    date: { type: String, required: true }, // class date, "YYYY-MM-DD"
    slotLabel: String,
    mode: { type: String, enum: ["online", "offline"] },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true },
    studentName: String,
    topic: String,
    levelName: String,
    status: { type: String, enum: ["shared", "no_topic", "no_login", "no_template"], required: true },
    reason: String,
    template: { type: Schema.Types.ObjectId, ref: "AssignmentTemplate" },
    templateTitle: String,
    homework: { type: Schema.Types.ObjectId, ref: "Homework" },
    resolvedAt: Date,
    resolvedByName: String,
    resolvedTemplateTitle: String,
    clearedAt: Date,
    clearedByName: String,
  },
  { timestamps: true }
);
BranchHomeworkLogSchema.index({ register: 1, student: 1 }, { unique: true });
BranchHomeworkLogSchema.index({ branch: 1, date: -1 });

/**
 * A one-to-one class: one student, one coach, at a time agreed for that class
 * (not a weekly slot). A class marked present or late uses one of the
 * student's credits; any other outcome gives it back. Rules: privateClassRules.ts.
 */
const BranchPrivateClassSchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true, index: true },
    studentName: String,
    coach: { type: Schema.Types.ObjectId, ref: "User" },
    coachName: String,
    date: { type: String, required: true }, // "YYYY-MM-DD", academy calendar
    startTime: { type: String, required: true }, // "17:00", IST
    endTime: { type: String, required: true },
    mode: { type: String, enum: ["online", "offline"], default: "offline" },
    meetingUrl: String,
    // Classes booked together with "repeat weekly" share a series id.
    series: Schema.Types.ObjectId,
    status: { type: String, enum: ["scheduled", "done", "cancelled"], default: "scheduled", index: true },
    attendance: { type: String, enum: ["present", "late", "absent", "excused"] },
    topic: String,
    note: String, // shown to the family
    homeworkNote: String,
    cancelReason: String,
    // Whether this class is holding one credit right now.
    creditUsed: { type: Boolean, default: false },
    markedBy: { type: Schema.Types.ObjectId, ref: "User" },
    markedByName: String,
    markedAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: String,
  },
  { timestamps: true }
);
BranchPrivateClassSchema.index({ branch: 1, date: 1, startTime: 1 });
BranchPrivateClassSchema.index({ student: 1, date: -1 });
BranchPrivateClassSchema.index({ coach: 1, date: 1 });

/**
 * One change to a student's one-to-one credits. `change` is + for a pack or a
 * class given back, - for a class taken; `balanceAfter` is the balance it left.
 */
const BranchCreditEntrySchema = new Schema(
  {
    branch: { type: String, enum: [...BRANCHES], required: true, index: true },
    student: { type: Schema.Types.ObjectId, ref: "BranchStudent", required: true },
    change: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    // purchase: a pack sold; class: a class taken; class_returned: that class
    // re-marked absent/excused, cancelled or deleted; pack_removed: the pack's
    // charge taken off the bill; adjust: by hand.
    kind: { type: String, enum: ["purchase", "class", "class_returned", "pack_removed", "adjust"], required: true },
    note: String,
    privateClass: { type: Schema.Types.ObjectId, ref: "BranchPrivateClass" },
    bill: { type: Schema.Types.ObjectId, ref: "BranchFeeBill" },
    amount: Number, // purchase: the pack price, paise
    by: { type: Schema.Types.ObjectId, ref: "User" },
    byName: String,
  },
  { timestamps: true }
);
BranchCreditEntrySchema.index({ student: 1, createdAt: -1 });
// The branch-wide credit log on /bowbazar/one-to-one reads a month at a time.
BranchCreditEntrySchema.index({ branch: 1, createdAt: -1 });

export type BranchSlotDoc = InferSchemaType<typeof BranchSlotSchema> & { _id: any };
export type BranchStudentDoc = InferSchemaType<typeof BranchStudentSchema> & { _id: any };
export type BranchFeeBillDoc = InferSchemaType<typeof BranchFeeBillSchema> & { _id: any };
export type BranchAttendanceDoc = InferSchemaType<typeof BranchAttendanceSchema> & { _id: any };
export type BranchAdmissionDoc = InferSchemaType<typeof BranchAdmissionSchema> & { _id: any };
export type BranchSlotChangeDoc = InferSchemaType<typeof BranchSlotChangeSchema> & { _id: any };

export const BranchSlot = models.BranchSlot || model("BranchSlot", BranchSlotSchema);
export const BranchStudent = models.BranchStudent || model("BranchStudent", BranchStudentSchema);
export const BranchFeeBill = models.BranchFeeBill || model("BranchFeeBill", BranchFeeBillSchema);
export const BranchAttendance = models.BranchAttendance || model("BranchAttendance", BranchAttendanceSchema);
export const BranchAdmission = models.BranchAdmission || model("BranchAdmission", BranchAdmissionSchema);
export const BranchSlotChange = models.BranchSlotChange || model("BranchSlotChange", BranchSlotChangeSchema);
export const BranchSettings = models.BranchSettings || model("BranchSettings", BranchSettingsSchema);
export const BranchCounter = models.BranchCounter || model("BranchCounter", BranchCounterSchema);
export const BranchWaitlist = models.BranchWaitlist || model("BranchWaitlist", BranchWaitlistSchema);
export const BranchLead = models.BranchLead || model("BranchLead", BranchLeadSchema);
export const BranchMonthlyReport = models.BranchMonthlyReport || model("BranchMonthlyReport", BranchMonthlyReportSchema);
export const BranchReminderLog = models.BranchReminderLog || model("BranchReminderLog", BranchReminderLogSchema);
export const BranchAnnouncement = models.BranchAnnouncement || model("BranchAnnouncement", BranchAnnouncementSchema);
export const BranchAnnouncementSend = models.BranchAnnouncementSend || model("BranchAnnouncementSend", BranchAnnouncementSendSchema);
export const BranchHoliday = models.BranchHoliday || model("BranchHoliday", BranchHolidaySchema);
export const BranchCashEntry = models.BranchCashEntry || model("BranchCashEntry", BranchCashEntrySchema);
export const BranchAchievement = models.BranchAchievement || model("BranchAchievement", BranchAchievementSchema);
export const BranchHomeworkLog = models.BranchHomeworkLog || model("BranchHomeworkLog", BranchHomeworkLogSchema);
export const BranchClassSession = models.BranchClassSession || model("BranchClassSession", BranchClassSessionSchema);
export const BranchPrivateClass = models.BranchPrivateClass || model("BranchPrivateClass", BranchPrivateClassSchema);
export const BranchCreditEntry = models.BranchCreditEntry || model("BranchCreditEntry", BranchCreditEntrySchema);
