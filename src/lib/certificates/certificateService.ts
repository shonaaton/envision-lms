import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { resolveAudienceEmails } from "@/lib/studentContact";
import { branchAccountIds } from "@/lib/branch/hideFromOnline";
import { examLevelLabel } from "@/lib/exams/examRules";
import { nextCertificateAttemptAt } from "@/lib/exams/examCertificate";
import { CERTIFICATE_PDF_MAX_ATTEMPTS, certificatePdfPayload, postCertificatePdfWebhook } from "./certificateWebhook";
import { CERTIFICATE_KINDS, Certificate, type CertificateKind } from "@/models/Certificate";
import { Classroom } from "@/models/Classroom";
import { ExamAssignment } from "@/models/Exam";
import { Notification } from "@/models/Fee";
import { User } from "@/models/User";
import {
  CERTIFICATE_KIND_LABELS,
  CERTIFICATE_DETAIL_MAX,
  CERTIFICATE_TITLE_MAX,
  certificateNumberForManual,
  parseAwardedOn,
  type CertificateRow,
  type CertificateViewer,
} from "./certificateRules";

/**
 * The Certificates Center: one list of every certificate the academy has
 * issued. Two sources, read side by side:
 *  - exam certificates, on ExamAssignment (rendered by n8n, see examCertificate.ts)
 *  - certificates issued by hand here (models/Certificate.ts), rendered by n8n
 *    from their own Google Slides template (certificateWebhook.ts)
 *
 * Scope: a student sees their own, a coach the students in classrooms they
 * teach, admins and sub-admins everyone online (Bowbazar exam results stay on
 * /bowbazar, as on the Exam Center).
 */

export class CertificateError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const LIST_LIMIT = 500;

const idOf = (value: any) => String(value?._id || value || "");

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** null = no limit (staff). */
async function scopeStudentIds(viewer: CertificateViewer): Promise<string[] | null> {
  if (viewer.role === "student") return [viewer.id];
  if (viewer.role === "instructor") {
    const ids: any[] = await Classroom.find({ $or: [{ coach: viewer.id }, { instructor: viewer.id }], isSessionInstance: { $ne: true } }).distinct("students");
    return ids.map(String);
  }
  if (viewer.role === "admin" || viewer.role === "sub-admin") return null;
  return [];
}

function examRow(doc: any): CertificateRow {
  const student = doc.student || {};
  const status = doc.certificate?.status === "issued" ? "issued" : doc.certificate?.status === "failed" ? "failed" : "pending";
  const score = doc.score;
  return {
    id: `e_${idOf(doc)}`,
    source: "exam",
    number: doc.certificateNumber || "",
    student: { id: idOf(student), name: student.name || "", username: student.username || "" },
    recipientName: student.name || student.username || "",
    kind: "exam",
    kindLabel: CERTIFICATE_KIND_LABELS.exam,
    title: `${examLevelLabel(doc.tier, doc.levelNumber)} level exam`,
    description: score ? `Completed with ${score.total}/${score.max} marks.` : "",
    awardedOn: (doc.submittedAt || doc.updatedAt || new Date()).toISOString(),
    status,
    downloadUrl: doc.certificate?.url || "",
    sharedAt: null,
    revokeReason: "",
  };
}

/** No pdf block = issued before the Slides template; the sweep queues those too. */
function manualPdfStatus(doc: any): CertificateRow["status"] {
  if (doc.pdf?.status === "issued" && doc.pdf?.url) return "issued";
  if (doc.pdf?.status === "failed") return "failed";
  return "pending";
}

