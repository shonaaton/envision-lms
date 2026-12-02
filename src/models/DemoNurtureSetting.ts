import { Schema, model, models } from "mongoose";

/**
 * The WhatsApp nurture sequence's settings (src/lib/demoNurture.ts): one row,
 * key "default". `enabled` is the campaign's master switch (off until an admin
 * turns it on, after Meta approves the templates). `media` holds an uploaded
 * image or PDF per step key; a step with none sends its default file.
 */
const DemoNurtureSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    enabled: { type: Boolean, default: false },
    /** Whether priority leads are enrolled too, not only nurture / long nurture ones. */
    includePriority: { type: Boolean, default: false },
    media: {
      type: Map,
      of: new Schema({ url: String, filename: String, uploadedAt: Date, byName: String }, { _id: false }),
      default: {},
    },
    updatedByName: { type: String, trim: true },
  },
  { timestamps: true },
);

export const DemoNurtureSetting = models.DemoNurtureSetting || model("DemoNurtureSetting", DemoNurtureSettingSchema);
