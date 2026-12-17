import "server-only";

import { createHash, randomBytes } from "crypto";
import { Types } from "mongoose";
import { dbConnect } from "@/lib/db";
import { resolvePublicAppUrl } from "@/lib/appUrl";
import {
  offlineTournamentSchema,
  registrationState,
  slugify,
  type OfflineTournamentInput,
  type CustomQuestion,
  type FieldMode,
  type QuestionAnswer,
  type QuestionType,
  type RegistrationValues,
} from "@/lib/offlineTournaments/config";
import { OfflineTournament, OfflineTournamentRegistration } from "@/models/OfflineTournament";
import type { StoredScreenshot } from "@/lib/offlineTournaments/screenshotFiles";

type Actor = { id: string; name: string };

const str = (value: unknown) => (value == null ? "" : String(value));
const iso = (value: unknown) => (value ? new Date(value as any).toISOString() : null);

export function publicBaseUrl() {
  return resolvePublicAppUrl(undefined, { allowRequestHeaders: false }) || "https://envisionchessacademy.com";
}

export function publicRegistrationUrl(slug: string) {
  return `${publicBaseUrl()}/offline-tournaments/${slug}`;
}

function listMode(value: unknown): FieldMode {
  return value === "optional" || value === "off" ? value : "required";
}

