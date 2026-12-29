import mongoose, { Types } from "mongoose";
import { AcademySettings, CreditLedger, FeeAssignment, FeePlan, Invoice, Notification } from "@/models/Fee";
import { Attendance } from "@/models/Attendance";
import { Classroom } from "@/models/Classroom";
import { Payment } from "@/models/Payment";
import { User } from "@/models/User";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { resolveAudienceEmails } from "@/lib/studentContact";
import { academyDateKey, academyDateTime, formatAcademyDateTime } from "@/lib/academyTime";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import { ACADEMY_DEFAULTS, ACADEMY_FAVICON_URL, ACADEMY_LOGO_URL, ACADEMY_SIGNATURE_URL } from "@/lib/branding";
import { recordActivity } from "@/lib/activity";
import { formatINR } from "@/lib/utils";
import { invoiceAmountLabel } from "@/lib/exportInvoice";
import { monthlyBillingDay, monthlyCycleIsBilled, monthlyDueDate, nextMonthlyDueDate, type BilledInvoice } from "@/lib/feesMetrics";
import { createHash, randomBytes } from "crypto";
import { invoiceStaffRecipients } from "@/lib/demoNotificationRecipients";
import { sendWhatsAppAutomationTemplate, sendWhatsAppAutomationTemplates, whatsappRecipientName } from "@/lib/whatsappAutomationEvents";
import { raiseCreditsExhaustedTask, resolveInvoiceTasks } from "@/lib/tasks/taskTriggers";
import { retireInvoicePaymentLink } from "@/lib/payments/invoicePaymentLink";
import { invoiceBreakup, overdueInvoiceUpdate } from "@/lib/invoiceMath";
import { exportCountryFor, exportSupplyFromPlan, isExportPlan } from "@/lib/exportInvoice";
import { dialCodeEntry } from "@/lib/phoneCountryCodes";
import { creditSourceForPayment, type CreditSource } from "@/lib/creditMovementSource";

const DAY = 24 * 60 * 60 * 1000;

export async function getAcademySettings() {
  const existing = await AcademySettings.findOne().lean();
  if (existing) {
    return {
      ...(existing as any),
      academyName: (existing as any).academyName || ACADEMY_DEFAULTS.academyName,
      registeredAddress: (existing as any).registeredAddress || ACADEMY_DEFAULTS.registeredAddress,
      gstNumber: (existing as any).gstNumber || ACADEMY_DEFAULTS.gstNumber,
      email: (existing as any).email || ACADEMY_DEFAULTS.email,
      phone: (existing as any).phone || ACADEMY_DEFAULTS.phone,
      lutArn: (existing as any).lutArn || ACADEMY_DEFAULTS.lutArn,
      lutFiledOn: (existing as any).lutFiledOn || ACADEMY_DEFAULTS.lutFiledOn,
      authorizedSignatory: ACADEMY_DEFAULTS.authorizedSignatory,
      logoUrl: ACADEMY_LOGO_URL,
      signatoryUrl: ACADEMY_SIGNATURE_URL,
      faviconUrl: ACADEMY_FAVICON_URL,
    } as any;
  }
  const created = await AcademySettings.create({
    academyName: ACADEMY_DEFAULTS.academyName,
    registeredAddress: ACADEMY_DEFAULTS.registeredAddress,
    gstNumber: ACADEMY_DEFAULTS.gstNumber,
    email: ACADEMY_DEFAULTS.email,
    phone: ACADEMY_DEFAULTS.phone,
    authorizedSignatory: ACADEMY_DEFAULTS.authorizedSignatory,
    logoUrl: ACADEMY_LOGO_URL,
    signatoryUrl: ACADEMY_SIGNATURE_URL,
    faviconUrl: ACADEMY_FAVICON_URL,
  });
  return created.toObject();
}

export { invoiceBreakup };

export async function nextInvoiceNumber() {
  const settings: any = await getAcademySettings();
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const endYear = startYear + 1;
  const fy = `${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`;
  const fyStart = new Date(startYear, 3, 1, 0, 0, 0, 0);
  const fyEnd = new Date(endYear, 2, 31, 23, 59, 59, 999);
  const count = await Invoice.countDocuments({ createdAt: { $gte: fyStart, $lte: fyEnd } });
  return `${settings.invoicePrefix || "ENV"}/${fy}/${String(count + 1).padStart(3, "0")}`;
}

async function nextAvailableInvoiceNumber() {
  const settings: any = await getAcademySettings();
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const endYear = startYear + 1;
  const fy = `${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`;
  const fyStart = new Date(startYear, 3, 1, 0, 0, 0, 0);
  const fyEnd = new Date(endYear, 2, 31, 23, 59, 59, 999);
  const prefix = settings.invoicePrefix || "ENV";
  let sequence = await Invoice.countDocuments({ createdAt: { $gte: fyStart, $lte: fyEnd } }) + 1;

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const invoiceNumber = `${prefix}/${fy}/${String(sequence).padStart(3, "0")}`;
    const exists = await Invoice.exists({ invoiceNumber });
    if (!exists) return invoiceNumber;
    sequence += 1;
  }

  return `${prefix}/${fy}/${Date.now()}`;
}

export { monthlyDueDate, nextMonthlyDueDate } from "@/lib/feesMetrics";

function hashInvoiceToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createPublicInvoiceUrl(invoiceId: string) {
  const baseUrl = resolvePublicAppUrl();
  if (!baseUrl) return "";
  const token = randomBytes(32).toString("base64url");
  await Invoice.findByIdAndUpdate(invoiceId, {
    publicDownloadTokenHash: hashInvoiceToken(token),
    publicDownloadTokenExpiresAt: new Date(Date.now() + 45 * DAY),
  });
  return `${baseUrl}/api/fees/invoices/${invoiceId}/pdf?token=${encodeURIComponent(token)}`;
}

export async function updateLateFees(now = new Date()) {
  const overdue = await Invoice.find({
    status: { $in: ["unpaid", "overdue"] },
    // overdueInvoiceUpdate never changes an invoice that is not yet past due,
    // so those are not loaded at all (this runs on every fees page view).
    dueDate: { $lt: now },
  }).populate("plan");

  for (const invoice of overdue) {
    const update = overdueInvoiceUpdate(invoice as any, (invoice as any).plan, now);
    if (!update) continue;
    invoice.status = update.status;
    if ("totalAmount" in update) {
      invoice.lateFee = update.lateFee;
      invoice.invoiceMode = update.invoiceMode as any;
      invoice.taxableAmount = update.taxableAmount;
      invoice.gstPercentage = update.gstPercentage;
      invoice.gstAmount = update.gstAmount;
      invoice.cgstAmount = update.cgstAmount;
      invoice.sgstAmount = update.sgstAmount;
      invoice.totalAmount = update.totalAmount;
    }
    if (invoice.isModified()) await invoice.save();
  }
}

