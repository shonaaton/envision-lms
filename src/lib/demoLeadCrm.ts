import "server-only";

import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import { ownerCandidates } from "@/lib/demoLeadOwner";
import { queueDemoLeadWelcome, sendDemoLeadWhatsAppNow } from "@/lib/demoLeadWhatsApp";
import { enrolDemoLeadInNurture, sendNextNurtureStepNow, stopDemoLeadNurture } from "@/lib/demoNurture";
import { NURTURE_STEPS, nurtureStep, nurtureStopsAtStage } from "@/lib/demoNurtureRules";
import { demoLeadOwnerForTurn, demoLeadRotationNames, resolveDemoLeadRotation, withoutStaffOnLeave } from "@/lib/demoLeadRotation";
import { LeaveRequest } from "@/models/Leave";
import { crmPhoneNumber } from "@/lib/crm/identity";
import { metaCapiConfigured, sendMetaLead } from "@/lib/metaConversionsApi";
import { formatINR } from "@/lib/utils";
import {
  DEMO_AGE_GROUP_VALUES,
  DEMO_LEAD_META_EVENTS,
  DEMO_CHILD_LEVEL_VALUES,
  DEMO_LEAD_STAGE_VALUES,
  DEMO_LEAD_TIERS,
  DEMO_REQUEST_KIND,
  MANUAL_LEAD_SOURCES,
  SUBMITTED_DEMO_REQUEST,
  demoLeadStage,
  demoLeadStageEventId,
  demoLeadStageLabel,
  manualLeadSourceLabel,
  type DemoLeadStage,
} from "@/lib/demoRequest";
import { CONTACT_INTEREST_VALUES, ONLINE_INTEREST, contactDisplayPhone, contactInterestLabel } from "@/lib/contactEnquiries";
import { exactNationalNumber, exactPhoneNumberProblem } from "@/lib/phoneCountryCodes";
import { demoSlotLabel, demoSlotStart } from "@/lib/demoRequestSlots";
import { describeLeadDetailChanges, normalizeLeadDetails, type LeadDetails, type LeadDetailsInput } from "@/lib/demoLeadDetails";
import { LEAD_CHANNELS, summarizeLeadSource, type LeadChannel, type LeadSourceSummary } from "@/lib/leadSource";
import {
  REMINDERS_PER_LEAD_MAX,
  REMINDER_NOTE_MAX,
  callLogText,
  checkReminderTime,
  isDemoLeadCallOutcome,
  missedCallReminderTime,
  parseMissedCallReminderChoice,
} from "@/lib/demoLeadCalls";
import { academyDateKey, formatAcademyDateTime } from "@/lib/academyTime";
import {
  cancelDemoLeadCallTask,
  cancelDemoLeadReminderTask,
  reassignDemoLeadReminderTasks,
  raiseDemoRequestTask,
  reassignDemoRequestTask,
  refreshDemoRequestTask,
  resolveDemoLeadCallTask,
  settleNurtureBookTask,
  resolveDemoLeadReminderTasks,
} from "@/lib/tasks/taskTriggers";
import { ContactMessage, DemoLeadRotation } from "@/models/ContactMessage";
import { Invoice } from "@/models/Fee";
import { DemoLeadReminder } from "@/models/DemoLeadReminder";
import { User } from "@/models/User";
import { WhatsAppOtp } from "@/models/WhatsAppOtp";

/**
 * The Demo Leads CRM: every request from the free demo form
 * (/book-free-demo-class/form), and nothing else.
 *
 * Each lead is given to one salesperson in turn (every active Sales-role
 * account, see demoLeadRotation.ts) once it is submitted, which
 * means once the family has entered the WhatsApp code (see SUBMITTED_DEMO_REQUEST).
 * Admins and built-in sub-admins see every lead; anyone on a named access role
 * (the salespeople, marketing) sees only the leads they own, and every write
 * here re-checks that, so a guessed id opens nothing.
 */

const ROTATION_KEY = "demo-request";
const LIST_LIMIT = 300;

export type DemoLeadViewer = { id: string; name: string; seesAll: boolean };

export async function demoLeadViewer(viewer: { id: string; name: string }): Promise<DemoLeadViewer> {
  await dbConnect();
  const user: any = Types.ObjectId.isValid(viewer.id) ? await User.findById(viewer.id).select("role accessRole").lean() : null;
  const seesAll = user?.role === "admin" || (user?.role === "sub-admin" && !user?.accessRole);
  return { id: viewer.id, name: viewer.name, seesAll };
}

/** The salespeople the form's leads rotate between, in order. */
export async function demoLeadRotation() {
  return resolveDemoLeadRotation(demoLeadRotationNames(), await ownerCandidates());
}

/** Of these salespeople, the ones with approved leave (full or half day) on today's academy (IST) date. */
async function salespeopleOnLeaveToday(userIds: string[]) {
  if (!userIds.length) return new Set<string>();
  const ids = userIds.filter((id) => Types.ObjectId.isValid(id));
  const leave: any[] = await LeaveRequest.find({ applicant: { $in: ids }, status: "approved", dateKey: academyDateKey(new Date()) })
    .select("applicant")
    .lean();
  return new Set(leave.map((row) => String(row.applicant)));
}

/**
 * Gives an unowned lead to whoever's turn it is. Safe to call twice: the turn
 * is only spent on a lead that still has no owner. Returns the lead as it now is.
 */
export async function assignDemoLeadOwner(leadId: unknown) {
  await dbConnect();
  const unowned = { _id: leadId, kind: DEMO_REQUEST_KIND, salesOwner: null };
  const lead: any = await ContactMessage.findOne(unowned).select("phone countryCode").lean();
  if (!lead) return ContactMessage.findById(leadId).lean();

  const everyone = await demoLeadRotation();
  // Salespeople on approved leave today sit out their turns (and a returning
  // family's lead goes to whoever is in), unless everybody is away.
  const rotation = withoutStaffOnLeave(everyone, await salespeopleOnLeaveToday(everyone.map((candidate) => candidate.userId)));
  if (!rotation.length) {
    const pinned = demoLeadRotationNames();
    console.error(
      pinned.length
        ? "[demo-leads] nobody in DEMO_LEAD_ROTATION matches a staff account; lead left unassigned"
        : "[demo-leads] no active account on the Sales access role; lead left unassigned",
      pinned,
    );
    return ContactMessage.findById(leadId).lean();
  }

  // A family who fills the form again (a second child, a second try) stays with
  // the salesperson who already has their number, and does not use up a turn.
  const earlier: any = await ContactMessage.findOne({ kind: DEMO_REQUEST_KIND, phone: lead.phone, countryCode: lead.countryCode, salesOwner: { $ne: null } })
    .sort({ createdAt: -1 })
    .select("salesOwner")
    .lean();
  const sameOwner = earlier ? rotation.find((candidate) => candidate.userId === String(earlier.salesOwner)) : undefined;
  let owner = sameOwner;
  if (!owner) {
    const counter: any = await DemoLeadRotation.findOneAndUpdate({ key: ROTATION_KEY }, { $inc: { seq: 1 } }, { upsert: true, new: true }).lean();
    owner = demoLeadOwnerForTurn(Number(counter?.seq || 1), rotation)!;
  }
  const how = sameOwner ? ", who already has this number" : " by rotation";
  const now = new Date();
  const claimed: any = await ContactMessage.findOneAndUpdate(
    unowned,
    {
      $set: { salesOwner: owner.userId, salesOwnerName: owner.name || owner.email, salesAssignedAt: now },
      $push: { leadLog: { kind: "owner", text: `Assigned to ${owner.name || owner.email}${how}`, byName: "System", at: now } },
    },
    { new: true },
  ).lean();
  if (claimed) {
    // A lead older than the CRM already has a call task in the sales pool.
    await reassignDemoRequestTask(leadId, owner.userId);
    return claimed;
  }
  return ContactMessage.findById(leadId).lean();
}

