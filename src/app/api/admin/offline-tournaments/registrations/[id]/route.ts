import { NextResponse } from "next/server";
import { errorMessage, forbidden, getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { resendParticipantMessages } from "@/lib/offlineTournaments/messages";
import { deleteRegistration, getTournamentForAdmin, setAdminNote, setPaymentStatus, setRegistrationCancelled, shapeRegistration } from "@/lib/offlineTournaments/service";
import { dbConnect } from "@/lib/db";
import { OfflineTournamentRegistration } from "@/models/OfflineTournament";

export const dynamic = "force-dynamic";

/**
 * One registration's actions: `payment` (pending / verified / rejected),
 * `note`, `cancel`, `restore`, `resend` (the player's email + WhatsApp).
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
      return NextResponse.json({ registration: await setPaymentStatus(params.id, status as any, actor) });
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
      const result = await resendParticipantMessages(event, shapeRegistration(row));
      const fresh = await OfflineTournamentRegistration.findById(params.id).lean();
      return NextResponse.json({ registration: shapeRegistration(fresh), result });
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