export async function createInvoice(input: {
  student: string;
  plan?: string;
  assignment?: string;
  type: "monthly" | "credits" | "manual";
  title: string;
  amount: number;
  issueDate?: Date;
  dueDate: Date;
  referenceNumber?: string;
  credits?: number;
  /** Custom invoices only: months the fee pays for (unset = 1). */
  coverageMonths?: number;
  coverageSessions?: number;
  notes?: string;
  invoiceMode?: "included" | "excluded" | "non_gst";
  gstPercentage?: number;
  creationKey?: string;
  exportSupply?: import("@/lib/exportInvoice").ExportSupply;
  /** Already taken off `amount`; recorded so the invoice shows what was given away. */
  discountAmount?: number;
  activity?: {
    actor?: string;
    source?: "manual_admin" | "plan_assignment" | "monthly_system" | "backend";
    label?: string;
  };
}) {
  const settings = await getAcademySettings();
  // A plan priced in a foreign currency bills clients abroad: every invoice it
  // raises (monthly, recharge, pause, import) is an export invoice under LUT,
  // whichever caller made it.
  if (!input.exportSupply && input.plan) {
    const plan: any = await FeePlan.findById(input.plan).select("amount exportPricing").lean().catch(() => null);
    if (isExportPlan(plan)) {
      const student: any = await User.findById(input.student).select("country countryCode").lean().catch(() => null);
      const exportSupply = exportSupplyFromPlan(plan, input.amount, exportCountryFor(student, dialCodeEntry(student?.countryCode)?.country), {
        lutArn: (settings as any).lutArn || ACADEMY_DEFAULTS.lutArn,
        lutFiledOn: (settings as any).lutFiledOn || ACADEMY_DEFAULTS.lutFiledOn,
      });
      if (exportSupply) input = { ...input, exportSupply, invoiceMode: "non_gst", gstPercentage: 0 };
    }
  }
  if (input.exportSupply) input = { ...input, invoiceMode: "non_gst", gstPercentage: 0 };
  const breakup = invoiceBreakup(input.amount, 0, settings, {
    gstMode: input.invoiceMode,
    gstPercentage: input.gstPercentage,
  });
  const payload = {
    ...input,
    issueDate: input.issueDate && !Number.isNaN(input.issueDate.getTime()) ? input.issueDate : new Date(),
    referenceNumber: input.referenceNumber?.trim() || undefined,
    lateFee: 0,
    ...breakup,
    status: "unpaid",
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const invoice = await Invoice.create({
        invoiceNumber: await nextAvailableInvoiceNumber(),
        ...payload,
      });
      await recordActivity({
        actor: input.activity?.actor,
        targetUser: input.student,
        type: "fees.invoice.created",
        label: input.activity?.label || `Created invoice ${invoice.invoiceNumber}`,
        entityType: "Invoice",
        entityId: invoice._id.toString(),
        metadata: {
          invoiceNumber: invoice.invoiceNumber,
          invoiceType: input.type,
          amount: invoice.totalAmount,
          credits: input.credits || 0,
          source: input.activity?.source || "backend",
          plan: input.plan || "",
          assignment: input.assignment || "",
        },
      });
      return invoice;
    } catch (error: any) {
      if (error?.code !== 11000 || !error?.keyPattern?.invoiceNumber) throw error;
    }
  }

  const invoice = await Invoice.create({
    invoiceNumber: `${(settings as any).invoicePrefix || "ENV"}/${Date.now()}`,
    ...payload,
  });
  await recordActivity({
    actor: input.activity?.actor,
    targetUser: input.student,
    type: "fees.invoice.created",
    label: input.activity?.label || `Created invoice ${invoice.invoiceNumber}`,
    entityType: "Invoice",
    entityId: invoice._id.toString(),
    metadata: {
      invoiceNumber: invoice.invoiceNumber,
      invoiceType: input.type,
      amount: invoice.totalAmount,
      credits: input.credits || 0,
      source: input.activity?.source || "backend",
      plan: input.plan || "",
      assignment: input.assignment || "",
    },
  });
  return invoice;
}

/**
 * What a new invoice for this student charges: the plan price less the
 * standing discount kept on their fee assignment. Every path that raises a
 * plan invoice (monthly sweep, next month after payment, credit recharge,
 * plan assignment, restart after a pause) goes through this, so a discount
 * given once is not lost on the next invoice.
 */
export function planPriceForAssignment(plan: any, assignment: any) {
  const planAmount = Math.max(0, Number(plan?.amount || 0));
  const discountAmount = Math.min(planAmount, Math.max(0, Number(assignment?.discountAmount || 0)));
  return { amount: planAmount - discountAmount, discountAmount };
}

const REPRICEABLE_INVOICE_STATUSES = ["draft", "unpaid", "overdue"];

/**
 * Sets (or clears, with 0) a student's standing discount and re-prices their
 * open plan invoices to match, so the next reminder carries the discounted
 * total. The invoice the discount was given on is left as it was paid.
 */
export async function setStandingDiscount(input: {
  assignmentId: string;
  discountAmount: number;
  note?: string;
  actor?: string;
  exceptInvoiceId?: string;
}) {
  const assignment: any = await FeeAssignment.findById(input.assignmentId).populate("plan").lean();
  if (!assignment) return null;
  const discountAmount = Math.max(0, Math.round(Number(input.discountAmount || 0)));
  const previous = Math.max(0, Number(assignment.discountAmount || 0));
  const note = input.note?.trim() || "";
  await FeeAssignment.findByIdAndUpdate(assignment._id, {
    $set: { discountAmount, discountNote: discountAmount ? note || undefined : undefined },
    $push: {
      history: `${new Date().toISOString()} | ${assignment.plan?.name || "Plan"} | ${assignment.type} | Standing discount ${formatINR(previous)} -> ${formatINR(discountAmount)}${note ? ` (${note})` : ""}`,
    },
  });

  const openInvoices: any[] = await Invoice.find({
    assignment: assignment._id,
    type: { $in: ["monthly", "credits"] },
    status: { $in: REPRICEABLE_INVOICE_STATUSES },
    ...(input.exceptInvoiceId && Types.ObjectId.isValid(input.exceptInvoiceId) ? { _id: { $ne: new Types.ObjectId(input.exceptInvoiceId) } } : {}),
  });
  let repriced = 0;
  for (const invoice of openInvoices) {
    // An export invoice is priced in the client's currency; leave it to be edited by hand.
    if (invoice.exportSupply?.currency) continue;
    const listAmount = Number(invoice.amount || 0) + Number(invoice.discountAmount || 0);
    const invoiceDiscount = Math.min(listAmount, discountAmount);
    const amount = listAmount - invoiceDiscount;
    if (amount === Number(invoice.amount || 0) && invoiceDiscount === Number(invoice.discountAmount || 0)) continue;
    const breakup = invoiceBreakup(amount, Number(invoice.lateFee || 0), {}, {
      gstMode: invoice.invoiceMode || "non_gst",
      gstPercentage: Number(invoice.gstPercentage || 0),
    });
    // The exact-amount payment link from an earlier reminder would collect the old total.
    await retireInvoicePaymentLink(invoice);
    await Invoice.updateOne(
      { _id: invoice._id },
      { $set: { amount, discountAmount: invoiceDiscount, ...breakup } }
    );
    repriced += 1;
  }

  await recordActivity({
    actor: input.actor,
    targetUser: objectId(assignment.student),
    type: "fees.assignment.discount",
    label: discountAmount
      ? `Set a standing discount of ${formatINR(discountAmount)} per invoice`
      : `Removed the standing discount of ${formatINR(previous)}`,
    entityType: "FeeAssignment",
    entityId: assignment._id.toString(),
    metadata: { previous, discountAmount, note, repricedInvoices: repriced, sourceInvoice: input.exceptInvoiceId || "" },
  });
  return { discountAmount, previous, repriced };
}

