import { Schema, model, models, type InferSchemaType } from "mongoose";

/**
 * A certificate issued by hand from the Certificates Center (tournaments,
 * course completion, achievements). Exam certificates stay on their
 * ExamAssignment and are only read into the center, never copied here.
 */
export const CERTIFICATE_KINDS = ["course_completion", "tournament", "achievement", "participation", "other"] as const;
export type CertificateKind = (typeof CERTIFICATE_KINDS)[number];

const CertificateSchema = new Schema(
  {
    number: { type: String, required: true, unique: true },
    student: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    /** The name printed on the certificate, kept as issued even if the account is renamed later. */
    recipientName: { type: String, required: true, trim: true },
    kind: { type: String, enum: CERTIFICATE_KINDS, default: "other", index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    awardedOn: { type: Date, required: true, index: true },
    signatoryName: { type: String, default: "", trim: true },
    signatoryTitle: { type: String, default: "", trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    sharedAt: Date,
    sharedBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokedAt: Date,
    revokedBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokeReason: { type: String, default: "" },
  },
  { timestamps: true }
);

CertificateSchema.index({ awardedOn: -1 });

export type CertificateDoc = InferSchemaType<typeof CertificateSchema> & { _id: any };
export const Certificate = models.Certificate || model("Certificate", CertificateSchema);
