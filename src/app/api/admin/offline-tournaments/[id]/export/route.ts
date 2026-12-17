import { forbidden, getOfflineTournamentActor } from "@/lib/offlineTournaments/access";
import { ageOn, formatEventDate } from "@/lib/offlineTournaments/config";
import { getTournamentForAdmin, listRegistrations, publicBaseUrl } from "@/lib/offlineTournaments/service";
import { toXlsx, type Sheet } from "@/lib/spreadsheet";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PAYMENT_LABEL: Record<string, string> = { pending: "To check", verified: "Verified", rejected: "Rejected", not_needed: "Free entry" };

/** The participants list as Excel. Cancelled registrations go on a second sheet. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!(await getOfflineTournamentActor("export"))) return forbidden();
  const event = await getTournamentForAdmin(params.id);
  if (!event) return new Response("Not found", { status: 404 });
  const registrations = await listRegistrations(params.id);
  const base = publicBaseUrl();

  // The event's current questions first, then any older question still answered.
  const questionLabels = event.questions.map((q) => q.text);
  for (const item of registrations) for (const answer of item.answers) if (!questionLabels.includes(answer.question)) questionLabels.push(answer.question);
  const columns: Sheet["columns"] = [
    { label: "Reg. no", type: "number" },
    { label: "Registered on", type: "datetime" },
    { label: "Player name" },
    { label: "WhatsApp" },
    { label: "Email" },
    ...(event.dobMode !== "off" ? [{ label: "Date of birth" }, { label: `Age on ${event.date}`, type: "number" as const }] : []),
    ...(event.categories.length ? [{ label: "Category" }] : []),
    ...(event.fideIdMode !== "off" ? [{ label: "FIDE ID" }] : []),
    ...(event.fideRatingMode !== "off" ? [{ label: "FIDE rating", type: "number" as const }] : []),
    ...(event.lunchOptions.length ? [{ label: "Lunch" }] : []),
    ...(event.branchOptions.length ? [{ label: "Branch" }] : []),
    ...(event.entryFee > 0 ? [{ label: "Payment" }, { label: "Screenshot" }] : []),
    ...questionLabels.map((label) => ({ label })),
    { label: "Email sent" },
    { label: "WhatsApp sent" },
    { label: "Note" },
  ];
  const rowFor = (item: (typeof registrations)[number]) => [
    item.regNo,
    item.createdAt ? new Date(item.createdAt) : "",
    item.name,
    `${item.countryCode} ${item.phone}`,
    item.email,
    ...(event.dobMode !== "off" ? [item.dob, item.dob ? ageOn(item.dob, event.date) : ""] : []),
    ...(event.categories.length ? [item.category] : []),
    ...(event.fideIdMode !== "off" ? [item.fideId] : []),
    ...(event.fideRatingMode !== "off" ? [item.fideRating ?? ""] : []),
    ...(event.lunchOptions.length ? [item.lunch] : []),
    ...(event.branchOptions.length ? [item.branch] : []),
    ...(event.entryFee > 0 ? [PAYMENT_LABEL[item.paymentStatus] || item.paymentStatus, item.screenshot ? `${base}/api/admin/offline-tournaments/registrations/${item.id}/screenshot` : ""] : []),
    ...questionLabels.map((label) => item.answers.find((answer) => answer.question === label)?.answer || ""),
    item.messages.participantEmail ? "Yes" : "No",
    item.messages.participantWhatsApp ? "Yes" : "No",
    item.adminNote,
  ];
  const active = registrations.filter((item) => item.status === "registered");
  const cancelled = registrations.filter((item) => item.status === "cancelled");
  const sheets: Sheet[] = [{ name: "Participants", columns, rows: active.map(rowFor) }];
  if (cancelled.length) sheets.push({ name: "Cancelled", columns, rows: cancelled.map(rowFor) });

  // Lunch and category counts, which the organisers plan from.
  const tally = (key: "lunch" | "category" | "branch") => {
    const counts = new Map<string, number>();
    for (const item of active) if (item[key]) counts.set(item[key], (counts.get(item[key]) || 0) + 1);
    return Array.from(counts.entries());
  };
  const summary: unknown[][] = [
    ["Tournament", event.title],
    ["Date", formatEventDate(event.date)],
    ["Venue", event.venue],
    ["Seats", `${event.seatsTaken} of ${event.seats} taken`],
    ...(event.entryFee > 0 ? [["Entry fee", `Rs. ${event.entryFee}`], ["Payments verified", String(active.filter((item) => item.paymentStatus === "verified").length)]] : []),
    ...tally("category").map(([label, count]) => [`Category: ${label}`, String(count)]),
    ...tally("lunch").map(([label, count]) => [`Lunch: ${label}`, String(count)]),
    ...tally("branch").map(([label, count]) => [`Branch: ${label}`, String(count)]),
  ];
  sheets.push({ name: "Summary", columns: [{ label: "Item" }, { label: "Value" }], rows: summary });

  const buffer = toXlsx(sheets);
  const filename = `${event.slug || "offline-tournament"}-participants.xlsx`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