/** Leads saved before the CRM existed, oldest first so the turns follow the order they arrived in. */
async function assignLeadsWithoutOwner() {
  const waiting: any[] = await ContactMessage.find({ kind: DEMO_REQUEST_KIND, salesOwner: null, ...SUBMITTED_DEMO_REQUEST }).sort({ createdAt: 1 }).limit(100).select("_id").lean();
  for (const lead of waiting) await assignDemoLeadOwner(lead._id);
}

/** `lead` opens one lead on its own: the link in a reminder email and task. */
/** `tier`: lead routing from the assessment form (priority / nurture / long_nurture), "urgent" for a start within 7 days, or "all". */
export type DemoLeadFilters = { stage: DemoLeadStage | "all"; owner: string; query: string; channel: LeadChannel | "all"; lead: string; tier: string };

export function parseDemoLeadFilters(params: Record<string, string | string[] | undefined>): DemoLeadFilters {
  const single = (key: string) => {
    const value = params[key];
    return String(Array.isArray(value) ? value[0] : value || "").trim();
  };
  const stage = single("stage");
  const owner = single("owner");
  const channel = single("source");
  const lead = single("lead");
  const tier = single("tier");
  return {
    stage: (DEMO_LEAD_STAGE_VALUES as readonly string[]).includes(stage) ? (stage as DemoLeadStage) : "all",
    owner: owner === "none" || Types.ObjectId.isValid(owner) ? owner : "all",
    query: single("q").slice(0, 80),
    channel: LEAD_CHANNELS.some((item) => item.value === channel) ? (channel as LeadChannel) : "all",
    lead: Types.ObjectId.isValid(lead) ? lead : "",
    tier: tier === "urgent" || DEMO_LEAD_TIERS.some((item) => item.value === tier) ? tier : "all",
  };
}

export function demoLeadsHref(filters: DemoLeadFilters, change: Partial<DemoLeadFilters> = {}) {
  const next = { ...filters, ...change };
  const params = new URLSearchParams();
  if (next.stage !== "all") params.set("stage", next.stage);
  if (next.owner !== "all") params.set("owner", next.owner);
  if (next.query) params.set("q", next.query);
  if (next.channel !== "all") params.set("source", next.channel);
  if (next.lead) params.set("lead", next.lead);
  if (next.tier && next.tier !== "all") params.set("tier", next.tier);
  const search = params.toString();
  return search ? `/sales/leads?${search}` : "/sales/leads";
}

export type DemoLeadRow = {
  id: string;
  name: string;
  source: LeadSourceSummary;
  email: string;
  countryCode: string;
  /** The browser timezone the demo form sent; "" for manual and older leads. */
  timeZone: string;
  staffTimeZone: string;
  staffTimeZoneAt: string;
  staffTimeZoneByName: string;
  phone: string;
  ageGroup: string;
  childLevel: string;
  interest: string;
  preferredTime: string;
  /** The assessment form's answers (2026-12-02); "" on older and hand-added leads. */
  childName: string;
  goal: string;
  coachingFormat: string;
  feeComfort: string;
  startTimeline: string;
  leadTier: string;
  leadUrgent: boolean;
  parentConfirmed: boolean;
  /** The WhatsApp nurture sequence (src/lib/demoNurture.ts). */
  nurture: {
    status: "" | "active" | "completed" | "stopped";
    nextStep: number;
    nextTitle: string;
    nextDueAt: string;
    stopReason: string;
    sent: Array<{ title: string; at: string; ok: boolean; skipped: boolean; error: string }>;
    bookTappedAt: string;
    optedOut: boolean;
  };
  demoSlot: string;
  /** The raw slot and manual source, for the edit form's starting values. */
  demoSlotDate: string;
  demoSlotTime: string;
  manualSource: string;
  whatsappVerified: boolean;
  otpFailed: boolean;
  /** Typed in by a salesperson, so there was never a WhatsApp code to check. */
  manual: boolean;
  stage: DemoLeadStage;
  /** Converted leads: the invoice and its total, e.g. "INV-0042 · ₹5,900.00". */
  invoiceLabel: string;
  /** The centre of an "Offline lead". */
  offlineBranch: string;
  /** The centre head's follow-up on an offline lead, e.g. "Sent to Sayan · day-5 reminder sent". */
  offlineProgress: string;
  ownerId: string;
  ownerName: string;
  createdAt: string;
  log: Array<{ kind: string; outcome: string; text: string; byName: string; at: string }>;
  /** Reminders still waiting to fire ("scheduled") or fired with no call logged since ("sent"), soonest first. */
  reminders: Array<{ id: string; dueAt: string; note: string; status: "scheduled" | "sent"; forId: string; forName: string; byName: string }>;
  /** The new-lead WhatsApp messages (src/lib/demoLeadWhatsApp.ts): ISO times, or the error Meta gave. */
  whatsapp: {
    welcomeSentAt: string;
    welcomeDueAt: string;
    welcomeError: string;
    brochuresSentAt: string;
    brochuresError: string;
    callbackConfirmedAt: string;
    callLinkOpenedAt: string;
  };
};

/** The Source column for a lead added by hand: how the family reached us, and who typed it in. */
/** Where a centre head is with an offline lead, in a few words for the row. */
function offlineProgress(entry: any): string {
  if (!entry) return "";
  const head = entry.centreContactName || "centre head";
  if (entry.status === "converted") return `${head}: admission taken`;
  if (entry.status === "lost") return `${head}: lead lost`;
  if (entry.day10SentAt) return `Sent to ${head} · day-10 reminder sent`;
  if (entry.day5SentAt) return `Sent to ${head} · day-5 reminder sent`;
  if (entry.assignmentSentAt) return `Sent to ${head} on WhatsApp · waiting for reply`;
  if (entry.assignmentError) return `WhatsApp to ${head} failed`;
  return `Sending to ${head}`;
}

function contactFormSummary(doc: any): LeadSourceSummary {
  const centre = contactInterestLabel(doc.interest);
  return {
    channel: "contact_form",
    headline: `Contact form · ${centre}`,
    details: [
      { label: "Centre asked about", value: centre },
      { label: "Page", value: String(doc.sourcePath || "") },
    ].filter((item) => item.value),
  };
}

/**
 * The website's contact form with a Kolkata centre chosen (2026-11-24): the
 * enquiry joins the Demo Leads CRM like any lead (rotation, owner task) so
 * sales can call it and transfer it with "Move to Offline Leads". No welcome
 * WhatsApp (that one carries the online fee PDFs) and no Meta stage events.
 * A number that is already a lead gets a note on that lead instead. Never throws.
 */