export async function ensureMonthlyInvoices(now = new Date()) {
  const monthlyAssignments = await FeeAssignment.find({ type: "monthly" })
    .populate("plan")
    .populate("student", "isActive isPaused role")
    .lean();
  const horizon = new Date(now.getTime() + 3 * DAY);
  // Every invoice these students could already be billed by, in one query.
  // This runs on every fees page view; it used to ask once per student per month.
  const billedByAssignment = await billedInvoicesForAssignments(monthlyAssignments as any[]);
  for (const assignment of monthlyAssignments as any[]) {
    const student = assignment.student;
    const studentId = student?._id?.toString?.() || student?.toString?.() || "";
    // A paused student is out of billing until they are reinstated, and the
    // reinstatement itself re-anchors `firstDueDate` to the agreed restart date.
    if (!studentId || !student || student.isActive === false || student.isPaused === true || student.role !== "student") continue;
    const start = new Date(assignment.firstDueDate || assignment.billingStartDate);
    if (start > horizon || !assignment.plan || assignment.plan.isActive === false) continue;
    const deletedDueDateKeys = new Set((assignment.deletedMonthlyDueDates || []).map((date: any) => new Date(date).getTime()));
    const billed = billedByAssignment.get(String(assignment._id)) || [];
    // Bill on from the latest invoice: when the fees team moves a due date
    // (the 15th to the 5th, or three months ahead), later months follow it.
    // A start date after every invoice (restart after a pause) wins.
    const latestDue = billed
      .filter((invoice: any) => invoice.type === "monthly" && invoice.status !== "cancelled" && invoice.dueDate)
      .reduce<Date | null>((latest, invoice: any) => {
        const due = new Date(invoice.dueDate);
        return !latest || due > latest ? due : latest;
      }, null);
    const anchor = latestDue && latestDue >= start ? latestDue : start;
    const firstOffset = anchor === start ? 0 : 1;
    const billingDay = monthlyBillingDay(anchor, start);

    const months =
      (horizon.getFullYear() - anchor.getFullYear()) * 12 +
      (horizon.getMonth() - anchor.getMonth());

    for (let offset = firstOffset; offset <= months; offset += 1) {
      const dueDate = monthlyDueDate(anchor, offset, billingDay);
      if (dueDate > horizon) continue;
      if (deletedDueDateKeys.has(dueDate.getTime())) continue;
      if (monthlyCycleIsBilled(dueDate, offset > 0 ? monthlyDueDate(anchor, offset - 1, billingDay) : null, billed)) continue;
      try {
        const created: any = await createInvoice({
          student: studentId,
          plan: assignment.plan._id.toString(),
          assignment: assignment._id.toString(),
          type: "monthly",
          title: `${assignment.plan.name} - ${dueDate.toLocaleString("en-IN", { month: "long", year: "numeric" })}`,
          ...planPriceForAssignment(assignment.plan, assignment),
          issueDate: dueDate,
          dueDate,
          invoiceMode: assignment.plan.gstMode || "non_gst",
          gstPercentage: assignment.plan.gstPercentage || 0,
          creationKey: monthlyCreationKey(assignment._id, dueDate),
          activity: { source: "monthly_system", label: `System generated monthly invoice for ${assignment.plan.name}` },
        });
        billed.push({ type: "monthly", status: created.status, dueDate: created.dueDate });
      } catch (error: any) {
        // Raised a moment ago by the after-payment follow-up.
        if (error?.code !== 11000 || !error?.keyPattern?.creationKey) throw error;
        billed.push({ type: "monthly", status: "unpaid", dueDate });
      }
    }
  }
  await updateLateFees(now);
}

type ManualPaymentTransaction = {
  mode: "upi" | "bank_transfer" | "cash" | "other";
  amount: number;
  paidAt: Date;
  referenceNumber?: string;
};

type InvoicePaymentAdjustment = {
  waiveLateFee?: boolean;
  discountAmount?: number;
  note?: string;
  /** Make this invoice's discount the student's standing discount for every later invoice. */
  keepDiscount?: boolean;
};

export function adjustedInvoicePayment(input: {
  amount: number;
  lateFee?: number;
  totalAmount: number;
  invoiceMode?: "included" | "excluded" | "non_gst";
  gstPercentage?: number;
  /** Discount already taken off `amount` (a standing discount), kept in the paid record. */
  discountAmount?: number;
}, adjustment: InvoicePaymentAdjustment = {}) {
  const lateFee = Math.max(0, Number(input.lateFee || 0));
  const newDiscount = Math.max(0, Number(adjustment.discountAmount || 0));
  const discountAmount = Math.max(0, Number(input.discountAmount || 0)) + newDiscount;
  const lateFeeWaivedAmount = adjustment.waiveLateFee ? lateFee : 0;
  const taxableBaseAmount = Math.max(0, Number(input.amount || 0) - newDiscount);
  const settings = {
    invoiceMode: input.invoiceMode === "non_gst" ? "non_gst" : "gst",
    gstPercentage: Number(input.gstPercentage || 0),
  };
  const breakup = invoiceBreakup(taxableBaseAmount, lateFee - lateFeeWaivedAmount, settings, {
    gstMode: input.invoiceMode || "non_gst",
    gstPercentage: Number(input.gstPercentage || 0),
  });
  return {
    ...breakup,
    amount: taxableBaseAmount,
    lateFee: lateFee - lateFeeWaivedAmount,
    lateFeeWaivedAmount,
    discountAmount,
    originalTotalAmount: Number(input.totalAmount || 0),
  };
}

