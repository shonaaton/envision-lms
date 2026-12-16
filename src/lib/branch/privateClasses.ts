import "server-only";
import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import { academyDateKey } from "@/lib/academyTime";
import { recordActivity } from "@/lib/activity";
import { User } from "@/models/User";
import { BranchCreditEntry, BranchFeeBill, BranchPrivateClass, BranchSettings, BranchStudent } from "@/models/Branch";
import { BranchError } from "./errors";
import { applyCredit } from "./credits";
import { ensureBranchBills } from "./bills";
import { billStatus, isMonthKey, isTime, monthKey, rupeesToPaise, timeLabel } from "./rules";
import { creditChange, isDateKey, packLabel, PRIVATE_ATTENDANCE, weeklyDates } from "./privateClassRules";
import type { BranchKey } from "./scope";
import { recordPayment } from "./service";

/*
 * One-to-one classes and the credits that pay for them (built 2026-12-11).
 * A student buys a pack ("8 classes for ₹4,000"): the price goes on that
 * month's fee bill as a "classes" charge, so it is collected, receipted,
 * reminded and counted in the cashbook like any other fee, and the classes go
 * on the student's credit balance. Each class marked present or late uses one
 * credit; re-marking it absent/excused, cancelling or deleting it gives the
 * credit back. A class can be taken with no credits left: the balance goes
 * below zero and shows as classes owed until the next pack.
 */

type Actor = { id: string; name?: string };

const id = (value: unknown) => String((value as any)?._id ?? value ?? "");
const text = (value: unknown, max = 300) => String(value ?? "").trim().slice(0, max);
const isObjectId = (value: unknown) => typeof value === "string" && Types.ObjectId.isValid(value);

async function branchCoaches(branch: BranchKey) {
  const staff: any[] = await User.find({ branch, role: "instructor", isActive: { $ne: false } }).select("name branchRole").sort({ name: 1 }).lean();
  return staff.map((user) => ({ id: id(user), name: String(user.name || "Coach"), role: String(user.branchRole || "coach") }));
}

function serializeClass(item: any) {
  return {
    id: id(item),
    studentId: id(item.student),
    studentName: String(item.studentName || "Student"),
    coachId: item.coach ? id(item.coach) : "",
    coachName: String(item.coachName || ""),
    date: item.date as string,
    startTime: item.startTime as string,
    endTime: item.endTime as string,
    time: `${timeLabel(item.startTime)} - ${timeLabel(item.endTime)}`,
    mode: (item.mode || "offline") as "online" | "offline",
    meetingUrl: String(item.meetingUrl || ""),
    series: item.series ? id(item.series) : "",
    status: item.status as "scheduled" | "done" | "cancelled",
    attendance: (item.attendance || "") as string,
    topic: String(item.topic || ""),
    note: String(item.note || ""),
    homeworkNote: String(item.homeworkNote || ""),
    cancelReason: String(item.cancelReason || ""),
    creditUsed: Boolean(item.creditUsed),
    markedByName: String(item.markedByName || ""),
  };
}
export type PrivateClassView = ReturnType<typeof serializeClass>;

function readPacks(doc: any) {
  return ((doc?.creditPacks || []) as any[]).map((pack) => ({
    id: id(pack),
    classes: pack.classes as number,
    price: pack.price as number,
    label: String(pack.label || ""),
    text: packLabel(pack),
  }));
}

