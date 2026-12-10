import { redirectToLogin } from "@/lib/redirectToLogin";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { createInvoice, getAcademySettings, invoiceBreakup, markInvoicePaid } from "@/lib/fees";
import { formatForeign, inrPaiseFor, isExportCurrency, type ExportSupply } from "@/lib/exportInvoice";
import { afterManualInvoicePayment } from "@/lib/invoicePaidFollowUp";
import { FeeAssignment, FeePlan, Invoice } from "@/models/Fee";
import { User } from "@/models/User";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ArrowLeft, MailWarning, Send } from "lucide-react";
import { InvoiceCreationForm, type CreateInvoiceResult, type CreatedInvoiceSummary } from "@/components/fees/InvoiceCreationForm";
import { canAccessFeature, getFeaturePermissionState } from "@/lib/featureAccess";
import { isFeesManager, requireFeesAccess } from "@/lib/feesAccess";
import { findReusedReferences } from "@/lib/paymentReferenceReuse";

export const dynamic = "force-dynamic";

function paise(value: FormDataEntryValue | null) {
  return Math.round(Number(value || 0) * 100);
}

function queryValue(params: Record<string, string | string[] | undefined>, key: string) {
  const raw = params[key];
  return typeof raw === "string" ? raw : "";
}

function createdInvoiceSummary(invoice: any, alreadyCreated = false): CreatedInvoiceSummary {
  return {
    id: invoice._id.toString(),
    invoiceNumber: invoice.invoiceNumber,
    title: invoice.title,
    totalAmount: Number(invoice.totalAmount || 0),
    invoiceMode: invoice.invoiceMode || "non_gst",
    createdAt: new Date(invoice.createdAt || Date.now()).toISOString(),
    studentId: String(invoice.student?._id || invoice.student || ""),
    studentName: invoice.student?.name || "",
    status: String(invoice.status || "unpaid"),
    alreadyCreated,
    ...(invoice.exportSupply?.currency
      ? { exportCurrency: String(invoice.exportSupply.currency), foreignAmount: Number(invoice.exportSupply.foreignAmount || 0) }
      : {}),
  };
}

const PAYMENT_MODES = ["upi", "bank_transfer", "cash", "other"] as const;

