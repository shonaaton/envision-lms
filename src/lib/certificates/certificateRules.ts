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

/** The Drive file id in an n8n certificate link (…/file/d/<id>/view, ?id=<id>), or "". */
export function driveFileId(url: string) {
  const match = /drive\.google\.com\/(?:file\/d\/([\w-]{10,})|(?:open|uc)\?(?:[^#]*&)?id=([\w-]{10,}))/.exec(String(url || ""));
  return match ? match[1] || match[2] : "";
}

/** Where to show and download the official (Google Slides) certificate PDF. */
export function officialCertificateLinks(url: string) {
  const id = driveFileId(url);
  if (!id) return { previewUrl: "", downloadUrl: url, openUrl: url };
  return {
    previewUrl: `https://drive.google.com/file/d/${id}/preview`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
    openUrl: `https://drive.google.com/file/d/${id}/view`,
  };
}

const SLIDES_SUBTITLES: Record<CertificateKind, string> = {
  course_completion: "OF COMPLETION",
  tournament: "OF ACHIEVEMENT",
  achievement: "OF ACHIEVEMENT",
  participation: "OF PARTICIPATION",
  other: "OF APPRECIATION",
};

/**
 * The text n8n puts into the academy's certificate template (the same Google
 * Slides file as exam certificates) for a hand-issued certificate: it replaces
 * "OF COMPLETION" with `subtitle`, "for successfully completing" with "for",
 * "Level" with `awardTitle` and "chess course at Envision Chess Academy" with
 * `awardDetail`; Name, ISSUE_DATE and CERT_NUMBER as for exams.
 */
export function slidesTextFor(input: { kind: CertificateKind; title: string; description?: string }) {
  return {
    subtitle: SLIDES_SUBTITLES[input.kind] || SLIDES_SUBTITLES.other,
    awardTitle: input.title.trim(),
    awardDetail: (input.description || "").trim() || "at Envision Chess Academy",
  };
}

/**
 * What still fits the Slides template on one line each (checked against real
 * n8n PDFs 2026-12-09): "awarded for" at 18pt bold, the line under it at 12pt.
 * Longer text wraps into the signatures and certificate number.
 */
export const CERTIFICATE_TITLE_MAX = 38;
export const CERTIFICATE_DETAIL_MAX = 60;