export async function addCentreEnquiryToDemoLeads(contact: any) {
  // (Lands in the "Offline lead" stage with its centre; see setDemoLeadOffline.)
  try {
    await dbConnect();
    const centre = contactInterestLabel(contact.interest);
    const now = new Date();
    const existing: any = await ContactMessage.findOne({
      _id: { $ne: contact._id },
      kind: DEMO_REQUEST_KIND,
      countryCode: contact.countryCode,
      phone: contact.phone,
      ...SUBMITTED_DEMO_REQUEST,
    })
      .sort({ createdAt: -1 })
      .select("_id")
      .lean();
    if (existing) {
      await ContactMessage.updateOne(
        { _id: existing._id },
        { $push: { leadLog: { kind: "note", text: `Wrote in again on the contact form, asking about ${centre}${contact.message ? `: ${contact.message}` : "."}`, byName: "System", at: now } } },
      );
      return;
    }
    await ContactMessage.updateOne(
      { _id: contact._id },
      {
        $set: {
          kind: DEMO_REQUEST_KIND,
          awaitingCode: false,
          announcedAt: now,
          leadChannel: "contact_form",
          leadEntry: "contact_form",
          leadStage: "offline",
          leadStageAt: now,
          offlineBranch: contact.interest,
          salesOwner: null,
        },
        $push: { leadLog: { kind: "note", text: `From the website contact form, asking about ${centre}.${contact.message ? ` Message: ${contact.message}` : ""}`, byName: "System", at: now } },
      },
    );
    const assigned: any = await assignDemoLeadOwner(String(contact._id));
    if (assigned?.salesOwner) await raiseDemoRequestTask(assigned);
    if (contact.interest !== "bowbazar") await sendToCentreHead(String(contact._id), contact.interest, { id: "", name: "Website contact form" });
  } catch (error) {
    console.error("[demo leads] centre enquiry not added", error);
  }
}

/**
 * Campaign-form and /register leads: where the family came from (ad tags,
 * search, referrer), plus which form they used and any demo account made.
 */
function formLeadSummary(doc: any): LeadSourceSummary {
  const summary = summarizeLeadSource(doc.leadSource);
  const accounts = Array.isArray(doc.registeredUsers) ? doc.registeredUsers.length : 0;
  const extra = [
    { label: "Form", value: doc.leadEntry === "register" ? "Demo account sign-up (/register)" : "" },
    { label: "Demo account", value: accounts ? (accounts === 1 ? "Created" : `${accounts} created`) : "" },
  ].filter((item) => item.value);
  return extra.length ? { ...summary, details: [...extra, ...summary.details] } : summary;
}

function manualLeadSummary(doc: any): LeadSourceSummary {
  const how = manualLeadSourceLabel(doc.manualSource);
  return {
    channel: "manual",
    headline: `Added by hand · ${how}`,
    details: [
      { label: "How they reached us", value: how },
      { label: "Added by", value: String(doc.addedByName || "") },
    ].filter((item) => item.value),
  };
}

/** What the viewer may see, before any filter they chose. */
function scopeFor(viewer: DemoLeadViewer): Record<string, unknown> {
  // A request still waiting for its WhatsApp code was never submitted.
  // Offline leads stay here (the "Offline lead" stage); `offlineLead` only links the centre-head follow-up.
  const scope: Record<string, unknown> = { kind: DEMO_REQUEST_KIND, ...SUBMITTED_DEMO_REQUEST };
  if (!viewer.seesAll) scope.salesOwner = new Types.ObjectId(viewer.id);
  return scope;
}

function stageMatch(stage: DemoLeadStage) {
  return stage === "new" ? { $in: ["new", null] } : stage;
}

