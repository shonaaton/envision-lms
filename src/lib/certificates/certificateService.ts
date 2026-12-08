import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { resolveAudienceEmails } from "@/lib/studentContact";
import { branchAccountIds } from "@/lib/branch/hideFromOnline";
import { examLevelLabel } from "@/lib/exams/examRules";
import { CERTIFICATE_KINDS, Certificate, type CertificateKind } from "@/models/Certificate";
import { Classroom } from "@/models/Classroom";
import { ExamAssignment } from "@/models/Exam";
import { Notification } from "@/models/Fee";
import { User } from "@/models/User";
import {
  CERTIFICATE_KIND_LABELS,
  certificateNumberForManual,
  parseAwardedOn,
  type CertificateRow,
  type CertificateViewer,
} from "./certificateRules";

/**
 * The Certificates Center: one list of every certificate the academy has
 * issued. Two sources, read side by side:
 *  - exam certificates, on ExamAssignment (rendered by n8n, see examCertificate.ts)
 *  - certificates issued by hand here (models/Certificate.ts)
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
    signatoryName: "",
    signatoryTitle: "",
    sharedAt: null,
    revokeReason: "",
  };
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
    status: doc.revokedAt ? "revoked" : "issued",
    downloadUrl: "",
    signatoryName: doc.signatoryName || "",
    signatoryTitle: doc.signatoryTitle || "",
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

async function notifyStudent(studentId: string, certificateId: string, title: string) {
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
  input: { studentIds?: unknown; title?: unknown; kind?: unknown; description?: unknown; awardedOn?: unknown; signatoryName?: unknown; signatoryTitle?: unknown },
  actorId: string
) {
  await dbConnect();
  const studentIds = Array.from(new Set((Array.isArray(input.studentIds) ? input.studentIds : []).map(String))).filter((id) => Types.ObjectId.isValid(id));
  if (!studentIds.length) throw new CertificateError("Choose at least one student.");
  if (studentIds.length > 200) throw new CertificateError("At most 200 students at a time.");
  const title = String(input.title || "").trim().slice(0, 140);
  if (!title) throw new CertificateError("Give the certificate a title.");
  const kind = String(input.kind || "other");
  if (!(CERTIFICATE_KINDS as readonly string[]).includes(kind)) throw new CertificateError("Choose a certificate type.");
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
      description: String(input.description || "").trim().slice(0, 400),
      awardedOn,
      signatoryName: String(input.signatoryName || "").trim().slice(0, 80),
      signatoryTitle: String(input.signatoryTitle || "").trim().slice(0, 80),
      createdBy: actorId,
    };
  });
  await Certificate.insertMany(docs);
  await Promise.all(docs.map((doc) => notifyStudent(String(doc.student), String(doc._id), title).catch((error) => console.error("[certificates] notice failed", error))));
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