async function createManualInvoice(formData: FormData): Promise<CreateInvoiceResult> {
  "use server";
  const session = await requireFeesAccess("invoice", "invoices");
  if (!session) return { status: "error", error: "You do not have permission to create invoices." };
  await dbConnect();

  // The same submission arriving twice (double click, slow network retry)
  // gets back the invoice it already made.
  const creationKey = String(formData.get("creationKey") || "").trim().slice(0, 80);
  if (creationKey) {
    const existing: any = await Invoice.findOne({ creationKey }).lean();
    if (existing) return { status: "created", invoice: createdInvoiceSummary(existing, true) };
  }

  const studentId = String(formData.get("student") || "");
  const student: any = studentId ? await User.findOne({ _id: studentId, role: "student" }).select("_id name").lean().catch(() => null) : null;
  if (!student) return { status: "error", error: "Choose a student first." };

  const planId = String(formData.get("plan") || "");
  const plan: any = planId ? await FeePlan.findById(planId).lean().catch(() => null) : null;
  if (planId && !plan) return { status: "error", error: "That fee plan no longer exists. Pick another or create a custom invoice." };
  const invoiceType: "monthly" | "credits" | "manual" = plan ? plan.type : "manual";
  // Tied to the student's plan so the monthly system counts this month as billed.
  const planAssignment: any = plan && invoiceType === "monthly"
    ? await FeeAssignment.findOne({ student: student._id, plan: plan._id, type: "monthly" }).select("_id").lean()
    : null;

  const rawMode = String(formData.get("invoiceMode") || "non_gst");
  // Export under LUT: the amount arrives in the foreign currency and is saved
  // in INR at the entered rate; no GST. See lib/exportInvoice.ts.
  const isExport = rawMode === "export";
  let exportSupply: ExportSupply | undefined;
  let amount = paise(formData.get("amount"));
  if (isExport) {
    const currency = String(formData.get("currency") || "").toUpperCase();
    if (!isExportCurrency(currency)) return { status: "error", error: "Choose the currency the client paid in." };
    const exchangeRate = Number(formData.get("exchangeRate") || 0);
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0 || exchangeRate > 10000) return { status: "error", error: `Enter the exchange rate: rupees for 1 ${currency}.` };
    const foreignAmount = paise(formData.get("amount"));
    if (!Number.isFinite(foreignAmount) || foreignAmount <= 0) return { status: "error", error: "Enter an amount greater than zero." };
    const country = String(formData.get("country") || "").trim().slice(0, 80);
    if (!country) return { status: "error", error: "Enter the client's country. An export invoice must name it." };
    const settings: any = await getAcademySettings();
    const lutArn = String(formData.get("lutArn") || settings.lutArn || "").trim().slice(0, 40);
    if (!lutArn) return { status: "error", error: "Add the LUT ARN in Academy Setup before creating an export invoice." };
    exportSupply = {
      currency,
      foreignAmount,
      exchangeRate: Math.round(exchangeRate * 10000) / 10000,
      country,
      address: String(formData.get("clientAddress") || "").trim().slice(0, 300) || undefined,
      lutArn,
      lutFiledOn: lutArn === settings.lutArn ? settings.lutFiledOn || undefined : undefined,
    };
    amount = inrPaiseFor(foreignAmount, exportSupply.exchangeRate);
  }
  if (!Number.isFinite(amount) || amount <= 0) return { status: "error", error: "Enter an amount greater than zero." };
  const title = String(formData.get("title") || "").trim() || plan?.name || "Custom Invoice";
  const issueDate = new Date(String(formData.get("invoiceDate") || ""));
  const dueDate = new Date(String(formData.get("dueDate") || ""));
  if (Number.isNaN(issueDate.getTime()) || Number.isNaN(dueDate.getTime())) return { status: "error", error: "Enter a valid invoice date and due date." };
  if (dueDate < issueDate) return { status: "error", error: "The due date cannot be before the invoice date." };
  const coverageMonths = invoiceType === "manual" ? Number(formData.get("coverageMonths") || 1) : undefined;
  const coverageSessions = invoiceType === "manual" && formData.get("coverageSessions")
    ? Number(formData.get("coverageSessions")) : undefined;
  if (coverageSessions !== undefined && !(Number.isInteger(coverageSessions) && coverageSessions >= 1 && coverageSessions <= 1000)) {
    return { status: "error", error: "Sessions covered must be a whole number from 1 to 1000." };
  }
  if (coverageMonths !== undefined && !(Number.isInteger(coverageMonths) && coverageMonths >= 1 && coverageMonths <= 36)) {
    return { status: "error", error: "Months covered must be a whole number from 1 to 36." };
  }
  const invoiceMode: "included" | "excluded" | "non_gst" = !isExport && (rawMode === "included" || rawMode === "excluded") ? rawMode : "non_gst";
  const gstPercentage = invoiceMode === "non_gst" ? 0 : Number(formData.get("gstPercentage") || 0);
  if (invoiceMode !== "non_gst" && (!Number.isFinite(gstPercentage) || gstPercentage <= 0 || gstPercentage > 100)) {
    return { status: "error", error: "Enter a GST rate between 0 and 100, or choose No GST." };
  }

  // "Already paid" records the full total as one payment right after creating.
  const markPaid = String(formData.get("markPaid") || "") === "1";
  const rawPaymentMode = String(formData.get("paymentMode") || "");
  const paymentMode = (PAYMENT_MODES as readonly string[]).includes(rawPaymentMode) ? (rawPaymentMode as (typeof PAYMENT_MODES)[number]) : "other";
  const paidAt = new Date(String(formData.get("paidDate") || ""));
  const notifyFamily = String(formData.get("notifyFamily") || "") === "1";
  if (markPaid) {
    if (!(await canAccessFeature("invoices", session.user as any, "payment"))) return { status: "error", error: "You do not have permission to record payments. Untick Already paid to create the invoice unpaid." };
    if (invoiceType === "credits" && !(await canAccessFeature("invoices", session.user as any, "credit"))) return { status: "error", error: "You do not have permission to record payments on credit invoices." };
    if (Number.isNaN(paidAt.getTime())) return { status: "error", error: "Enter the date the payment was received." };
    if (paidAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) return { status: "error", error: "The payment date cannot be in the future." };
  }

  // A matching invoice for the same student in the last day is almost always
  // an accidental repeat. Ask before making another one.
  if (String(formData.get("confirmDuplicate") || "") !== "1") {
    const expectedTotal = invoiceBreakup(amount, 0, {}, { gstMode: invoiceMode, gstPercentage }).totalAmount;
    const recent: any[] = await Invoice.find({
      student: student._id,
      status: { $ne: "cancelled" },
      totalAmount: expectedTotal,
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    }).sort({ createdAt: -1 }).limit(5).lean();
    if (recent.length) return { status: "duplicate", matches: recent.map((invoice) => createdInvoiceSummary(invoice)) };
  }

  try {
    const invoice: any = await createInvoice({
      student: student._id.toString(),
      plan: plan?._id?.toString(),
      ...(planAssignment ? { assignment: String(planAssignment._id) } : {}),
      type: invoiceType,
      title,
      amount,
      issueDate,
      dueDate,
      referenceNumber: String(formData.get("referenceNumber") || ""),
      credits: invoiceType === "credits" ? Number(plan?.credits || 0) : 0,
      coverageMonths,
      coverageSessions,
      notes: String(formData.get("notes") || "").trim(),
      invoiceMode,
      gstPercentage,
      creationKey: creationKey || undefined,
      exportSupply,
      activity: {
        actor: (session.user as any).id,
        source: "manual_admin",
        label: exportSupply
          ? `Created export (LUT) invoice for ${formatForeign(exportSupply.foreignAmount, exportSupply.currency)}`
          : `Created ${invoiceType === "manual" ? "custom" : invoiceType} invoice`,
      },
    });
    let paymentError = "";
    if (markPaid) {
      const transaction = {
        mode: paymentMode,
        amount: Number(invoice.totalAmount || 0),
        paidAt,
        referenceNumber: String(formData.get("paymentReference") || "").trim() || invoice.referenceNumber || undefined,
      };
      try {
        const reused = await findReusedReferences([transaction.referenceNumber || ""], { excludeInvoiceId: invoice._id.toString() });
        if (reused.length && String(formData.get("confirmReusedReference") || "") !== "1") {
          paymentError = `The invoice was created unpaid: reference ${reused[0].reference} is already on ${reused[0].invoiceNumber} (${reused[0].studentName}). Check the bank statement, then record the payment from the invoice list.`;
        } else {
          const label = reused.length
            ? `Recorded payment while creating ${invoice.invoiceNumber} with reference ${reused[0].reference}, already used on ${Array.from(new Set(reused.map((match) => match.invoiceNumber))).join(", ")} (confirmed as a separate payment)`
            : `Recorded payment while creating ${invoice.invoiceNumber}`;
          await markInvoicePaid(invoice._id.toString(), undefined, { actor: (session.user as any).id, source: "manual_admin", label }, [transaction], {}, { notifyStudent: notifyFamily });
          await afterManualInvoicePayment(invoice._id.toString(), [transaction], { notify: notifyFamily });
        }
      } catch (error) {
        console.error("Recording payment on a new invoice failed", error);
        paymentError = "The invoice was created, but the payment could not be recorded. Record it from the invoice list.";
      }
      revalidatePath("/fees/student-fees");
      revalidatePath("/fees");
    }
    revalidatePath("/fees/invoices");
    const saved: any = await Invoice.findById(invoice._id).lean();
    return { status: "created", invoice: { ...createdInvoiceSummary(saved || invoice), ...(paymentError ? { paymentError } : {}) } };
  } catch (error: any) {
    if (error?.code === 11000 && error?.keyPattern?.creationKey && creationKey) {
      const existing: any = await Invoice.findOne({ creationKey }).lean();
      if (existing) return { status: "created", invoice: createdInvoiceSummary(existing, true) };
    }
    console.error("Manual invoice creation failed", error);
    return { status: "error", error: "The invoice could not be created. Check the invoice list before trying again." };
  }
}