type PaymentActivity = { actor?: string; source?: "manual_admin" | "razorpay_checkout" | "razorpay_webhook" | "razorpay_payment_link" | "backend"; label?: string };

/** Thrown when a payment is recorded by hand on an invoice that is already paid. */
export class InvoiceAlreadyPaidError extends Error {
  constructor(invoiceNumber: string) {
    super(`Invoice ${invoiceNumber} is already paid.`);
    this.name = "InvoiceAlreadyPaidError";
  }
}

/**
 * Settles an invoice, once. Two staff pressing "Mark paid", or checkout and the
 * webhook reporting one payment together, end with one payment and one receipt:
 * the second by hand throws InvoiceAlreadyPaidError, the second online call only
 * finishes purchased credits the first may not have reached.
 */
export async function markInvoicePaid(
  invoiceId: string,
  paymentId?: string,
  activity?: PaymentActivity,
  transactions: ManualPaymentTransaction[] = [],
  adjustment: InvoicePaymentAdjustment = {},
  // Back-dated imports replay payments that were settled long ago, so the
  // "we received your payment" message would reach the parent years late.
  options: { notifyStudent?: boolean } = {}
) {
  const notifyStudent = options.notifyStudent !== false;
  const before: any = await Invoice.findById(invoiceId).select("status").lean();
  const existing: any = await Invoice.findById(invoiceId).populate("plan").lean();
  if (!existing) return existing;
  const adjusted = adjustedInvoicePayment({
    amount: existing.amount,
    lateFee: existing.lateFee,
    totalAmount: existing.totalAmount,
    invoiceMode: existing.invoiceMode,
    gstPercentage: existing.gstPercentage,
    discountAmount: existing.discountAmount,
  }, adjustment);
  const paymentTotal = transactions.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  if (transactions.length && paymentTotal !== Number(adjusted.totalAmount || 0)) {
    throw new Error("Payment transactions must match the invoice total.");
  }
  const recordsPayment = !paymentId && transactions.length > 0;
  const finalPaymentId = paymentId || (recordsPayment ? new Types.ObjectId().toString() : undefined);
  const manualPayment = recordsPayment
    ? {
      _id: finalPaymentId,
      user: existing.student,
      purpose: "invoice",
      refId: existing._id,
      amount: paymentTotal,
      status: "paid",
      method: transactions[0]?.mode || "other",
      referenceNumber: transactions.map((transaction) => transaction.referenceNumber).filter(Boolean).join(", "),
      manualTransactions: transactions,
      invoiceNumber: existing.invoiceNumber,
      paidAt: transactions.map((transaction) => transaction.paidAt).sort((a, b) => b.getTime() - a.getTime())[0] || new Date(),
    }
    : null;
  const paidAt = transactions.length
    ? transactions.map((transaction) => transaction.paidAt).sort((a, b) => b.getTime() - a.getTime())[0]
    : new Date();
  let nextDueDate: Date | undefined;
  if (existing.type === "monthly") {
    const assignment: any = await FeeAssignment.findOne(
      existing.assignment ? { _id: existing.assignment } : { student: existing.student, type: "monthly" }
    ).select("firstDueDate billingStartDate").lean();
    nextDueDate = nextDueDateAfter(new Date(existing.dueDate), assignment);
  }
  const settle = (session?: mongoose.ClientSession) => Invoice.findOneAndUpdate(
    { _id: invoiceId, status: { $ne: "paid" } },
    {
      amount: adjusted.amount,
      lateFee: adjusted.lateFee,
      taxableAmount: adjusted.taxableAmount,
      gstPercentage: adjusted.gstPercentage,
      gstAmount: adjusted.gstAmount,
      cgstAmount: adjusted.cgstAmount,
      sgstAmount: adjusted.sgstAmount,
      totalAmount: adjusted.totalAmount,
      originalTotalAmount: adjusted.originalTotalAmount,
      lateFeeWaivedAmount: adjusted.lateFeeWaivedAmount,
      discountAmount: adjusted.discountAmount,
      paymentAdjustmentNote: adjustment.note?.trim() || undefined,
      status: "paid",
      paidAt,
      payment: finalPaymentId,
      ...(transactions.length ? { paymentTransactions: transactions } : {}),
      ...(nextDueDate ? { nextDueDate } : {}),
    },
    { new: true, session }
  );
  let invoice: any = null;
  if (manualPayment) {
    // The invoice and its payment record are saved together or not at all.
    await mongoose.connection.transaction(async (session) => {
      invoice = await settle(session);
      if (!invoice) throw new InvoiceAlreadyPaidError(existing.invoiceNumber);
      await Payment.create([manualPayment], { session });
    });
  } else {
    invoice = await settle();
  }
  if (!invoice) {
    const current: any = await Invoice.findById(invoiceId);
    if (!current) return current;
    if (paymentId && current.payment && String(current.payment) !== paymentId) {
      // A second, different payment came in online. The money is on its own
      // Payment record; the fees team refunds or credits it.
      await recordActivity({
        actor: activity?.actor,
        targetUser: String(current.student || ""),
        type: "payment.invoice_duplicate",
        label: `Another payment arrived for invoice ${current.invoiceNumber}, which was already paid`,
        entityType: "Payment",
        entityId: paymentId,
        metadata: { invoiceNumber: current.invoiceNumber, firstPayment: String(current.payment), source: activity?.source || "backend" },
      });
    }
    await applyPurchasedCredits(current, activity, finalPaymentId);
    return current;
  }
  // Before the follow-up raises next month's invoice, so that one carries the discount too.
  if (adjustment.keepDiscount && Number(adjustment.discountAmount || 0) > 0 && existing.assignment && ["monthly", "credits"].includes(existing.type)) {
    await setStandingDiscount({
      assignmentId: objectId(existing.assignment),
      discountAmount: adjusted.discountAmount,
      note: adjustment.note || `Given on ${existing.invoiceNumber}`,
      actor: activity?.actor,
      exceptInvoiceId: invoiceId,
    });
  }
  // Settled another way: the link from an earlier reminder must not take a second payment.
  if (activity?.source !== "razorpay_payment_link") await retireInvoicePaymentLink(existing);
  await resolveInvoiceTasks(invoice, activity?.actor);
  await recordActivity({
    actor: activity?.actor,
    targetUser: invoice.student?.toString?.() || String(invoice.student || ""),
    type: "fees.invoice.paid",
    label: activity?.label || `Marked invoice ${invoice.invoiceNumber} as paid`,
    entityType: "Invoice",
    entityId: invoice._id.toString(),
    metadata: {
      invoiceNumber: invoice.invoiceNumber,
      previousStatus: before?.status || "",
      source: activity?.source || "backend",
      payment: finalPaymentId || "",
      amount: invoice.totalAmount,
      invoiceType: invoice.type,
      transactionCount: transactions.length,
      lateFeeWaivedAmount: adjusted.lateFeeWaivedAmount,
      discountAmount: adjusted.discountAmount,
      originalTotalAmount: adjusted.originalTotalAmount,
      nextDueDate: nextDueDate || "",
    },
  });
  if (notifyStudent) {
    const studentForPayment: any = await User.findById(invoice.student).select("name username phone countryCode").lean();
    await sendWhatsAppAutomationTemplate({
      user: studentForPayment,
      templateName: "payment_recorded_student",
      bodyParameters: [
        whatsappRecipientName(studentForPayment || {}),
        invoiceAmountLabel(invoice),
        invoice.invoiceNumber,
        finalPaymentId || transactions.map((transaction) => transaction.referenceNumber).filter(Boolean).join(", ") || "Recorded",
      ],
      metadata: { kind: "payment_recorded", invoiceId: invoice._id.toString(), invoiceNumber: invoice.invoiceNumber, payment: finalPaymentId || "" },
    });
  }
  await applyPurchasedCredits(invoice, activity, finalPaymentId);
  return invoice;
}