/** The one-to-one screen: classes from `from` to `to`, every student's balance, the packs and the coaches. */
export async function privateClassesView(branch: BranchKey, range: { from?: string; to?: string } = {}) {
  await dbConnect();
  const today = academyDateKey(new Date());
  const shift = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const from = isDateKey(range.from) ? range.from : shift(-14);
  const to = isDateKey(range.to) ? range.to : shift(60);
  const [classes, students, settings, coaches]: [any[], any[], any, Awaited<ReturnType<typeof branchCoaches>>] = await Promise.all([
    BranchPrivateClass.find({ branch, date: { $gte: from, $lte: to } }).sort({ date: 1, startTime: 1 }).limit(2000).lean(),
    BranchStudent.find({ branch, status: "active" }).select("name regNo classCredits phone").sort({ name: 1 }).lean(),
    BranchSettings.findOne({ branch }).select("creditPacks").lean(),
    branchCoaches(branch),
  ]);
  // Who has ever had a one-to-one class or credits, so the balances list shows them even at 0.
  const [withClasses, withEntries]: [any[], any[]] = await Promise.all([
    BranchPrivateClass.distinct("student", { branch }),
    BranchCreditEntry.distinct("student", { branch }),
  ]);
  const involved = new Set([...withClasses, ...withEntries].map(id));
  const upcomingCount = new Map<string, number>();
  for (const item of classes) {
    if (item.status === "scheduled" && item.date >= today) upcomingCount.set(id(item.student), (upcomingCount.get(id(item.student)) || 0) + 1);
  }
  return {
    today,
    from,
    to,
    classes: classes.map(serializeClass),
    students: students.map((student) => ({
      id: id(student),
      name: String(student.name),
      regNo: String(student.regNo || ""),
      credits: Number(student.classCredits || 0),
      oneToOne: involved.has(id(student)) || Number(student.classCredits || 0) !== 0,
      upcoming: upcomingCount.get(id(student)) || 0,
    })),
    packs: readPacks(settings),
    coaches,
  };
}

async function findStudent(branch: BranchKey, studentId: unknown) {
  if (!isObjectId(studentId)) throw new BranchError("Pick a student.");
  const student: any = await BranchStudent.findOne({ _id: studentId, branch }).select("name status classCredits").lean();
  if (!student) throw new BranchError("Student not found.", 404);
  return student;
}

async function coachFields(branch: BranchKey, coachId: unknown) {
  if (!coachId) return { coach: undefined, coachName: "" };
  if (!isObjectId(coachId)) throw new BranchError("Pick a coach.");
  const coach: any = await User.findOne({ _id: coachId, branch, role: "instructor" }).select("name").lean();
  if (!coach) throw new BranchError("Coach not found.", 404);
  return { coach: coach._id, coachName: String(coach.name || "Coach") };
}