export async function getDemoLeads(viewer: DemoLeadViewer, filters: DemoLeadFilters) {
  await dbConnect();
  if (viewer.seesAll) await assignLeadsWithoutOwner();

  const scope = scopeFor(viewer);
  // The owner filter is an admin's tool. A salesperson's scope already pins the owner to themselves.
  if (viewer.seesAll && filters.owner !== "all") scope.salesOwner = filters.owner === "none" ? null : new Types.ObjectId(filters.owner);

  const where: Record<string, unknown> = { ...scope };
  if (filters.lead) where._id = new Types.ObjectId(filters.lead);
  if (filters.stage !== "all") where.leadStage = stageMatch(filters.stage);
  // Leads from before sources were recorded have no channel and count as "Not recorded".
  if (filters.channel !== "all") where.leadChannel = filters.channel === "unknown" ? { $in: ["unknown", null] } : filters.channel;
  if (filters.tier === "urgent") where.leadUrgent = true;
  else if (filters.tier !== "all") where.leadTier = filters.tier;
  if (filters.query) {
    const pattern = new RegExp(filters.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    where.$or = [
      { name: pattern },
      { phone: pattern },
      { email: pattern },
      { "leadSource.utm_campaign": pattern },
      { "leadSource.utm_term": pattern },
      { "leadSource.utm_content": pattern },
      { childName: pattern },
    ];
  }

  const [docs, total, grouped, owners] = await Promise.all([
    ContactMessage.find(where).sort({ createdAt: -1 }).limit(LIST_LIMIT).lean(),
    ContactMessage.countDocuments(where),
    ContactMessage.aggregate([{ $match: scope }, { $group: { _id: { $ifNull: ["$leadStage", "new"] }, count: { $sum: 1 } } }]),
    viewer.seesAll ? demoLeadRotation() : Promise.resolve([]),
  ]);

  // Centre-head follow-up for "Offline lead" rows (other centres than Bowbazar).
  const offlineIds = (docs as any[]).map((doc) => doc.offlineLead).filter(Boolean);
  const offlineById = new Map<string, any>();
  if (offlineIds.length) {
    const { OfflineLead } = await import("@/models/OfflineLead");
    for (const entry of (await OfflineLead.find({ _id: { $in: offlineIds } }).lean()) as any[]) offlineById.set(String(entry._id), entry);
  }

  const stageCounts = Object.fromEntries([["all", 0], ...DEMO_LEAD_STAGE_VALUES.map((stage) => [stage, 0])]) as Record<DemoLeadStage | "all", number>;
  for (const entry of grouped as Array<{ _id: string; count: number }>) {
    stageCounts[demoLeadStage(entry._id)] += entry.count;
    stageCounts.all += entry.count;
  }

  const openReminders: any[] = docs.length
    ? await DemoLeadReminder.find({ lead: { $in: (docs as any[]).map((doc) => doc._id) }, status: { $in: ["scheduled", "sent"] } })
        .sort({ dueAt: 1 })
        .lean()
    : [];
  const remindersByLead = new Map<string, DemoLeadRow["reminders"]>();
  for (const reminder of openReminders) {
    const key = String(reminder.lead);
    const list = remindersByLead.get(key) || [];
    list.push({
      id: String(reminder._id),
      dueAt: new Date(reminder.dueAt).toISOString(),
      note: String(reminder.note || ""),
      status: reminder.status === "sent" ? "sent" : "scheduled",
      forId: String(reminder.assignedTo || ""),
      forName: String(reminder.assignedToName || ""),
      byName: String(reminder.createdByName || ""),
    });
    remindersByLead.set(key, list);
  }

  const rows: DemoLeadRow[] = (docs as any[]).map((doc) => ({
    id: String(doc._id),
    name: String(doc.name || ""),
    source: doc.leadEntry === "manual" ? manualLeadSummary(doc) : doc.leadEntry === "contact_form" ? contactFormSummary(doc) : formLeadSummary(doc),
    manual: doc.leadEntry === "manual",
    email: String(doc.email || ""),
    countryCode: String(doc.countryCode || ""),
    timeZone: String(doc.timeZone || ""),
    staffTimeZone: String(doc.staffTimeZone || ""),
    staffTimeZoneAt: doc.staffTimeZoneAt ? new Date(doc.staffTimeZoneAt).toISOString() : "",
    staffTimeZoneByName: String(doc.staffTimeZoneByName || ""),
    phone: String(doc.phone || ""),
    ageGroup: String(doc.ageGroup || ""),
    childLevel: String(doc.childLevel || ""),
    interest: String(doc.interest || ""),
    preferredTime: String(doc.preferredTime || ""),
    childName: String(doc.childName || ""),
    goal: String(doc.goal || ""),
    coachingFormat: String(doc.coachingFormat || ""),
    feeComfort: String(doc.feeComfort || ""),
    startTimeline: String(doc.startTimeline || ""),
    leadTier: String(doc.leadTier || ""),
    leadUrgent: Boolean(doc.leadUrgent),
    parentConfirmed: Boolean(doc.parentConfirmedAt),
    nurture: {
      status: doc.nurture?.status || "",
      nextStep: Number(doc.nurture?.nextStep) || 0,
      nextTitle: doc.nurture?.status === "active" ? NURTURE_STEPS[Number(doc.nurture?.nextStep) || 0]?.title || "" : "",
      nextDueAt: doc.nurture?.status === "active" && doc.nurture?.nextDueAt ? new Date(doc.nurture.nextDueAt).toISOString() : "",
      stopReason: String(doc.nurture?.stopReason || ""),
      sent: ((doc.nurture?.sent || []) as any[]).map((entry) => ({
        title: nurtureStep(entry.step)?.title || String(entry.step || ""),
        at: entry.at ? new Date(entry.at).toISOString() : "",
        ok: Boolean(entry.ok),
        skipped: Boolean(entry.skipped),
        error: String(entry.error || ""),
      })),
      bookTappedAt: doc.nurture?.bookTappedAt ? new Date(doc.nurture.bookTappedAt).toISOString() : "",
      optedOut: Boolean(doc.nurtureOptOutAt),
    },
    demoSlot: demoSlotLabel(doc.demoSlotDate, doc.demoSlotTime),
    demoSlotDate: String(doc.demoSlotDate || ""),
    demoSlotTime: String(doc.demoSlotTime || ""),
    manualSource: String(doc.manualSource || ""),
    whatsappVerified: Boolean(doc.whatsappVerifiedAt),
    otpFailed: Boolean(doc.otpFailedAt),
    stage: demoLeadStage(doc.leadStage),
    invoiceLabel: doc.convertedInvoiceNumber ? `${doc.convertedInvoiceNumber} · ${formatINR(Number(doc.convertedValue) || 0)}` : "",
    offlineBranch: String(doc.offlineBranch || ""),
    offlineProgress: offlineProgress(offlineById.get(String(doc.offlineLead || ""))),
    ownerId: doc.salesOwner ? String(doc.salesOwner) : "",
    ownerName: String(doc.salesOwnerName || ""),
    createdAt: new Date(doc.createdAt).toISOString(),
    log: (doc.leadLog || []).map((entry: any) => ({
      kind: String(entry.kind || "note"),
      outcome: String(entry.outcome || ""),
      text: String(entry.text || ""),
      byName: String(entry.byName || ""),
      at: new Date(entry.at || doc.createdAt).toISOString(),
    })),
    reminders: remindersByLead.get(String(doc._id)) || [],
    whatsapp: {
      welcomeSentAt: doc.waWelcomeSentAt ? new Date(doc.waWelcomeSentAt).toISOString() : "",
      welcomeDueAt: doc.waWelcomeDueAt && !doc.waWelcomeClaimedAt ? new Date(doc.waWelcomeDueAt).toISOString() : "",
      welcomeError: String(doc.waWelcomeError || ""),
      brochuresSentAt: doc.waBrochuresSentAt ? new Date(doc.waBrochuresSentAt).toISOString() : "",
      brochuresError: String(doc.waBrochuresError || ""),
      callbackConfirmedAt: doc.callbackConfirmedAt ? new Date(doc.callbackConfirmedAt).toISOString() : "",
      callLinkOpenedAt: doc.callLinkOpenedAt ? new Date(doc.callLinkOpenedAt).toISOString() : "",
    },
  }));

  return {
    rows,
    total,
    stageCounts,
    owners: owners.map((owner) => ({ id: owner.userId, name: owner.name || owner.email })),
  };
}

/** The lead, if this viewer may touch it. */
function ownLead(viewer: DemoLeadViewer, leadId: string) {
  if (!Types.ObjectId.isValid(leadId)) return null;
  return { ...scopeFor(viewer), _id: new Types.ObjectId(leadId) };
}

export async function setDemoLeadStage(viewer: DemoLeadViewer, leadId: string, stage: string) {
  const match = ownLead(viewer, leadId);
  // Converted needs its invoice (convertDemoLead), Offline lead its centre (setDemoLeadOffline).
  if (!match || stage === "converted" || stage === "offline" || !(DEMO_LEAD_STAGE_VALUES as readonly string[]).includes(stage)) return false;
  await dbConnect();
  const now = new Date();
  const result = await ContactMessage.updateOne(
    { ...match, leadStage: stage === "new" ? { $nin: ["new", null] } : { $ne: stage } },
    {
      $set: { leadStage: stage, leadStageAt: now },
      $push: { leadLog: { kind: "stage", text: `Moved to ${demoLeadStageLabel(stage)}`, by: viewer.id, byName: viewer.name, at: now } },
    },
  );
  if (!result.modifiedCount) return false;
  if (stage !== "new") await resolveDemoLeadCallTask(leadId, viewer.id);
  if (nurtureStopsAtStage(stage)) await stopDemoLeadNurture(leadId, `lead moved to ${demoLeadStageLabel(stage)}`, viewer.name, viewer.id);
  queueDemoLeadStageEvent(leadId, stage as DemoLeadStage);
  return true;
}

export type OfflineLeadResult = { ok: true } | { ok: false; error: string };

/**
 * Moves a lead to the "Offline lead" stage for a Kolkata centre. It stays in
 * Demo Leads; a Bowbazar lead also goes to the Bowbazar Lead Center, where the
 * family is sent the live slots and fees (once - an enquiry already there is reused).
 */
export async function setDemoLeadOffline(viewer: DemoLeadViewer, leadId: string, branch: string): Promise<OfflineLeadResult> {
  const match = ownLead(viewer, leadId);
  if (!match) return { ok: false, error: "This lead is not yours to move." };
  if (branch === ONLINE_INTEREST || !CONTACT_INTEREST_VALUES.includes(branch)) return { ok: false, error: "Choose a centre." };
  await dbConnect();
  const now = new Date();
  const lead: any = await ContactMessage.findOneAndUpdate(
    match,
    {
      $set: { leadStage: "offline", leadStageAt: now, offlineBranch: branch },
      $push: { leadLog: { kind: "stage", text: `Moved to Offline lead: ${contactInterestLabel(branch)}`, by: viewer.id, byName: viewer.name, at: now } },
    },
    { new: true },
  ).lean();
  if (!lead) return { ok: false, error: "This lead is not yours to move." };
  await resolveDemoLeadCallTask(leadId, viewer.id);
  await stopDemoLeadNurture(leadId, "lead moved to Offline lead", viewer.name, viewer.id);
  if (branch === "bowbazar") {
    const { leadFromContactForm } = await import("@/lib/branch/leads");
    await leadFromContactForm("bowbazar", lead, { via: `Sent from Demo Leads by ${viewer.name}` });
  } else {
    await sendToCentreHead(leadId, branch, { id: viewer.id, name: viewer.name });
  }
  return { ok: true };
}

/**
 * Other centres: the centre head gets the lead on WhatsApp with "Admission
 * taken" / "Lead lost" buttons, then day-5 and day-10 reminders until they
 * answer (lib/offlineLeads.ts, run by the scheduler). Once per lead. Never throws.
 */
async function sendToCentreHead(leadId: string, branch: string, actor: { id: string; name: string }) {
  try {
    const { moveDemoLeadOffline } = await import("@/lib/offlineLeads");
    const result = await moveDemoLeadOffline(leadId, branch, { ...actor, seesAll: true });
    if (!result.ok) console.warn("[demo leads] centre head not messaged", leadId, result.error);
  } catch (error) {
    console.error("[demo leads] centre head message failed", error);
  }
}

export type ConvertLeadResult = { ok: true } | { ok: false; error: string };

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Moves a lead to Converted with the invoice the family was billed. The
 * invoice's total becomes the value of the Purchase sent to Meta, so it is
 * looked up here, never typed: by invoice number or reference, not cancelled
 * or a draft, and not already used to convert another lead.
 */
export async function convertDemoLead(viewer: DemoLeadViewer, leadId: string, invoiceNumber: string): Promise<ConvertLeadResult> {
  const match = ownLead(viewer, leadId);
  if (!match) return { ok: false, error: "Lead not found." };
  const number = String(invoiceNumber || "").trim().slice(0, 80);
  if (!number) return { ok: false, error: "Enter the invoice number." };
  await dbConnect();

  const exact = new RegExp(`^${escapeRegex(number)}$`, "i");
  const invoice: any = await Invoice.findOne({ $or: [{ invoiceNumber: exact }, { referenceNumber: exact }] })
    .sort({ createdAt: -1 })
    .select("invoiceNumber referenceNumber totalAmount status")
    .lean();
  if (!invoice) return { ok: false, error: `No invoice ${number}. Create the invoice first, then mark the lead converted.` };
  if (invoice.status === "cancelled" || invoice.status === "draft") return { ok: false, error: `Invoice ${number} is ${invoice.status}.` };
  const value = Math.max(0, Math.round(Number(invoice.totalAmount) || 0));
  if (!value) return { ok: false, error: `Invoice ${number} has no amount.` };

  const taken: any = await ContactMessage.findOne({ convertedInvoice: invoice._id, _id: { $ne: match._id } }).select("name").lean();
  if (taken) return { ok: false, error: `Invoice ${number} already converted ${taken.name || "another lead"}.` };

  const label = String(invoice.invoiceNumber || invoice.referenceNumber || number);
  const now = new Date();
  const result = await ContactMessage.updateOne(
    { ...match, leadStage: { $ne: "converted" } },
    {
      $set: { leadStage: "converted", leadStageAt: now, convertedInvoice: invoice._id, convertedInvoiceNumber: label, convertedValue: value },
      $push: {
        leadLog: { kind: "stage", text: `Moved to Converted (invoice ${label}, ${formatINR(value)})`, by: viewer.id, byName: viewer.name, at: now },
      },
    },
  );
  if (!result.modifiedCount) return { ok: false, error: "This lead is already converted." };
  await resolveDemoLeadCallTask(leadId, viewer.id);
  await stopDemoLeadNurture(leadId, "lead converted", viewer.name, viewer.id);
  queueDemoLeadStageEvent(leadId, "converted");
  return { ok: true };
}

/**
 * The stage's event for Meta (DEMO_LEAD_META_EVENTS), after the move is saved.
 * Not awaited, so a slow Meta never holds up the salesperson; the claim on
 * metaStageSent keeps it to one send per lead and stage.
 */
function queueDemoLeadStageEvent(leadId: string, stage: DemoLeadStage) {
  if (!DEMO_LEAD_META_EVENTS[stage] || !metaCapiConfigured()) return;
  void sendDemoLeadStageEvent(leadId, stage).catch((error) => console.error("[demo-leads] Meta stage event failed", stage, error));
}

/**
 * Form leads only, like the Lead itself: a family typed in by hand never came
 * through the campaign, and its Purchase would count as the ads' work.
 */
export async function sendDemoLeadStageEvent(leadId: string, stage: DemoLeadStage) {
  const eventName = DEMO_LEAD_META_EVENTS[stage];
  if (!eventName || !metaCapiConfigured() || !Types.ObjectId.isValid(leadId)) return;
  await dbConnect();
  const claimedAt = new Date();
  const lead: any = await ContactMessage.findOneAndUpdate(
    // Form leads only (campaign form and, since 2026-12-08, /register); hand-added and centre contact-form leads have no Lead event to follow.
    { _id: new Types.ObjectId(leadId), kind: DEMO_REQUEST_KIND, leadEntry: { $nin: ["manual", "contact_form"] }, [`metaStageSent.${stage}`]: null },
    { $set: { [`metaStageSent.${stage}`]: claimedAt } },
    { new: true },
  ).lean();
  if (!lead) return;

  const customData: Record<string, unknown> = { event_source: "crm", lead_event_source: "Envision Demo Leads CRM" };
  if (stage === "converted") {
    customData.currency = "INR";
    customData.value = Math.round(Number(lead.convertedValue) || 0) / 100;
    if (lead.convertedInvoiceNumber) customData.order_id = lead.convertedInvoiceNumber;
  }
  const result = await sendMetaLead({
    eventName,
    actionSource: "system_generated",
    eventId: demoLeadStageEventId(leadId, stage),
    eventTime: Math.floor(claimedAt.getTime() / 1000),
    externalId: leadId,
    email: lead.email,
    phone: crmPhoneNumber(lead),
    name: lead.name,
    fbclid: lead.leadSource?.fbclid,
    clickedAt: lead.createdAt ? new Date(lead.createdAt).getTime() : undefined,
    customData,
    context: {},
  }).catch((error) => ({ ok: false as const, reason: String(error?.message || error) }));

  if (result.ok) {
    await ContactMessage.updateOne({ _id: lead._id }, { $unset: { metaStageError: 1 } });
    return;
  }
  // Give the stage back, so the next move to it tries again.
  console.error("[demo-leads] Meta refused", eventName, result.reason);
  await ContactMessage.updateOne(
    { _id: lead._id },
    { $unset: { [`metaStageSent.${stage}`]: 1 }, $set: { metaStageError: `${eventName}: ${result.reason}`.slice(0, 300) } },
  );
}

export async function addDemoLeadNote(viewer: DemoLeadViewer, leadId: string, text: string) {
  const match = ownLead(viewer, leadId);
  const note = text.trim().slice(0, 1000);
  if (!match || !note) return false;
  await dbConnect();
  const result = await ContactMessage.updateOne(match, { $push: { leadLog: { kind: "note", text: note, by: viewer.id, byName: viewer.name, at: new Date() } } });
  return Boolean(result.modifiedCount);
}

/**
 * Picked up or Missed, stamped with the server's clock (never a typed time),
 * with optional remarks. Any reminder that already fired for this lead is
 * settled, and a picked-up call settles the first "call this parent" task too,
 * since someone has now spoken to the family. A missed call leaves it open.
 *
 * A missed call also sets a call-back for the caller (`remindChoice`, two hours
 * by default, see missedCallReminderTime), unless they chose "Don't remind me"
 * or already have a reminder waiting on this lead, which is their own plan.
 */
export async function logDemoLeadCall(viewer: DemoLeadViewer, leadId: string, outcome: string, remarks: string, remindChoice?: unknown) {
  const match = ownLead(viewer, leadId);
  if (!match || !isDemoLeadCallOutcome(outcome)) return false;
  await dbConnect();
  const now = new Date();
  const result = await ContactMessage.updateOne(match, {
    $push: { leadLog: { kind: "call", outcome, text: callLogText(outcome, remarks), by: viewer.id, byName: viewer.name, at: now } },
  });
  if (!result.modifiedCount) return false;
  await DemoLeadReminder.updateMany({ lead: leadId, status: "sent" }, { $set: { status: "done", doneAt: now } });
  await resolveDemoLeadReminderTasks(leadId, viewer.id);
  if (outcome === "picked_up") {
    await resolveDemoLeadCallTask(leadId, viewer.id);
    await settleNurtureBookTask(leadId, viewer.id);
  }

  if (outcome === "missed") {
    const at = missedCallReminderTime(parseMissedCallReminderChoice(remindChoice), now);
    const waiting = at ? await DemoLeadReminder.exists({ lead: leadId, assignedTo: viewer.id, status: "scheduled" }) : true;
    if (at && !waiting) {
      const note = `Missed call at ${formatAcademyDateTime(now, { day: undefined, month: undefined, year: undefined, timeZoneName: "short" })}, try again`;
      await createDemoLeadReminder(viewer, match, at, note, "Reminder set automatically after a missed call");
    }
  }
  return true;
}

/** Saves a reminder for the viewer on a lead they may touch, and notes it in the lead's history. */
async function createDemoLeadReminder(viewer: DemoLeadViewer, match: Record<string, unknown>, at: Date, note: string, heading: string) {
  const lead: any = await ContactMessage.findOne(match).select("name").lean();
  if (!lead) return false;
  await DemoLeadReminder.create({
    lead: lead._id,
    leadName: lead.name || "",
    assignedTo: viewer.id,
    assignedToName: viewer.name,
    createdBy: viewer.id,
    createdByName: viewer.name,
    dueAt: at,
    note,
  });
  const label = formatAcademyDateTime(at, { timeZoneName: "short" });
  await ContactMessage.updateOne(match, {
    $push: { leadLog: { kind: "reminder", text: `${heading} for ${label}${note ? `: ${note}` : ""}`, by: viewer.id, byName: viewer.name, at: new Date() } },
  });
  return true;
}

export type ReminderResult = { ok: true } | { ok: false; error: string };

/** A call-back reminder for the viewer themselves: an email and a task at `dueAt`. */
export async function setDemoLeadReminder(viewer: DemoLeadViewer, leadId: string, dueAt: Date | null, noteText: string): Promise<ReminderResult> {
  const match = ownLead(viewer, leadId);
  if (!match) return { ok: false, error: "This lead is not yours to set reminders on." };
  const time = checkReminderTime(dueAt);
  if (!time.ok) return time;
  await dbConnect();
  const lead: any = await ContactMessage.findOne(match).select("name").lean();
  if (!lead) return { ok: false, error: "This lead is not yours to set reminders on." };
  const open = await DemoLeadReminder.countDocuments({ lead: lead._id, assignedTo: viewer.id, status: "scheduled" });
  if (open >= REMINDERS_PER_LEAD_MAX) return { ok: false, error: `You already have ${REMINDERS_PER_LEAD_MAX} reminders on this lead. Remove one first.` };

  await createDemoLeadReminder(viewer, match, time.at, noteText.trim().slice(0, REMINDER_NOTE_MAX), "Reminder set");
  return { ok: true };
}

/** The viewer's own open call-backs across every lead, soonest first, for the strip at the top of the page. */
export async function getMyDemoLeadReminders(viewer: DemoLeadViewer, limit = 20) {
  if (!Types.ObjectId.isValid(viewer.id)) return [];
  await dbConnect();
  const reminders: any[] = await DemoLeadReminder.find({ assignedTo: viewer.id, status: { $in: ["scheduled", "sent"] } })
    .sort({ dueAt: 1 })
    .limit(limit)
    .lean();
  return reminders.map((reminder) => ({
    id: String(reminder._id),
    leadId: String(reminder.lead),
    leadName: String(reminder.leadName || "A parent"),
    dueAt: new Date(reminder.dueAt).toISOString(),
    note: String(reminder.note || ""),
    due: reminder.status === "sent",
  }));
}

/** The person it is for removes it; admins may remove anyone's. Works before or after it fired. */
export async function cancelDemoLeadReminder(viewer: DemoLeadViewer, reminderId: string) {
  if (!Types.ObjectId.isValid(reminderId)) return false;
  await dbConnect();
  const reminder: any = await DemoLeadReminder.findOne({ _id: reminderId, status: { $in: ["scheduled", "sent"] } }).lean();
  if (!reminder) return false;
  if (!viewer.seesAll && String(reminder.assignedTo) !== viewer.id) return false;
  const match = ownLead(viewer, String(reminder.lead));
  if (!match || !(await ContactMessage.exists(match))) return false;

  const now = new Date();
  const result = await DemoLeadReminder.updateOne({ _id: reminder._id, status: reminder.status }, { $set: { status: "cancelled", cancelledAt: now } });
  if (!result.modifiedCount) return false;
  await cancelDemoLeadReminderTask(reminder._id, `${viewer.name || "Someone"} removed the reminder.`);
  const label = formatAcademyDateTime(reminder.dueAt, { timeZoneName: "short" });
  await ContactMessage.updateOne(match, {
    $push: { leadLog: { kind: "reminder", text: `Reminder for ${label} removed`, by: viewer.id, byName: viewer.name, at: now } },
  });
  return true;
}

export type ManualLeadInput = {
  name: string;
  countryCode: string;
  phone: string;
  email: string;
  ageGroup: string;
  childLevel: string;
  interest: string;
  preferredTime: string;
  manualSource: string;
  note: string;
  /** Admins only: a rotation salesperson's id, or "" for whoever's turn it is. */
  owner: string;
};

export type ManualLeadResult = { ok: true; id: string } | { ok: false; error: string; existingId?: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * A lead a salesperson types in: a parent who phoned, walked in, or was
 * referred, and never filled the form (2026-11-13). It joins the same list,
 * stages, calls and reminders as a form lead, marked "Added by hand".
 *
 * One lead per WhatsApp number, as on the form: a number already in the CRM is
 * refused and the existing lead named, so nobody works a family twice. A
 * half-finished form for the number (still waiting for its code) is taken over
 * rather than duplicated. A salesperson owns what they add; an admin picks a
 * salesperson or lets the rotation choose, and that salesperson gets the usual
 * "call this parent" task.
 */
export async function addManualDemoLead(viewer: DemoLeadViewer, input: ManualLeadInput): Promise<ManualLeadResult> {
  const name = input.name.trim().slice(0, 120);
  if (name.length < 2) return { ok: false, error: "Enter the parent's name." };
  const countryCode = `+${input.countryCode.replace(/[^\d]/g, "") || "91"}`;
  const problem = exactPhoneNumberProblem(input.phone, countryCode);
  if (problem) return { ok: false, error: problem };
  const phone = exactNationalNumber(input.phone, countryCode);
  const email = input.email.trim().toLowerCase().slice(0, 160);
  if (email && !EMAIL_PATTERN.test(email)) return { ok: false, error: "That email address doesn't look right. Leave it empty if you don't have one." };
  const manualSource = MANUAL_LEAD_SOURCES.some((item) => item.value === input.manualSource) ? input.manualSource : "";
  if (!manualSource) return { ok: false, error: "Choose how the family reached us." };

  await dbConnect();
  const existing: any = await ContactMessage.findOne({ kind: DEMO_REQUEST_KIND, countryCode, phone, ...SUBMITTED_DEMO_REQUEST })
    .sort({ createdAt: -1 })
    .select("name salesOwner salesOwnerName")
    .lean();
  if (existing) {
    const mine = viewer.seesAll || String(existing.salesOwner || "") === viewer.id;
    const owner = existing.salesOwnerName ? `, with ${existing.salesOwnerName}` : "";
    return {
      ok: false,
      error: `${contactDisplayPhone(countryCode, phone)} is already a lead (${existing.name || "no name"}${owner}). One lead per number, so it was not added again.`,
      ...(mine ? { existingId: String(existing._id) } : {}),
    };
  }

  // Owner: the salesperson themselves, or for an admin the chosen salesperson / the rotation.
  let owner: { userId: string; name: string } | null = null;
  if (!viewer.seesAll) owner = { userId: viewer.id, name: viewer.name };
  else if (input.owner) {
    const picked = (await demoLeadRotation()).find((candidate) => candidate.userId === input.owner);
    if (!picked) return { ok: false, error: "Choose a salesperson from the list." };
    owner = { userId: picked.userId, name: picked.name || picked.email };
  }

  const now = new Date();
  const how = manualLeadSourceLabel(manualSource);
  const log: Array<Record<string, unknown>> = [{ kind: "owner", text: `Added by hand by ${viewer.name} (${how})`, by: viewer.id, byName: viewer.name, at: now }];
  if (owner && owner.userId !== viewer.id) log.push({ kind: "owner", text: `Assigned to ${owner.name}`, by: viewer.id, byName: viewer.name, at: now });
  const note = input.note.trim().slice(0, 1000);
  if (note) log.push({ kind: "note", text: note, by: viewer.id, byName: viewer.name, at: now });
  const interest = CONTACT_INTEREST_VALUES.includes(input.interest) ? input.interest : ONLINE_INTEREST;
  const centre = interest === ONLINE_INTEREST ? "" : interest;
  if (centre) log.push({ kind: "stage", text: `Started as Offline lead: ${contactInterestLabel(centre)}`, by: viewer.id, byName: viewer.name, at: now });

  const fields: Record<string, unknown> = {
    kind: DEMO_REQUEST_KIND,
    awaitingCode: false,
    // Counts as "already with sales", so the family filling the form later is refused and noted on this lead.
    announcedAt: now,
    name,
    ...(email ? { email } : {}),
    countryCode,
    phone,
    ageGroup: (DEMO_AGE_GROUP_VALUES as readonly string[]).includes(input.ageGroup) ? input.ageGroup : "",
    childLevel: (DEMO_CHILD_LEVEL_VALUES as readonly string[]).includes(input.childLevel) ? input.childLevel : "",
    interest,
    preferredTime: input.preferredTime.trim().slice(0, 120),
    leadChannel: "manual",
    leadEntry: "manual",
    manualSource,
    addedBy: viewer.id,
    addedByName: viewer.name,
    leadStage: "new",
    leadStageAt: now,
    // A family for a Kolkata centre starts as an Offline lead for that centre, as a contact-form enquiry does (2026-12-09).
    ...(centre ? { leadStage: "offline", offlineBranch: centre } : {}),
    ...(owner ? { salesOwner: owner.userId, salesOwnerName: owner.name, salesAssignedAt: now } : { salesOwner: null }),
  };

  // A form for this number abandoned at the code step is the same family: reuse its row.
  const abandoned: any = await ContactMessage.findOneAndUpdate(
    { kind: DEMO_REQUEST_KIND, countryCode, phone, awaitingCode: true },
    { $set: fields, $push: { leadLog: { $each: log } } },
    { new: true, sort: { createdAt: -1 } },
  ).lean();
  const lead: any = abandoned || (await ContactMessage.create({ ...fields, leadLog: log })).toObject();
  const id = String(lead._id);

  // The rotation spends a turn on it, exactly as for a form lead.
  const assigned: any = owner ? lead : await assignDemoLeadOwner(id);
  if (assigned?.salesOwner && String(assigned.salesOwner) !== viewer.id) await raiseDemoRequestTask(assigned);
  // A lead added by hand has no thank-you page to wait for: the welcome goes now.
  // Online families only: the welcome and its fee PDFs are the online course and
  // online fees, wrong for a family who asked for a Kolkata centre (2026-12-09).
  if (!centre) await queueDemoLeadWelcome(id, { immediate: true });
  // Instead, a centre family gets that centre's details: Bowbazar's Lead Center sends
  // its live slots and fees; another centre's head is sent the lead on WhatsApp.
  else if (centre === "bowbazar") {
    try {
      const { leadFromContactForm } = await import("@/lib/branch/leads");
      await leadFromContactForm("bowbazar", { ...lead, ...fields, message: note, _id: lead._id }, { via: `Added by hand in Demo Leads by ${viewer.name}` });
    } catch (error) {
      console.error("[demo leads] Bowbazar hand-off failed", id, error);
    }
  } else await sendToCentreHead(id, centre, { id: viewer.id, name: viewer.name });
  return { ok: true, id };
}

export type LeadEditResult = { ok: true; changed: number } | { ok: false; error: string };

/**
 * Corrects or fills in a lead's details (2026-11-14): anyone who may touch the
 * lead, through the same scope as notes and calls. Every change is written to
 * the lead's history as "Field: before → after", so nothing is lost silently.
 *
 * A new WhatsApp number must not be another lead's (one lead per number), and
 * it drops the "Verified" mark: the code was checked on the old number. The
 * open "call this parent" task is rewritten with the new details.
 */
export async function updateDemoLeadDetails(viewer: DemoLeadViewer, leadId: string, input: LeadDetailsInput): Promise<LeadEditResult> {
  const match = ownLead(viewer, leadId);
  if (!match) return { ok: false, error: "This lead is not yours to edit." };
  await dbConnect();
  const doc: any = await ContactMessage.findOne(match).lean();
  if (!doc) return { ok: false, error: "This lead is not yours to edit." };

  const manual = doc.leadEntry === "manual";
  const before: LeadDetails = {
    name: String(doc.name || ""),
    email: String(doc.email || ""),
    countryCode: String(doc.countryCode || ""),
    phone: String(doc.phone || ""),
    ageGroup: String(doc.ageGroup || ""),
    childLevel: String(doc.childLevel || ""),
    interest: String(doc.interest || ""),
    preferredTime: String(doc.preferredTime || ""),
    demoSlotDate: String(doc.demoSlotDate || ""),
    demoSlotTime: String(doc.demoSlotTime || ""),
    manualSource: manual ? String(doc.manualSource || "") : "",
  };
  const cleaned = normalizeLeadDetails(input, before, manual);
  if (!cleaned.ok) return cleaned;
  const after = cleaned.details;
  const changes = describeLeadDetailChanges(before, after);
  if (!changes.length) return { ok: true, changed: 0 };

  const numberChanged = before.countryCode !== after.countryCode || before.phone !== after.phone;
  if (numberChanged) {
    const other: any = await ContactMessage.findOne({ _id: { $ne: doc._id }, kind: DEMO_REQUEST_KIND, countryCode: after.countryCode, phone: after.phone, ...SUBMITTED_DEMO_REQUEST })
      .select("name salesOwnerName")
      .lean();
    if (other) {
      return {
        ok: false,
        error: `${contactDisplayPhone(after.countryCode, after.phone)} is already another lead (${other.name || "no name"}${other.salesOwnerName ? `, with ${other.salesOwnerName}` : ""}). One lead per number.`,
      };
    }
  }

  const $set: Record<string, unknown> = {
    name: after.name,
    countryCode: after.countryCode,
    phone: after.phone,
    interest: after.interest,
  };
  const $unset: Record<string, ""> = {};
  const setOrClear = (key: string, value: string) => {
    if (value) $set[key] = value;
    else $unset[key] = "";
  };
  setOrClear("email", after.email);
  setOrClear("ageGroup", after.ageGroup);
  setOrClear("childLevel", after.childLevel);
  setOrClear("preferredTime", after.preferredTime);
  setOrClear("demoSlotDate", after.demoSlotDate);
  setOrClear("demoSlotTime", after.demoSlotTime);
  if (after.demoSlotDate) $set.demoSlotAt = demoSlotStart(after.demoSlotDate, after.demoSlotTime);
  else $unset.demoSlotAt = "";
  if (manual) $set.manualSource = after.manualSource;
  if (numberChanged && !manual) {
    $unset.whatsappVerifiedAt = "";
    $unset.otpFailedAt = "";
  }

  const note = numberChanged && !manual && doc.whatsappVerifiedAt ? " (the new number is not verified)" : "";
  const updated: any = await ContactMessage.findOneAndUpdate(
    match,
    {
      $set,
      ...(Object.keys($unset).length ? { $unset } : {}),
      $push: { leadLog: { kind: "details", text: `Details changed${note}:\n${changes.join("\n")}`, by: viewer.id, byName: viewer.name, at: new Date() } },
    },
    { new: true },
  ).lean();
  if (!updated) return { ok: false, error: "This lead is not yours to edit." };

  if (before.name !== after.name) await DemoLeadReminder.updateMany({ lead: doc._id, status: { $in: ["scheduled", "sent"] } }, { $set: { leadName: after.name } });
  await refreshDemoRequestTask(updated);
  return { ok: true, changed: changes.length };
}

/** Admins only: hand a lead to the other salesperson. Does not move the rotation. */
export async function reassignDemoLead(viewer: DemoLeadViewer, leadId: string, ownerId: string) {
  if (!viewer.seesAll || !Types.ObjectId.isValid(leadId)) return false;
  const owner = (await demoLeadRotation()).find((candidate) => candidate.userId === ownerId);
  if (!owner) return false;
  await dbConnect();
  const now = new Date();
  const before: any = await ContactMessage.findOneAndUpdate(
    { _id: leadId, kind: DEMO_REQUEST_KIND, salesOwner: { $ne: new Types.ObjectId(ownerId) } },
    {
      $set: { salesOwner: owner.userId, salesOwnerName: owner.name || owner.email, salesAssignedAt: now },
      $push: { leadLog: { kind: "owner", text: `Reassigned to ${owner.name || owner.email}`, by: viewer.id, byName: viewer.name, at: now } },
    },
    { new: false },
  )
    .select("salesOwner")
    .lean();
  if (!before) return false;
  await reassignDemoRequestTask(leadId, owner.userId);
  // The previous owner's call-backs go with the lead; an admin's own reminders stay theirs.
  if (before.salesOwner) {
    const moving: any[] = await DemoLeadReminder.find({ lead: leadId, assignedTo: before.salesOwner, status: { $in: ["scheduled", "sent"] } }).select("_id").lean();
    if (moving.length) {
      await DemoLeadReminder.updateMany(
        { _id: { $in: moving.map((reminder) => reminder._id) } },
        { $set: { assignedTo: owner.userId, assignedToName: owner.name || owner.email } },
      );
      await reassignDemoLeadReminderTasks(moving.map((reminder) => reminder._id), owner.userId);
    }
  }
  return true;
}

/**
 * Removes a lead for good, with its open call task and any unused WhatsApp code.
 * Admins may delete any lead; a salesperson only the leads they own (user's
 * call, 2026-11-12), through the same scope as every other write here. The
 * rotation counter is left alone, so the next lead still goes to whoever's turn
 * it is. Returns the deleted lead's name and number for the activity log, or
 * null when nothing was deleted.
 */
export async function deleteDemoLead(viewer: DemoLeadViewer, leadId: string) {
  const match = ownLead(viewer, leadId);
  if (!match) return null;
  await dbConnect();
  const deleted: any = await ContactMessage.findOneAndDelete(match).select("name phone countryCode").lean();
  if (!deleted) return null;
  await cancelDemoLeadCallTask(leadId);
  const reminders: any[] = await DemoLeadReminder.find({ lead: leadId, status: { $in: ["scheduled", "sent"] } }).select("_id").lean();
  if (reminders.length) {
    await DemoLeadReminder.updateMany({ _id: { $in: reminders.map((reminder) => reminder._id) } }, { $set: { status: "cancelled", cancelledAt: new Date() } });
    for (const reminder of reminders) await cancelDemoLeadReminderTask(reminder._id, "The lead was deleted from the Demo Leads CRM.");
  }
  await WhatsAppOtp.deleteOne({ reference: leadId }).catch(() => undefined);
  return { name: String(deleted.name || ""), phone: `${deleted.countryCode || ""}${deleted.phone || ""}` };
}

/**
 * The CRM's "Send welcome" and "Send fee PDFs" buttons (2026-11-20): send the
 * new-lead WhatsApp by hand, first time or again, on a lead this viewer may touch.
 */
export async function sendDemoLeadWhatsApp(viewer: DemoLeadViewer, leadId: string, which: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (which !== "welcome" && which !== "brochures") return { ok: false, error: "Unknown message." };
  const match = ownLead(viewer, leadId);
  if (!match) return { ok: false, error: "Lead not found." };
  await dbConnect();
  const lead: any = await ContactMessage.findOne(match).lean();
  if (!lead) return { ok: false, error: "Lead not found." };
  return sendDemoLeadWhatsAppNow(lead, which, viewer);
}

/**
 * The CRM's nurture buttons (2026-12-02): start / restart the WhatsApp nurture
 * sequence, stop it, or send its next message now, on a lead this viewer may touch.
 */
export async function manageDemoLeadNurture(viewer: DemoLeadViewer, leadId: string, action: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const match = ownLead(viewer, leadId);
  if (!match) return { ok: false, error: "Lead not found." };
  await dbConnect();
  const lead: any = await ContactMessage.findOne(match).select("_id nurture nurtureOptOutAt").lean();
  if (!lead) return { ok: false, error: "Lead not found." };
  if (action === "start" || action === "restart") return enrolDemoLeadInNurture(lead._id, viewer.name, { restart: action === "restart", by: viewer.id });
  if (action === "stop") return (await stopDemoLeadNurture(lead._id, "stopped from the CRM", viewer.name, viewer.id)) ? { ok: true } : { ok: false, error: "The sequence is not running." };
  if (action === "next") return sendNextNurtureStepNow(lead._id, viewer.name);
  return { ok: false, error: "Unknown action." };
}