export default async function NewInvoicePage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await auth();
  const userId = (session?.user as any)?.id;
  if (!userId) redirectToLogin();
  const permissions = await getFeaturePermissionState("invoices", session!.user as any, ["view", "invoice", "payment", "credit"]);
  if (!permissions.view || !permissions.invoice || !isFeesManager((session!.user as any)?.role)) redirect("/fees/invoices");
  await dbConnect();
  const params = searchParams ? await searchParams : {};
  // The form lands on ?created= after saving, so the confirmation survives the
  // page refresh that follows the save.
  const createdInvoiceId = queryValue(params, "created");
  const [createdInvoiceDoc, students, plans, assignments, settings] = await Promise.all([
    /^[a-f0-9]{24}$/i.test(createdInvoiceId) ? Invoice.findById(createdInvoiceId).populate("student", "name").lean() : Promise.resolve(null),
    User.find({ role: "student" }, { name: 1, username: 1, isActive: 1, country: 1 }).sort({ name: 1 }).lean(),
    FeePlan.find({ isActive: true }).sort({ name: 1 }).lean(),
    FeeAssignment.find({}, { student: 1, plan: 1 }).lean(),
    getAcademySettings(),
  ]);
  const createdInvoice = createdInvoiceDoc ? createdInvoiceSummary(createdInvoiceDoc) : null;

  return (
    <div className="w-full space-y-4 text-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <a href="/fees/invoices" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand"><ArrowLeft size={14} /> All invoices</a>
          <h1 className="mt-1 text-2xl font-semibold text-slate-950">Create invoice</h1>
        </div>
        <a href="/fees/reminders" className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100">
          <MailWarning size={14} className="text-amber-700" /> Bulk reminders <Send size={13} />
        </a>
      </div>
      <InvoiceCreationForm
        key={createdInvoice?.id || "new"}
        action={createManualInvoice}
        createdInvoice={createdInvoice}
        initialStudentId={queryValue(params, "for")}
        canRecordPayment={permissions.payment}
        canRecordCreditPayment={permissions.credit}
        lut={{ arn: String((settings as any)?.lutArn || ""), filedOn: String((settings as any)?.lutFiledOn || "") }}
        students={students.map((student: any) => ({ id: student._id.toString(), name: student.name, username: student.username || "", isActive: student.isActive !== false, country: student.country || "" }))}
        plans={plans.map((plan: any) => ({
          id: plan._id.toString(),
          name: plan.name,
          type: plan.type,
          amount: plan.amount,
          credits: plan.credits || 0,
          gstMode: plan.gstMode || "non_gst",
          gstPercentage: plan.gstPercentage || 0,
          exportPricing: plan.exportPricing?.currency ? { currency: String(plan.exportPricing.currency), foreignAmount: Number(plan.exportPricing.foreignAmount || 0), exchangeRate: Number(plan.exportPricing.exchangeRate || 0) } : null,
        }))}
        assignments={assignments.map((assignment: any) => ({ studentId: assignment.student?.toString(), planId: assignment.plan?.toString() }))}
      />
    </div>
  );
}
