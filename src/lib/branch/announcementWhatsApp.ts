import { dbConnect } from "@/lib/db";
import { recordActivity } from "@/lib/activity";
import { sendLibraryTemplate } from "@/lib/whatsappLibrarySend";
import { WhatsAppMetaError } from "@/lib/whatsappMeta";
import { refreshLibraryTemplate, resolveUnknownSubmission, serializeLibraryTemplate, submitLibraryTemplate, templateAccount } from "@/lib/whatsappTemplateLibrary";
import { WhatsAppTemplate } from "@/models/WhatsAppTemplate";
import { BranchAnnouncement, BranchAnnouncementSend, BranchStudent } from "@/models/Branch";
import { tenDigitPhone } from "./admissionRules";
import {
  announcementTemplateBody,
  announcementTemplateFooter,
  announcementTemplateName,
  announcementWhatsAppProblem,
  rejectionText,
  tallySends,
  whatsappStatusFromTemplate,
} from "./announcementWhatsAppRules";
import { BranchError } from "./errors";
import { BRANCHES, BRANCH_LABELS, type BranchKey } from "./scope";

/**
 * "Send on WhatsApp" for branch announcements. Submitting creates a template
 * in the shared WhatsApp library (the same rows /admin/whatsapp audits) and
 * sends it to Meta for review. The branch_announcement_whatsapp job watches
 * for approval (the template-status webhook updates the row; the job also asks
 * Meta every so often) and then sends it once to each family the audience
 * reaches at that moment. Every send is claimed per student first.
 */

const id = (value: unknown) => String((value as any)?._id ?? value ?? "");
/** How often a pending template is re-read from Meta when no webhook has moved it. */
const META_CHECK_MS = 15 * 60_000;
/** Sends per job run; the rest go on the next run (claims make that safe). */
const SENDS_PER_RUN = 150;

type Actor = { id: string; name?: string };

/** Creates the library draft for this announcement (once) and submits it to Meta. */
export async function submitAnnouncementTemplate(branch: BranchKey, announcementId: unknown, actor: Actor) {
  await dbConnect();
  const announcement: any = await BranchAnnouncement.findOne({ _id: announcementId, branch }).lean();
  if (!announcement) throw new BranchError("Not found.", 404);
  const problem = announcementWhatsAppProblem(announcement.title, announcement.message);
  if (problem) throw new BranchError(problem);
  let template: any = announcement.whatsapp?.template ? await WhatsAppTemplate.findById(announcement.whatsapp.template).lean() : null;
  if (!template) {
    const name = announcementTemplateName(branch, new Date(announcement.createdAt || Date.now()), id(announcement));
    template = await WhatsAppTemplate.findOneAndUpdate(
      { businessAccountId: templateAccount(), name, language: "en" },
      {
        $setOnInsert: {
          businessAccountId: templateAccount(),
          name,
          language: "en",
          category: "UTILITY",
          body: announcementTemplateBody(announcement.title, announcement.message),
          footer: announcementTemplateFooter(BRANCH_LABELS[branch]),
          variables: [],
          buttons: [],
          status: "DRAFT",
          createdBy: actor.id,
        },
      },
      { upsert: true, new: true }
    ).lean();
    await BranchAnnouncement.updateOne(
      { _id: announcement._id },
      { $set: { whatsapp: { template: template._id, templateName: name, language: "en", status: "not_submitted", rejectionReason: "", submissionError: "" } } }
    );
  }

  if (!["DRAFT", "SUBMISSION_FAILED"].includes(template.status)) {
    // Already at Meta (or being sent there): just reflect where it stands.
    await syncAnnouncementStatus(announcement._id, template);
    return { status: whatsappStatusFromTemplate(template.status) };
  }
  // (A draft saved before the account was connected says "unconfigured"; the submit moves it over.)
  const result = await submitLibraryTemplate(template._id, template.revision || 1, actor.id);
  if (result.ok) {
    await BranchAnnouncement.updateOne(
      { _id: announcement._id },
      { $set: { "whatsapp.status": whatsappStatusFromTemplate(result.template.status), "whatsapp.submissionError": "", "whatsapp.submittedAt": new Date(), "whatsapp.lastCheckedAt": new Date() } }
    );
    void recordActivity({ actor: actor.id, type: "branch.announcement_whatsapp_submitted", label: `Submitted "${announcement.title}" to Meta as WhatsApp template ${result.template.name}`, entityType: "BranchAnnouncement", entityId: id(announcement) });
    return { status: whatsappStatusFromTemplate(result.template.status) };
  }
  // Timeouts leave the template SUBMISSION_UNKNOWN: the job looks it up by name.
  await BranchAnnouncement.updateOne(
    { _id: announcement._id },
    { $set: { "whatsapp.status": result.uncertain ? "pending" : "not_submitted", "whatsapp.submissionError": result.error } }
  );
  return { status: result.uncertain ? "pending" : "not_submitted", error: result.error };
}

