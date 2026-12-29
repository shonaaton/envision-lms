import { redirectToLogin } from "@/lib/redirectToLogin";
import { auth } from "@/lib/auth";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import { dbConnect } from "@/lib/db";
import { adjustedInvoicePayment, createPublicInvoiceUrl, ensureMonthlyInvoices, InvoiceAlreadyPaidError, markInvoicePaid as applyInvoicePayment } from "@/lib/fees";
import { reverseCreditPurchase } from "@/lib/creditReversal";
import { sendAutomationEmail } from "@/lib/emailAutomation";
import { resolveAudienceEmails } from "@/lib/studentContact";
import { notifyCreditReversal } from "@/lib/studentLifecycleNotifications";
import { sendWhatsAppReminder } from "@/lib/whatsappAutomation";
import { formatINR } from "@/lib/utils";
import { invoiceAmountLabel, isExportInvoice } from "@/lib/exportInvoice";
import { CreditLedger, DeletedInvoice, FeeAssignment, Invoice, Notification } from "@/models/Fee";
import { Payment } from "@/models/Payment";
import { User } from "@/models/User";
import PayButton from "@/components/PayButton";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Download, Eye, FileText, IndianRupee, MailCheck, Plus, MailWarning, MessageCircle, Printer, Receipt, Send, Trash2, XCircle } from "lucide-react";
import { InvoicePaymentModal } from "@/components/fees/InvoicePaymentModal";
import { DeleteInvoiceButton } from "@/components/fees/DeleteInvoiceButton";
import { UpdateIssueDateButton } from "@/components/fees/UpdateIssueDateButton";
import { SendInvoiceWhatsAppButton } from "@/components/fees/SendInvoiceWhatsAppButton";
import { canAccessFeature, getFeaturePermissionState } from "@/lib/featureAccess";
import { isFeesManager, requireFeesAccess } from "@/lib/feesAccess";
import { recordActivity } from "@/lib/activity";
import { invoiceReferences } from "@/lib/feesMetrics";
import { invoicePaymentLink, retireInvoicePaymentLink } from "@/lib/payments/invoicePaymentLink";
import { CopyPayLinkButton } from "@/components/fees/CopyPayLinkButton";
import { afterManualInvoicePayment } from "@/lib/invoicePaidFollowUp";
import { findReusedReferences } from "@/lib/paymentReferenceReuse";
import { collectsThroughRazorpay } from "@/lib/payments/gstAccount";
import { upiPayPageUrl } from "@/lib/payments/upiPayment";

export const dynamic = "force-dynamic";

type ReminderDelivery = Awaited<ReturnType<typeof sendAutomationEmail>>;
type WhatsAppDelivery = Awaited<ReturnType<typeof sendWhatsAppReminder>>;

function paise(value: FormDataEntryValue | null) {
  return Math.round(Number(value || 0) * 100);
}

function deliveryStatus(delivery: ReminderDelivery) {
  if (delivery.delivered) return "sent";
  if (delivery.skipped) return "not_configured";
  return "failed";
}

function whatsappStatus(delivery: WhatsAppDelivery) {
  if (delivery.delivered) return "sent";
  if (delivery.skipped) return "not_configured";
  return "failed";
}

function whatsappErrorParam(delivery: WhatsAppDelivery) {
  if (delivery.delivered || delivery.skipped) return "";
  const message = "errorMessage" in delivery ? delivery.errorMessage : "";
  return message ? `&waError=${encodeURIComponent(String(message).slice(0, 180))}` : "";
}

function invoiceReminderMessage(invoice: any, invoiceUrl: string) {
  return [
    `Hello ${invoice.student.name},`,
    `This is a friendly reminder that invoice ${invoice.invoiceNumber} for ${invoice.title} is still pending.`,
    `Total amount: ${invoiceAmountLabel(invoice)}.`,
    `Due date: ${new Date(invoice.dueDate).toLocaleDateString("en-IN")}.`,
    invoiceUrl ? `Download invoice: ${invoiceUrl}` : "Please log in to your student portal to view and pay the invoice.",
    "If you have already paid, please ignore this message or share the payment reference with the academy.",
  ].join("\n\n");
}