function manualRow(doc: any): CertificateRow {
  const student = doc.student || {};
  return {
    id: `c_${idOf(doc)}`,
    source: "manual",
    number: doc.number,
    student: { id: idOf(student), name: student.name || "", username: student.username || "" },
    recipientName: doc.recipientName,
    kind: doc.kind as CertificateKind,
    kindLabel: CERTIFICATE_KIND_LABELS[doc.kind as CertificateKind] || "Certificate",
    title: doc.title,
    description: doc.description || "",
    awardedOn: new Date(doc.awardedOn).toISOString(),
    status: doc.revokedAt ? "revoked" : manualPdfStatus(doc),
    downloadUrl: doc.revokedAt ? "" : doc.pdf?.url || "",
    sharedAt: doc.sharedAt ? new Date(doc.sharedAt).toISOString() : null,
    revokeReason: doc.revokeReason || "",
  };
}

export async function listCertificates(viewer: CertificateViewer, filters: { q?: string; kind?: string } = {}) {
  await dbConnect();
  const scope = await scopeStudentIds(viewer);
  if (scope && !scope.length) return [];

  const q = String(filters.q || "").trim().slice(0, 80);
  const kind = String(filters.kind || "");
  let nameMatches: string[] | null = null;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    const users: any[] = await User.find({ role: "student", $or: [{ name: pattern }, { username: pattern }] }).select("_id").limit(1000).lean();
    nameMatches = users.map(idOf);
  }
  const numberPattern = q ? new RegExp(escapeRegex(q), "i") : null;

  const studentFilter = (extra: Record<string, unknown>) => {
    const parts: Record<string, unknown>[] = [extra];
    if (scope) parts.push({ student: { $in: scope } });
    return parts;
  };

  const wantExam = !kind || kind === "exam";
  const wantManual = !kind || (CERTIFICATE_KINDS as readonly string[]).includes(kind);

  const examQuery = async () => {
    if (!wantExam) return [];
    const parts = studentFilter({ status: "submitted", certificateNumber: { $exists: true, $ne: "" } });
    if (!scope) parts.push({ student: { $nin: await branchAccountIds() } });
    if (q) parts.push({ $or: [{ certificateNumber: numberPattern }, { student: { $in: nameMatches } }] });
    return ExamAssignment.find({ $and: parts })
      .select("student tier levelNumber score submittedAt updatedAt certificateNumber certificate")
      .populate("student", "name username")
      .sort({ submittedAt: -1 })
      .limit(LIST_LIMIT)
      .lean();
  };

  const manualQuery = async () => {
    if (!wantManual) return [];
    const parts = studentFilter(kind && kind !== "exam" ? { kind } : {});
    // Students never see a revoked certificate; staff see it marked.
    if (viewer.role === "student") parts.push({ revokedAt: { $exists: false } });
    if (q) parts.push({ $or: [{ number: numberPattern }, { recipientName: numberPattern }, { title: numberPattern }, { student: { $in: nameMatches } }] });
    return Certificate.find({ $and: parts }).populate("student", "name username").sort({ awardedOn: -1 }).limit(LIST_LIMIT).lean();
  };

  const [exams, manual] = await Promise.all([examQuery(), manualQuery()]);
  return [...(exams as any[]).map(examRow), ...(manual as any[]).map(manualRow)]
    .sort((a, b) => b.awardedOn.localeCompare(a.awardedOn))
    .slice(0, LIST_LIMIT);
}

/** One certificate, if the viewer may see it. `id` is a list row id (e_… or c_…). */
export async function getCertificate(viewer: CertificateViewer, id: string) {
  await dbConnect();
  const [prefix, raw] = [id.slice(0, 2), id.slice(2)];
  if (!Types.ObjectId.isValid(raw)) throw new CertificateError("Certificate not found.", 404);
  let row: CertificateRow | null = null;
  if (prefix === "e_") {
    const doc: any = await ExamAssignment.findOne({ _id: raw, status: "submitted", certificateNumber: { $exists: true, $ne: "" } })
      .select("student tier levelNumber score submittedAt updatedAt certificateNumber certificate")
      .populate("student", "name username")
      .lean();
    if (doc) row = examRow(doc);
  } else if (prefix === "c_") {
    const doc: any = await Certificate.findById(raw).populate("student", "name username").lean();
    if (doc) row = manualRow(doc);
  }
  if (!row) throw new CertificateError("Certificate not found.", 404);
  const scope = await scopeStudentIds(viewer);
  if (scope && !scope.includes(row.student.id)) throw new CertificateError("Certificate not found.", 404);
  if (viewer.role === "student" && row.status === "revoked") throw new CertificateError("Certificate not found.", 404);
  return row;
}

