import { Invoice } from "@/models/Fee";

/** Same test the GST report uses: a non_gst invoice, or one with no GST on it, is Non-GST. */
export function isGstInvoice(invoice: any) {
  return invoice.invoiceMode !== "non_gst" && (Number(invoice.gstAmount || 0) > 0 || Number(invoice.gstPercentage || 0) > 0);
}

/**
 * "GST" / "Non-GST" for each payment, read from the invoice it paid (matched by
 * invoice number). A payment with no invoice behind it (tournament, booking)
 * gets "-". One query for the whole list, three small fields per invoice.
 */
export async function paymentGstLabels(payments: any[]): Promise<Map<string, string>> {
  const numbers = Array.from(new Set(payments.map((payment) => payment.invoiceNumber).filter(Boolean)));
  const invoices: any[] = numbers.length
    ? await Invoice.find({ invoiceNumber: { $in: numbers } }).select("invoiceNumber invoiceMode gstAmount gstPercentage").lean()
    : [];
  const byNumber = new Map(invoices.map((invoice) => [invoice.invoiceNumber, isGstInvoice(invoice) ? "GST" : "Non-GST"]));
  return new Map(payments.map((payment) => [String(payment._id), byNumber.get(payment.invoiceNumber) || "-"]));
}