/** Adds the credits a paid credit invoice bought. Safe to run again: they are added once. */
async function applyPurchasedCredits(invoice: any, activity?: PaymentActivity, finalPaymentId?: string) {
  if (invoice.type !== "credits" || !invoice.credits) return;

  const assignment: any = await FeeAssignment.findOne({ student: invoice.student, type: "credits" });
  if (!assignment) return;

  // Website checkout and the webhook report the same payment, often together.
  // The ledger row and the balance move in one transaction, so whichever comes
  // second finds the row and adds nothing.
  let ledger: any = null;
  let balanceAfter = 0;
  const creditSession = await mongoose.startSession();
  try {
    await creditSession.withTransaction(async () => {
      ledger = null;
      const existingLedger: any = await CreditLedger.findOne({
        student: invoice.student,
        type: "purchase",
        $or: [
          { invoice: invoice._id },
          { sourceType: "Invoice", sourceId: invoice._id },
        ],
      }).session(creditSession);
      if (existingLedger) {
        if (!existingLedger.sourceType || !existingLedger.sourceId) {
          await CreditLedger.updateOne(
            { _id: existingLedger._id },
            { sourceType: "Invoice", sourceId: invoice._id, invoice: invoice._id },
            { session: creditSession }
          );
        }
        return;
      }
      const updated: any = await FeeAssignment.findByIdAndUpdate(
        assignment._id,
        { $inc: { creditBalance: invoice.credits, totalCreditsPurchased: invoice.credits } },
        { new: true, session: creditSession }
      ).lean();
      if (!updated) return;
      balanceAfter = Number(updated.creditBalance || 0);
      [ledger] = await CreditLedger.create([{
        student: invoice.student,
        assignment: assignment._id,
        invoice: invoice._id,
        type: "purchase",
        credits: invoice.credits,
        balanceAfter,
        sourceType: "Invoice",
        sourceId: invoice._id,
        source: creditSourceForPayment(activity?.source),
        ...(activity?.actor && Types.ObjectId.isValid(activity.actor) ? { performedBy: activity.actor } : {}),
        note: `Credit purchase via ${invoice.invoiceNumber}`,
      }], { session: creditSession });
    });
  } finally {
    await creditSession.endSession();
  }
  if (!ledger) return;

  await recordActivity({
    actor: activity?.actor,
    targetUser: invoice.student?.toString?.() || String(invoice.student || ""),
    type: "fees.credits.purchased",
    label: `Applied ${invoice.credits} purchased credit${invoice.credits === 1 ? "" : "s"} from ${invoice.invoiceNumber}`,
    entityType: "CreditLedger",
    entityId: ledger._id.toString(),
    metadata: {
      invoice: invoice._id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      assignment: assignment._id.toString(),
      credits: invoice.credits,
      balanceAfter,
      source: activity?.source || "backend",
      payment: finalPaymentId || "",
    },
  });
}

/** The due date of the cycle after `dueDate`, on the day agreed in the fee assignment. */
function nextDueDateAfter(dueDate: Date, assignment: any) {
  const agreed = assignment?.firstDueDate || assignment?.billingStartDate;
  return nextMonthlyDueDate(dueDate, monthlyBillingDay(dueDate, agreed ? new Date(agreed) : null));
}

/** One key per plan cycle, so two paths raising the same month cannot both succeed. */
function monthlyCreationKey(assignmentId: any, dueDate: Date) {
  return `monthly:${String(assignmentId)}:${dueDate.getTime()}`;
}

/**
 * The invoices that can already bill each monthly assignment's cycles: its own
 * monthly invoices, monthly invoices for the same student and plan made by hand
 * on the create page (those carry no assignment), and the student's custom
 * invoices paying for several months at once.
 */
async function billedInvoicesForAssignments(assignments: any[]) {
  const result = new Map<string, BilledInvoice[]>();
  if (!assignments.length) return result;
  const studentIds = assignments.map((assignment) => objectId(assignment.student)).filter((id) => Types.ObjectId.isValid(id));
  const invoices: any[] = await Invoice.find({
    $or: [
      { assignment: { $in: assignments.map((assignment) => assignment._id) }, type: "monthly" },
      { student: { $in: studentIds }, type: "monthly", assignment: null },
      { student: { $in: studentIds }, type: "manual", coverageMonths: { $gte: 2 }, status: { $ne: "cancelled" } },
    ],
  }).select("student plan assignment type status dueDate issueDate coverageMonths").lean();
  for (const assignment of assignments) {
    const assignmentId = String(assignment._id);
    const studentId = objectId(assignment.student);
    const planId = objectId(assignment.plan);
    result.set(assignmentId, invoices.filter((invoice) => {
      if (invoice.assignment) return String(invoice.assignment) === assignmentId;
      if (String(invoice.student) !== studentId) return false;
      return invoice.type === "manual" || String(invoice.plan || "") === planId;
    }));
  }
  return result;
}

/**
 * After a monthly invoice is paid (by hand, website checkout, webhook or
 * payment link), raises the next month's invoice unless that month is
 * already billed.
 */
