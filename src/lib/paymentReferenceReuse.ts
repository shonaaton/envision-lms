import "server-only";

import { Types } from "mongoose";
import { Payment } from "@/models/Payment";
import { User } from "@/models/User";
import { comparableReference, escapeRegex, isCheckableReference } from "@/lib/paymentReferenceShared";

export type ReusedReference = {
  reference: string;
  invoiceNumber: string;
  studentName: string;
  amount: number;
  paidAt: string;
};

/**
 * Paid payments that already carry one of these UTR / UPI references. One bank
 * transfer settles one invoice, so a match usually means the same payment is
 * being recorded twice (Dec 2026: November's UPI ref was reused on December's
 * invoice, which then pushed every later payment a month ahead).
 */
export async function findReusedReferences(references: string[], options: { excludeInvoiceId?: string } = {}): Promise<ReusedReference[]> {
  const wanted = Array.from(new Set(references.map(comparableReference).filter(isCheckableReference)));
  if (!wanted.length) return [];
  const patterns = wanted.map((reference) => new RegExp(`^\\s*${escapeRegex(reference)}\\s*$`, "i"));
  const filter: Record<string, unknown> = {
    status: "paid",
    $or: [{ referenceNumber: { $in: patterns } }, { "manualTransactions.referenceNumber": { $in: patterns } }],
  };
  if (options.excludeInvoiceId && Types.ObjectId.isValid(options.excludeInvoiceId)) {
    filter.refId = { $ne: new Types.ObjectId(options.excludeInvoiceId) };
  }
  const payments: any[] = await Payment.find(filter)
    .select("user amount paidAt createdAt invoiceNumber referenceNumber manualTransactions")
    .sort({ paidAt: -1 })
    .limit(20)
    .lean();
  if (!payments.length) return [];
  const users: any[] = await User.find({ _id: { $in: payments.map((payment) => payment.user).filter(Boolean) } }).select("name").lean();
  const nameOf = (id: unknown) => users.find((user) => String(user._id) === String(id))?.name || "Unknown student";

  const matches: ReusedReference[] = [];
  for (const payment of payments) {
    const used = new Set<string>([
      ...String(payment.referenceNumber || "").split(","),
      ...(payment.manualTransactions || []).map((transaction: any) => String(transaction?.referenceNumber || "")),
    ].map(comparableReference));
    for (const reference of wanted) {
      if (!used.has(reference)) continue;
      matches.push({
        reference,
        invoiceNumber: payment.invoiceNumber || "an earlier payment",
        studentName: nameOf(payment.user),
        amount: Number(payment.amount || 0),
        paidAt: new Date(payment.paidAt || payment.createdAt || Date.now()).toISOString(),
      });
    }
  }
  return matches;
}
