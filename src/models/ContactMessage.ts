import { Schema, model, models, type InferSchemaType } from "mongoose";
import { CONTACT_STATUSES } from "@/lib/contactEnquiries";

/**
 * One submission of the public contact form.
 *
 * Kept separate from `DemoBooking` because it is not an
 * application for anything: it is somebody asking a question, and the only
 * promise the site makes is that a human reads it. The sales inbox at
 * `/sales/enquiries` is the whole consumer.
 *
 * `interest` holds either "online" or a Kolkata centre slug, so a reply can go
 * to the right centre in-charge without anyone re-reading the message.
 */
const ContactMessageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, index: true },
    /** Required by the contact form's validator. The free demo form does not ask for one. */
    email: { type: String, lowercase: true, trim: true, index: true },
    address: { type: String, trim: true },
    countryCode: { type: String, trim: true },
    /** Demo form: the browser's IANA timezone (lib/localTime), for the family's clock in the CRM. */
    timeZone: { type: String, trim: true },
    // Set by staff from the local-time badge after asking the family (lib/localTime).
    // The newer of this and the device zone wins.
    staffTimeZone: { type: String },
    staffTimeZoneAt: { type: Date },
    staffTimeZoneByName: { type: String },
    phone: { type: String, required: true, trim: true, index: true },
    interest: { type: String, required: true, index: true },
    message: { type: String, trim: true },
    status: { type: String, enum: CONTACT_STATUSES, default: "new", index: true },
    /** Who moved it out of "new", so the inbox says who is already on it. */
    handledBy: { type: Schema.Types.ObjectId, ref: "User" },
    handledByName: { type: String, trim: true },
    handledAt: Date,
    /** The page the form was submitted from, for attribution. */
    sourcePath: { type: String, trim: true },
    /**
     * Demo requests only: the ad tags (utm_*, campaign/ad set/ad ids, placement)
     * or the referring site the family arrived with - see src/lib/leadSource.ts.
     * `leadChannel` is worked out from it on save, for the CRM's source filter.
     */
    leadSource: {
      _id: false,
      utm_source: String,
      utm_medium: String,
      utm_campaign: String,
      utm_id: String,
      utm_term: String,
      utm_content: String,
      campaign_id: String,
      adset_id: String,
      ad_id: String,
      placement: String,
      fbclid: String,
      gclid: String,
      referrer: String,
      landingPath: String,
    },
    leadChannel: { type: String, trim: true, index: true },
    /**
     * Demo requests a salesperson added by hand in the Demo Leads CRM: "manual",
     * with how the family reached us (MANUAL_LEAD_SOURCES) and who typed it in.
     * Absent on form leads.
     */
    leadEntry: { type: String, trim: true },
    manualSource: { type: String, trim: true },
    addedBy: { type: Schema.Types.ObjectId, ref: "User" },
    addedByName: { type: String, trim: true },

    /** Absent on older rows, which are all contact-form messages. See src/lib/demoRequest.ts. */
    kind: { type: String, enum: ["contact", "demo_request"], default: "contact", index: true },
    ageGroup: { type: String, trim: true },
    childLevel: { type: String, trim: true },
    preferredTime: { type: String, trim: true },
    /**
     * The child's assessment form (2026-12-02, Form Optimization guide): the
     * child's first name and the qualification answers, values from
     * src/lib/demoRequest.ts. `leadTier` / `leadUrgent` are worked out from fee
     * comfort and start timeline on save (demoLeadTier) and route the lead:
     * priority → personal follow-up, nurture / long_nurture → the WhatsApp
     * nurture sequence (src/lib/demoNurture.ts).
     */
    childName: { type: String, trim: true },
    goal: { type: String, trim: true },
    coachingFormat: { type: String, trim: true },
    feeComfort: { type: String, trim: true },
    startTimeline: { type: String, trim: true },
    parentConfirmedAt: Date,
    leadTier: { type: String, trim: true, index: true },
    leadUrgent: Boolean,
    /**
     * The WhatsApp nurture sequence (src/lib/demoNurture.ts): which step goes
     * next and when. `claimedAt` is the send lock, so a step goes once.
     */
    nurture: {
      _id: false,
      status: { type: String, enum: ["active", "completed", "stopped"] },
      startedAt: Date,
      startedByName: { type: String, trim: true },
      nextStep: Number,
      nextDueAt: { type: Date, index: true },
      claimedAt: Date,
      stoppedAt: Date,
      stopReason: { type: String, trim: true },
      /** The parent tapped "Book assessment" on a nurture message. */
      bookTappedAt: Date,
      sent: [
        {
          _id: false,
          step: { type: String, trim: true },
          at: Date,
          ok: Boolean,
          skipped: Boolean,
          error: { type: String, trim: true },
          byName: { type: String, trim: true },
        },
      ],
    },
    /** The parent asked for no more programme messages (STOP, or the Stop button). Never auto-cleared except by START. */
    nurtureOptOutAt: Date,
    /**
     * True from "Submit details" until the code is entered (or could not be sent).
     * Such a request is not a lead yet: see SUBMITTED_DEMO_REQUEST in src/lib/demoRequest.ts.
     */
    awaitingCode: Boolean,
    /** Set once the family has entered the code sent to this WhatsApp number. */
    whatsappVerifiedAt: Date,
    /** Set when the code could not be sent, so sales knows why it is unverified. */
    otpFailedAt: Date,
    /**
     * /register (2026-12-08): the demo-account form saves its answers as this
     * lead and checks the number with its own code (reference `register:<id>`).
     * `registerVerifiedAt` / `registerOtpFailedAt` are what let /api/register
     * create the account for this number, for a short while after; the
     * accounts made from it are listed in `registeredUsers`.
     */
    registerVerifiedAt: Date,
    registerOtpFailedAt: Date,
    registeredUsers: [{ type: Schema.Types.ObjectId, ref: "User" }],
    /** When sales was told about this request. Claimed once - see src/lib/demoRequestLead.ts. */
    announcedAt: Date,
    /**
     * The form's Lead event reaching Meta's Conversions API (src/lib/metaConversionsApi.ts):
     * when Meta accepted it, or Meta's reason for refusing it. Neither is set while
     * META_CAPI_ACCESS_TOKEN is missing.
     */
    metaLeadSentAt: Date,
    metaLeadError: { type: String, trim: true },
    /**
     * The demo time the family asked for on the thank-you page: an IST day
     * (YYYY-MM-DD) and hour (HH:mm) from src/lib/demoRequestSlots.ts. A
     * preference for sales to confirm, not a booking.
     */
    demoSlotDate: { type: String, trim: true },
    demoSlotTime: { type: String, trim: true },
    demoSlotAt: Date,

    /**
     * The welcome WhatsApp every new Demo Leads CRM lead gets, then its two fee
     * PDFs - see src/lib/demoLeadWhatsApp.ts. `waWelcomeDueAt` is when it may go
     * at the latest (a form lead waits a few minutes for its demo slot); the
     * claim is `waWelcomeClaimedAt`, so it is sent once.
     */
    waWelcomeDueAt: { type: Date, index: true },
    waWelcomeClaimedAt: Date,
    waWelcomeSentAt: Date,
    waWelcomeError: { type: String, trim: true },
    waBrochuresDueAt: { type: Date, index: true },
    waBrochuresClaimedAt: Date,
    waBrochuresSentAt: Date,
    waBrochuresError: { type: String, trim: true },
    /** The parent tapped "Confirm call-back" on the welcome message. */
    callbackConfirmedAt: Date,
    /** The parent opened the "Call sales person" link (first time only). */
    callLinkOpenedAt: Date,

    /**
     * The Demo Leads CRM (/sales/leads), demo requests only. The owner is set by
     * rotation when the request is submitted - see src/lib/demoLeadCrm.ts - and
     * a salesperson sees only the leads they own.
     */
    salesOwner: { type: Schema.Types.ObjectId, ref: "User", index: true },
    salesOwnerName: { type: String, trim: true },
    salesAssignedAt: Date,
    /** One of DEMO_LEAD_STAGES. Absent on requests older than the CRM, which read as "new". */
    leadStage: { type: String, trim: true, index: true },
    leadStageAt: Date,
    /**
     * The invoice a Converted lead was billed. Converting asks for it, and its
     * total is the value of the Purchase sent to Meta. One invoice converts one lead.
     */
    convertedInvoice: { type: Schema.Types.ObjectId, ref: "Invoice", index: true },
    convertedInvoiceNumber: { type: String, trim: true },
    /** Invoice total in paise, as it was when the lead was converted. */
    convertedValue: Number,
    /** Set when sales moves this record out of Demo CRM and into Offline Leads. */
    offlineLead: { type: Schema.Types.ObjectId, ref: "OfflineLead", index: true },
    offlineBranch: { type: String, trim: true },
    /**
     * When each stage's event (DEMO_LEAD_META_EVENTS) reached Meta. Set as the
     * claim before the send and removed again if Meta refuses, so a stage is
     * sent once however often a lead moves back and forth.
     */
    metaStageSent: {
      _id: false,
      qualified: Date,
      demo_taken: Date,
      converted: Date,
      lost: Date,
    },
    metaStageError: { type: String, trim: true },
    /**
     * Notes, calls, reminders, stage and owner moves, oldest first. A call's
     * `at` is the server's clock when the salesperson pressed Picked up or
     * Missed, and its remarks are in `text` after the first line.
     */
    leadLog: [
      {
        _id: false,
        kind: { type: String, enum: ["note", "stage", "owner", "call", "reminder", "details", "whatsapp", "nurture"], default: "note" },
        /** Calls only: one of DEMO_LEAD_CALL_OUTCOMES. */
        outcome: { type: String, trim: true },
        text: { type: String, trim: true },
        by: { type: Schema.Types.ObjectId, ref: "User" },
        byName: { type: String, trim: true },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

/** The inbox's default view: newest first, optionally narrowed by status or centre. */
ContactMessageSchema.index({ status: 1, createdAt: -1 });
ContactMessageSchema.index({ interest: 1, createdAt: -1 });
ContactMessageSchema.index({ kind: 1, salesOwner: 1, createdAt: -1 });

/** One counter per rotation: who the next form lead goes to. Claimed with $inc so two leads at once never share a turn. */
const DemoLeadRotationSchema = new Schema({ key: { type: String, required: true, unique: true }, seq: { type: Number, default: 0 } });
export const DemoLeadRotation = models.DemoLeadRotation || model("DemoLeadRotation", DemoLeadRotationSchema);

export type ContactMessageDoc = InferSchemaType<typeof ContactMessageSchema> & { _id: any };

export const ContactMessage = models.ContactMessage || model("ContactMessage", ContactMessageSchema);
