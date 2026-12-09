import { Schema, model, models } from "mongoose";

/**
 * The listing's overall score as Google reports it ("4.9 from 132 reviews").
 * One document, rewritten by every review sync. Kept apart from the reviews
 * because the total counts reviews the sync may never store (star-only ones,
 * or the ones the Places fallback does not return).
 */
const GoogleReviewSummarySchema = new Schema(
  {
    singletonKey: { type: String, default: "google-reviews", unique: true },
    averageRating: Number,
    totalReviewCount: Number,
    source: { type: String, enum: ["places", "business_profile"] },
    googleMapsUrl: String,
    syncedAt: Date,
  },
  { timestamps: true }
);

export const GoogleReviewSummary =
  models.GoogleReviewSummary || model("GoogleReviewSummary", GoogleReviewSummarySchema);