export async function searchStudents(q: string) {
  await dbConnect();
  const text = q.trim().slice(0, 60);
  if (text.length < 2) return [];
  const pattern = new RegExp(escapeRegex(text), "i");
  const users: any[] = await User.find({ role: "student", accountStatus: { $ne: "demo" }, $or: [{ name: pattern }, { username: pattern }] })
    .select("name username isActive")
    .sort({ isActive: -1, name: 1 })
    .limit(20)
    .lean();
  return users.map((user) => ({ id: idOf(user), name: user.name || "", username: user.username || "", active: user.isActive !== false }));
}

async function notifyStudentIssued(studentId: string, certificateId: string, title: string) {
  await Notification.updateOne(
    { user: studentId, "metadata.dedupKey": `certificate:${certificateId}:issued` },
    {
      $setOnInsert: {
        user: studentId,
        type: "certificate",
        title: "You have a new certificate",
        message: `${title}. Open Certificates to view and download it.`,
        metadata: { dedupKey: `certificate:${certificateId}:issued`, kind: "certificate_issued", href: "/certificates", actionLabel: "Open certificates" },
      },
    },
    { upsert: true }
  );
}

export async function createCertificates(
  input: { studentIds?: unknown; title?: unknown; kind?: unknown; description?: unknown; awardedOn?: unknown },
  actorId: string
) {
  await dbConnect();
  const studentIds = Array.from(new Set((Array.isArray(input.studentIds) ? input.studentIds : []).map(String))).filter((id) => Types.ObjectId.isValid(id));
  if (!studentIds.length) throw new CertificateError("Choose at least one student.");
  if (studentIds.length > 200) throw new CertificateError("At most 200 students at a time.");
  const title = String(input.title || "").trim();
  if (!title) throw new CertificateError("Say what the certificate is awarded for.");
  if (title.length > CERTIFICATE_TITLE_MAX) throw new CertificateError(`Keep "awarded for" under ${CERTIFICATE_TITLE_MAX} characters so it fits the certificate.`);
  const kind = String(input.kind || "other");
  if (!(CERTIFICATE_KINDS as readonly string[]).includes(kind)) throw new CertificateError("Choose a certificate type.");
  const description = String(input.description || "").trim();
  if (description.length > CERTIFICATE_DETAIL_MAX) throw new CertificateError(`Keep the line under it under ${CERTIFICATE_DETAIL_MAX} characters so it fits the certificate.`);
  const awardedOn = parseAwardedOn(input.awardedOn);
  if (!awardedOn) throw new CertificateError("Choose the award date.");

  const students: any[] = await User.find({ _id: { $in: studentIds }, role: "student" }).select("name username").lean();
  if (students.length !== studentIds.length) throw new CertificateError("One of the chosen students was not found.", 404);

  const docs = students.map((student) => {
    const _id = new Types.ObjectId();
    return {
      _id,
      number: certificateNumberForManual(_id, kind as CertificateKind, awardedOn),
      student: student._id,
      recipientName: String(student.name || student.username || "").trim(),
      kind,
      title,
      description,
      awardedOn,
      createdBy: actorId,
      pdf: { status: "pending", attempts: 0, nextAttemptAt: new Date() },
    };
  });
  await Certificate.insertMany(docs);
  // The student hears once the PDF exists (recordCertificatePdf); the sweep retries any send that fails here.
  const callback = certificateCallbackUrl();
  void Promise.all(docs.map((doc) => sendCertificatePdf(String(doc._id), callback).catch((error) => console.error("[certificates] pdf request failed", error))));
  return { created: docs.length };
}

