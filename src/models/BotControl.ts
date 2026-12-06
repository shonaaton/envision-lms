import { Schema, model, models, type InferSchemaType } from "mongoose";

/**
 * The one switch for the tournament house players (lib/tournament/bots).
 *
 * - on: bots join and play.
 * - paused: bots finish the games they are in but take no new pairings.
 * - stopped: bots resigned their live games and take no new pairings.
 *
 * `auto` marks a pause the health guard made; only those resume by
 * themselves. `usernames` and `displayNames` hold the name and `Name@ENV` user
 * ID each bot took, so they stay the same from one event to the next.
 */
const BotControlSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "tournament-bots" },
    mode: { type: String, enum: ["on", "paused", "stopped"], default: "on" },
    auto: { type: Boolean, default: false },
    reason: { type: String, default: "" },
    changedBy: { type: Schema.Types.ObjectId, ref: "User" },
    changedByName: String,
    changedAt: Date,
    usernames: { type: Map, of: String, default: {} },
    /** The name each bot took (lib/tournament/bots/roster.ts lists the options). */
    displayNames: { type: Map, of: String, default: {} },
  },
  { timestamps: true }
);

export type BotControlDoc = InferSchemaType<typeof BotControlSchema> & { _id: any };
export const BotControl = models.BotControl || model("BotControl", BotControlSchema);