export async function createNextMonthlyInvoiceAfterPayment(invoiceId: string) {
  const invoice: any = await Invoice.findById(invoiceId).populate("assignment plan").lean();
  if (!invoice || invoice.type !== "monthly" || !invoice.plan) return null;
  if (invoice.plan.isActive === false) return null;
  const student: any = await User.findById(invoice.student).select("role isActive isPaused").lean();
  if (!student || student.role !== "student" || student.isActive === false || student.isPaused === true) return null;
  // A monthly invoice made on the create page has no assignment: use the student's.
  const assignment: any = invoice.assignment
    || await FeeAssignment.findOne({ student: invoice.student, plan: invoice.plan._id, type: "monthly" }).lean();
  if (!assignment) return null;
  const paidDueDate = new Date(invoice.dueDate);
  const dueDate = nextDueDateAfter(paidDueDate, assignment);
  if ((assignment.deletedMonthlyDueDates || []).some((date: any) => new Date(date).getTime() === dueDate.getTime())) return null;
  const billed = (await billedInvoicesForAssignments([{ ...assignment, student: invoice.student, plan: invoice.plan._id }]))
    .get(String(assignment._id)) || [];
  if (monthlyCycleIsBilled(dueDate, paidDueDate, billed)) return null;
  try {
    return await createInvoice({
      student: invoice.student.toString(),
      plan: invoice.plan._id.toString(),
      assignment: assignment._id.toString(),
      type: "monthly",
      title: `${invoice.plan.name} - ${dueDate.toLocaleString("en-IN", { month: "long", year: "numeric" })}`,
      ...planPriceForAssignment(invoice.plan, assignment),
      issueDate: dueDate,
      dueDate,
      invoiceMode: invoice.plan.gstMode || "non_gst",
      gstPercentage: invoice.plan.gstPercentage || 0,
      creationKey: monthlyCreationKey(assignment._id, dueDate),
      activity: { source: "monthly_system", label: `Generated next monthly invoice after ${invoice.invoiceNumber} was paid` },
    });
  } catch (error: any) {
    // Website checkout and the webhook report the same payment, often together.
    if (error?.code === 11000 && error?.keyPattern?.creationKey) return null;
    throw error;
  }
}

/** The online-payment follow-up: never lets a failure undo the recorded payment. */
export async function afterOnlineInvoicePayment(invoiceId: string) {
  try {
    await createNextMonthlyInvoiceAfterPayment(invoiceId);
  } catch (error) {
    console.error("Could not generate next monthly invoice after online payment", error);
  }
}

function objectId(value: any) {
  return value?._id?.toString?.() ?? value?.toString?.() ?? "";
}

function isOpenInvoice(invoice: any) {
  return invoice && !["paid", "cancelled"].includes(String(invoice.status || ""));
}

function creditInvoiceDueDate(nextClassDate?: Date | null) {
  const base = nextClassDate && !Number.isNaN(nextClassDate.getTime())
    ? new Date(nextClassDate.getTime() - DAY)
    : new Date();
  const due = academyDateTime(academyDateKey(base), "23:59");
  due.setSeconds(59, 999);
  return due;
}

function sessionStartTime(session: any, classroom: any) {
  const scheduledFor = session?.scheduledFor || classroom?.classDate || classroom?.startDate;
  if (!scheduledFor) return null;
  const date = new Date(scheduledFor);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function nextScheduledClassForStudent(
  studentId: string,
  afterDate?: Date | null,
  exclude?: { classroomId?: string; sessionId?: string }
) {
  const afterTime = afterDate && !Number.isNaN(afterDate.getTime()) ? afterDate.getTime() : Date.now();
  const classrooms: any[] = await Classroom.find({
    students: new Types.ObjectId(studentId),
    isActive: { $ne: false },
    status: { $ne: "cancelled" },
    isSessionInstance: { $ne: true },
  }).select("title classDate startDate generatedSessions").lean();

  return classrooms
    .flatMap((classroom) => {
      const sessions = Array.isArray(classroom.generatedSessions) && classroom.generatedSessions.length
        ? classroom.generatedSessions
        : [{ scheduledFor: classroom.classDate || classroom.startDate, status: classroom.status }];
      return sessions.map((session: any) => ({ classroom, session, startsAt: sessionStartTime(session, classroom) }));
    })
    .filter(({ classroom, session, startsAt }) => {
      const status = String(session?.status || "scheduled").toLowerCase();
      const sessionId = objectId(session?._id);
      const classroomId = objectId(classroom?._id);
      if (exclude?.sessionId && sessionId === exclude.sessionId) return false;
      if (!exclude?.sessionId && exclude?.classroomId && classroomId === exclude.classroomId && startsAt?.getTime() === afterTime) return false;
      return startsAt && startsAt.getTime() > afterTime && !["cancelled", "completed", "student_no_show", "coach_no_show", "missed", "abandoned", "technical_issue"].includes(status);
    })
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0] || null;
}