export async function revokeCertificate(id: string, reason: unknown, actorId: string) {
  await dbConnect();
  if (!id.startsWith("c_") || !Types.ObjectId.isValid(id.slice(2))) throw new CertificateError("Only certificates issued here can be revoked.");
  const text = String(reason || "").trim().slice(0, 200);
  if (!text) throw new CertificateError("Say why it is being revoked.");
  const updated = await Certificate.updateOne({ _id: id.slice(2), revokedAt: { $exists: false } }, { $set: { revokedAt: new Date(), revokedBy: actorId, revokeReason: text } });
  if (!updated.matchedCount) throw new CertificateError("Certificate not found or already revoked.", 404);
  return { ok: true };
}

/** Emails the family a link to the certificate (one email per family inbox). */
export async function shareCertificate(viewer: CertificateViewer, id: string, req: Request) {
  const row = await getCertificate(viewer, id);
  if (row.status === "revoked") throw new CertificateError("A revoked certificate cannot be sent.");
  const student: any = await User.findById(row.student.id).select("name email parentName parentEmail").lean();
  if (!student) throw new CertificateError("Student account not found.", 404);
  const base = resolvePublicAppUrl(req);
  const link = row.downloadUrl || `${base}/certificates/${row.id}`;
  const subject = `Certificate: ${row.title}`;
  const body = (name: string, line: string) =>
    [`Hello ${name || "there"},`, "", line, "", `Certificate number: ${row.number}`, "", "Team Envision Chess Academy"].join("\n");
  const emails = resolveAudienceEmails(
    student.email ? { to: String(student.email), message: body(student.name, `Congratulations! Your certificate "${row.title}" is ready.`) } : null,
    student.parentEmail ? { to: String(student.parentEmail), message: body(student.parentName, `Congratulations! ${student.name || "Your child"} has received the certificate "${row.title}".`) } : null
  ).filter((email) => !/\.invalid$/i.test(email.to.trim()));
  if (!emails.length) throw new CertificateError("This student has no email address on file.");
  const results = await Promise.all(
    emails.map((email) =>
      sendAutomationEmail({ ...email, subject, actionUrl: link, actionLabel: "View certificate", metadata: { kind: "certificate_shared", certificateId: row.id, userId: row.student.id } }).catch(() => null)
    )
  );
  // A repeat click inside the email deduper's window is suppressed, not failed.
  if (!results.some((result: any) => result?.delivered || result?.deduped)) throw new CertificateError("The email could not be sent. Try again later.", 502);
  if (row.source === "manual") await Certificate.updateOne({ _id: row.id.slice(2) }, { $set: { sharedAt: new Date(), sharedBy: viewer.id } });
  return { ok: true, sentTo: emails.length };
}

/* ------------------------------------------------------------- the PDF queue */

function certificateCallbackUrl() {
  const base = resolvePublicAppUrl(undefined, { allowRequestHeaders: false }) || "";
  return `${base}/api/webhooks/certificate`;
}

