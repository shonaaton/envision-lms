import { dbConnect } from "@/lib/db";
import { academyDateKey } from "@/lib/academyTime";
import { BranchFeeBill, BranchStudent } from "@/models/Branch";
import type { BranchKey } from "./scope";
import { getBranchSettings } from "./settings";
import { discountFor, isFeePlan, monthKey, monthsBetween, planDiscountFor, planPeriodEnd, proRataFee, shiftMonth, type FeePlan } from "./rules";

/*
 * Raising monthly bills. Its own file, free of Node built-ins, because the
 * scheduled fee jobs (reminders, late fees) raise the month's bills first.
 */

const id = (value: unknown) => String((value as any)?._id ?? value ?? "");

/** Fields `projectBill` reads from a BranchStudent. */
export const BILLING_FIELDS = "monthlyFee feeStartMonth discount admissionFee admissionFeeBilledAt admissionDate feePlan feeMonths feeChange";

type BranchSettingsLike = { proRataFirstMonth?: boolean; planDiscounts: Record<string, number> };

/** The regular fee for `month`: a scheduled change counts from its month on. */
export function regularFeeFor(student: any, month: string): number {
  const change = student.feeChange;
  if (change?.from && change.amount > 0 && month >= change.from) return change.amount;
  return student.monthlyFee || 0;
}

/** Staff's change for one month not billed yet, if any. */
export function feeMonthFor(student: any, month: string): { month: string; amount?: number | null; waived?: boolean; reason?: string; setByName?: string } | null {
  return (student.feeMonths || []).find((entry: any) => entry.month === month) || null;
}

/**
 * The bill `month` would get when raised, or null when there is nothing to bill.
 * A new bill takes the student's standing discount; the first one also takes
 * the admission fee (once ever) and, when the branch charges part months, only
 * the share of the joining month left from the admission day. A change staff
 * set for the month ahead of time wins over the regular fee.
 */
export function projectBill(student: any, month: string, settings: BranchSettingsLike) {
  const plan: FeePlan = isFeePlan(student.feePlan) ? student.feePlan : "monthly";
  const planPercent = plan === "monthly" ? 0 : settings.planDiscounts[plan] || 0;
  const override = feeMonthFor(student, month);
  const regular = regularFeeFor(student, month);
  const first = month === student.feeStartMonth;
  const joined = student.admissionDate ? academyDateKey(student.admissionDate) : "";
  let amount = override?.amount != null ? override.amount : regular;
  if (override?.amount == null && first && settings.proRataFirstMonth && joined.slice(0, 7) === month) amount = proRataFee(regular, joined);
  if (!amount && !override?.waived) return null;
  const admissionFee = first && student.admissionFee > 0 && !student.admissionFeeBilledAt ? student.admissionFee : 0;
  const discount = discountFor(amount, student.discount);
  return {
    amount,
    discount,
    planDiscount: Math.min(planDiscountFor(amount, planPercent), Math.max(0, amount - discount)),
    admissionFee,
    status: (override?.waived ? "waived" : "unpaid") as "waived" | "unpaid",
    waivedReason: override?.waived ? override.reason || "Waived in advance" : undefined,
    note: override && !override.waived ? `Fee set in advance${override.setByName ? ` by ${override.setByName}` : ""}` : undefined,
  };
}

/** Raises any missing monthly bills up to `upTo`, using `projectBill`. */
export async function ensureBranchBills(branch: BranchKey, upTo = monthKey()) {
  await dbConnect();
  const [students, settings]: [any[], Awaited<ReturnType<typeof getBranchSettings>>] = await Promise.all([
    BranchStudent.find({ branch, status: "active", $or: [{ monthlyFee: { $gt: 0 } }, { "feeChange.amount": { $gt: 0 } }] })
      .select(BILLING_FIELDS)
      .lean(),
    getBranchSettings(branch),
  ]);
  const admissionFor: string[] = [];
  const operations = students.flatMap((student) => {
    const plan: FeePlan = isFeePlan(student.feePlan) ? student.feePlan : "monthly";
    // A plan family's whole current period is billed at once.
    const until = plan === "monthly" ? upTo : planPeriodEnd(student.feeStartMonth, upTo, plan);
    return monthsBetween(student.feeStartMonth > shiftMonth(upTo, -24) ? student.feeStartMonth : shiftMonth(upTo, -24), until).flatMap((month) => {
      const bill = projectBill(student, month, settings);
      if (!bill) return [];
      if (bill.admissionFee) admissionFor.push(id(student));
      const { waivedReason, note, ...fields } = bill;
      return [
        {
          updateOne: {
            filter: { student: student._id, month },
            update: {
              $setOnInsert: {
                branch,
                student: student._id,
                month,
                ...fields,
                ...(waivedReason ? { waivedReason } : {}),
                ...(note ? { note } : {}),
                source: "auto",
                paidAmount: 0,
              },
            },
            upsert: true,
          },
        },
      ];
    });
  });
  if (operations.length) await BranchFeeBill.bulkWrite(operations, { ordered: false });
  // Whether or not the first bill was new this time, it now holds the admission fee (or never will).
  if (admissionFor.length) await BranchStudent.updateMany({ _id: { $in: admissionFor } }, { $set: { admissionFeeBilledAt: new Date() } });
  // A scheduled fee change whose month has now been billed becomes the regular fee.
  const current = monthKey();
  const changed = students.filter((student) => student.feeChange?.from && student.feeChange.amount > 0 && student.feeChange.from <= current);
  if (changed.length) {
    await BranchStudent.bulkWrite(
      changed.map((student) => ({
        updateOne: { filter: { _id: student._id }, update: { $set: { monthlyFee: student.feeChange.amount }, $unset: { feeChange: "" } } },
      }))
    );
  }
  return operations.length;
}