export function shapeTournament(row: any) {
  const seats = Number(row.seats || 0);
  const seatsTaken = Number(row.seatsTaken || 0);
  return {
    id: str(row._id),
    title: str(row.title),
    slug: str(row.slug),
    tagline: str(row.tagline),
    date: str(row.date),
    reportingTime: str(row.reportingTime),
    venue: str(row.venue),
    venueMapUrl: str(row.venueMapUrl),
    description: str(row.description),
    posterUrl: str(row.posterUrl),
    seats,
    seatsTaken,
    seatsLeft: Math.max(0, seats - seatsTaken),
    entryFee: Number(row.entryFee || 0),
    upiId: str(row.upiId),
    upiName: str(row.upiName),
    categories: [...(row.categories || [])] as string[],
    lunchOptions: [...(row.lunchOptions || [])] as string[],
    branchOptions: [...(row.branchOptions || [])] as string[],
    dobMode: row.dobMode || "required",
    fideIdMode: row.fideIdMode || "optional",
    fideRatingMode: row.fideRatingMode || "optional",
    categoryMode: listMode(row.categoryMode),
    lunchMode: listMode(row.lunchMode),
    branchMode: listMode(row.branchMode),
    emailMode: row.emailMode === "optional" ? ("optional" as const) : ("required" as const),
    screenshotMode: row.screenshotMode === "optional" ? ("optional" as const) : ("required" as const),
    questions: (row.questions || []).map((q: any) => ({
      id: str(q.id),
      text: str(q.text),
      help: str(q.help),
      type: q.type as QuestionType,
      options: [...(q.options || [])] as string[],
      required: Boolean(q.required),
    })) as CustomQuestion[],
    whatsappGroupLink: str(row.whatsappGroupLink),
    confirmationMessage: str(row.confirmationMessage),
    notifyEmails: [...(row.notifyEmails || [])] as string[],
    status: row.status || "draft",
    closesAt: iso(row.closesAt),
    state: registrationState({ status: row.status, seats, seatsTaken, closesAt: row.closesAt, date: str(row.date) }),
    createdByName: str(row.createdByName),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}
export type OfflineTournamentView = ReturnType<typeof shapeTournament>;

/** What the public page may show: no admin emails, no internal notes. */
export function publicTournament(view: OfflineTournamentView) {
  const { notifyEmails: _emails, createdByName: _by, confirmationMessage: _msg, whatsappGroupLink: _group, ...rest } = view;
  return rest;
}
export type PublicOfflineTournament = ReturnType<typeof publicTournament>;

export function shapeRegistration(row: any) {
  return {
    id: str(row._id),
    tournamentId: str(row.tournament),
    regNo: Number(row.regNo || 0),
    status: (row.status || "registered") as "registered" | "cancelled",
    name: str(row.name),
    countryCode: str(row.countryCode || "+91"),
    phone: str(row.phone),
    email: str(row.email),
    dob: str(row.dob),
    category: str(row.category),
    fideId: str(row.fideId),
    fideRating: row.fideRating == null ? null : Number(row.fideRating),
    lunch: str(row.lunch),
    branch: str(row.branch),
    answers: (row.answers || []).map((a: any) => ({ id: str(a.id), question: str(a.question), type: a.type as QuestionType, answer: str(a.answer) })) as QuestionAnswer[],
    screenshot: row.screenshot?.storedName ? { name: str(row.screenshot.name), mimeType: str(row.screenshot.mimeType), size: Number(row.screenshot.size || 0) } : null,
    paymentStatus: (row.paymentStatus || "pending") as "pending" | "verified" | "rejected" | "not_needed",
    paymentCheckedByName: str(row.paymentCheckedByName),
    adminNote: str(row.adminNote),
    paymentRejectReason: str(row.paymentRejectReason),
    resubmittedAt: row.resubmittedAt ? new Date(row.resubmittedAt).toISOString() : "",
    resubmitCount: Number(row.resubmitCount || 0),
    cancelledByName: str(row.cancelledByName),
    messages: {
      participantEmail: Boolean(row.messages?.participantEmail),
      participantWhatsApp: Boolean(row.messages?.participantWhatsApp),
      adminEmails: Number(row.messages?.adminEmails || 0),
    },
    createdAt: iso(row.createdAt),
  };
}
export type OfflineRegistrationView = ReturnType<typeof shapeRegistration>;

async function uniqueSlug(title: string, ignoreId?: string) {
  const base = slugify(title) || "tournament";
  for (let n = 1; n < 200; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const clash = await OfflineTournament.exists({ slug, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) });
    if (!clash) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function closesAtValue(value: OfflineTournamentInput["closesAt"]) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function listTournamentsForAdmin() {
  await dbConnect();
  const rows = await OfflineTournament.find({}).sort({ date: -1, createdAt: -1 }).limit(300).lean();
  return rows.map(shapeTournament);
}

export async function getTournamentForAdmin(id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  await dbConnect();
  const row = await OfflineTournament.findById(id).lean();
  return row ? shapeTournament(row) : null;
}

export async function getPublicTournament(slug: string) {
  await dbConnect();
  const row: any = await OfflineTournament.findOne({ slug: String(slug || "").slice(0, 100), status: { $ne: "draft" } }).lean();
  return row ? shapeTournament(row) : null;
}

export async function listPublicTournaments() {
  await dbConnect();
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const rows = await OfflineTournament.find({ status: "open", date: { $gte: today } }).sort({ date: 1 }).limit(50).lean();
  return rows.map(shapeTournament);
}

/** A new event starts from the last one's UPI account, so it is typed once. */
export async function lastUsedPaymentAccount() {
  await dbConnect();
  const row: any = await OfflineTournament.findOne({ upiId: { $ne: "" } }).sort({ createdAt: -1 }).select("upiId upiName").lean();
  return { upiId: str(row?.upiId), upiName: str(row?.upiName) };
}

export async function createTournament(raw: unknown, actor: Actor) {
  const input = offlineTournamentSchema.parse(raw);
  await dbConnect();
  const slug = await uniqueSlug(input.title);
  const row = await OfflineTournament.create({
    ...input,
    closesAt: closesAtValue(input.closesAt),
    slug,
    createdBy: Types.ObjectId.isValid(actor.id) ? actor.id : undefined,
    createdByName: actor.name,
  });
  return shapeTournament(row.toObject());
}

export async function updateTournament(id: string, raw: unknown) {
  if (!Types.ObjectId.isValid(id)) throw new Error("Tournament not found.");
  const input = offlineTournamentSchema.parse(raw);
  await dbConnect();
  const existing: any = await OfflineTournament.findById(id).select("seatsTaken").lean();
  if (!existing) throw new Error("Tournament not found.");
  if (input.seats < Number(existing.seatsTaken || 0)) {
    throw new Error(`${existing.seatsTaken} players are already registered, so seats can't go below that.`);
  }
  const row = await OfflineTournament.findByIdAndUpdate(id, { $set: { ...input, closesAt: closesAtValue(input.closesAt) } }, { new: true }).lean();
  return shapeTournament(row);
}

export async function deleteTournament(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new Error("Tournament not found.");
  await dbConnect();
  const active = await OfflineTournamentRegistration.countDocuments({ tournament: id, status: "registered" });
  if (active > 0) throw new Error("Players are registered for this tournament. Close it instead, or cancel every registration first.");
  const { removeScreenshot } = await import("@/lib/offlineTournaments/screenshotFiles");
  const leftovers: any[] = await OfflineTournamentRegistration.find({ tournament: id }).select("screenshot").lean();
  await Promise.all(leftovers.map((row) => removeScreenshot(row.screenshot?.storedName)));
  await OfflineTournamentRegistration.deleteMany({ tournament: id });
  await OfflineTournament.deleteOne({ _id: id });
}

export async function listRegistrations(tournamentId: string) {
  if (!Types.ObjectId.isValid(tournamentId)) return [];
  await dbConnect();
  const rows = await OfflineTournamentRegistration.find({ tournament: tournamentId }).sort({ regNo: 1 }).lean();
  return rows.map(shapeRegistration);
}

export class SeatError extends Error {}
export class DuplicateRegistrationError extends Error {}

/**
 * Takes a seat and saves the registration. The seat is claimed first with a
 * conditional `$inc`, and handed back if the save fails, so the count never
 * runs past the limit.
 */
export async function registerPlayer(input: {
  tournamentId: string;
  values: RegistrationValues;
  screenshot: StoredScreenshot | null;
  entryFee: number;
  ip: string;
  userAgent: string;
}) {
  await dbConnect();
  const duplicate = await OfflineTournamentRegistration.exists({
    tournament: input.tournamentId,
    status: "registered",
    countryCode: input.values.countryCode,
    phone: input.values.phone,
    name: new RegExp(`^${input.values.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
  });
  if (duplicate) throw new DuplicateRegistrationError("This player is already registered with this WhatsApp number. There is no need to register again.");
  // A FIDE ID belongs to one player, so a second registration with it is refused.
  if (input.values.fideId) {
    const sameFide = await OfflineTournamentRegistration.exists({ tournament: input.tournamentId, status: "registered", fideId: input.values.fideId });
    if (sameFide) throw new DuplicateRegistrationError("A player with this FIDE ID is already registered. Please check the FIDE ID, or contact the organisers.");
  }

  const claimed: any = await OfflineTournament.findOneAndUpdate(
    { _id: input.tournamentId, status: "open", $expr: { $lt: ["$seatsTaken", "$seats"] } },
    { $inc: { seatsTaken: 1, lastRegNo: 1 } },
    { new: true }
  ).lean();
  if (!claimed) throw new SeatError("Sorry, all seats are filled and registration is closed.");

  try {
    const registration = await OfflineTournamentRegistration.create({
      tournament: input.tournamentId,
      regNo: claimed.lastRegNo,
      ...input.values,
      screenshot: input.screenshot,
      paymentStatus: input.entryFee > 0 ? "pending" : "not_needed",
      ip: input.ip,
      userAgent: input.userAgent.slice(0, 300),
    });
    return { tournament: shapeTournament(claimed), registration: shapeRegistration(registration.toObject()) };
  } catch (error) {
    await OfflineTournament.updateOne({ _id: input.tournamentId }, { $inc: { seatsTaken: -1 } });
    throw error;
  }
}

export async function setPaymentStatus(registrationId: string, status: "pending" | "verified" | "rejected", actor: Actor, reason = "") {
  if (!Types.ObjectId.isValid(registrationId)) throw new Error("Registration not found.");
  const rejectReason = status === "rejected" ? reason.trim().slice(0, 1000) : "";
  if (status === "rejected" && rejectReason.length < 3) throw new Error("Please write why the payment is rejected. The player sees it.");
  await dbConnect();
  const row = await OfflineTournamentRegistration.findByIdAndUpdate(
    registrationId,
    { $set: { paymentStatus: status, paymentRejectReason: rejectReason, paymentCheckedByName: status === "pending" ? "" : actor.name, paymentCheckedAt: status === "pending" ? null : new Date() } },
    { new: true }
  ).lean();
  if (!row) throw new Error("Registration not found.");
  return shapeRegistration(row);
}

export async function setAdminNote(registrationId: string, note: string) {
  if (!Types.ObjectId.isValid(registrationId)) throw new Error("Registration not found.");
  await dbConnect();
  const row = await OfflineTournamentRegistration.findByIdAndUpdate(registrationId, { $set: { adminNote: note.slice(0, 500) } }, { new: true }).lean();
  if (!row) throw new Error("Registration not found.");
  return shapeRegistration(row);
}

/** Cancelling frees the seat (the number is kept). Restoring takes one again, if any is left. */
export async function setRegistrationCancelled(registrationId: string, cancelled: boolean, actor: Actor) {
  if (!Types.ObjectId.isValid(registrationId)) throw new Error("Registration not found.");
  await dbConnect();
  if (cancelled) {
    const row: any = await OfflineTournamentRegistration.findOneAndUpdate(
      { _id: registrationId, status: "registered" },
      { $set: { status: "cancelled", cancelledAt: new Date(), cancelledByName: actor.name } },
      { new: true }
    ).lean();
    if (!row) throw new Error("This registration is already cancelled.");
    await OfflineTournament.updateOne({ _id: row.tournament, seatsTaken: { $gt: 0 } }, { $inc: { seatsTaken: -1 } });
    return shapeRegistration(row);
  }
  const current: any = await OfflineTournamentRegistration.findOne({ _id: registrationId, status: "cancelled" }).lean();
  if (!current) throw new Error("This registration is not cancelled.");
  const seat = await OfflineTournament.findOneAndUpdate(
    { _id: current.tournament, $expr: { $lt: ["$seatsTaken", "$seats"] } },
    { $inc: { seatsTaken: 1 } }
  ).lean();
  if (!seat) throw new Error("No seat is free. Add seats to the tournament first.");
  const row = await OfflineTournamentRegistration.findByIdAndUpdate(
    registrationId,
    { $set: { status: "registered", cancelledAt: null, cancelledByName: "" } },
    { new: true }
  ).lean();
  return shapeRegistration(row);
}

/**
 * Removes a registration for good, with its payment screenshot. A registered
 * player's seat is freed; the registration number is not reused.
 */
export async function deleteRegistration(registrationId: string) {
  if (!Types.ObjectId.isValid(registrationId)) throw new Error("Registration not found.");
  await dbConnect();
  const row: any = await OfflineTournamentRegistration.findOneAndDelete({ _id: registrationId }).lean();
  if (!row) throw new Error("Registration not found.");
  if (row.status === "registered") await OfflineTournament.updateOne({ _id: row.tournament, seatsTaken: { $gt: 0 } }, { $inc: { seatsTaken: -1 } });
  const { removeScreenshot } = await import("@/lib/offlineTournaments/screenshotFiles");
  await removeScreenshot(row.screenshot?.storedName);
  return { id: registrationId, regNo: Number(row.regNo || 0), name: str(row.name) };
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * A fresh private link for the player to edit the form and send it again
 * after a rejection. Each new link replaces the last; it works until the end
 * of the event day and only while the payment stands rejected.
 */
export async function createEditLink(registrationId: string, eventDate: string) {
  const token = randomBytes(24).toString("hex");
  const expires = new Date(`${eventDate}T23:59:59+05:30`);
  await dbConnect();
  await OfflineTournamentRegistration.updateOne(
    { _id: registrationId },
    { $set: { editTokenHash: hashToken(token), editTokenExpiresAt: Number.isNaN(expires.getTime()) ? new Date(Date.now() + 14 * 86_400_000) : expires } }
  );
  return `${publicBaseUrl()}/offline-tournaments/fix/${token}`;
}

export class EditLinkError extends Error {}

async function findByEditToken(token: string) {
  if (!/^[a-f0-9]{48}$/.test(String(token || ""))) return null;
  await dbConnect();
  return (await OfflineTournamentRegistration.findOne({
    editTokenHash: hashToken(token),
    status: "registered",
    paymentStatus: "rejected",
    editTokenExpiresAt: { $gt: new Date() },
  }).lean()) as any;
}

/** What the fix-my-form page shows: the event and the player's saved answers. */
export async function getRegistrationForEdit(token: string) {
  const row = await findByEditToken(token);
  if (!row) return null;
  const event = await getTournamentForAdmin(String(row.tournament));
  if (!event) return null;
  return { event, registration: shapeRegistration(row) };
}

/** The player sent the form again: their answers are replaced and the payment goes back to "to check". */
export async function resubmitRegistration(input: { token: string; values: RegistrationValues; screenshot: StoredScreenshot | null; ip: string; userAgent: string }) {
  const row = await findByEditToken(input.token);
  if (!row) throw new EditLinkError("This link has expired or was already used. Please contact the organisers.");
  const others = { tournament: row.tournament, status: "registered", _id: { $ne: row._id } };
  const sameNameAndPhone = await OfflineTournamentRegistration.exists({
    ...others,
    countryCode: input.values.countryCode,
    phone: input.values.phone,
    name: new RegExp(`^${input.values.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
  });
  if (sameNameAndPhone) throw new DuplicateRegistrationError("Another registration already has this name and WhatsApp number.");
  if (input.values.fideId && (await OfflineTournamentRegistration.exists({ ...others, fideId: input.values.fideId }))) {
    throw new DuplicateRegistrationError("A player with this FIDE ID is already registered. Please check the FIDE ID, or contact the organisers.");
  }
  const updated: any = await OfflineTournamentRegistration.findOneAndUpdate(
    { _id: row._id, editTokenHash: row.editTokenHash },
    {
      $set: {
        ...input.values,
        ...(input.screenshot ? { screenshot: input.screenshot } : {}),
        paymentStatus: "pending",
        paymentCheckedByName: "",
        paymentCheckedAt: null,
        editTokenHash: "",
        editTokenExpiresAt: null,
        resubmittedAt: new Date(),
        ip: input.ip,
        userAgent: input.userAgent.slice(0, 300),
      },
      $inc: { resubmitCount: 1 },
    },
    { new: true }
  ).lean();
  if (!updated) throw new EditLinkError("This link was just used. Please contact the organisers.");
  // The old screenshot goes once the new one is saved.
  if (input.screenshot && row.screenshot?.storedName && row.screenshot.storedName !== input.screenshot.storedName) {
    const { removeScreenshot } = await import("@/lib/offlineTournaments/screenshotFiles");
    await removeScreenshot(row.screenshot.storedName).catch(() => undefined);
  }
  const event = await getTournamentForAdmin(String(updated.tournament));
  return { event, registration: shapeRegistration(updated) };
}

export async function getRegistrationScreenshot(registrationId: string) {
  if (!Types.ObjectId.isValid(registrationId)) return null;
  await dbConnect();
  const row: any = await OfflineTournamentRegistration.findById(registrationId).select("screenshot").lean();
  return row?.screenshot?.storedName ? (row.screenshot as StoredScreenshot) : null;
}