/** Sends one queued PDF request. Claimed by pushing its next attempt out, so two runs never post twice. */
export async function sendCertificatePdf(id: string, callbackUrl = certificateCallbackUrl(), now = new Date()) {
  await dbConnect();
  const claimed: any = await Certificate.findOneAndUpdate(
    {
      _id: id,
      revokedAt: { $exists: false },
      $or: [{ "pdf.status": "pending", "pdf.nextAttemptAt": { $lte: now } }, { pdf: { $exists: false } }],
    },
    { $set: { "pdf.status": "pending", "pdf.nextAttemptAt": new Date(now.getTime() + 10 * 60_000) } },
    { new: true }
  ).lean();
  if (!claimed) return;
  const student: any = await User.findById(claimed.student).select("name username parentName parentEmail").lean();
  const result = await postCertificatePdfWebhook(certificatePdfPayload(claimed, student, callbackUrl));
  if (result.ok) {
    await Certificate.updateOne(
      { _id: id, "pdf.status": "pending" },
      { $set: { "pdf.status": "sent", "pdf.sentAt": new Date(), "pdf.lastError": "" }, $inc: { "pdf.attempts": 1 } }
    );
    return;
  }
  const attempts = Number(claimed.pdf?.attempts || 0) + (result.notConfigured ? 0 : 1);
  const exhausted = attempts >= CERTIFICATE_PDF_MAX_ATTEMPTS;
  await Certificate.updateOne(
    { _id: id, "pdf.status": "pending" },
    {
      $set: {
        "pdf.status": exhausted ? "failed" : "pending",
        "pdf.attempts": attempts,
        "pdf.lastError": result.error,
        "pdf.nextAttemptAt": result.notConfigured ? new Date(now.getTime() + 30 * 60_000) : nextCertificateAttemptAt(attempts, now),
      },
    }
  );
}

/** A "sent" request with no link back after 6 hours goes round again (n8n dropped it). */
const SENT_STALE_MS = 6 * 3600_000;

export async function processCertificateSweep(now = new Date()) {
  await dbConnect();
  await Certificate.updateMany(
    { revokedAt: { $exists: false }, "pdf.status": "sent", "pdf.sentAt": { $lte: new Date(now.getTime() - SENT_STALE_MS) }, "pdf.attempts": { $lt: CERTIFICATE_PDF_MAX_ATTEMPTS } },
    { $set: { "pdf.status": "pending", "pdf.nextAttemptAt": now } }
  );
  const due: any[] = await Certificate.find({
    revokedAt: { $exists: false },
    $or: [{ "pdf.status": "pending", "pdf.nextAttemptAt": { $lte: now } }, { pdf: { $exists: false } }],
  })
    .select("_id")
    .limit(20)
    .lean();
  for (const doc of due) await sendCertificatePdf(String(doc._id), certificateCallbackUrl(), now);
}

export async function resendCertificatePdf(id: string) {
  await dbConnect();
  if (!id.startsWith("c_") || !Types.ObjectId.isValid(id.slice(2))) throw new CertificateError("Only certificates issued here can be re-sent.");
  const updated = await Certificate.updateOne(
    { _id: id.slice(2), revokedAt: { $exists: false }, "pdf.status": { $ne: "issued" } },
    { $set: { "pdf.status": "pending", "pdf.attempts": 0, "pdf.nextAttemptAt": new Date(), "pdf.lastError": "" } }
  );
  if (!updated.matchedCount) throw new CertificateError("Only a certificate without its PDF can be re-sent.", 409);
  await sendCertificatePdf(id.slice(2), certificateCallbackUrl());
  return { ok: true };
}

/** n8n's call back with the finished PDF. */
export async function recordCertificatePdf(certificateId: string, url: string) {
  await dbConnect();
  if (!Types.ObjectId.isValid(certificateId)) throw new CertificateError("No certificate with that id.", 404);
  if (!/^https?:\/\//i.test(url)) throw new CertificateError("A certificate URL (http or https) is required.");
  const doc: any = await Certificate.findByIdAndUpdate(
    certificateId,
    { $set: { "pdf.status": "issued", "pdf.url": url, "pdf.issuedAt": new Date(), "pdf.lastError": "" } },
    { new: true, projection: { student: 1, title: 1, revokedAt: 1 } }
  ).lean();
  if (!doc) throw new CertificateError("No certificate with that id.", 404);
  if (!doc.revokedAt) await notifyStudentIssued(String(doc.student), String(doc._id), doc.title).catch((error) => console.error("[certificates] notice failed", error));
  return { ok: true };
}