/**
 * Copies the template's stored status onto the announcement (never moves it
 * back from sending/sent). `checkedAt` only when Meta was actually asked just
 * now: stamping it on every run kept the 15-minute check from ever coming due,
 * so an approval the webhook missed was never seen (Bowbazar, 1-5 Dec 2026).
 */
async function syncAnnouncementStatus(announcementId: unknown, template: any, checkedAt?: Date) {
  const status = whatsappStatusFromTemplate(template.status);
  const set: Record<string, unknown> = {
    "whatsapp.status": status,
    ...(checkedAt ? { "whatsapp.lastCheckedAt": checkedAt } : {}),
    "whatsapp.submissionError": template.status === "SUBMISSION_FAILED" ? template.submissionError || "Submission failed." : "",
    "whatsapp.rejectionReason": status === "rejected" ? rejectionText(template.status, template.rejectionReason) : "",
  };
  if (status === "approved") set["whatsapp.approvedAt"] = new Date();
  await BranchAnnouncement.updateOne({ _id: announcementId, "whatsapp.status": { $nin: ["sending", "sent"] } }, { $set: set });
  return status;
}

/** The active students this announcement reaches now (not when it was written). */
async function currentAudience(announcement: any) {
  const filter: any = { branch: announcement.branch, status: "active" };
  if (announcement.audience === "slots") filter.slots = { $in: announcement.slots || [] };
  else if (announcement.audience === "students") filter._id = { $in: announcement.students || [] };
  return (await BranchStudent.find(filter).select("name phone").sort({ _id: 1 }).lean()) as any[];
}

/** Sends to everyone not yet claimed; returns how many students it handled this run. */
async function sendApproved(announcement: any, budget: number) {
  const template: any = await WhatsAppTemplate.findById(announcement.whatsapp.template).lean();
  const library = template ? serializeLibraryTemplate(template) : null;
  if (!library?.sendable) {
    // Approved on the announcement but not sendable (paused, account changed): stop and say so.
    await BranchAnnouncement.updateOne(
      { _id: announcement._id, "whatsapp.status": { $in: ["approved", "sending"] } },
      { $set: { "whatsapp.status": "rejected", "whatsapp.rejectionReason": library?.unsupportedReason || rejectionText(template?.status, template?.rejectionReason) } }
    );
    return 0;
  }
  const armed = await BranchAnnouncement.updateOne(
    { _id: announcement._id, "whatsapp.status": { $in: ["approved", "sending"] } },
    { $set: { "whatsapp.status": "sending" }, ...(announcement.whatsapp.sendStartedAt ? {} : { $currentDate: { "whatsapp.sendStartedAt": true } }) }
  );
  if (!armed.matchedCount) return 0;

  const students = await currentAudience(announcement);
  const done = new Set((await BranchAnnouncementSend.find({ announcement: announcement._id }).select("student").lean()).map((row: any) => id(row.student)));
  let handled = 0;
  for (const student of students) {
    if (handled >= budget) return handled;
    if (done.has(id(student))) continue;
    const national = tenDigitPhone(student.phone);
    const phone = national ? `91${national}` : "";
    const base = { branch: announcement.branch, announcement: announcement._id, student: student._id, phone };
    let claim: any;
    try {
      claim = await BranchAnnouncementSend.create(phone ? { ...base, sentPhone: phone, state: "processing" } : { ...base, state: "no_phone" });
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      // Either this student is already claimed (another run), or a brother or
      // sister already holds this number: record the family as covered.
      if (await BranchAnnouncementSend.exists({ announcement: announcement._id, student: student._id })) continue;
      await BranchAnnouncementSend.create({ ...base, state: "same_family" }).catch((again: any) => {
        if (again?.code !== 11000) throw again;
      });
      handled += 1;
      continue;
    }
    handled += 1;
    if (!phone) continue;
    let result: Awaited<ReturnType<typeof sendLibraryTemplate>> | null = null;
    let error = "";
    try {
      result = await sendLibraryTemplate({ template: library, phoneNumber: phone, values: [], actorId: id(announcement.createdBy) });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "Could not send.";
    }
    const state = result?.ok ? "sent" : result?.uncertain ? "unconfirmed" : "failed";
    await BranchAnnouncementSend.updateOne(
      { _id: claim._id, state: "processing" },
      { $set: { state, error: result?.error || error, ...(result?.messageId ? { messageId: result.messageId } : {}), ...(result?.metaMessageId ? { metaMessageId: result.metaMessageId } : {}) } }
    );
  }

  // Everyone in the audience has a row: the announcement is done.
  const rows: any[] = await BranchAnnouncementSend.find({ announcement: announcement._id }).select("state").lean();
  const counts = tallySends(rows.map((row) => row.state));
  await BranchAnnouncement.updateOne({ _id: announcement._id, "whatsapp.status": "sending" }, { $set: { "whatsapp.status": "sent", "whatsapp.sentAt": new Date(), "whatsapp.counts": counts } });
  void recordActivity({
    actor: id(announcement.createdBy),
    type: "branch.announcement_whatsapp_sent",
    label: `WhatsApp announcement "${announcement.title}": ${counts.sent} sent, ${counts.failed + counts.unconfirmed} failed, ${counts.noPhone} without a phone`,
    entityType: "BranchAnnouncement",
    entityId: id(announcement),
  });
  return handled;
}

