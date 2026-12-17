import { Schema, model, models } from "mongoose";
import { CHOICE_MODES, FIELD_MODES, OFFLINE_TOURNAMENT_STATUSES } from "@/lib/offlineTournaments/config";

/**
 * Offline (in-venue) tournaments and their registrations. Separate from the
 * online Tournament model on purpose. Rules live in lib/offlineTournaments.
 *
 * Seats are claimed with one conditional `$inc` on `seatsTaken`, so two
 * people pressing Register for the last seat can't both get it. `lastRegNo`
 * only ever grows: a cancelled registration frees its seat, never its number.
 */
const OfflineTournamentSchema = new Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    tagline: { type: String, default: "" },
    date: { type: String, required: true }, // YYYY-MM-DD, India
    reportingTime: { type: String, default: "" },
    venue: { type: String, default: "" },
    venueMapUrl: { type: String, default: "" },
    description: { type: String, default: "" },
    posterUrl: { type: String, default: "" },
    seats: { type: Number, required: true },
    seatsTaken: { type: Number, default: 0 },
    lastRegNo: { type: Number, default: 0 },
    entryFee: { type: Number, default: 0 }, // whole rupees
    upiId: { type: String, default: "" },
    upiName: { type: String, default: "" },
    categories: { type: [String], default: [] },
    lunchOptions: { type: [String], default: [] },
    branchOptions: { type: [String], default: [] },
    dobMode: { type: String, enum: FIELD_MODES, default: "required" },
    fideIdMode: { type: String, enum: FIELD_MODES, default: "optional" },
    fideRatingMode: { type: String, enum: FIELD_MODES, default: "optional" },
    categoryMode: { type: String, enum: FIELD_MODES, default: "required" },
    lunchMode: { type: String, enum: FIELD_MODES, default: "required" },
    branchMode: { type: String, enum: FIELD_MODES, default: "required" },
    emailMode: { type: String, enum: CHOICE_MODES, default: "required" },
    screenshotMode: { type: String, enum: CHOICE_MODES, default: "required" },
    questions: {
      type: [
        new Schema(
          {
            id: { type: String, required: true },
            text: { type: String, required: true },
            help: { type: String, default: "" },
            type: { type: String, required: true },
            options: { type: [String], default: [] },
            required: { type: Boolean, default: false },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    whatsappGroupLink: { type: String, default: "" },
    confirmationMessage: { type: String, default: "" },
    notifyEmails: { type: [String], default: [] },
    status: { type: String, enum: OFFLINE_TOURNAMENT_STATUSES, default: "draft", index: true },
    closesAt: { type: Date, default: null },
    fullNoticeSentAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true }
);

const ScreenshotSchema = new Schema(
  {
    storedName: { type: String, required: true },
    name: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const OfflineTournamentRegistrationSchema = new Schema(
  {
    tournament: { type: Schema.Types.ObjectId, ref: "OfflineTournament", required: true, index: true },
    regNo: { type: Number, required: true },
    status: { type: String, enum: ["registered", "cancelled"], default: "registered", index: true },
    name: { type: String, required: true },
    countryCode: { type: String, default: "+91" },
    phone: { type: String, required: true },
    email: { type: String, default: "" },
    dob: { type: String, default: "" },
    category: { type: String, default: "" },
    fideId: { type: String, default: "" },
    fideRating: { type: Number, default: null },
    lunch: { type: String, default: "" },
    branch: { type: String, default: "" },
    answers: {
      type: [new Schema({ id: String, question: String, type: String, answer: String }, { _id: false })],
      default: [],
    },
    screenshot: { type: ScreenshotSchema, default: null },
    paymentStatus: { type: String, enum: ["pending", "verified", "rejected", "not_needed"], default: "pending" },
    paymentCheckedByName: { type: String, default: "" },
    paymentCheckedAt: { type: Date, default: null },
    adminNote: { type: String, default: "" },
    // Written by staff when rejecting a payment; emailed to the player and the organisers.
    paymentRejectReason: { type: String, default: "" },
    // A private link (sha256 of the token) for the player to fix the form after a rejection.
    editTokenHash: { type: String, default: "", index: true },
    editTokenExpiresAt: { type: Date, default: null },
    resubmittedAt: { type: Date, default: null },
    resubmitCount: { type: Number, default: 0 },
    cancelledAt: { type: Date, default: null },
    cancelledByName: { type: String, default: "" },
    messages: {
      participantEmail: { type: Boolean, default: false },
      participantWhatsApp: { type: Boolean, default: false },
      adminEmails: { type: Number, default: 0 },
    },
    ip: { type: String, default: "" },
    userAgent: { type: String, default: "" },
  },
  { timestamps: true }
);

OfflineTournamentRegistrationSchema.index({ tournament: 1, regNo: 1 }, { unique: true });
OfflineTournamentRegistrationSchema.index({ tournament: 1, countryCode: 1, phone: 1 });

export const OfflineTournament = models.OfflineTournament || model("OfflineTournament", OfflineTournamentSchema);
export const OfflineTournamentRegistration =
  models.OfflineTournamentRegistration || model("OfflineTournamentRegistration", OfflineTournamentRegistrationSchema);
