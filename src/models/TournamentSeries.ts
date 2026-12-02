import { Schema, model, models, type InferSchemaType } from "mongoose";

/**
 * A recurring tournament. Only the next event exists ahead of time; the
 * hourly `tournament_series` job creates each later one SERIES_LEAD_DAYS (3)
 * before it starts, copying the latest event (so an edit to the latest event
 * carries forward) and re-resolving who is invited from `accessInput`, so new
 * students are included. See lib/tournament/series.ts.
 */
const TournamentSeriesSchema = new Schema(
  {
    /** Base name; each event is "<name> - <date> - <time>". */
    name: { type: String, required: true },
    daily: { type: Boolean, default: false },
    days: [{ type: Number }],
    /** Academy wall clock "HH:mm". */
    timeOfDay: { type: String, required: true },
    untilDateKey: { type: String, default: null },
    maxCount: { type: Number, default: null },
    createdCount: { type: Number, default: 0 },
    /** Start of the next event still to be created; null when the series has run out. */
    nextStartAt: { type: Date, default: null, index: true },
    active: { type: Boolean, default: true, index: true },
    latestTournament: { type: Schema.Types.ObjectId, ref: "Tournament" },
    firstTournament: { type: Schema.Types.ObjectId, ref: "Tournament" },
    /** The create form's access choices, resolved again for every event. */
    accessInput: {
      allActiveStudents: { type: Boolean, default: false },
      includeInactiveStudents: { type: Boolean, default: false },
      includeCoaches: { type: Boolean, default: false },
      includeBranchStudents: { type: Boolean, default: false },
      batchIds: [{ type: String }],
      studentIds: [{ type: String }],
      courseIds: [{ type: String }],
      levels: [{ type: String }],
    },
    /** Status each new event opens in ("registration_open" unless the form chose otherwise). */
    initialStatus: { type: String, default: "registration_open" },
    /** Guest invite expiry relative to each event's start, when one was set. */
    inviteExpiryOffsetMs: { type: Number, default: null },
    lock: { token: String, expiresAt: Date },
    stoppedAt: Date,
    stoppedBy: { type: Schema.Types.ObjectId, ref: "User" },
    lastError: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

TournamentSeriesSchema.index({ active: 1, nextStartAt: 1 });

export type TournamentSeriesDoc = InferSchemaType<typeof TournamentSeriesSchema> & { _id: any };
export const TournamentSeries = models.TournamentSeries || model("TournamentSeries", TournamentSeriesSchema);
