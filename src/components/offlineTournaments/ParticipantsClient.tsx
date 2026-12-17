"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  CopyCheck,
  Download,
  ExternalLink,
  ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  RotateCcw,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { ageOn, DUPLICATE_REASON_LABEL, findDuplicates, formatDob, formatEventDate } from "@/lib/offlineTournaments/config";
import type { OfflineRegistrationView, OfflineTournamentView } from "@/lib/offlineTournaments/service";

const STATE_LABEL: Record<string, { label: string; className: string }> = {
  open: { label: "Taking registrations", className: "bg-emerald-100 text-emerald-800" },
  full: { label: "Full: form closed", className: "bg-amber-100 text-amber-800" },
  closed: { label: "Closed", className: "bg-rose-100 text-rose-700" },
  draft: { label: "Draft: link not live", className: "bg-slate-100 text-slate-700" },
};

const PAYMENT: Record<string, { label: string; className: string }> = {
  pending: { label: "To check", className: "bg-amber-100 text-amber-800" },
  verified: { label: "Verified", className: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Rejected", className: "bg-rose-100 text-rose-700" },
  not_needed: { label: "Free", className: "bg-slate-100 text-slate-600" },
};

type Can = Record<string, boolean>;

export default function ParticipantsClient({
  tournament,
  initialRegistrations,
  publicUrl,
  can,
}: {
  tournament: OfflineTournamentView;
  initialRegistrations: OfflineRegistrationView[];
  publicUrl: string;
  can: Can;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRegistrations);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"registered" | "cancelled" | "pending" | "duplicates">("registered");
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);

  const active = rows.filter((row) => row.status === "registered");
  const cancelled = rows.filter((row) => row.status === "cancelled");
  const toCheck = active.filter((row) => row.paymentStatus === "pending");
  const verified = active.filter((row) => row.paymentStatus === "verified");
  const state = STATE_LABEL[tournament.state] || STATE_LABEL.draft;
  const seatsTaken = active.length;
  const duplicates = useMemo(() => findDuplicates(rows), [rows]);
  const duplicateRows = active.filter((row) => duplicates.has(row.id));

  const visible = useMemo(() => {
    const list = show === "cancelled" ? cancelled : show === "pending" ? toCheck : show === "duplicates" ? duplicateRows : active;
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((row) => [row.name, row.email, row.phone, row.fideId, row.category, row.branch, String(row.regNo)].some((value) => value.toLowerCase().includes(q)));
  }, [show, cancelled, toCheck, active, duplicateRows, query]);

  async function deleteRow(row: OfflineRegistrationView) {
    const seatNote = row.status === "registered" ? " Their seat becomes free." : "";
    if (!window.confirm(`Delete #${row.regNo} ${row.name} for good?${seatNote} The registration and payment screenshot are removed and can't be brought back.`)) return;
    setBusy(row.id);
    try {
      const response = await fetch(`/api/admin/offline-tournaments/registrations/${row.id}`, { method: "DELETE" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Could not delete.");
      setRows((current) => current.filter((item) => item.id !== row.id));
      toast.success(`#${row.regNo} ${row.name} deleted.`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete.");
    } finally {
      setBusy("");
    }
  }

  async function act(row: OfflineRegistrationView, body: Record<string, unknown>, success: string) {
    setBusy(row.id);
    try {
      const response = await fetch(`/api/admin/offline-tournaments/registrations/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Could not do that.");
      setRows((current) => current.map((item) => (item.id === row.id ? payload.registration : item)));
      if (body.action === "resend") {
        const sent = [payload.result?.participantEmail ? "email" : "", payload.result?.participantWhatsApp ? "WhatsApp" : ""].filter(Boolean);
        toast.success(sent.length ? `Sent again by ${sent.join(" + ")}.` : "Nothing was delivered (WhatsApp template may still be off).");
      } else toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not do that.");
    } finally {
      setBusy("");
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy blocked: select the link by hand.");
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${tournament.title}"? This can't be undone.`)) return;
    const response = await fetch(`/api/admin/offline-tournaments/${tournament.id}`, { method: "DELETE" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return toast.error(payload?.error || "Could not delete.");
    toast.success("Tournament deleted.");
    router.push("/admin/offline-tournaments");
    router.refresh();
  }

  const shareText = `Register for the ${tournament.title} (${formatEventDate(tournament.date)}): ${publicUrl}`;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/admin/offline-tournaments" className="inline-flex items-center gap-1 text-sm font-bold text-brand hover:underline">
        <ArrowLeft size={15} /> Offline Tournaments
      </Link>

      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black text-brand-900 sm:text-2xl">{tournament.title}</h1>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${state.className}`}>{state.label}</span>
            </div>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1"><CalendarDays size={14} /> {formatEventDate(tournament.date)}{tournament.reportingTime ? ` · Reporting ${tournament.reportingTime}` : ""}</span>
              {tournament.venue ? <span className="inline-flex items-start gap-1"><MapPin size={14} className="mt-0.5 shrink-0" /> {tournament.venue}</span> : null}
              {tournament.venueMapUrl ? <a href={tournament.venueMapUrl} target="_blank" rel="noreferrer" className="font-bold text-brand hover:underline">Map</a> : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can.edit ? (
              <Link href={`/admin/offline-tournaments/${tournament.id}/edit`} className="btn-outline inline-flex items-center gap-1.5">
                <Pencil size={15} /> Edit
              </Link>
            ) : null}
            {can.export ? (
              <a href={`/api/admin/offline-tournaments/${tournament.id}/export`} className="btn-primary inline-flex items-center gap-1.5">
                <Download size={15} /> Download Excel
              </a>
            ) : null}
            {can.delete && !seatsTaken ? (
              <button type="button" onClick={remove} className="btn-ghost inline-flex items-center gap-1.5 text-rose-700">
                <Trash2 size={15} /> Delete
              </button>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl bg-[#faf6fd] p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Public registration link</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-all text-sm font-bold text-brand-900">{publicUrl}</span>
            <button type="button" onClick={copyLink} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100">
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
            </button>
            <a href={publicUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100">
              <ExternalLink size={13} /> Open
            </a>
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100">
              <MessageCircle size={13} /> Share on WhatsApp
            </a>
          </div>
          {tournament.status === "draft" ? <p className="mt-1 text-xs text-amber-700">The link shows “not found” until the status is set to Open.</p> : null}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Registered" value={`${seatsTaken} / ${tournament.seats}`} />
          <Stat label="Seats left" value={String(Math.max(0, tournament.seats - seatsTaken))} />
          {tournament.entryFee > 0 ? (
            <>
              <Stat label="Payments to check" value={String(toCheck.length)} tone={toCheck.length ? "amber" : undefined} />
              <Stat label={`Verified (₹${tournament.entryFee})`} value={`${verified.length} · ₹${(verified.length * tournament.entryFee).toLocaleString("en-IN")}`} />
            </>
          ) : (
            <>
              <Stat label="Entry" value="Free" />
              <Stat label="Cancelled" value={String(cancelled.length)} />
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([
          ["registered", `Registered (${active.length})`],
          ...(tournament.entryFee > 0 ? [["pending", `Payment to check (${toCheck.length})`]] : []),
          ["cancelled", `Cancelled (${cancelled.length})`],
          ...(duplicateRows.length ? [["duplicates", `Possible duplicates (${duplicateRows.length})`]] : []),
        ] as [typeof show, string][]).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setShow(key)} className={`rounded-full px-3 py-1.5 text-sm font-bold ${show === key ? "bg-brand text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
            {label}
          </button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-9" placeholder="Search name, phone, FIDE ID…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      {!visible.length ? (
        <div className="card p-8 text-center text-sm text-slate-600">{rows.length ? "No one matches." : "No registrations yet. Share the public link to start."}</div>
      ) : (
        <div className="grid gap-3">
          {visible.map((row) => {
            const payment = PAYMENT[row.paymentStatus] || PAYMENT.pending;
            const isBusy = busy === row.id;
            return (
              <div key={row.id} className={`card p-4 ${row.status === "cancelled" ? "opacity-70" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-brand px-2 py-0.5 text-sm font-black text-white">#{row.regNo}</span>
                      <h3 className="font-black text-brand-900">{row.name}</h3>
                      {tournament.entryFee > 0 ? <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${payment.className}`}>{payment.label}</span> : null}
                      {duplicates.get(row.id)?.length && row.status === "registered" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-800">
                          <CopyCheck size={12} /> Possible duplicate
                        </span>
                      ) : null}
                      {row.status === "cancelled" ? <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">Cancelled{row.cancelledByName ? ` by ${row.cancelledByName}` : ""}</span> : null}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
                      <a className="font-semibold text-emerald-700 hover:underline" href={`https://wa.me/${row.countryCode.replace(/\D/g, "")}${row.phone}`} target="_blank" rel="noreferrer">
                        {row.countryCode} {row.phone}
                      </a>
                      {row.email ? <a className="hover:underline" href={`mailto:${row.email}`}>{row.email}</a> : <span className="text-slate-400">no email</span>}
                    </div>
                    {row.status === "registered" && duplicates.get(row.id)?.length ? (
                      <p className="mt-2 rounded-lg bg-orange-50 px-3 py-1.5 text-sm text-orange-900">
                        {duplicates
                          .get(row.id)!
                          .map((match) => `Matches #${match.regNo} (${match.reasons.map((reason) => DUPLICATE_REASON_LABEL[reason]).join(", ")})`)
                          .join(" · ")}
                        . Siblings can share a number: cancel or delete only if it&rsquo;s the same player.
                      </p>
                    ) : null}
                    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                      {row.dob ? <Info label="DOB" value={`${formatDob(row.dob)} (age ${ageOn(row.dob, tournament.date)})`} /> : null}
                      {row.category ? <Info label="Category" value={row.category} /> : null}
                      {row.fideId ? (
                        <Info label="FIDE ID" value={<a className="text-brand hover:underline" href={`https://ratings.fide.com/profile/${row.fideId}`} target="_blank" rel="noreferrer">{row.fideId}</a>} />
                      ) : null}
                      {row.fideRating != null ? <Info label="Rating" value={String(row.fideRating)} /> : null}
                      {row.lunch ? <Info label="Lunch" value={row.lunch} /> : null}
                      {row.branch ? <Info label="Branch" value={row.branch} /> : null}
                      {row.answers.map((item) => (
                        <Info key={item.id} label={item.question} value={item.type === "date" ? formatDob(item.answer) : item.answer} />
                      ))}
                    </dl>
                    <p className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                      <span>Registered {row.createdAt ? new Date(row.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : ""}</span>
                      <span className="inline-flex items-center gap-1"><Mail size={12} /> {row.messages.participantEmail ? "email sent" : "email not sent"}</span>
                      <span className="inline-flex items-center gap-1"><MessageCircle size={12} /> {row.messages.participantWhatsApp ? "WhatsApp sent" : "WhatsApp not sent"}</span>
                      {row.paymentCheckedByName ? <span>Payment checked by {row.paymentCheckedByName}</span> : null}
                    </p>
                    {row.adminNote ? <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-sm text-amber-900">Note: {row.adminNote}</p> : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {row.screenshot ? (
                      <a href={`/api/admin/offline-tournaments/registrations/${row.id}/screenshot`} target="_blank" rel="noreferrer" className="btn-outline inline-flex items-center gap-1.5 text-sm">
                        <ImageIcon size={15} /> Screenshot
                      </a>
                    ) : null}
                    {can.approve && row.status === "registered" && tournament.entryFee > 0 ? (
                      <>
                        {row.paymentStatus !== "verified" ? (
                          <button type="button" disabled={isBusy} onClick={() => act(row, { action: "payment", status: "verified" }, "Payment marked verified.")} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                            <CheckCircle2 size={15} /> Verify
                          </button>
                        ) : null}
                        {row.paymentStatus !== "rejected" ? (
                          <button type="button" disabled={isBusy} onClick={() => act(row, { action: "payment", status: "rejected" }, "Payment marked rejected.")} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                            <XCircle size={15} /> Reject
                          </button>
                        ) : null}
                      </>
                    ) : null}
                    {can.edit && row.status === "registered" ? (
                      <>
                        <button type="button" disabled={isBusy} title="Send the confirmation email and WhatsApp again" onClick={() => act(row, { action: "resend" }, "")} className="btn-ghost inline-flex items-center gap-1 text-sm disabled:opacity-50">
                          <Send size={15} /> Resend
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            const note = window.prompt("Note for this player (staff only):", row.adminNote);
                            if (note !== null) void act(row, { action: "note", note }, "Note saved.");
                          }}
                          className="btn-ghost inline-flex items-center gap-1 text-sm disabled:opacity-50"
                        >
                          <Pencil size={15} /> Note
                        </button>
                      </>
                    ) : null}
                    {can.approve ? (
                      row.status === "registered" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (window.confirm(`Cancel #${row.regNo} ${row.name}? Their seat becomes free again.`)) void act(row, { action: "cancel" }, "Registration cancelled; the seat is free.");
                          }}
                          className="btn-ghost inline-flex items-center gap-1 text-sm text-rose-700 disabled:opacity-50"
                        >
                          <Ban size={15} /> Cancel
                        </button>
                      ) : (
                        <button type="button" disabled={isBusy} onClick={() => act(row, { action: "restore" }, "Registration restored.")} className="btn-ghost inline-flex items-center gap-1 text-sm disabled:opacity-50">
                          <RotateCcw size={15} /> Restore
                        </button>
                      )
                    ) : null}
                    {can.delete ? (
                      <button type="button" disabled={isBusy} onClick={() => deleteRow(row)} className="btn-ghost inline-flex items-center gap-1 text-sm text-rose-700 disabled:opacity-50">
                        <Trash2 size={15} /> Delete
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "amber" }) {
  return (
    <div className={`rounded-xl border p-3 ${tone === "amber" ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-white"}`}>
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-black text-brand-900">{value}</p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-1">
      <dt className="text-slate-500">{/[?:]$/.test(label) ? label : `${label}:`}</dt>
      <dd className="font-semibold text-slate-800">{value}</dd>
    </div>
  );
}