async function notifyCreditRechargeInvoice(input: {
  student: any;
  subAdmins: any[];
  invoice: any;
  invoiceUrl: string;
  nextClass?: { classroom: any; session: any; startsAt: Date } | null;
  created: boolean;
}) {
  const dueDateText = input.invoice.dueDate ? new Date(input.invoice.dueDate).toLocaleDateString("en-IN") : "Not set";
  const nextClassText = input.nextClass?.startsAt
    ? `${formatAcademyDateTime(input.nextClass.startsAt)} (${input.nextClass.classroom?.title || "Class"})`
    : "Please check the academy dashboard for the next scheduled class.";
  const studentMessage = [
    `Hello ${input.student.name || "there"},`,
    "",
    "Your class credits are finished.",
    input.created
      ? `A new recharge invoice ${input.invoice.invoiceNumber} has been generated.`
      : `Recharge invoice ${input.invoice.invoiceNumber} is already pending.`,
    `Amount: ${invoiceAmountLabel(input.invoice)}.`,
    `Due date: ${dueDateText}.`,
    `Next class: ${nextClassText}`,
    input.invoiceUrl ? `Invoice link: ${input.invoiceUrl}` : "Please log in to your student portal to view and pay the invoice.",
  ].join("\n");
  const parentMessage = studentMessage.replace(`Hello ${input.student.name || "there"},`, `Hello ${input.student.parentName || "Parent"},`);

  await Notification.findOneAndUpdate(
    { user: input.student._id, type: "credit_recharge_invoice", "metadata.invoice": input.invoice._id.toString() },
    {
      user: input.student._id,
      type: "credit_recharge_invoice",
      title: "Credit recharge invoice generated",
      message: `Your class credits are finished. Invoice ${input.invoice.invoiceNumber} is due on ${dueDateText}.`,
      metadata: { invoice: input.invoice._id.toString(), invoiceNumber: input.invoice.invoiceNumber, dueDate: input.invoice.dueDate, href: `/fees/invoices` },
    },
    { upsert: true, new: true }
  );

  const studentDeliveries = resolveAudienceEmails(
    input.student.email
      ? {
          to: input.student.email,
          subject: `Credit recharge invoice ${input.invoice.invoiceNumber}`,
          message: studentMessage,
          metadata: { kind: "credit_recharge_invoice", invoiceId: input.invoice._id.toString(), invoiceNumber: input.invoice.invoiceNumber, invoiceUrl: input.invoiceUrl, href: "/fees/invoices" },
        }
      : null,
    input.student.parentEmail
      ? {
          to: input.student.parentEmail,
          subject: `Credit recharge invoice for ${input.student.name || "student"}`,
          message: parentMessage,
          metadata: { kind: "credit_recharge_invoice_parent", invoiceId: input.invoice._id.toString(), invoiceNumber: input.invoice.invoiceNumber, invoiceUrl: input.invoiceUrl, href: "/fees/invoices" },
        }
      : null,
  );
  await Promise.all(studentDeliveries.map((delivery) => sendAutomationEmail(delivery)));
  await sendWhatsAppAutomationTemplate({
    user: input.student,
    templateName: "invoice_available_student",
    bodyParameters: [
      whatsappRecipientName(input.student),
      input.invoice.invoiceNumber,
      input.invoice.title || "Credit recharge",
      invoiceAmountLabel(input.invoice),
      dueDateText,
    ],
    metadata: { kind: "credit_recharge_invoice", invoiceId: input.invoice._id.toString(), invoiceNumber: input.invoice.invoiceNumber, invoiceUrl: input.invoiceUrl, href: "/fees/invoices" },
  });

  await Promise.all(input.subAdmins.map(async (subAdmin) => {
    const adminMessage = [
      `Hello ${subAdmin.name || "there"},`,
      "",
      `${input.student.name || "A student"} has finished their class credits.`,
      input.created
        ? `A new recharge invoice ${input.invoice.invoiceNumber} has been generated.`
        : `Recharge invoice ${input.invoice.invoiceNumber} is already pending.`,
      `Amount: ${invoiceAmountLabel(input.invoice)}.`,
      `Due date: ${dueDateText}.`,
      `Next class: ${nextClassText}`,
      input.invoiceUrl ? `Invoice link: ${input.invoiceUrl}` : "",
    ].filter(Boolean).join("\n");
    // A static-list fallback row has no account to hold an in-app notice.
    if (subAdmin._id) await Notification.create({
      user: subAdmin._id,
      type: "credit_recharge_invoice_admin",
      title: "Student credits finished",
      message: `${input.student.name || "A student"} needs a credit recharge before the next class.`,
      metadata: { student: input.student._id.toString(), invoice: input.invoice._id.toString(), invoiceNumber: input.invoice.invoiceNumber, dueDate: input.invoice.dueDate, href: "/fees/invoices" },
    });
    if (subAdmin.email) {
      await sendAutomationEmail({
        to: subAdmin.email,
        subject: `Credit recharge needed: ${input.student.name || "Student"}`,
        message: adminMessage,
        metadata: { kind: "credit_recharge_invoice_admin", studentId: input.student._id.toString(), invoiceId: input.invoice._id.toString(), invoiceNumber: input.invoice.invoiceNumber, invoiceUrl: input.invoiceUrl, href: "/fees/invoices" },
      });
    }
    await sendWhatsAppAutomationTemplate({
      user: subAdmin,
      templateName: "invoice_due_admin_alert",
      bodyParameters: [subAdmin.name || "Admin", input.invoice.invoiceNumber, input.student.name || "Student", "credit recharge needed", invoiceAmountLabel(input.invoice)],
      metadata: { kind: "credit_recharge_invoice_admin", studentId: input.student._id.toString(), invoiceId: input.invoice._id.toString(), invoiceNumber: input.invoice.invoiceNumber, href: "/fees/invoices" },
    });
  }));
}

async function createCreditRechargeInvoiceIfNeeded(input: {
  studentId: string;
  assignment: any;
  attendanceId: string;
}) {
  const [student, freshAssignment, attendance]: any[] = await Promise.all([
    User.findById(input.studentId).select("name email phone countryCode parentName parentEmail role isActive isPaused").lean(),
    input.assignment?.plan ? FeeAssignment.findById(input.assignment._id).populate("plan").lean() : null,
    Attendance.findById(input.attendanceId).select("classroom scheduledSessionId sessionDate").lean(),
  ]);
  const plan: any = freshAssignment?.plan || null;
  if (!student || student.role !== "student" || student.isActive === false || student.isPaused === true || !plan || plan.isActive === false) return null;

  const afterDate = attendance?.sessionDate ? new Date(attendance.sessionDate) : new Date();
  const nextClass = await nextScheduledClassForStudent(input.studentId, afterDate, {
    classroomId: objectId(attendance?.classroom),
    sessionId: String(attendance?.scheduledSessionId || ""),
  });
  const dueDate = creditInvoiceDueDate(nextClass?.startsAt || null);
  const openInvoice: any = await Invoice.findOne({
    student: input.studentId,
    assignment: input.assignment._id,
    type: "credits",
    status: { $nin: ["paid", "cancelled"] },
  }).sort({ createdAt: -1 });

  const invoice = isOpenInvoice(openInvoice)
    ? openInvoice
    : await createInvoice({
        student: input.studentId,
        plan: plan._id.toString(),
        assignment: input.assignment._id.toString(),
        type: "credits",
        title: `${plan.name} - Credit recharge`,
        ...planPriceForAssignment(plan, freshAssignment),
        issueDate: new Date(),
        dueDate,
        credits: Number(plan.credits || 0),
        invoiceMode: plan.gstMode || "non_gst",
        gstPercentage: plan.gstPercentage || 0,
        activity: { source: "backend", label: `Generated credit recharge invoice for ${student.name || "student"}` },
      });

  if (!isOpenInvoice(openInvoice) && invoice.dueDate?.getTime?.() !== dueDate.getTime()) {
    invoice.dueDate = dueDate;
    await invoice.save();
  }

  const invoiceUrl = await createPublicInvoiceUrl(invoice._id.toString());
  // Invoice alerts go to the named invoice staff only. `role: "sub-admin"` also
  // matches every salesperson (they are sub-admins on the Sales role).
  const subAdmins = (await invoiceStaffRecipients()).map((recipient) => ({
    _id: recipient.userId || undefined,
    name: recipient.name,
    email: recipient.email,
    phone: recipient.phone,
    countryCode: recipient.countryCode || undefined,
  }));
  await notifyCreditRechargeInvoice({ student, subAdmins, invoice, invoiceUrl, nextClass, created: !isOpenInvoice(openInvoice) });

  await recordActivity({
    targetUser: input.studentId,
    type: "fees.credits.recharge_invoice",
    label: `${isOpenInvoice(openInvoice) ? "Reused" : "Generated"} credit recharge invoice ${invoice.invoiceNumber}`,
    entityType: "Invoice",
    entityId: invoice._id.toString(),
    metadata: {
      invoiceNumber: invoice.invoiceNumber,
      assignment: input.assignment._id.toString(),
      attendance: input.attendanceId,
      dueDate,
      nextClassAt: nextClass?.startsAt || "",
      nextClassroom: objectId(nextClass?.classroom?._id),
    },
  });

  return invoice;
}