async function markInvoicePaid(formData: FormData) {
  "use server";
  const session = await requireFeesAccess("payment", "invoices");
  if (!session) throw new Error("Forbidden");
  await dbConnect();
  const invoiceId = String(formData.get("invoice") || "");
  const returnStudent = String(formData.get("studentFilter") || "");
  const returnPath = `/fees/invoices${returnStudent ? `?student=${encodeURIComponent(returnStudent)}&` : "?"}`;
  const invoice: any = await Invoice.findById(invoiceId).select("invoiceNumber status type amount lateFee totalAmount invoiceMode gstPercentage discountAmount").lean();
  if (invoice?.type === "credits" && !(await canAccessFeature("invoices", session.user as any, "credit"))) {
    throw new Error("Forbidden");
  }
  // Two people can have the same unpaid invoice open; the second must not record it again.
  if (invoice?.status === "paid") redirect(`${returnPath}payment=already-paid`);
  const rawTransactionsFromJson = (() => {
    const json = String(formData.get("transactionsJson") || "").trim();
    if (!json) return [];
    try {
      const parsed = JSON.parse(json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })();
  const rawTransactionsFromFields = (() => {
    const modes = formData.getAll("paymentMode").map((value) => String(value || "other"));
    const amounts = formData.getAll("paymentAmount").map((value) => String(value || ""));
    const dates = formData.getAll("paymentDate").map((value) => String(value || ""));
    const refs = formData.getAll("paymentReference").map((value) => String(value || "").trim());
    return amounts.map((amount, index) => ({
      mode: modes[index] || "other",
      amount,
      paidAt: dates[index] || "",
      referenceNumber: refs[index] || "",
    }));
  })();
  const rawTransactions = rawTransactionsFromJson.length ? rawTransactionsFromJson : rawTransactionsFromFields;
  const transactions = rawTransactions
    .map((transaction: any) => {
      const mode: "upi" | "bank_transfer" | "cash" | "other" = ["upi", "bank_transfer", "cash"].includes(transaction?.mode) ? transaction.mode : "other";
      const amount = paise(transaction?.amount ?? 0);
      const paidAt = new Date(String(transaction?.paidAt || ""));
      const referenceNumber = String(transaction?.referenceNumber || "").trim();
      return {
        mode,
        amount,
        paidAt: !Number.isNaN(paidAt.getTime()) ? paidAt : new Date(),
        referenceNumber: referenceNumber || undefined,
      };
    })
    .filter((transaction: any) => transaction.amount > 0);
  const waiveLateFee = String(formData.get("waiveLateFee") || "") === "on";
  const discountAmount = paise(formData.get("discountAmount"));
  const adjustmentNote = String(formData.get("paymentAdjustmentNote") || "").trim();
  const keepDiscount = String(formData.get("keepDiscount") || "") === "on";
  const adjusted = adjustedInvoicePayment({
    amount: Number(invoice?.amount || 0),
    lateFee: Number(invoice?.lateFee || 0),
    totalAmount: Number(invoice?.totalAmount || 0),
    invoiceMode: invoice?.invoiceMode || "non_gst",
    gstPercentage: Number(invoice?.gstPercentage || 0),
    discountAmount: Number(invoice?.discountAmount || 0),
  }, { waiveLateFee, discountAmount, note: adjustmentNote });
  const totalPaid = transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  if (!transactions.length || totalPaid !== Number(adjusted.totalAmount || 0)) {
    redirect(`${returnPath}payment=amount-mismatch`);
  }
  const reused = await findReusedReferences(transactions.map((transaction) => transaction.referenceNumber || ""), { excludeInvoiceId: invoiceId });
  const reuseConfirmed = String(formData.get("confirmReusedReference") || "") === "on";
  if (reused.length && !reuseConfirmed) redirect(`${returnPath}payment=reused-reference`);
  const paidLabel = reused.length
    ? `Marked ${invoice?.invoiceNumber || "invoice"} as paid with reference ${reused[0].reference}, already used on ${Array.from(new Set(reused.map((match) => match.invoiceNumber))).join(", ")} (confirmed as a separate payment)`
    : undefined;
  let alreadyPaid = false;
  try {
    await applyInvoicePayment(invoiceId, undefined, { actor: (session.user as any).id, source: "manual_admin", label: paidLabel }, transactions, { waiveLateFee, discountAmount, note: adjustmentNote, keepDiscount });
  } catch (error) {
    if (!(error instanceof InvoiceAlreadyPaidError)) throw error;
    alreadyPaid = true;
  }
  if (alreadyPaid) redirect(`${returnPath}payment=already-paid`);
  await afterManualInvoicePayment(invoiceId, transactions);
  revalidatePath("/fees/invoices");
  revalidatePath("/fees/student-fees");
  revalidatePath("/fees");
  const paidParams = new URLSearchParams();
  if (returnStudent) paidParams.set("student", returnStudent);
  paidParams.set("status", "paid");
  paidParams.set("payment", "paid");
  paidParams.set("highlight", invoiceId);
  redirect(`/fees/invoices?${paidParams.toString()}`);
}

async function updateInvoiceSessionCoverage(formData: FormData) {
  "use server";
  const session = await requireFeesAccess("edit", "invoices");
  if (!session) throw new Error("Forbidden");
  const invoiceId = String(formData.get("invoice") || "");
  const coverageSessions = Number(formData.get("coverageSessions"));
  if (!/^[a-f0-9]{24}$/i.test(invoiceId) || !Number.isInteger(coverageSessions) || coverageSessions < 1 || coverageSessions > 1000) {
    throw new Error("Enter a whole number of purchased sessions from 1 to 1000.");
  }
  await dbConnect();
  const previous: any = await Invoice.findOneAndUpdate(
    { _id: invoiceId, status: { $ne: "cancelled" } },
    { $set: { coverageSessions } },
    { runValidators: true },
  ).lean();
  if (!previous) throw new Error("Invoice not found.");
  await recordActivity({
    actor: (session.user as any).id, targetUser: String(previous.student),
    type: "fees.invoice.coverage_updated", label: `Set ${coverageSessions} purchased sessions for ${previous.invoiceNumber}`,
    entityType: "Invoice", entityId: invoiceId,
    metadata: { previousCoverageSessions: previous.coverageSessions || null, coverageSessions },
  });
  revalidatePath("/fees/invoices");
  revalidatePath("/coach-pay/profitability");
}

async function updateInvoiceDates(formData: FormData) {
  "use server";
  const session = await requireFeesAccess("edit", "invoices");
  if (!session) throw new Error("Forbidden");
  await dbConnect();
  const invoiceId = String(formData.get("invoice") || "");
  const returnStudent = String(formData.get("studentFilter") || "");
  const returnPath = `/fees/invoices${returnStudent ? `?student=${encodeURIComponent(returnStudent)}&` : "?"}`;
  const issueDateValue = String(formData.get("issueDate") || "");
  const dueDateValue = String(formData.get("dueDate") || "");
  const issueDate = issueDateValue ? new Date(issueDateValue) : null;
  const dueDate = dueDateValue ? new Date(dueDateValue) : null;
  if (!invoiceId || !issueDate || Number.isNaN(issueDate.getTime()) || !dueDate || Number.isNaN(dueDate.getTime())) {
    redirect(`${returnPath}dates=invalid`);
  }
  issueDate.setHours(0, 0, 0, 0);
  dueDate.setHours(0, 0, 0, 0);
  const existingInvoice: any = await Invoice.findById(invoiceId).select("status").lean();
  const nextStatus = existingInvoice && !["paid", "cancelled"].includes(String(existingInvoice.status))
    ? (dueDate > new Date() ? "unpaid" : "overdue")
    : existingInvoice?.status;
  const invoice: any = await Invoice.findByIdAndUpdate(invoiceId, { issueDate, dueDate, ...(nextStatus ? { status: nextStatus } : {}) }, { new: true }).lean();
  if (!invoice) redirect(`${returnPath}dates=missing`);
  await recordActivity({
    actor: (session.user as any).id,
    targetUser: invoice.student?.toString?.() || String(invoice.student || ""),
    type: "fees.invoice.dates_updated",
    label: `Updated dates for ${invoice.invoiceNumber}`,
    entityType: "Invoice",
    entityId: invoice._id.toString(),
    metadata: {
      invoiceNumber: invoice.invoiceNumber,
      issueDate,
      dueDate: invoice.dueDate || "",
      source: "manual_admin",
    },
  });
  revalidatePath("/fees/invoices");
  revalidatePath("/fees");
  redirect(`${returnPath}dates=updated`);
}

async function cancelInvoice(formData: FormData) {
  "use server";
  const session = await requireFeesAccess("edit", "invoices");
  if (!session) throw new Error("Forbidden");
  await dbConnect();
  const invoice: any = await Invoice.findByIdAndUpdate(formData.get("invoice"), { status: "cancelled" }, { new: true }).lean();
  if (invoice) {
    await retireInvoicePaymentLink(invoice);
    await recordActivity({
      actor: (session.user as any).id,
      targetUser: invoice.student?.toString?.() || String(invoice.student || ""),
      type: "fees.invoice.cancelled",
      label: `Cancelled invoice ${invoice.invoiceNumber}`,
      entityType: "Invoice",
      entityId: invoice._id.toString(),
      metadata: { invoiceNumber: invoice.invoiceNumber, amount: invoice.totalAmount, source: "manual_admin" },
    });
  }
  revalidatePath("/fees/invoices");
}

async function deleteInvoice(formData: FormData) {
  "use server";
  const session = await requireFeesAccess("edit", "invoices");
  if (!session) throw new Error("Forbidden");
  await dbConnect();
  const invoiceId = String(formData.get("invoice") || "");
  const returnStudent = String(formData.get("studentFilter") || "");
  const returnPath = `/fees/invoices${returnStudent ? `?student=${encodeURIComponent(returnStudent)}&` : "?"}`;
  const deleteReason = String(formData.get("deleteReason") || "").trim();
  if (deleteReason.length < 3) redirect(`${returnPath}delete=reason-required`);
  const invoice: any = await Invoice.findById(invoiceId).populate("student plan").lean();
  if (!invoice) redirect(`${returnPath}delete=missing`);
  if (invoice.type === "credits" && invoice.status === "paid" && !(await canAccessFeature("invoices", session.user as any, "credit"))) {
    throw new Error("Forbidden");
  }
  let creditReversal: Record<string, unknown> = {};
  if (invoice.type === "credits" && invoice.status === "paid" && invoice.credits) {
    const studentId = invoice.student?._id || invoice.student;
    const assignment: any = await FeeAssignment.findOne({ student: studentId, type: "credits" });
    if (assignment) {
      const reversal = reverseCreditPurchase({
        previousBalance: Number(assignment.creditBalance || 0),
        previousPurchased: Number(assignment.totalCreditsPurchased || 0),
        reversedCredits: Number(invoice.credits || 0),
      });
      // Absolute assignment (not $inc) is deliberate: if this delete were ever
      // to run twice concurrently, writing the same computed value twice is
      // idempotent, whereas $inc would double-deduct.
      await FeeAssignment.findByIdAndUpdate(assignment._id, {
        creditBalance: reversal.balanceAfter,
        totalCreditsPurchased: reversal.purchasedAfter,
      });
      creditReversal = { assignment: assignment._id.toString(), ...reversal };
      // A balance that changes with no explanation is the most common reason a
      // parent messages the academy. Tell them what moved and why.
      void notifyCreditReversal({
        student: invoice.student,
        reversedCredits: reversal.reversedCredits,
        balanceAfter: reversal.balanceAfter,
        reason: "The related credit invoice was deleted",
        invoiceNumber: invoice.invoiceNumber,
      }).catch((error) => console.error("Credit reversal notice failed", error));
    }
  }
  if (invoice.type === "monthly" && invoice.assignment && invoice.dueDate) {
    await FeeAssignment.findByIdAndUpdate(invoice.assignment, {
      $addToSet: { deletedMonthlyDueDates: new Date(invoice.dueDate) },
    });
  }
  await Payment.deleteMany({ purpose: "invoice", refId: invoice._id }).catch(() => null);
  const actor: any = await User.findById((session.user as any).id).select("name role").lean();
  await DeletedInvoice.create({
    originalInvoiceId: invoice._id,
    invoiceNumber: invoice.invoiceNumber,
    referenceNumber: invoice.referenceNumber,
    student: invoice.student?._id || invoice.student,
    studentName: invoice.student?.name || "",
    studentEmail: invoice.student?.email || "",
    studentUsername: invoice.student?.username || "",
    plan: invoice.plan?._id || invoice.plan,
    planName: invoice.plan?.name || "",
    assignment: invoice.assignment,
    type: invoice.type,
    title: invoice.title,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    amount: invoice.amount,
    totalAmount: invoice.totalAmount,
    credits: invoice.credits || 0,
    status: invoice.status,
    paidAt: invoice.paidAt,
    paymentTransactions: invoice.paymentTransactions || [],
    deletionReason: deleteReason,
    deletedBy: (session.user as any).id,
    deletedByName: actor?.name || (session.user as any).name || "",
    deletedByRole: actor?.role || (session.user as any).role || "",
    deletedAt: new Date(),
    creditReversal,
    invoiceSnapshot: invoice,
  });
  await retireInvoicePaymentLink(invoice);
  await Promise.all([
    CreditLedger.deleteMany({ invoice: invoice._id }),
    Invoice.findByIdAndDelete(invoice._id),
  ]);
  await recordActivity({
    actor: (session.user as any).id,
    targetUser: invoice.student?.toString?.() || String(invoice.student || ""),
    type: "fees.invoice.deleted",
    label: `Deleted invoice ${invoice.invoiceNumber}`,
    entityType: "Invoice",
    entityId: invoice._id.toString(),
    metadata: {
      invoiceNumber: invoice.invoiceNumber,
      invoiceType: invoice.type,
      status: invoice.status,
      amount: invoice.totalAmount,
      credits: invoice.credits || 0,
      deleteReason,
      creditReversal,
      source: "manual_admin",
    },
  });
  revalidatePath("/fees/invoices");
  revalidatePath("/fees/student-fees");
  revalidatePath("/fees");
  redirect(`${returnPath}delete=deleted`);
}

async function sendInvoiceToStudent(formData: FormData) {
  "use server";
  const session = await requireFeesAccess("invoice", "invoices");
  if (!session) throw new Error("Forbidden");
  await dbConnect();
  const invoiceId = String(formData.get("invoice") || "");
  const returnStudent = String(formData.get("studentFilter") || "");
  const returnPath = `/fees/invoices${returnStudent ? `?student=${encodeURIComponent(returnStudent)}&` : "?"}`;
  const invoice: any = await Invoice.findById(invoiceId).populate("student plan").lean();
  if (!invoice?.student?._id) redirect(`${returnPath}send=failed`);
  if (!invoice.student.email) {
    await Invoice.findByIdAndUpdate(invoice._id, { lastEmailStatus: "missing_email", lastSentAt: new Date(), lastSentTo: "" });
    revalidatePath("/fees/invoices");
    redirect(`${returnPath}send=missing_email`);
  }
  const invoiceUrl = await createPublicInvoiceUrl(invoice._id.toString());
  const parentEmail = String(invoice.student.parentEmail || "").trim();
  const invoiceSends = resolveAudienceEmails<{
    to: string;
    subject: string;
    message: string;
    htmlBody?: string;
    metadata: Record<string, unknown>;
  }>({
    to: invoice.student.email,
    subject: `Invoice ${invoice.invoiceNumber} from Envisions Chess Academy LLP`,
    message: [
      `Hello ${invoice.student.name},`,
      `Your invoice ${invoice.invoiceNumber} for ${invoice.title} is now available.`,
      `Total amount: ${invoiceAmountLabel(invoice)}.`,
      invoiceUrl ? `Download invoice: ${invoiceUrl}` : "Please log in to your student portal to download the invoice.",
    ].join("\n\n"),
    htmlBody: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033">
        <h2 style="color:#5a1372;margin:0 0 12px">Invoice ${invoice.invoiceNumber}</h2>
        <p>Hello ${invoice.student.name},</p>
        <p>Your invoice for <strong>${invoice.title}</strong> is now available.</p>
        <p><strong>Total amount:</strong> ${invoiceAmountLabel(invoice)}</p>
        ${invoiceUrl ? `<p><a href="${invoiceUrl}" style="display:inline-block;background:#5a1372;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700">Download Invoice PDF</a></p>` : "<p>Please log in to your student portal to download the invoice.</p>"}
        <p style="color:#64748b;font-size:13px">Envisions Chess Academy LLP</p>
      </div>
    `,
    metadata: {
      kind: "invoice",
      invoiceId: invoice._id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      studentId: invoice.student.username || invoice.student._id.toString(),
      studentObjectId: invoice.student._id.toString(),
      invoiceUrl,
      previewText: "Your academy invoice is ready.",
    },
  },
  parentEmail
    ? {
        to: parentEmail,
        subject: `Invoice ${invoice.invoiceNumber} for ${invoice.student.name}`,
        message: [
          `Hello ${invoice.student.parentName || "Parent"},`,
          `Invoice ${invoice.invoiceNumber} for ${invoice.student.name} is now available.`,
          `Total amount: ${invoiceAmountLabel(invoice)}.`,
          invoiceUrl ? `Download invoice: ${invoiceUrl}` : "Please ask the student to log in to the portal to download the invoice.",
        ].join("\n\n"),
        metadata: {
          kind: "invoice_parent",
          invoiceId: invoice._id.toString(),
          invoiceNumber: invoice.invoiceNumber,
          studentObjectId: invoice.student._id.toString(),
          invoiceUrl,
          previewText: "A student fee invoice is ready.",
        },
      }
    : null,
  );
  const deliveries = await Promise.all(invoiceSends.map((send) => sendAutomationEmail(send)));
  // With one inbox per family the parent copy is the only send, so the first
  // result is the one whose status the admin sees.
  const delivery = deliveries[0];
  const status = delivery.delivered ? "sent" : delivery.skipped ? "not_configured" : "failed";
  const finalStatus = deliveries.length > 1 && deliveries.every((result) => result.delivered) ? "sent_with_parent" : status;
  const deliveredTo = invoiceSends.filter((_, index) => deliveries[index]?.delivered).map((send) => send.to);
  await Invoice.findByIdAndUpdate(invoice._id, {
    lastSentAt: new Date(),
    lastSentTo: deliveredTo.join(", ") || invoice.student.email,
    lastEmailStatus: status,
  });
  await recordActivity({
    actor: (session.user as any).id,
    targetUser: invoice.student._id.toString(),
    type: "fees.invoice.emailed",
    label: `Sent invoice ${invoice.invoiceNumber} to ${invoice.student.email}`,
    entityType: "Invoice",
    entityId: invoice._id.toString(),
    metadata: { invoiceNumber: invoice.invoiceNumber, email: invoice.student.email, parentEmail, status: finalStatus, source: "manual_admin" },
  });
  if (delivery.delivered) {
    await Notification.create({
      user: invoice.student._id,
      type: "invoice.sent",
      title: "Invoice emailed",
      message: `${invoice.invoiceNumber} has been emailed to ${invoice.student.email}.`,
      metadata: { invoice: invoice._id.toString(), email: invoice.student.email },
    });
  }
  revalidatePath("/fees/invoices");
  redirect(`${returnPath}send=${finalStatus}`);
}

async function getInvoicePayLink(invoiceId: string): Promise<{ url?: string; kind?: "razorpay" | "upi"; error?: string }> {
  "use server";
  const session = await requireFeesAccess("invoice", "invoices");
  if (!session) return { error: "You do not have access to invoices." };
  const result = await invoicePaymentLink(String(invoiceId || ""));
  if (!result.ok) return { error: result.error };
  await recordActivity({
    actor: (session.user as any).id,
    type: "fees.invoice.pay_link_copied",
    label: "Copied an invoice pay link",
    entityType: "Invoice",
    entityId: String(invoiceId),
    metadata: { url: result.url, kind: result.kind },
  });
  return { url: result.url, kind: result.kind };
}

async function sendInvoiceWhatsApp(formData: FormData) {
  "use server";
  const session = await requireFeesAccess("invoice", "invoices");
  if (!session) throw new Error("Forbidden");
  await dbConnect();
  const invoiceId = String(formData.get("invoice") || "");
  const returnStudent = String(formData.get("studentFilter") || "");
  const returnPath = `/fees/invoices${returnStudent ? `?student=${encodeURIComponent(returnStudent)}&` : "?"}`;
  const invoice: any = await Invoice.findById(invoiceId).populate("student plan").lean();
  if (!invoice?.student?._id) redirect(`${returnPath}whatsapp=failed`);
  const invoiceUrl = await createPublicInvoiceUrl(invoice._id.toString());
  const message = String(formData.get("message") || invoiceReminderMessage(invoice, invoiceUrl)).trim().slice(0, 4000);
  const notificationKind = String(formData.get("notificationKind") || "invoice");
  const delivery = await sendWhatsAppReminder({
    to: invoice.student.phone,
    countryCode: invoice.student.countryCode,
    message,
    templateText: invoice.student.name || "Student",
    metadata: {
      kind: `invoice_whatsapp_${notificationKind}`,
      invoiceId: invoice._id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      studentId: invoice.student.username || invoice.student._id.toString(),
      invoiceUrl,
    },
  });
  await recordActivity({
    actor: (session.user as any).id,
    targetUser: invoice.student._id.toString(),
    type: "fees.invoice.whatsapp_sent",
    label: `Sent WhatsApp ${notificationKind} notification for invoice ${invoice.invoiceNumber}`,
    entityType: "Invoice",
    entityId: invoice._id.toString(),
    metadata: { invoiceNumber: invoice.invoiceNumber, notificationKind, status: whatsappStatus(delivery), source: "manual_admin" },
  });
  redirect(`${returnPath}whatsapp=${whatsappStatus(delivery)}${whatsappErrorParam(delivery)}`);
}

function queryValue(params: Record<string, string | string[] | undefined>, key: string) {
  const raw = params[key];
  return typeof raw === "string" ? raw : "";
}

function statusTone(status: string) {
  if (status === "paid") return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (status === "cancelled") return "bg-rose-50 text-rose-700 ring-rose-200";
  if (status === "overdue") return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-slate-100 text-slate-700 ring-slate-200";
}

function emailStatusCopy(status?: string) {
  if (status === "sent") return "Emailed";
  if (status === "not_configured") return "Email not configured";
  if (status === "missing_email") return "No student email";
  if (status === "failed") return "Email failed";
  if (status === "skipped") return "Email skipped";
  return "Not emailed";
}

function sendBanner(status: string) {
  if (status === "sent") return { tone: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: CheckCircle2, text: "Invoice email sent to the student." };
  if (status === "sent_with_parent") return { tone: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: CheckCircle2, text: "Invoice email sent to the student and parent." };
  if (status === "not_configured") return { tone: "border-amber-200 bg-amber-50 text-amber-800", icon: MailWarning, text: "Invoice was not emailed because EMAIL_AUTOMATION_WEBHOOK_URL is not configured." };
  if (status === "missing_email") return { tone: "border-amber-200 bg-amber-50 text-amber-800", icon: MailWarning, text: "Invoice was not emailed because the student does not have an email address." };
  if (status === "failed") return { tone: "border-rose-200 bg-rose-50 text-rose-800", icon: AlertCircle, text: "Invoice email failed. Please check the email automation webhook." };
  return null;
}

function whatsappBanner(status: string, error = "") {
  if (status === "sent") return { tone: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: MessageCircle, text: "WhatsApp test reminder sent to the configured test number." };
  if (status === "not_configured") return { tone: "border-amber-200 bg-amber-50 text-amber-800", icon: MailWarning, text: "WhatsApp test was not sent because WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, or WHATSAPP_TEST_RECIPIENT is missing." };
  if (status === "failed") return { tone: "border-rose-200 bg-rose-50 text-rose-800", icon: AlertCircle, text: error ? `WhatsApp test failed: ${error}` : "WhatsApp test failed. Check the Meta token, phone number ID, template name, and recipient allowlist." };
  return null;
}

function paymentBanner(status: string) {
  if (status === "paid") return { tone: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: CheckCircle2, text: "Invoice marked as paid successfully." };
  if (status === "already-paid") return { tone: "border-amber-200 bg-amber-50 text-amber-900", icon: AlertCircle, text: "Not recorded: this invoice is already marked as paid." };
  if (status === "amount-mismatch") return { tone: "border-rose-200 bg-rose-50 text-rose-800", icon: AlertCircle, text: "Payment transactions must exactly match the invoice amount." };
  if (status === "reused-reference") return { tone: "border-amber-200 bg-amber-50 text-amber-900", icon: AlertCircle, text: "Not recorded: that reference number is already on another paid invoice. Check the bank statement, then tick the confirmation in the payment window to record it anyway." };
  return null;
}

function deleteBanner(status: string) {
  if (status === "deleted") return { tone: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: CheckCircle2, text: "Invoice deleted successfully." };
  if (status === "missing") return { tone: "border-amber-200 bg-amber-50 text-amber-900", icon: MailWarning, text: "That invoice was already removed." };
  if (status === "reason-required") return { tone: "border-rose-200 bg-rose-50 text-rose-800", icon: AlertCircle, text: "Please enter a reason before deleting an invoice." };
  return null;
}

function issueDateBanner(status: string) {
  if (status === "updated") return { tone: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: CheckCircle2, text: "Invoice issue date updated successfully." };
  if (status === "invalid") return { tone: "border-rose-200 bg-rose-50 text-rose-800", icon: AlertCircle, text: "Please enter a valid issue date." };
  if (status === "missing") return { tone: "border-amber-200 bg-amber-50 text-amber-900", icon: MailWarning, text: "That invoice could not be found." };
  return null;
}

function invoiceTypeLabel(type: string) {
  if (type === "credits") return "Credit Plan Invoice";
  if (type === "monthly") return "Monthly Plan Invoice";
  return "Custom Invoice";
}

function invoiceModeLabel(mode: string) {
  if (mode === "included") return "GST Included";
  if (mode === "excluded") return "GST Excluded";
  return "Non-GST";
}

function isGstInvoice(invoice: any) {
  return invoice?.invoiceMode === "included" || invoice?.invoiceMode === "excluded";
}

/** Says at a glance whether this is a GST or a non-GST invoice, with the rate and tax for GST ones. */
function GstBadge({ invoice }: { invoice: any }) {
  if (isExportInvoice(invoice)) {
    return <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-700 ring-1 ring-sky-200">Export • LUT • {invoice.exportSupply.currency}</span>;
  }
  if (!isGstInvoice(invoice)) {
    return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 ring-1 ring-slate-200">Non-GST invoice</span>;
  }
  const rate = Number(invoice.gstPercentage || 0);
  return (
    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
      GST invoice{rate ? ` • ${rate}%` : ""}
    </span>
  );
}

function invoiceFilterLabel(value: string) {
  if (value === "cancelled") return "Cancelled";
  if (value === "paid") return "Paid";
  if (value === "due") return "Due";
  if (value === "upcoming") return "Upcoming";
  return "All";
}

function endOfDay(value: Date) {
  const next = new Date(value);
  next.setHours(23, 59, 59, 999);
  return next;
}

function invoiceMatchesStatus(invoice: any, filter: string, now = new Date()) {
  if (!filter || filter === "all") return true;
  const status = String(invoice.status || "").toLowerCase();
  const dueDate = invoice.dueDate ? new Date(invoice.dueDate) : null;
  const todayEnd = endOfDay(now).getTime();
  const dueTime = dueDate ? endOfDay(dueDate).getTime() : null;
  if (filter === "cancelled") return status === "cancelled";
  if (filter === "paid") return status === "paid";
  if (filter === "due") return status !== "paid" && status !== "cancelled" && (!dueDate || dueTime === null || dueTime <= todayEnd || status === "overdue");
  if (filter === "upcoming") return status !== "paid" && status !== "cancelled" && dueTime !== null && dueTime > todayEnd;
  return true;
}

function pageHref(page: number, selectedStudent: string, status: string) {
  const params = new URLSearchParams();
  if (selectedStudent) params.set("student", selectedStudent);
  if (status && status !== "all") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/fees/invoices${query ? `?${query}` : ""}`;
}

function IconAction({
  href,
  title,
  icon,
  tone = "neutral",
  download,
}: {
  href: string;
  title: string;
  icon: React.ReactNode;
  tone?: "neutral" | "brand";
  download?: boolean;
}) {
  return (
    <a
      href={href}
      target={download ? undefined : "_blank"}
      download={download}
      title={title}
      aria-label={title}
      className={`grid h-8 w-8 place-items-center rounded-lg border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${tone === "brand" ? "border-brand/20 text-brand hover:bg-brand-50" : "border-slate-200 text-slate-600 hover:border-brand/30 hover:text-brand"}`}
    >
      {icon}
    </a>
  );
}

function MiniMetric({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
        <span className="text-brand">{icon}</span>
        {label}
      </div>
      <div className="mt-1 text-lg font-bold text-slate-950">{value}</div>
    </div>
  );
}

export default async function FeeInvoicesPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = (session?.user as any)?.id;
  if (!userId) redirectToLogin();
  const permissions = await getFeaturePermissionState("invoices", session!.user as any, ["view", "invoice", "edit", "payment", "credit", "export"]);
  if (!permissions.view) redirect("/dashboard");
  const manager = isFeesManager(role);
  await dbConnect();
  await ensureMonthlyInvoices();
  const params = searchParams ? await searchParams : {};
  const selectedStudent = queryValue(params, "student");
  const selectedStatus = queryValue(params, "status") || "all";
  const highlightedInvoice = queryValue(params, "highlight");
  const currentPage = Math.max(1, Number(queryValue(params, "page") || 1) || 1);
  const perPage = 10;
  const todayEnd = endOfDay(new Date());
  const statusFilter =
    selectedStatus === "cancelled"
      ? { status: "cancelled" }
      : selectedStatus === "paid"
        ? { status: "paid" }
        : selectedStatus === "due"
          ? { status: { $nin: ["paid", "cancelled"] }, $or: [{ dueDate: { $lte: todayEnd } }, { status: "overdue" }] }
          : selectedStatus === "upcoming"
            ? { status: { $nin: ["paid", "cancelled"] }, dueDate: { $gt: todayEnd } }
            : {};
  const scopeFilter: any = manager
    ? selectedStudent ? { student: selectedStudent } : {}
    : { student: userId };
  const invoiceFilter = { ...scopeFilter, ...statusFilter };
  const invoiceLimit = selectedStudent || selectedStatus !== "all" ? 1000 : 500;
  const [invoices, scopedStatuses, deletedInvoiceCount, students] = await Promise.all([
    // The list, the page count and the total need only these fields; the ten
    // rows on screen are loaded in full below. Reading every invoice whole
    // made "All" and "Paid" take ~4 s on prod (2026-12-03).
    Invoice.find(invoiceFilter).select("_id status dueDate totalAmount").sort(selectedStatus === "paid" ? { paidAt: -1, createdAt: -1 } : { createdAt: -1 }).limit(invoiceLimit).lean(),
    Invoice.find(scopeFilter, { status: 1, dueDate: 1 }).lean(),
    manager ? DeletedInvoice.countDocuments(scopeFilter) : Promise.resolve(0),
    manager ? User.find({ role: "student" }).select("name username").sort({ name: 1 }).lean() : Promise.resolve([]),
  ]);
  const sendStatus = queryValue(params, "send");
  const banner = sendBanner(sendStatus);
  const paidBanner = paymentBanner(queryValue(params, "payment"));
  const deletedBanner = deleteBanner(queryValue(params, "delete"));
  const issueDateUpdateBanner = issueDateBanner(queryValue(params, "issueDate"));
  const waBanner = whatsappBanner(queryValue(params, "whatsapp"), queryValue(params, "waError"));
  const filteredInvoices = invoices.filter((invoice: any) => invoiceMatchesStatus(invoice, selectedStatus));
  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / perPage));
  const safePage = Math.min(currentPage, totalPages);
  const pageIds = filteredInvoices.slice((safePage - 1) * perPage, safePage * perPage).map((invoice: any) => String(invoice._id));
  // The rows show only the student's name and username: not the whole account.
  const pageDocs: any[] = pageIds.length
    ? await Invoice.find({ _id: { $in: pageIds } }).populate("student", "name username").populate("plan").lean()
    : [];
  const pageDocById = new Map(pageDocs.map((invoice: any) => [String(invoice._id), invoice]));
  const pageInvoices = pageIds.map((id) => pageDocById.get(id)).filter(Boolean);
  const allCount = scopedStatuses.length;
  const paidCount = scopedStatuses.filter((invoice: any) => invoice.status === "paid").length;
  const dueCount = scopedStatuses.filter((invoice: any) => invoiceMatchesStatus(invoice, "due")).length;
  const upcomingCount = scopedStatuses.filter((invoice: any) => invoiceMatchesStatus(invoice, "upcoming")).length;
  const cancelledCount = scopedStatuses.filter((invoice: any) => invoice.status === "cancelled").length;
  const totalValue = filteredInvoices.reduce((sum: number, invoice: any) => sum + Number(invoice.totalAmount || 0), 0);

  return (
    <div className="space-y-4 text-slate-950">
      <section className="rounded-xl border border-brand/10 bg-white p-4 shadow-sm shadow-brand-900/5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-brand/10 text-brand"><Receipt size={18} /></span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand/70">Billing workspace</p>
              <h1 className="text-2xl font-semibold text-slate-950">Fee Invoices</h1>
              <p className="mt-1 text-sm text-slate-500">Filter, send, and reconcile invoices.</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
          {permissions.invoice && (
            <a href="/fees/invoices/new" className="inline-flex h-auto min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-sm font-bold text-white shadow-sm shadow-brand-900/20 transition hover:bg-brand-700">
              <Plus size={16} /> Create invoice
            </a>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            <MiniMetric label="Total Value" value={formatINR(totalValue)} icon={<IndianRupee size={15} />} />
            <MiniMetric label="Due" value={dueCount} icon={<Clock3 size={15} />} />
            <MiniMetric label="Paid" value={paidCount} icon={<CheckCircle2 size={15} />} />
          </div>
          </div>
        </div>
      </section>

      {banner && (
        <div className={`mb-4 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold ${banner.tone}`}>
          <banner.icon size={18} />
          {banner.text}
        </div>
      )}
      {paidBanner && (
        <div className={`mb-4 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold ${paidBanner.tone}`}>
          <paidBanner.icon size={18} />
          {paidBanner.text}
        </div>
      )}
      {deletedBanner && (
        <div className={`mb-4 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold ${deletedBanner.tone}`}>
          <deletedBanner.icon size={18} />
          {deletedBanner.text}
        </div>
      )}
      {issueDateUpdateBanner && (
        <div className={`mb-4 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold ${issueDateUpdateBanner.tone}`}>
          <issueDateUpdateBanner.icon size={18} />
          {issueDateUpdateBanner.text}
        </div>
      )}
      {waBanner && (
        <div className={`mb-4 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold ${waBanner.tone}`}>
          <waBanner.icon size={18} />
          {waBanner.text}
        </div>
      )}

      {permissions.invoice && (
        <a href="/fees/reminders" className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 shadow-sm transition hover:border-amber-300 hover:bg-amber-100">
          <span className="flex items-center gap-2"><MailWarning size={16} className="text-amber-700" /> <b>Bulk reminders</b> <span className="hidden text-amber-800 sm:inline">Send invoice emails through the active workflow.</span></span>
          <span className="inline-flex items-center gap-1.5 font-semibold"><Send size={14} /> Open Fee Reminders</span>
        </a>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm shadow-brand-900/5">
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Invoice List</h2>
            <p className="mt-1 text-sm text-slate-500">
              Showing {pageInvoices.length ? (safePage - 1) * perPage + 1 : 0}-{Math.min(safePage * perPage, filteredInvoices.length)} of {filteredInvoices.length} {invoiceFilterLabel(selectedStatus).toLowerCase()} invoices.
            </p>
          </div>
          <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto] xl:min-w-[680px]">
            {manager && (
              <select name="student" defaultValue={selectedStudent} className="input h-10">
                <option value="">All students</option>
                {students.map((student: any) => <option key={student._id.toString()} value={student._id.toString()}>{student.name}{student.username ? ` (${student.username})` : ""}</option>)}
              </select>
            )}
            {!manager && <input type="hidden" name="student" value={selectedStudent} />}
            <select name="status" defaultValue={selectedStatus} className="input h-10">
              <option value="all">All invoices</option>
              <option value="paid">Paid</option>
              <option value="due">Due / overdue</option>
              <option value="upcoming">Upcoming</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <button className="btn-primary h-10">Apply</button>
          </form>
        </div>

        <div className="mb-2 grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {[
            { id: "all", label: "All", count: allCount },
            { id: "due", label: "Due", count: dueCount },
            { id: "upcoming", label: "Upcoming", count: upcomingCount },
            { id: "paid", label: "Paid", count: paidCount },
            { id: "cancelled", label: "Cancelled", count: cancelledCount },
          ].map((item) => (
            <a
              key={item.id}
              href={pageHref(1, selectedStudent, item.id)}
              className={`rounded-lg border px-3 py-2 text-sm transition hover:-translate-y-0.5 hover:shadow-md ${selectedStatus === item.id || (!selectedStatus && item.id === "all") ? "border-brand bg-brand-50 text-brand shadow-sm" : "border-slate-200 bg-slate-50 text-slate-700 hover:border-brand/30"}`}
            >
              <span className="font-semibold">{item.label}</span>
              <span className="float-right font-black">{item.count}</span>
            </a>
          ))}
        </div>

        {manager && (
          <div className="mb-4 flex justify-end">
            <a
              href="/fees/deleted-invoices"
              className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 size={13} />
              Deleted invoices
              <span className="font-black">{deletedInvoiceCount}</span>
            </a>
          </div>
        )}

        {filteredInvoices.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-white text-brand shadow-sm"><FileText size={22} /></div>
            <h3 className="mt-4 text-sm font-bold text-slate-950">No invoices found</h3>
            <p className="mt-1 text-sm text-slate-500">Try a different status or student filter.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {pageInvoices.map((invoice: any) => {
              const invoiceId = invoice._id.toString();
              const pdfHref = `/api/fees/invoices/${invoiceId}/pdf`;
              const emailStatus = String(invoice.lastEmailStatus || "");
              return (
                <article key={invoiceId} className={`rounded-xl border bg-white px-3 py-2.5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md hover:shadow-brand-900/10 ${highlightedInvoice === invoiceId ? "border-emerald-300 ring-2 ring-emerald-100" : "border-slate-200"}`}>
                  <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-950">{invoice.invoiceNumber}</h3>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${statusTone(invoice.status)}`}>{invoice.status}</span>
                        <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-bold text-brand">{invoiceTypeLabel(invoice.type)}</span>
                        <GstBadge invoice={invoice} />
                        {Array.isArray(invoice.paymentTransactions) && invoice.paymentTransactions.length > 0 && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{invoice.paymentTransactions.length} payments</span>}
                      </div>
                      <div className="mt-1 grid gap-x-4 gap-y-1 text-xs text-slate-500 md:grid-cols-[1.2fr_1fr_0.8fr_1fr_1fr]">
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-950">{invoice.title}</span>
                          {manager && <span className="block truncate">{invoice.student?.name || "-"} {invoice.student?.username ? `• ${invoice.student.username}` : ""}</span>}
                        </div>
                        <div className="truncate"><span className="font-semibold text-slate-700">Plan:</span> {invoice.plan?.name || "-"}</div>
                        <div className="truncate">
                          <span className="font-semibold text-slate-700">Tax:</span>{" "}
                          {isExportInvoice(invoice)
                            ? <span className="font-semibold text-sky-700">Zero-rated (LUT) • {invoice.exportSupply.country}</span>
                            : isGstInvoice(invoice)
                            ? <span className="font-semibold text-emerald-700">{invoiceModeLabel(invoice.invoiceMode)} • GST {formatINR(invoice.gstAmount || 0)}</span>
                            : <span className="font-semibold text-slate-600">Non-GST</span>}
                        </div>
                        <div><span className="font-semibold text-slate-700">Issued:</span> {new Date(invoice.issueDate || invoice.createdAt).toLocaleDateString("en-IN")} <span className="mx-1">•</span> <span className="font-semibold text-slate-700">Due:</span> {new Date(invoice.dueDate).toLocaleDateString("en-IN")}</div>
                        <div className="flex items-center gap-1.5">
                          {emailStatus === "sent" ? <MailCheck size={14} className="text-emerald-600" /> : <MailWarning size={14} className="text-amber-600" />}
                          <span>{emailStatusCopy(emailStatus)}</span>
                          {invoiceReferences(invoice).length > 0 && <span className="truncate">• Ref {invoiceReferences(invoice).join(", ")}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                      <div className="mr-1 min-w-28 rounded-lg bg-slate-50 px-3 py-2 text-right">
                        <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Total</div>
                        <div className="text-sm font-black text-slate-950">{invoiceAmountLabel(invoice)}</div>
                        {isExportInvoice(invoice) ? <div className="text-[10px] font-semibold text-slate-500">{formatINR(invoice.totalAmount)}</div> : null}
                      </div>
                      <IconAction href={pdfHref} title="View invoice" icon={<Eye size={14} />} tone="brand" />
                      <IconAction href={pdfHref} title="Download PDF" icon={<Download size={14} />} download />
                      <IconAction href={pdfHref} title="Print invoice" icon={<Printer size={14} />} />
                      {!manager && invoice.status !== "paid" && invoice.status !== "cancelled" && (isExportInvoice(invoice)
                        ? <a href={`/api/fees/invoices/${invoiceId}/pay`} className="inline-flex h-8 items-center rounded-lg bg-brand px-3 text-xs font-bold text-white shadow-sm hover:bg-brand-700">Pay {invoiceAmountLabel(invoice)}</a>
                        : collectsThroughRazorpay(invoice)
                        ? <PayButton invoiceId={invoiceId} label="Pay" />
                        : upiPayPageUrl(invoiceId) && <a href={upiPayPageUrl(invoiceId)} className="inline-flex h-8 items-center rounded-lg bg-brand px-3 text-xs font-bold text-white shadow-sm hover:bg-brand-700">Pay by UPI</a>)}
                      {manager && permissions.invoice && (
                        <form action={sendInvoiceToStudent}>
                          <input type="hidden" name="invoice" value={invoiceId} />
                          <input type="hidden" name="studentFilter" value={selectedStudent} />
                          <button title="Send to student" aria-label="Send invoice to student" className="grid h-8 w-8 place-items-center rounded-lg border border-brand/20 bg-brand text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-brand-700 hover:shadow-md"><Send size={14} /></button>
                        </form>
                      )}
                      {manager && permissions.invoice && ["unpaid", "overdue"].includes(invoice.status) && invoice.totalAmount > 0 && (
                        <CopyPayLinkButton invoiceId={invoiceId} invoiceNumber={invoice.invoiceNumber || ""} action={getInvoicePayLink} />
                      )}
                      {manager && permissions.invoice && (
                        <SendInvoiceWhatsAppButton invoiceId={invoiceId} invoiceNumber={invoice.invoiceNumber || ""} studentFilter={selectedStudent} defaultMessage={invoiceReminderMessage(invoice, "")} action={sendInvoiceWhatsApp} />
                      )}
                      {manager && permissions.edit && invoice.status !== "cancelled" && (
                        <details className="text-xs">
                          <summary className="cursor-pointer text-brand">Session package</summary>
                          <form action={updateInvoiceSessionCoverage} className="mt-2 space-y-2">
                            <input type="hidden" name="invoice" value={invoiceId} />
                            <label className="block">Purchased sessions
                              <input name="coverageSessions" type="number" min={1} max={1000} step={1} required defaultValue={invoice.coverageSessions || invoice.credits || ""} className="input mt-1 w-24" />
                            </label>
                            <p className="max-w-56 text-slate-500">Profitability counts only completed sessions. Payment and class credits stay unchanged.</p>
                            <button type="submit" className="btn-outline">Save sessions</button>
                          </form>
                        </details>
                      )}
                      {manager && permissions.edit && (
                        <UpdateIssueDateButton
                          invoiceId={invoiceId}
                          invoiceNumber={invoice.invoiceNumber || ""}
                          studentFilter={selectedStudent}
                          currentIssueDate={invoice.issueDate ? new Date(invoice.issueDate).toISOString() : invoice.createdAt ? new Date(invoice.createdAt).toISOString() : ""}
                          dueDate={invoice.dueDate ? new Date(invoice.dueDate).toISOString() : ""}
                          action={updateInvoiceDates}
                        />
                      )}
                      {manager && permissions.payment && (invoice.type !== "credits" || permissions.credit) && invoice.status !== "paid" && invoice.status !== "cancelled" && (
                        <InvoicePaymentModal
                          invoiceId={invoiceId}
                          amount={invoice.amount || 0}
                          lateFee={invoice.lateFee || 0}
                          totalAmount={invoice.totalAmount || 0}
                          invoiceMode={invoice.invoiceMode || "non_gst"}
                          gstPercentage={invoice.gstPercentage || 0}
                          existingDiscount={invoice.discountAmount || 0}
                          canKeepDiscount={Boolean(invoice.assignment) && (invoice.type === "monthly" || invoice.type === "credits")}
                          studentFilter={selectedStudent}
                          action={markInvoicePaid}
                        />
                      )}
                      {manager && permissions.edit && invoice.status !== "cancelled" && (
                        <form action={cancelInvoice}>
                          <input type="hidden" name="invoice" value={invoiceId} />
                          <button title="Cancel invoice" aria-label="Cancel invoice" className="grid h-8 w-8 place-items-center rounded-lg border border-amber-200 bg-white text-amber-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-50 hover:shadow-md"><XCircle size={14} /></button>
                        </form>
                      )}
                      {manager && permissions.edit && (invoice.type !== "credits" || invoice.status !== "paid" || permissions.credit) && (
                        <DeleteInvoiceButton
                          invoiceId={invoiceId}
                          invoiceNumber={invoice.invoiceNumber || ""}
                          studentFilter={selectedStudent}
                          totalAmount={invoice.totalAmount || 0}
                          credits={invoice.credits || 0}
                          invoiceType={invoice.type}
                          action={deleteInvoice}
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {filteredInvoices.length > perPage && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">Page {safePage} of {totalPages}</p>
            <div className="flex items-center gap-2">
              <a
                href={pageHref(Math.max(1, safePage - 1), selectedStudent, selectedStatus)}
                aria-disabled={safePage <= 1}
                className={`grid h-9 w-9 place-items-center rounded-lg border text-slate-700 transition ${safePage <= 1 ? "pointer-events-none border-slate-200 bg-slate-50 opacity-50" : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-brand/30 hover:text-brand"}`}
              >
                <ChevronLeft size={16} />
              </a>
              {Array.from({ length: totalPages }).slice(Math.max(0, safePage - 3), Math.min(totalPages, safePage + 2)).map((_, index, pages) => {
                const first = Math.max(1, safePage - 2);
                const page = first + index;
                return (
                  <a key={page} href={pageHref(page, selectedStudent, selectedStatus)} className={`grid h-9 min-w-9 place-items-center rounded-lg border px-3 text-sm font-bold transition ${page === safePage ? "border-brand bg-brand text-white" : "border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-brand/30 hover:text-brand"}`}>
                    {page}
                  </a>
                );
              })}
              <a
                href={pageHref(Math.min(totalPages, safePage + 1), selectedStudent, selectedStatus)}
                aria-disabled={safePage >= totalPages}
                className={`grid h-9 w-9 place-items-center rounded-lg border text-slate-700 transition ${safePage >= totalPages ? "pointer-events-none border-slate-200 bg-slate-50 opacity-50" : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-brand/30 hover:text-brand"}`}
              >
                <ChevronRight size={16} />
              </a>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
