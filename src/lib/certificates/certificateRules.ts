import type { CertificateKind } from "@/models/Certificate";

/** Pure helpers shared by the Certificates Center server code, its client and its tests. */

export type CertificateViewer = { id: string; role: string };

export type CertificateRow = {
  /** e_<examAssignmentId> or c_<certificateId> */
  id: string;
  source: "exam" | "manual";
  number: string;
  student: { id: string; name: string; username: string };
  recipientName: string;
  kind: CertificateKind | "exam";
  kindLabel: string;
  title: string;
  description: string;
  awardedOn: string;
  status: "issued" | "pending" | "failed" | "revoked";
  /** The n8n-rendered PDF for an exam certificate, once issued. */
  downloadUrl: string;
  signatoryName: string;
  signatoryTitle: string;
  sharedAt: string | null;
  revokeReason: string;
};

export const CERTIFICATE_KIND_LABELS: Record<CertificateKind | "exam", string> = {
  exam: "Level exam",
  course_completion: "Course completion",
  tournament: "Tournament",
  achievement: "Achievement",
  participation: "Participation",
  other: "Other",
};

const KIND_CODES: Record<CertificateKind, string> = {
  course_completion: "CC",
  tournament: "T",
  achievement: "A",
  participation: "P",
  other: "O",
};

/**
 * ECA-T-2026-1A2B3C4D. Exam certificates read ECA-B1-2026-…, so the dash after
 * the kind code keeps the two families from ever colliding.
 */
export function certificateNumberForManual(id: unknown, kind: CertificateKind, awardedOn: Date) {
  return `ECA-${KIND_CODES[kind] || "O"}-${awardedOn.getUTCFullYear()}-${String(id).slice(-8).toUpperCase()}`;
}

/** "2026-12-09" → that day at noon UTC (the same calendar day in India and the Americas). */
export function parseAwardedOn(value: unknown) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  if (Number.isNaN(date.getTime()) || date.getUTCDate() !== Number(match[3])) return null;
  return date;
}

export function certificateDateLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
}
