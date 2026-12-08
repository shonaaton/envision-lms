import { formatAcademyDateTime } from "@/lib/academyTime";
import { CERTIFICATE_SIGNATURE_HEADER, signCertificateBody } from "@/lib/exams/examCertificate";
import { slidesTextFor } from "./certificateRules";

/**
 * The hand-issued certificate hand-off to n8n, signed like the exam one
 * (same secret). n8n fills the hand-issued Google Slides template, saves the
 * PDF to Drive and posts `{ certificateId, url }` back to
 * /api/webhooks/certificate with the same signature.
 *
 * Reached from instrumentation.ts (the sweep), which is also compiled for
 * Edge: no static crypto import here (examCertificate.ts loads it at run time).
 */

export const CERTIFICATE_PDF_MAX_ATTEMPTS = 5;

/** CERTIFICATE_WEBHOOK_URL, else the exam webhook's n8n host with the lms-certificate path. */
export function certificateWebhookUrl() {
  const own = String(process.env.CERTIFICATE_WEBHOOK_URL || "").trim();
  if (own) return own;
  const exam = String(process.env.EXAM_CERTIFICATE_WEBHOOK_URL || "").trim();
  return exam.includes("lms-exam-certificate") ? exam.replace("lms-exam-certificate", "lms-certificate") : "";
}

export function certificatePdfPayload(doc: any, student: any, callbackUrl: string) {
  const text = slidesTextFor({ kind: doc.kind, title: doc.title, description: doc.description });
  return {
    event: "certificate.issued",
    certificateId: String(doc._id),
    certificateNumber: doc.number,
    kind: doc.kind,
    student: {
      id: String(student?._id || doc.student),
      name: doc.recipientName,
      username: student?.username || "",
      parentName: student?.parentName || "",
      parentEmail: student?.parentEmail || "",
    },
    text,
    issuedOn: formatAcademyDateTime(doc.awardedOn, { day: "numeric", month: "long", year: "numeric" }),
    callbackUrl,
  };
}

export async function postCertificatePdfWebhook(payload: unknown) {
  const url = certificateWebhookUrl();
  const secret = String(process.env.EXAM_CERTIFICATE_WEBHOOK_SECRET || "").trim();
  if (!url) return { ok: false, notConfigured: true, error: "CERTIFICATE_WEBHOOK_URL is not set" };
  if (!secret) return { ok: false, notConfigured: true, error: "EXAM_CERTIFICATE_WEBHOOK_SECRET is not set" };
  const body = JSON.stringify(payload);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", [CERTIFICATE_SIGNATURE_HEADER]: signCertificateBody(body, secret) },
      body,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return { ok: false, notConfigured: false, error: `Webhook answered ${response.status}` };
    return { ok: true, notConfigured: false, error: "" };
  } catch (error) {
    return { ok: false, notConfigured: false, error: error instanceof Error ? error.message : String(error) };
  }
}