/**
 * Scheduled every few minutes: brings pending templates' status up to date
 * and sends approved ones. Meta outages leave things as they were.
 */
export async function processAnnouncementWhatsApp(now = new Date()) {
  await dbConnect();
  let budget = SENDS_PER_RUN;
  const summary = { checked: 0, sent: 0 };
  for (const branch of BRANCHES) {
    // Taking an announcement off families' pages before it went out also stops its WhatsApp.
    const rows: any[] = await BranchAnnouncement.find({ branch, archivedAt: { $exists: false }, "whatsapp.status": { $in: ["pending", "approved", "sending"] } })
      .sort({ createdAt: 1 })
      .limit(20)
      .lean();
    for (const row of rows) {
      if (row.whatsapp.status === "pending") {
        let template: any = await WhatsAppTemplate.findById(row.whatsapp.template).lean();
        if (!template) {
          await BranchAnnouncement.updateOne({ _id: row._id }, { $set: { "whatsapp.status": "not_submitted", "whatsapp.submissionError": "The template record is missing. Submit again." } });
          continue;
        }
        const stale = !row.whatsapp.lastCheckedAt || now.getTime() - new Date(row.whatsapp.lastCheckedAt).getTime() >= META_CHECK_MS;
        let checkedAt: Date | undefined;
        // The webhook may already have moved the template; only ask Meta when it hasn't.
        if (whatsappStatusFromTemplate(template.status) === "pending" && stale) {
          try {
            template = template.status === "SUBMISSION_UNKNOWN" ? await resolveUnknownSubmission(template._id) : template.metaId ? await refreshLibraryTemplate(template._id) : template;
          } catch (error) {
            if (!(error instanceof WhatsAppMetaError)) throw error;
            await BranchAnnouncement.updateOne({ _id: row._id }, { $set: { "whatsapp.lastCheckedAt": now } });
            continue;
          }
          summary.checked += 1;
          checkedAt = now;
        }
        const status = await syncAnnouncementStatus(row._id, template, checkedAt);
        if (status !== "approved") continue;
        row.whatsapp.status = "approved";
      }
      if (budget <= 0) return summary;
      const handled = await sendApproved(row, budget);
      budget -= handled;
      summary.sent += handled;
    }
  }
  return summary;
}

/** The per-family results, for the Messages screen. */
export async function announcementWhatsAppResults(branch: BranchKey, announcementId: unknown) {
  await dbConnect();
  const announcement: any = await BranchAnnouncement.findOne({ _id: announcementId, branch }).select("_id").lean();
  if (!announcement) throw new BranchError("Not found.", 404);
  const rows: any[] = await BranchAnnouncementSend.find({ branch, announcement: announcement._id }).populate({ path: "student", select: "name parentName" }).sort({ state: 1, createdAt: 1 }).lean();
  return rows.map((row) => ({
    student: row.student?.name || "",
    parentName: row.student?.parentName || "",
    phone: row.phone ? `+${row.phone}` : "",
    state: row.state as string,
    error: row.error || "",
  }));
}
