import { dbConnect } from "@/lib/db";
import { BranchCreditEntry, BranchStudent } from "@/models/Branch";
import type { BranchKey } from "./scope";

/*
 * The one-to-one credit ledger. Every change goes through `applyCredit`, which
 * moves the balance on BranchStudent ($inc, so two changes at once both count)
 * and writes the history line with the balance it left. No Node built-ins here,
 * so both service.ts and privateClasses.ts can use it.
 */

export type CreditKind = "purchase" | "class" | "class_returned" | "pack_removed" | "adjust";

export async function applyCredit(
  branch: BranchKey,
  studentId: unknown,
  change: number,
  kind: CreditKind,
  details: { note?: string; privateClass?: unknown; bill?: unknown; amount?: number; by?: string; byName?: string } = {}
) {
  await dbConnect();
  if (!change) return null;
  const student: any = await BranchStudent.findOneAndUpdate({ _id: studentId, branch }, { $inc: { classCredits: change } }, { new: true })
    .select("classCredits")
    .lean();
  if (!student) return null;
  const entry: any = await BranchCreditEntry.create({
    branch,
    student: student._id,
    change,
    balanceAfter: student.classCredits || 0,
    kind,
    ...(details.note ? { note: details.note } : {}),
    ...(details.privateClass ? { privateClass: details.privateClass } : {}),
    ...(details.bill ? { bill: details.bill } : {}),
    ...(details.amount != null ? { amount: details.amount } : {}),
    ...(details.by ? { by: details.by } : {}),
    ...(details.byName ? { byName: details.byName } : {}),
  });
  return { entryId: String(entry._id), balance: student.classCredits || 0 };
}