export async function consumeAttendanceCredit(
  studentId: string,
  attendanceId: string,
  note = "Credit deducted after attendance was marked",
  // Who triggered it: the coach or admin saving attendance, or an admin's
  // no-show ruling. Shown in the credit ledger's "By" column.
  by: { actor?: string; role?: string; source?: CreditSource } = {}
) {
  const assignment: any = await FeeAssignment.findOne({ student: studentId, type: "credits" });
  if (!assignment) return;

  let nextBalance = Number(assignment.creditBalance || 0);
  let ledger: any = null;
  let deductedAssignment: any = null;
  let alreadyProcessed = false;
  const creditSession = await mongoose.startSession();
  try {
    await creditSession.withTransaction(async () => {
      const existing = await CreditLedger.exists({
        student: studentId,
        type: "attendance_consumption",
        sourceType: "Attendance",
        sourceId: new Types.ObjectId(attendanceId),
      }).session(creditSession);
      if (existing) {
        alreadyProcessed = true;
        return;
      }

      // Business rule: positive credits -> 0 -> -1 -> blocked. A student
      // sitting on exactly 0 credits is entitled to ONE final grace class, so
      // 0 -> -1 is a legitimate consumption and must be recorded like any
      // other. The predicate is atomic and stays at `$gte: 0`, so it also
      // guarantees the floor: once the balance is -1 the update matches
      // nothing and no further movement (-1 -> -2) is possible, even under
      // concurrent or duplicated attendance saves.
      deductedAssignment = await FeeAssignment.findOneAndUpdate(
        { _id: assignment._id, creditBalance: { $gte: 0 } },
        { $inc: { creditBalance: -1, totalCreditsConsumed: 1 } },
        { new: true, session: creditSession }
      ).lean();
      if (!deductedAssignment) return;

      nextBalance = Number(deductedAssignment.creditBalance || 0);
      [ledger] = await CreditLedger.create([{
        student: studentId,
        assignment: assignment._id,
        type: "attendance_consumption",
        credits: -1,
        balanceAfter: nextBalance,
        sourceType: "Attendance",
        sourceId: attendanceId,
        source: by.source || "class_attendance",
        ...(by.actor && Types.ObjectId.isValid(by.actor) ? { performedBy: by.actor } : {}),
        ...(by.role && ["admin", "sub-admin", "instructor"].includes(by.role) ? { performedByRole: by.role } : {}),
        note,
      }], { session: creditSession });
    });
  } finally {
    await creditSession.endSession();
  }
  if (alreadyProcessed) return;
  if (!ledger) {
    const current: any = await FeeAssignment.findById(assignment._id).select("creditBalance").lean();
    nextBalance = Number(current?.creditBalance || 0);
  }

  if (ledger) {
    await recordActivity({
      targetUser: studentId,
      type: "fees.credits.consumed",
      label: "Deducted 1 class credit after attendance",
      entityType: "CreditLedger",
      entityId: ledger._id.toString(),
      metadata: { attendance: attendanceId, assignment: assignment._id.toString(), credits: -1, balanceAfter: nextBalance, source: "attendance" },
    });
  }
  const settings: any = await getAcademySettings();
  const lowCreditThreshold = 1;
  if (nextBalance <= lowCreditThreshold) {
    // balance 0  -> prepaid credits exhausted; the NEXT class is the final
    //               grace class (still joinable after confirming a warning).
    // balance -1 -> the grace class has now been consumed and classroom
    //               access is paused until the student recharges.
    const accessBlocked = nextBalance <= -1;
    await Notification.findOneAndUpdate(
      { user: studentId, type: "low_credits", "metadata.balance": nextBalance },
      {
        user: studentId,
        type: "low_credits",
        title: accessBlocked ? "Classroom access paused" : nextBalance === 0 ? "Final class remaining" : "Low credit balance",
        message: accessBlocked
          ? "Your class credits are exhausted, including your final class allowance. Please recharge to join classes again."
          : nextBalance === 0
            ? "You have used all your prepaid class credits. Your next class is your final class - please recharge to continue after it."
            : `Your remaining class credits are low (${nextBalance}). Please recharge to continue classes smoothly.`,
        metadata: { balance: nextBalance, threshold: lowCreditThreshold, accessBlocked },
      },
      { upsert: true, new: true }
    );
    const studentForCredits: any = await User.findById(studentId).select("name username phone countryCode").lean();
    // The student already received the "credits empty" WhatsApp at balance 0;
    // the 0 -> -1 transition is surfaced in-app instead of messaging twice.
    if (!accessBlocked) {
      await sendWhatsAppAutomationTemplate({
        user: studentForCredits,
        templateName: nextBalance <= 0 ? "class_credit_empty" : "class_credit_low",
        bodyParameters: nextBalance <= 0 ? [whatsappRecipientName(studentForCredits || {})] : [whatsappRecipientName(studentForCredits || {}), String(nextBalance)],
        metadata: { kind: "low_credits", balance: nextBalance, threshold: lowCreditThreshold },
      });
    }
    if (nextBalance === 0) await raiseCreditsExhaustedTask({ student: studentForCredits || { _id: studentId }, balance: nextBalance });
    if (nextBalance <= 0) {
      const creditAlertRecipients = (await invoiceStaffRecipients()).map((recipient) => ({
        _id: recipient.userId || undefined,
        name: recipient.name,
        phone: recipient.phone,
        countryCode: recipient.countryCode || undefined,
        email: recipient.email,
      }));
      await sendWhatsAppAutomationTemplates(creditAlertRecipients.map((recipient) => ({
        user: recipient,
        templateName: "class_credit_empty_staff_alert",
        bodyParameters: [recipient.name || "Admin", whatsappRecipientName(studentForCredits || {}, "Student")],
        metadata: {
          kind: "class_credit_empty_staff_alert",
          studentId,
          balance: nextBalance,
          threshold: lowCreditThreshold,
          notificationDedupKey: `class_credit_empty:${studentId}`,
        },
      })));
    }
  }
  if (ledger && nextBalance === 0) {
    await createCreditRechargeInvoiceIfNeeded({ studentId, assignment: deductedAssignment, attendanceId }).catch((error) => {
      console.error("Credit recharge invoice automation failed", error);
    });
  }
}
