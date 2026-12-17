import { NextResponse } from "next/server";
import { errorMessage, forbidden, getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { resendParticipantMessages, sendConfirmationMessages, sendPaymentRejectedMessages } from "@/lib/offlineTournaments/messages";
import { createEditLink, deleteRegistration, getTournamentForAdmin, setAdminNote, setPaymentStatus, setRegistrationCancelled, shapeRegistration } from "@/lib/offlineTournaments/service";
import { dbConnect } from "@/lib/db";
import { OfflineTournamentRegistration } from "@/models/OfflineTournament";

export const dynamic = "force-dynamic";

/**
 * One registration's actions: `payment` (pending / verified / rejected),
 * `note`, `cancel`, `restore`, `resend`.
 * Verify sends the player's confirmation (paid entries are only "received"
 * until then); Reject needs a reason, which the player gets with a private
 * link to fix the form and send it again; the organisers get copies.
 */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || "");
  const permission = action === "note" || action === "resend" ? "edit" : "approve";
  const actor = await getOfflineTournamentActor(permission);
  if (!actor) return forbidden();
  try {
    if (action === "payment") {
      const status = String(body.status || "");
      if (!["pending", "verified", "rejected"].includes(status)) throw new Error("Unknown payment status.");
      await dbConnect();
      const before: any = await OfflineTournamentRegistration.findById(params.id).select("paymentStatus").lean().catch(() => null);
      const registration = await setPaymentStatus(params.id, status as any, actor, String(body.reason || ""));
      if (status === "pending" || before?.paymentStatus === status) return NextResponse.json({ registration });
      const event = await getTournamentForAdmin(registration.tournamentId);
      if (!event) return NextResponse.json({ registration });
      if (status === "verified") {
        const result = await sendConfirmationMessages(event, registration);
        return NextResponse.json({ registration: await fresh(params.id), result });
      }
      const editUrl = await createEditLink(registration.id, event.date);
      const result = await sendPaymentRejectedMessages(event, registration, registration.paymentRejectReason, actor.name, editUrl);
      return NextResponse.json({ registration: await fresh(params.id), result });
    }
    if (action === "note") return NextResponse.json({ registration: await setAdminNote(params.id, String(body.note || "")) });
    if (action === "cancel" || action === "restore") {
      return NextResponse.json({ registration: await setRegistrationCancelled(params.id, action === "cancel", actor) });
    }
    if (action === "resend") {
      await dbConnect();
      const row: any = await OfflineTournamentRegistration.findById(params.id).lean().catch(() => null);
      if (!row) throw new Error("Registration not found.");
      const event = await getTournamentForAdmin(String(row.tournament));
      if (!event) throw new Error("Tournament not found.");
      const note = String(body.note || "").trim().slice(0, 1000);
      const reg = shapeRegistration(row);
      // A rejected player gets a fresh edit link with the reason again.
      const editUrl = reg.paymentStatus === "rejected" && reg.status === "registered" ? await createEditLink(reg.id, event.date) : "";
      const result = await resendParticipantMessages(event, reg, note, actor.name, editUrl);
      return NextResponse.json({ registration: await fresh(params.id), result });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Could not update the registration.") }, { status: 400 });
  }
}

/** Deletes a registration for good (Delete permission). */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("delete"))) return forbidden();
  try {
    return NextResponse.json({ deleted: await deleteRegistration(params.id) });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Could not delete the registration.") }, { status: 400 });
  }
}

async function fresh(id: string) {
  return shapeRegistration(await OfflineTournamentRegistration.findById(id).lean());
}
