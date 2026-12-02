import { Schema, model, models, type Model } from "mongoose";

/**
 * One row per WhatsApp number that has asked for no more promotional messages
 * (2026-12-02). Keyed by the full international number in digits, so siblings,
 * leads and accounts on one phone share one answer.
 *
 * It covers MARKETING templates and the weekly progress update. Class, fee,
 * schedule and verification-code messages still go: the family needs those.
 * A row is kept when the number opts back in (optedOut false) so staff can see
 * the history.
 */
export const MESSAGING_OPT_OUT_SOURCES = ["whatsapp_stop", "whatsapp_button", "web", "staff"] as const;
export type MessagingOptOutSource = (typeof MESSAGING_OPT_OUT_SOURCES)[number];

const HistorySchema = new Schema(
  {
    optedOut: { type: Boolean, required: true },
    at: { type: Date, required: true },
    via: { type: String, enum: MESSAGING_OPT_OUT_SOURCES, required: true },
    byName: { type: String, default: "" },
    note: { type: String, default: "" },
  },
  { _id: false }
);

const MessagingOptOutSchema = new Schema(
  {
    digits: { type: String, required: true, unique: true },
    optedOut: { type: Boolean, default: true, index: true },
    at: { type: Date, required: true },
    via: { type: String, enum: MESSAGING_OPT_OUT_SOURCES, required: true },
    byName: { type: String, default: "" },
    note: { type: String, default: "" },
    contactName: { type: String, default: "" },
    history: { type: [HistorySchema], default: [] },
  },
  { timestamps: true }
);

export const MessagingOptOut: Model<any> = models.MessagingOptOut || model("MessagingOptOut", MessagingOptOutSchema);