function timeFields(input: any) {
  const startTime = input?.startTime;
  const endTime = input?.endTime;
  if (!isTime(startTime) || !isTime(endTime)) throw new BranchError("Enter the start and end time.");
  if (endTime <= startTime) throw new BranchError("The class must end after it starts.");
  const mode = input?.mode === "online" ? "online" : "offline";
  const meetingUrl = text(input?.meetingUrl, 500);
  if (meetingUrl && !/^https?:\/\//i.test(meetingUrl)) throw new BranchError("The meeting link must start with https://");
  return { startTime, endTime, mode, meetingUrl };
}

/** A coach already teaching another one-to-one class that overlaps this time. */
async function assertCoachFree(branch: BranchKey, coach: unknown, date: string, startTime: string, endTime: string, skipId?: string) {
  if (!coach) return;
  const clash: any = await BranchPrivateClass.findOne({
    branch,
    coach,
    date,
    status: { $ne: "cancelled" },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
    ...(skipId ? { _id: { $ne: skipId } } : {}),
  })
    .select("studentName startTime")
    .lean();
  if (clash) throw new BranchError(`The coach already has ${clash.studentName}'s class at ${timeLabel(clash.startTime)} on ${date}.`);
}

/** Books one class, or the same time every week for `repeatWeeks` weeks. */
export async function createPrivateClasses(branch: BranchKey, input: any, actor: Actor) {
  await dbConnect();
  const student = await findStudent(branch, input?.studentId);
  if (student.status !== "active") throw new BranchError("This student is not active.");
  if (!isDateKey(input?.date)) throw new BranchError("Pick the date.");
  const fields = timeFields(input);
  const { coach, coachName } = await coachFields(branch, input?.coachId);
  const dates = weeklyDates(input.date, Number(input?.repeatWeeks) || 1);
  const today = academyDateKey(new Date());
  if (dates[0] < today) throw new BranchError("Pick today or a later date. Past classes can be added one at a time from the class list.");
  for (const date of dates) await assertCoachFree(branch, coach, date, fields.startTime, fields.endTime);
  const series = dates.length > 1 ? new Types.ObjectId() : undefined;
  const created: any[] = await BranchPrivateClass.insertMany(
    dates.map((date) => ({
      branch,
      student: student._id,
      studentName: student.name,
      ...(coach ? { coach, coachName } : {}),
      date,
      ...fields,
      ...(series ? { series } : {}),
      status: "scheduled",
      createdBy: actor.id,
      createdByName: actor.name || "",
    }))
  );
  void recordActivity({
    actor: actor.id,
    type: "branch.private_class_created",
    label: `Booked ${created.length} one-to-one class${created.length === 1 ? "" : "es"} for ${student.name} from ${dates[0]}`,
    entityType: "BranchPrivateClass",
    entityId: id(created[0]),
    metadata: { branch, count: created.length },
  });
  return { created: created.length, balance: Number(student.classCredits || 0) };
}

async function findClass(branch: BranchKey, classId: string) {
  if (!isObjectId(classId)) throw new BranchError("Class not found.", 404);
  const item: any = await BranchPrivateClass.findOne({ _id: classId, branch });
  if (!item) throw new BranchError("Class not found.", 404);
  return item;
}

/** Moves the class's credit to match what it is now, writing the history line. */
async function settleCredit(branch: BranchKey, item: any, before: { creditUsed: boolean }, actor: Actor, why: string) {
  const change = creditChange(before, { attendance: item.attendance, status: item.status });
  if (!change) return null;
  item.creditUsed = change < 0;
  await item.save();
  return applyCredit(branch, item.student, change, change < 0 ? "class" : "class_returned", {
    note: `${item.date} ${timeLabel(item.startTime)}: ${why}`,
    privateClass: item._id,
    by: actor.id,
    byName: actor.name,
  });
}

/**
 * Changes one class:
 * - mark: attendance (+ topic, note for the family, homework). Present/late uses a credit.
 * - edit: date, time, coach, mode, link (not for a marked class).
 * - cancel / restore: a cancelled class gives its credit back.
 * - unmark: back to scheduled, giving the credit back.
 */
export async function changePrivateClass(branch: BranchKey, classId: string, input: any, actor: Actor) {
  await dbConnect();
  const item = await findClass(branch, classId);
  const before = { creditUsed: Boolean(item.creditUsed) };
  const action = String(input?.action || "");
  if (action === "mark") {
    if (item.status === "cancelled") throw new BranchError("This class was cancelled. Restore it first.");
    const attendance = input?.attendance;
    if (!(PRIVATE_ATTENDANCE as readonly string[]).includes(attendance)) throw new BranchError("Choose present, late, absent or excused.");
    if (item.date > academyDateKey(new Date())) throw new BranchError("This class is in the future. Mark it on the day.");
    item.attendance = attendance;
    item.status = "done";
    item.topic = text(input?.topic, 200);
    item.note = text(input?.note, 600);
    item.homeworkNote = text(input?.homeworkNote, 600);
    item.markedBy = actor.id;
    item.markedByName = actor.name || "";
    item.markedAt = new Date();
    await item.save();
    const credit = await settleCredit(branch, item, before, actor, `marked ${attendance}`);
    return { class: serializeClass(item.toObject()), balance: credit?.balance ?? null };
  }
  if (action === "unmark") {
    if (item.status !== "done") throw new BranchError("This class has not been marked.");
    item.status = "scheduled";
    item.attendance = undefined;
    await item.save();
    const credit = await settleCredit(branch, item, before, actor, "mark undone");
    return { class: serializeClass(item.toObject()), balance: credit?.balance ?? null };
  }
  if (action === "cancel") {
    if (item.status === "cancelled") throw new BranchError("This class is already cancelled.");
    item.status = "cancelled";
    item.cancelReason = text(input?.reason, 300);
    await item.save();
    const credit = await settleCredit(branch, item, before, actor, "class cancelled");
    return { class: serializeClass(item.toObject()), balance: credit?.balance ?? null };
  }
  if (action === "restore") {
    if (item.status !== "cancelled") throw new BranchError("This class is not cancelled.");
    await assertCoachFree(branch, item.coach, item.date, item.startTime, item.endTime, id(item));
    item.status = item.attendance ? "done" : "scheduled";
    item.cancelReason = undefined;
    await item.save();
    const credit = await settleCredit(branch, item, before, actor, "class restored");
    return { class: serializeClass(item.toObject()), balance: credit?.balance ?? null };
  }
  if (action === "edit") {
    if (item.status === "done") throw new BranchError("This class is already marked. Undo the mark to change its time.");
    if (!isDateKey(input?.date)) throw new BranchError("Pick the date.");
    const fields = timeFields(input);
    const { coach, coachName } = await coachFields(branch, input?.coachId);
    await assertCoachFree(branch, coach, input.date, fields.startTime, fields.endTime, id(item));
    item.date = input.date;
    Object.assign(item, fields);
    item.coach = coach;
    item.coachName = coachName;
    await item.save();
    return { class: serializeClass(item.toObject()), balance: null };
  }
  throw new BranchError("Choose what to change.");
}

/** Deletes a class booked by mistake, giving back any credit it used. */
export async function deletePrivateClass(branch: BranchKey, classId: string, actor: Actor) {
  await dbConnect();
  const item = await findClass(branch, classId);
  let balance: number | null = null;
  if (item.creditUsed) {
    const credit = await applyCredit(branch, item.student, 1, "class_returned", {
      note: `${item.date} ${timeLabel(item.startTime)}: class deleted`,
      by: actor.id,
      byName: actor.name,
    });
    balance = credit?.balance ?? null;
  }
  await item.deleteOne();
  void recordActivity({
    actor: actor.id,
    type: "branch.private_class_deleted",
    label: `Deleted ${item.studentName}'s one-to-one class on ${item.date}`,
    entityType: "BranchPrivateClass",
    entityId: id(item),
    metadata: { branch },
  });
  return { balance };
}

/**
 * Sells a pack: the price goes on the student's bill for this month as a
 * "classes" charge, the classes on their balance. With `payment` the money is
 * recorded at once (receipt number, like Fees "Record payment").
 */
export async function sellPack(branch: BranchKey, input: any, actor: Actor) {
  await dbConnect();
  const student = await findStudent(branch, input?.studentId);
  const classes = Math.floor(Number(input?.classes));
  if (!Number.isFinite(classes) || classes < 1 || classes > 200) throw new BranchError("Enter how many classes (1 to 200).");
  const price = rupeesToPaise(input?.price);
  if (price === null) throw new BranchError("Enter the price in rupees.");
  const month = monthKey();
  const label = text(input?.label, 80) || `One-to-one classes: ${classes} class${classes === 1 ? "" : "es"}`;
  let billId: string | null = null;
  if (price > 0) {
    // Raise the month's regular bill first, or the pack's bill would stand in for it and the monthly fee would never be added.
    await ensureBranchBills(branch);
    const existing: any = await BranchFeeBill.findOne({ student: student._id, month }).select("status").lean();
    if (existing?.status === "waived") throw new BranchError("This month's bill is waived, so the pack can't go on it. Un-waive the month in Fees first.");
    await BranchFeeBill.updateOne(
      { student: student._id, month },
      {
        $setOnInsert: { branch, student: student._id, month, amount: 0, source: "manual", status: "unpaid", paidAmount: 0 },
        $push: {
          charges: { label, kind: "classes", amount: price, credits: classes, note: text(input?.note, 300), addedBy: actor.id, addedByName: actor.name || "", addedAt: new Date() },
        },
      },
      { upsert: true }
    );
    const bill: any = await BranchFeeBill.findOne({ student: student._id, month });
    bill.paidAmount = (bill.payments || []).reduce((sum: number, payment: any) => sum + payment.amount, 0);
    bill.status = billStatus({ ...bill.toObject(), status: undefined });
    await bill.save();
    billId = id(bill);
  }
  const credit = await applyCredit(branch, student._id, classes, "purchase", {
    note: label + (price ? "" : " (free)"),
    bill: billId || undefined,
    amount: price,
    by: actor.id,
    byName: actor.name,
  });
  if (billId && credit) {
    // Link the charge to its history line, so taking the charge off later is traceable.
    await BranchFeeBill.updateOne({ _id: billId, charges: { $elemMatch: { kind: "classes", creditEntry: { $exists: false } } } }, { $set: { "charges.$.creditEntry": credit.entryId } });
  }
  let receipt: { paymentId: string; receiptNo: string } | null = null;
  if (billId && input?.payment && price > 0) {
    const paid = await recordPayment(branch, billId, { ...input.payment, amount: String(price / 100) }, actor);
    receipt = paid.receipt;
  }
  void recordActivity({
    actor: actor.id,
    type: "branch.credits_sold",
    label: `Sold ${student.name} ${classes} one-to-one class${classes === 1 ? "" : "es"} for ₹${price / 100}`,
    entityType: "BranchStudent",
    entityId: id(student),
    metadata: { branch, classes, price },
  });
  return { balance: credit?.balance ?? 0, billId, month, receipt };
}

/** Adds or takes away credits by hand (a free class, a correction), with a reason. */
export async function adjustCredits(branch: BranchKey, input: any, actor: Actor) {
  await dbConnect();
  const student = await findStudent(branch, input?.studentId);
  const change = Math.trunc(Number(input?.change));
  if (!change || Math.abs(change) > 200) throw new BranchError("Enter how many credits to add (or take away with a minus).");
  const reason = text(input?.reason, 300);
  if (!reason) throw new BranchError("Say why the credits are changed.");
  const credit = await applyCredit(branch, student._id, change, "adjust", { note: reason, by: actor.id, byName: actor.name });
  void recordActivity({
    actor: actor.id,
    type: "branch.credits_adjusted",
    label: `${change > 0 ? "Added" : "Took"} ${Math.abs(change)} one-to-one credit${Math.abs(change) === 1 ? "" : "s"} ${change > 0 ? "to" : "from"} ${student.name}: ${reason}`,
    entityType: "BranchStudent",
    entityId: id(student),
    metadata: { branch, change },
  });
  return { balance: credit?.balance ?? 0 };
}

/** A student's credit history and one-to-one classes, newest first. */
export async function creditHistory(branch: BranchKey, studentId: string) {
  await dbConnect();
  const student = await findStudent(branch, studentId);
  const [entries, classes]: [any[], any[]] = await Promise.all([
    BranchCreditEntry.find({ branch, student: student._id }).sort({ createdAt: -1 }).limit(300).lean(),
    BranchPrivateClass.find({ branch, student: student._id }).sort({ date: -1, startTime: -1 }).limit(300).lean(),
  ]);
  return {
    student: { id: id(student), name: String(student.name), credits: Number(student.classCredits || 0) },
    entries: entries.map((entry) => ({
      id: id(entry),
      at: entry.createdAt as Date,
      change: entry.change as number,
      balanceAfter: entry.balanceAfter as number,
      kind: entry.kind as string,
      note: String(entry.note || ""),
      amount: Number(entry.amount || 0),
      byName: String(entry.byName || ""),
    })),
    classes: classes.map(serializeClass),
  };
}

const CREDIT_KINDS = ["purchase", "class", "class_returned", "pack_removed", "adjust"] as const;

/**
 * Every credit movement in the branch for one month (IST), newest first, with
 * totals per kind: the page staff use to keep an eye on credits, above all the
 * hand adjustments.
 */
export async function creditLog(branch: BranchKey, input: { month?: string | null; kind?: string | null; student?: string | null } = {}) {
  await dbConnect();
  const month = isMonthKey(input.month) ? input.month : monthKey(new Date());
  const [year, mon] = month.split("-").map(Number);
  // IST midnight on the 1st is 18:30 UTC the day before.
  const IST = 330 * 60 * 1000;
  const from = new Date(Date.UTC(year, mon - 1, 1) - IST);
  const to = new Date(Date.UTC(year, mon, 1) - IST);
  const filter: Record<string, unknown> = { branch, createdAt: { $gte: from, $lt: to } };
  if (input.student && Types.ObjectId.isValid(input.student)) filter.student = new Types.ObjectId(input.student);
  const entries: any[] = await BranchCreditEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();

  const totals: Record<string, { count: number; credits: number; amount: number }> = {};
  for (const kind of CREDIT_KINDS) totals[kind] = { count: 0, credits: 0, amount: 0 };
  for (const entry of entries) {
    const total = totals[entry.kind];
    if (!total) continue;
    total.count += 1;
    total.credits += Number(entry.change || 0);
    total.amount += Number(entry.amount || 0);
  }

  const kind = CREDIT_KINDS.find((value) => value === input.kind);
  const shown = kind ? entries.filter((entry) => entry.kind === kind) : entries;
  const studentIds = [...new Set(shown.map((entry) => id(entry.student)))];
  const students: any[] = studentIds.length
    ? await BranchStudent.find({ _id: { $in: studentIds }, branch }).select("name regNo classCredits status").lean()
    : [];
  const byId = new Map(students.map((student) => [id(student), student]));

  return {
    month,
    totals,
    truncated: entries.length >= 2000,
    entries: shown.map((entry) => {
      const student = byId.get(id(entry.student));
      return {
        id: id(entry),
        at: entry.createdAt as Date,
        studentId: id(entry.student),
        studentName: String(student?.name || "Removed student"),
        regNo: String(student?.regNo || ""),
        studentActive: student?.status === "active",
        balanceNow: Number(student?.classCredits || 0),
        change: Number(entry.change || 0),
        balanceAfter: Number(entry.balanceAfter || 0),
        kind: String(entry.kind),
        note: String(entry.note || ""),
        amount: Number(entry.amount || 0),
        byName: String(entry.byName || ""),
      };
    }),
  };
}

/** Replaces the packs offered for sale. */
export async function savePacks(branch: BranchKey, input: any) {
  await dbConnect();
  const list = Array.isArray(input?.packs) ? input.packs.slice(0, 12) : [];
  const packs = list.map((pack: any, index: number) => {
    const classes = Math.floor(Number(pack?.classes));
    if (!Number.isFinite(classes) || classes < 1 || classes > 200) throw new BranchError(`Pack ${index + 1}: enter how many classes (1 to 200).`);
    const price = rupeesToPaise(pack?.price);
    if (price === null) throw new BranchError(`Pack ${index + 1}: enter the price in rupees.`);
    return { classes, price, label: text(pack?.label, 60) };
  });
  await BranchSettings.updateOne({ branch }, { $set: { creditPacks: packs } }, { upsert: true });
  const doc: any = await BranchSettings.findOne({ branch }).select("creditPacks").lean();
  return { packs: readPacks(doc) };
}

/** What a student sees of their one-to-one classes: balance, next classes and recent ones. */
export async function myPrivateClasses(student: any) {
  await dbConnect();
  const today = academyDateKey(new Date());
  const [upcoming, recent, hasAny]: [any[], any[], any] = await Promise.all([
    BranchPrivateClass.find({ student: student._id, date: { $gte: today }, status: "scheduled" }).sort({ date: 1, startTime: 1 }).limit(10).lean(),
    BranchPrivateClass.find({ student: student._id, status: { $ne: "scheduled" } }).sort({ date: -1, startTime: -1 }).limit(10).lean(),
    BranchCreditEntry.exists({ student: student._id }),
  ]);
  const credits = Number(student.classCredits || 0);
  const shown = Boolean(hasAny) || upcoming.length > 0 || recent.length > 0 || credits !== 0;
  return { shown, credits, upcoming: upcoming.map(serializeClass), recent: recent.map(serializeClass) };
}
