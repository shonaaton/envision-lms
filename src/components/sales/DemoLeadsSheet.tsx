"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { AlarmClock, MessageCircle, Phone, PhoneMissed, PhoneOutgoing, Trash2, X } from "lucide-react";
import { DEFAULT_MISSED_CALL_REMINDER, MISSED_CALL_REMINDER_CHOICES } from "@/lib/demoLeadCalls";
import type { LeadSourceSummary } from "@/lib/leadSource";
import { LeadCopyButton } from "@/components/sales/LeadCopyButton";
import LocalTime, { type LocalTimeInfo } from "@/components/LocalTime";

/**
 * The Demo Leads CRM: a sheet (one lead per row) from tablet width up, and one
 * card per lead on phones, where a 12-column sheet cannot fit and the
 * salespeople mostly work from (2026-11-12, user: "new ui for mobile").
 *
 * Everything shown is prepared on the server (labels, dates in IST), so this
 * component only lays it out and submits the page's server actions. Stage and
 * salesperson save as soon as a new value is picked. Both layouts share the
 * same controls below, so a rule changed in one changes in both.
 *
 * Calls (2026-11-12): after a call the salesperson presses Picked up or Missed,
 * optionally with remarks; the server stamps the time. They can also set
 * themselves a call-back reminder, which arrives as a task and an email.
 */

export type DemoLeadSheetRow = {
  id: string;
  name: string;
  /** "" on requests sent before the form asked for one (2026-11-12). */
  email: string;
  /** The ad or website the family came from. */
  source: LeadSourceSummary;
  received: string;
  phoneLabel: string;
  /** The family's timezone: the demo form's browser zone, else the dialling code. */
  localTime: LocalTimeInfo;
  telHref: string;
  whatsappHref: string;
  /** "manual": added by hand in the CRM, so there was never a code to check. */
  verification: "verified" | "failed" | "unverified" | "manual";
  age: string;
  level: string;
  /** The assessment form (2026-12-02): child's first name, routing and answers, as labels. "" on older leads. */
  childName: string;
  tier: string;
  tierLabel: string;
  urgent: boolean;
  answers: { goal: string; format: string; fees: string; start: string; parentConfirmed: boolean };
  /** The WhatsApp nurture sequence, as labels. */
  nurture: { status: string; summary: string; sent: Array<{ label: string; ok: boolean }>; booked: string; optedOut: boolean };
  classPreference: string;
  callTime: string;
  demoSlot: string;
  stage: string;
  /** Converted leads: the invoice and its total. */
  invoiceLabel: string;
  /** The centre of an "Offline lead", e.g. "Bowbazar centre". */
  offlineLabel: string;
  /** What the family asked for: "online" or a centre slug (the centre picker starts there). */
  interest: string;
  ownerId: string;
  ownerName: string;
  noteCount: number;
  callCount: number;
  lastCall: { outcome: string; label: string; at: string } | null;
  /** Open call-backs, soonest first. "sent" = due, no call logged since. */
  reminders: Array<{ id: string; dueLabel: string; note: string; status: "scheduled" | "sent"; forName: string; mine: boolean; canCancel: boolean }>;
  /** Newest first. */
  log: Array<{ kind: string; outcome: string; text: string; byName: string; at: string }>;
  /** The new-lead WhatsApp messages, as labels ("Sent 20 Nov, 2:05 pm", "Not sent: ..."). */
  whatsapp: { welcome: string; brochures: string; confirmed: string; callLinkOpened: string; failed: boolean };
  /** The stored values, as the Edit details form starts from them. */
  edit: {
    name: string;
    email: string;
    /** Digits only, e.g. "91". */
    countryCode: string;
    phone: string;
    ageGroup: string;
    childLevel: string;
    interest: string;
    preferredTime: string;
    demoSlotDate: string;
    demoSlotTime: string;
    manualSource: string;
  };
};

export type ReminderFormState = { error: string; saved: number };

type Option = { value: string; label: string };
export type LeadEditOptions = { dialCodes: Option[]; ageGroups: Option[]; childLevels: Option[]; interests: Option[]; sources: Option[] };

type Action = (formData: FormData) => void | Promise<void>;
type ReminderAction = (state: ReminderFormState, formData: FormData) => Promise<ReminderFormState>;

type Props = {
  rows: DemoLeadSheetRow[];
  stages: Array<{ value: string; label: string }>;
  owners: Array<{ id: string; name: string }>;
  canManage: boolean;
  seesAll: boolean;
  /** Admins, and salespeople on their own leads (the page only lists those to them). */
  canDelete: boolean;
  moveStage: Action;
  /** Converted asks for the invoice number first; same state shape as the reminder form. */
  convertLead: ReminderAction;
  addNote: Action;
  changeOwner: Action;
  deleteLead: Action;
  logCall: Action;
  /** "Send welcome" / "Send fee PDFs"; same state shape as the reminder form. */
  sendWhatsApp: ReminderAction;
  /** Nurture sequence: start, restart, stop, send next now. */
  nurtureAction: ReminderAction;
  setReminder: ReminderAction;
  cancelReminder: Action;
  /** The earliest value the reminder box accepts (now, IST). */
  reminderMin: string;
  reminderPresets: Array<{ label: string; value: string }>;
  /** Saves the Edit details form; same state shape as the reminder form. */
  editLead: ReminderAction;
  editOptions: LeadEditOptions;
  /** Moves the lead to the "Offline lead" stage for a centre; same state shape as the reminder form. */
  moveOffline: ReminderAction;
  /** The lead to open on arrival: the one a reminder email links to. */
  initialOpen?: string | null;
};

type Shared = Omit<Props, "rows" | "initialOpen">;

const STAGE_STYLES: Record<string, string> = {
  new: "bg-amber-100 text-amber-900",
  qualified: "bg-sky-100 text-sky-900",
  demo_taken: "bg-violet-100 text-violet-900",
  converted: "bg-emerald-100 text-emerald-900",
  lost: "bg-slate-200 text-slate-700",
  offline: "bg-orange-100 text-orange-900",
};

const OFFLINE_CENTRES = [
  { value: "bowbazar", label: "Bowbazar" },
  { value: "new-alipore", label: "New Alipore" },
  { value: "haridevpur", label: "Haridevpur" },
  { value: "jodhpur-park", label: "Jodhpur Park" },
];

const VERIFICATION: Record<DemoLeadSheetRow["verification"], { label: string; style: string }> = {
  verified: { label: "Verified", style: "bg-emerald-100 text-emerald-800" },
  failed: { label: "Code not sent", style: "bg-rose-100 text-rose-800" },
  unverified: { label: "Not verified", style: "bg-rose-100 text-rose-800" },
  manual: { label: "Added by hand", style: "bg-slate-200 text-slate-700" },
};

const TIER_STYLES: Record<string, string> = {
  priority: "bg-emerald-100 text-emerald-900",
  nurture: "bg-sky-100 text-sky-900",
  long_nurture: "bg-slate-200 text-slate-700",
};

/** Lead type from the assessment form, the answers that decided it, and whether the nurture messages are running. */
function IntentSummary({ row }: { row: DemoLeadSheetRow }) {
  if (!row.tier) return <span className="text-slate-400">Not asked</span>;
  return (
    <span className="block space-y-1 text-[11px] leading-4">
      <span className="flex flex-wrap gap-1">
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.04em] ${TIER_STYLES[row.tier] || "bg-slate-100"}`}>{row.tierLabel}</span>
        {row.urgent ? <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.04em] text-rose-800">Urgent</span> : null}
      </span>
      <span className="block text-slate-700">{row.answers.fees}</span>
      <span className="block text-slate-500">{row.answers.format} · {row.answers.start}</span>
      {row.nurture.status === "active" ? <span className="block font-semibold text-sky-800">Nurture running</span> : null}
      {row.nurture.booked ? <span className="block font-semibold text-emerald-800">Tapped Book assessment</span> : null}
    </span>
  );
}

const OUTCOME_STYLES: Record<string, string> = {
  picked_up: "bg-emerald-100 text-emerald-800",
  missed: "bg-rose-100 text-rose-800",
};

const TH = "border-b border-r border-slate-200 bg-slate-100 px-2 py-2 text-left text-[10px] font-black uppercase tracking-[0.04em] text-slate-600 last:border-r-0";
const TD = "break-words border-b border-r border-slate-200 px-2 py-2 align-middle last:border-r-0";
const SECTION_LABEL = "mb-2 text-[10px] font-black uppercase tracking-[0.08em] text-slate-500";

function leadCopyFields(row: DemoLeadSheetRow, stages: Props["stages"], seesAll: boolean) {
  return [
    { label: "Parent", value: row.name },
    { label: "WhatsApp", value: row.phoneLabel },
    { label: "Email", value: row.email || "Not given" },
    { label: "Received", value: row.received },
    ...(row.childName ? [{ label: "Child", value: row.childName }] : []),
    { label: "Age", value: row.age },
    { label: "Level", value: row.level },
    ...(row.tier
      ? [
          { label: "Lead type", value: `${row.tierLabel}${row.urgent ? " (urgent)" : ""}` },
          { label: "Goal", value: row.answers.goal },
          { label: "Coaching format", value: row.answers.format },
          { label: "Fees", value: row.answers.fees },
          { label: "Start", value: row.answers.start },
          { label: "Parent confirmed", value: row.answers.parentConfirmed ? "Yes" : "No" },
        ]
      : []),
    { label: "Nurture WhatsApp", value: row.nurture.summary },
    { label: "Class preference", value: row.classPreference },
    { label: "Time to call", value: row.callTime || "Not given" },
    { label: "Demo slot", value: row.demoSlot || "Not chosen" },
    { label: "Stage", value: stages.find((stage) => stage.value === row.stage)?.label || row.stage },
    ...(seesAll ? [{ label: "Salesperson", value: row.ownerName || "Unassigned" }] : []),
    { label: "Verification", value: VERIFICATION[row.verification].label },
    { label: "Source", value: row.source.headline },
    ...row.source.details,
    ...(row.invoiceLabel ? [{ label: "Invoice", value: row.invoiceLabel }] : []),
    { label: "Calls logged", value: String(row.callCount) },
    { label: "Reminders", value: row.reminders.length ? row.reminders.map((reminder) => `${reminder.dueLabel} | ${reminder.status === "sent" ? "Due now" : "Scheduled"} | ${reminder.forName}${reminder.note ? ` | ${reminder.note}` : ""}`).join("\n") : "None" },
    { label: "History (newest first)", value: row.log.length ? row.log.map((entry) => `${entry.at} | ${entry.byName || "System"}\n${entry.text}`).join("\n\n") : "Nothing logged yet" },
  ];
}

function leadCopyText(row: DemoLeadSheetRow, stages: Props["stages"], seesAll: boolean) {
  return leadCopyFields(row, stages, seesAll).map(({ label, value }) => `${label}: ${value}`).join("\n");
}

function VerificationBadge({ row }: { row: DemoLeadSheetRow }) {
  const verification = VERIFICATION[row.verification];
  return (
    <span className={`block w-fit rounded-full px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.04em] ${verification.style}`}>{verification.label}</span>
  );
}

function OutcomeBadge({ outcome, label }: { outcome: string; label: string }) {
  return <span className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.04em] ${OUTCOME_STYLES[outcome] || "bg-slate-100 text-slate-700"}`}>{label}</span>;
}

/** The last call and the next call-back, for the sheet cell and the card. */
function CallSummary({ row }: { row: DemoLeadSheetRow }) {
  const next = row.reminders[0];
  return (
    <span className="block space-y-0.5 text-[11px] leading-4">
      {row.lastCall ? (
        <span className="block">
          <OutcomeBadge outcome={row.lastCall.outcome} label={row.lastCall.label} />
          <span className="ml-1 text-slate-600">{row.lastCall.at}</span>
        </span>
      ) : (
        <span className="block text-slate-400">No call logged</span>
      )}
      {next ? (
        <span className={`flex items-start gap-1 font-semibold ${next.status === "sent" ? "text-rose-700" : "text-amber-800"}`}>
          <AlarmClock size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{next.status === "sent" ? `Call-back due (${next.dueLabel})` : next.dueLabel}</span>
        </span>
      ) : null}
    </span>
  );
}

function InvoiceLine({ row }: { row: DemoLeadSheetRow }) {
  if ((row.stage === "offline" || row.stage === "lost") && row.offlineLabel) return <span className="mt-1 block text-[11px] font-semibold leading-4 text-orange-800">{row.offlineLabel}</span>;
  if (row.stage !== "converted" || !row.invoiceLabel) return null;
  return <span className="mt-1 block text-[11px] font-semibold leading-4 text-emerald-800">{row.invoiceLabel}</span>;
}

/**
 * Converted is the one stage that does not save on pick: it asks for the
 * invoice number, whose total is the Purchase value Meta receives.
 */
function ConvertForm({ row, convertLead, onClose }: Pick<Shared, "convertLead"> & { row: DemoLeadSheetRow; onClose: () => void }) {
  const [state, action] = useFormState(convertLead, { error: "", saved: 0 });
  useEffect(() => {
    if (state.saved) onClose();
  }, [state.saved, onClose]);
  return (
    <form action={action} className="mt-1 space-y-1 rounded-md border border-emerald-200 bg-emerald-50 p-1.5">
      <input type="hidden" name="lead" value={row.id} />
      <label className="block text-[10px] font-black uppercase tracking-[0.04em] text-emerald-900" htmlFor={`invoice-${row.id}`}>
        Invoice number
      </label>
      <input
        id={`invoice-${row.id}`}
        name="invoice"
        required
        autoFocus
        autoComplete="off"
        maxLength={80}
        placeholder="e.g. INV-0042"
        className="h-8 w-full rounded border border-emerald-300 bg-white px-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-brand"
      />
      {state.error ? <p className="text-[11px] font-semibold leading-4 text-rose-700">{state.error}</p> : null}
      <div className="flex gap-1">
        <ConvertButton />
        <button type="button" onClick={onClose} className="h-7 rounded px-2 text-[11px] font-black text-slate-600 hover:bg-white">
          Cancel
        </button>
      </div>
    </form>
  );
}

/** "Offline lead" asks which centre before it saves. Bowbazar leads also go to its Lead Center. */
function OfflineForm({ row, moveOffline, onClose }: Pick<Shared, "moveOffline"> & { row: DemoLeadSheetRow; onClose: () => void }) {
  const [state, action] = useFormState(moveOffline, { error: "", saved: 0 });
  useEffect(() => {
    if (state.saved) onClose();
  }, [state.saved, onClose]);
  const preset = OFFLINE_CENTRES.some((centre) => centre.value === row.interest) ? row.interest : "";
  return (
    <form action={action} className="mt-1 space-y-1 rounded-md border border-orange-200 bg-orange-50 p-1.5">
      <input type="hidden" name="lead" value={row.id} />
      <label className="block text-[10px] font-black uppercase tracking-[0.04em] text-orange-900" htmlFor={`centre-${row.id}`}>
        Centre
      </label>
      <select
        id={`centre-${row.id}`}
        name="branch"
        required
        defaultValue={preset}
        className="h-8 w-full rounded border border-orange-300 bg-white px-1 text-xs font-semibold text-slate-900 outline-none focus:border-brand"
      >
        <option value="" disabled>Choose centre</option>
        {OFFLINE_CENTRES.map((centre) => (
          <option key={centre.value} value={centre.value}>{centre.label}</option>
        ))}
      </select>
      <p className="text-[10px] leading-4 text-orange-900/80">
        Bowbazar: goes to its Lead Center and the family gets the slots and fees. Other centres: the centre head gets it on WhatsApp, with reminders on day 5 and day 10.
      </p>
      {state.error ? <p className="text-[11px] font-semibold leading-4 text-rose-700">{state.error}</p> : null}
      <div className="flex gap-1">
        <OfflineButton />
        <button type="button" onClick={onClose} className="h-7 rounded px-2 text-[11px] font-black text-slate-600 hover:bg-white">
          Cancel
        </button>
      </div>
    </form>
  );
}

function OfflineButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="h-7 rounded bg-orange-700 px-2 text-[11px] font-black text-white disabled:opacity-60">
      {pending ? "Saving…" : "Move"}
    </button>
  );
}

function ConvertButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="h-7 rounded bg-emerald-700 px-2 text-[11px] font-black text-white disabled:opacity-60">
      {pending ? "Saving…" : "Mark converted"}
    </button>
  );
}

function StageControl({
  row,
  stages,
  canManage,
  moveStage,
  convertLead,
  moveOffline,
  className = "",
}: Pick<Shared, "stages" | "canManage" | "moveStage" | "convertLead" | "moveOffline"> & { row: DemoLeadSheetRow; className?: string }) {
  const [converting, setConverting] = useState(false);
  const [offline, setOffline] = useState(false);
  // Bumped on Cancel, so the select drops back to the saved stage.
  const [resetKey, setResetKey] = useState(0);
  const closeConvert = useCallback(() => {
    setConverting(false);
    setResetKey((key) => key + 1);
  }, []);
  const closeOffline = useCallback(() => {
    setOffline(false);
    setResetKey((key) => key + 1);
  }, []);
  if (!canManage) {
    return (
      <span className="block">
        <span className={`inline-block rounded-md px-2 py-1 text-xs font-black ${STAGE_STYLES[row.stage] || ""}`}>
          {stages.find((stage) => stage.value === row.stage)?.label || row.stage}
        </span>
        <InvoiceLine row={row} />
      </span>
    );
  }
  return (
    <div>
      <form action={moveStage}>
        <input type="hidden" name="lead" value={row.id} />
        <select
          key={`${row.stage}-${resetKey}`}
          name="stage"
          defaultValue={row.stage}
          aria-label={`Stage for ${row.name}`}
          onChange={(event) => {
            if (event.currentTarget.value === "converted") {
              setOffline(false);
              setConverting(true);
              return;
            }
            if (event.currentTarget.value === "offline") {
              setConverting(false);
              setOffline(true);
              return;
            }
            setConverting(false);
            setOffline(false);
            event.currentTarget.form?.requestSubmit();
          }}
          className={`w-full cursor-pointer rounded-md border border-transparent px-1 font-black outline-none focus:border-brand ${STAGE_STYLES[row.stage] || ""} ${className || "h-8 text-xs"}`}
        >
          {stages.map((stage) => (
            <option key={stage.value} value={stage.value}>{stage.label}</option>
          ))}
        </select>
      </form>
      {converting && row.stage !== "converted" ? (
        <ConvertForm row={row} convertLead={convertLead} onClose={closeConvert} />
      ) : offline ? (
        <OfflineForm row={row} moveOffline={moveOffline} onClose={closeOffline} />
      ) : (
        <InvoiceLine row={row} />
      )}
    </div>
  );
}

function OwnerControl({ row, owners, changeOwner, className = "" }: Pick<Shared, "owners" | "changeOwner"> & { row: DemoLeadSheetRow; className?: string }) {
  if (!owners.length) return <>{row.ownerName || <span className="text-slate-400">Unassigned</span>}</>;
  return (
    <form action={changeOwner}>
      <input type="hidden" name="lead" value={row.id} />
      <select
        key={row.ownerId}
        name="owner"
        defaultValue={row.ownerId}
        aria-label={`Salesperson for ${row.name}`}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className={`w-full cursor-pointer rounded-md border border-slate-200 bg-white px-1 font-bold text-slate-900 outline-none focus:border-brand ${className || "h-8 text-xs"}`}
      >
        {row.ownerId && !owners.some((owner) => owner.id === row.ownerId) ? <option value={row.ownerId}>{row.ownerName}</option> : null}
        {!row.ownerId ? <option value="">Unassigned</option> : null}
        {owners.map((owner) => (
          <option key={owner.id} value={owner.id}>{owner.name}</option>
        ))}
      </select>
    </form>
  );
}

function DeleteControl({ row, deleteLead, className = "" }: Pick<Shared, "deleteLead"> & { row: DemoLeadSheetRow; className?: string }) {
  return (
    <form
      action={deleteLead}
      onSubmit={(event) => {
        if (!window.confirm(`Delete the lead for ${row.name} (${row.phoneLabel})? Its notes and history go with it, and this cannot be undone.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="lead" value={row.id} />
      <button aria-label={`Delete the lead for ${row.name}`} title="Delete lead" className={`rounded-md text-rose-600 hover:bg-rose-50 hover:text-rose-800 ${className || "p-1"}`}>
        <Trash2 size={15} />
      </button>
    </form>
  );
}

function SourceDetails({ row }: { row: DemoLeadSheetRow }) {
  return (
    <>
      <span className={`block font-bold ${row.source.channel === "meta_ad" ? "text-blue-800" : row.source.channel === "unknown" ? "text-slate-400" : "text-slate-900"}`}>
        {row.source.headline}
      </span>
      {row.source.details
        .filter((item) => ["Campaign", "Ad set", "Ad"].includes(item.label))
        .map((item) => (
          <span key={item.label} className="block text-[11px] text-slate-600" title={`${item.label}: ${item.value}`}>
            <span className="font-semibold text-slate-500">{item.label}:</span> {item.value}
          </span>
        ))}
      {row.classPreference !== "Online classes" ? <span className="mt-1 block text-[11px] font-semibold text-amber-800">{row.classPreference}</span> : null}
    </>
  );
}

/** Both outcome buttons, disabled while one is saving so a double tap logs one call. */
function OutcomeButtons({ setOutcome }: { setOutcome: (value: string) => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex">
      <button
        type="submit"
        disabled={pending}
        onClick={() => setOutcome("picked_up")}
        className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        <PhoneOutgoing size={15} aria-hidden="true" /> Picked up
      </button>
      <button
        type="submit"
        disabled={pending}
        onClick={() => setOutcome("missed")}
        className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 text-sm font-black text-white hover:bg-rose-700 disabled:opacity-60"
      >
        <PhoneMissed size={15} aria-hidden="true" /> Missed
      </button>
    </div>
  );
}

function CallLogForm({ row, logCall }: Pick<Shared, "logCall"> & { row: DemoLeadSheetRow }) {
  const outcome = useRef<HTMLInputElement>(null);
  return (
    // Keyed on the call count: once the call is saved the form comes back empty.
    <form key={row.callCount} action={logCall} className="rounded-xl border border-slate-200 bg-white p-3">
      <p className={SECTION_LABEL}>Log a call</p>
      <input type="hidden" name="lead" value={row.id} />
      <input ref={outcome} type="hidden" name="outcome" defaultValue="" />
      <textarea
        name="remarks"
        maxLength={1000}
        rows={2}
        aria-label={`Remarks on the call with ${row.name}`}
        placeholder="Remarks: what was said, or why it didn't connect (optional)"
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-brand"
      />
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <OutcomeButtons
          setOutcome={(value) => {
            if (outcome.current) outcome.current.value = value;
          }}
        />
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          If missed, remind me
          <select
            name="remindAfterMissed"
            defaultValue={DEFAULT_MISSED_CALL_REMINDER}
            className="h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs font-bold text-slate-900 outline-none focus:border-brand"
          >
            {MISSED_CALL_REMINDER_CHOICES.map((choice) => (
              <option key={choice.value} value={choice.value}>{choice.label}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500">
        The date and time are recorded automatically. A missed call sets a call-back for you (moved to 11 AM if it would fall outside 9 AM to 8 PM), unless you already have one on this lead.
      </p>
    </form>
  );
}

function SaveReminderButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary h-10 text-xs disabled:opacity-60">
      {pending ? "Saving..." : "Set reminder"}
    </button>
  );
}

function ReminderPanel({ row, setReminder, cancelReminder, reminderMin, reminderPresets }: Pick<Shared, "setReminder" | "cancelReminder" | "reminderMin" | "reminderPresets"> & { row: DemoLeadSheetRow }) {
  const [state, action] = useFormState(setReminder, { error: "", saved: 0 });
  const [dueAt, setDueAt] = useState("");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state.saved) return;
    setDueAt("");
    form.current?.reset();
  }, [state.saved]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className={SECTION_LABEL}>Call-back reminders</p>
      {row.reminders.length ? (
        <ul className="mb-3 space-y-1.5">
          {row.reminders.map((reminder) => (
            <li key={reminder.id} className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm ${reminder.status === "sent" ? "bg-rose-50" : "bg-amber-50"}`}>
              <AlarmClock size={15} className={`mt-0.5 shrink-0 ${reminder.status === "sent" ? "text-rose-700" : "text-amber-700"}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="font-bold text-slate-900">{reminder.dueLabel}</span>
                {reminder.status === "sent" ? <span className="ml-1 text-xs font-black text-rose-700">Due now</span> : null}
                {!reminder.mine ? <span className="ml-1 text-xs text-slate-500">for {reminder.forName}</span> : null}
                {reminder.note ? <span className="block break-words text-xs text-slate-600">{reminder.note}</span> : null}
              </span>
              {reminder.canCancel ? (
                <form action={cancelReminder}>
                  <input type="hidden" name="reminder" value={reminder.id} />
                  <button aria-label={`Remove the reminder for ${reminder.dueLabel}`} title="Remove reminder" className="rounded p-1 text-slate-500 hover:bg-white hover:text-rose-700">
                    <X size={14} />
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <form ref={form} action={action} className="space-y-2">
        <input type="hidden" name="lead" value={row.id} />
        <div className="flex flex-wrap gap-1.5">
          {reminderPresets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setDueAt(preset.value)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-black ${dueAt === preset.value ? "bg-brand text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[12rem] flex-1 sm:flex-none">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Remind me at (IST)</span>
            <input
              type="datetime-local"
              name="dueAt"
              required
              min={reminderMin}
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-950 outline-none focus:border-brand"
            />
          </label>
          <label className="min-w-[12rem] flex-1">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Note for yourself (optional)</span>
            <input
              name="note"
              maxLength={300}
              placeholder="e.g. Father asked to call after 6"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-950 outline-none focus:border-brand"
            />
          </label>
          <SaveReminderButton />
        </div>
        {state.error ? <p className="text-xs font-semibold text-rose-700">{state.error}</p> : null}
        <p className="text-[11px] text-slate-500">At that time you get an email and a task in Tasks. Logging the call closes it.</p>
      </form>
    </div>
  );
}

const EDIT_LABEL = "mb-1 block text-[11px] font-semibold text-slate-500";
const EDIT_FIELD = "h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-950 outline-none focus:border-brand";

/** Options for a select, keeping a value the lead already has that the list no longer offers (an old level). */
function withCurrent(options: Option[], current: string, currentLabel: string) {
  return current && !options.some((option) => option.value === current) ? [{ value: current, label: currentLabel }, ...options] : options;
}

function SaveDetailsButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary h-10 text-xs disabled:opacity-60">
      {pending ? "Saving..." : "Save details"}
    </button>
  );
}

/**
 * Correct or fill in the lead's details (2026-11-14). Starts from the stored
 * values; the server re-checks everything and writes "before → after" to the
 * lead's history. Closes itself once saved.
 */
function EditDetailsPanel({ row, editLead, editOptions }: Pick<Shared, "editLead" | "editOptions"> & { row: DemoLeadSheetRow }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormState(editLead, { error: "", saved: 0 });
  const values = row.edit;
  const manual = row.verification === "manual";

  useEffect(() => {
    if (state.saved) setOpen(false);
  }, [state.saved]);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-outline h-9 text-xs">
        Edit details
      </button>
    );
  }

  return (
    // Keyed on the stored values, so reopening after a save starts from what was saved.
    <form key={JSON.stringify(values)} action={action} className="rounded-xl border border-brand/20 bg-white p-3">
      <p className={SECTION_LABEL}>Edit details</p>
      <input type="hidden" name="lead" value={row.id} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          <span className={EDIT_LABEL}>Parent&apos;s name *</span>
          <input name="name" required minLength={2} maxLength={120} defaultValue={values.name} autoComplete="off" className={EDIT_FIELD} />
        </label>
        <div>
          <span className={EDIT_LABEL}>WhatsApp number *</span>
          <div className="flex gap-2">
            <select name="countryCode" defaultValue={values.countryCode || "91"} aria-label="Country code" className={`${EDIT_FIELD} !w-28 shrink-0 px-1.5`}>
              {withCurrent(editOptions.dialCodes, values.countryCode, `+${values.countryCode}`).map((option) => (
                <option key={option.label} value={option.value}>{option.label}</option>
              ))}
            </select>
            <input name="phone" required inputMode="tel" maxLength={20} defaultValue={values.phone} aria-label="WhatsApp number" autoComplete="off" className={EDIT_FIELD} />
          </div>
        </div>
        <label>
          <span className={EDIT_LABEL}>Email</span>
          <input name="email" type="email" maxLength={160} defaultValue={values.email} autoComplete="off" className={EDIT_FIELD} />
        </label>
        <label>
          <span className={EDIT_LABEL}>Child&apos;s age</span>
          <select name="ageGroup" defaultValue={values.ageGroup} className={EDIT_FIELD}>
            <option value="">Not known</option>
            {withCurrent(editOptions.ageGroups, values.ageGroup, row.age).map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className={EDIT_LABEL}>Child&apos;s level</span>
          <select name="childLevel" defaultValue={values.childLevel} className={EDIT_FIELD}>
            <option value="">Not known</option>
            {withCurrent(editOptions.childLevels, values.childLevel, row.level).map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className={EDIT_LABEL}>Class</span>
          <select name="interest" defaultValue={values.interest || editOptions.interests[0]?.value} className={EDIT_FIELD}>
            {withCurrent(editOptions.interests, values.interest, row.classPreference).map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className={EDIT_LABEL}>Time to call</span>
          <input name="preferredTime" maxLength={120} defaultValue={values.preferredTime} placeholder="e.g. Weekdays after 6 PM" className={EDIT_FIELD} />
        </label>
        <div className="sm:col-span-2">
          <span className={EDIT_LABEL}>Demo slot (IST)</span>
          <div className="flex gap-2">
            <input type="date" name="demoSlotDate" defaultValue={values.demoSlotDate} aria-label="Demo slot date" className={`${EDIT_FIELD} !w-44`} />
            <input type="time" name="demoSlotTime" defaultValue={values.demoSlotTime} aria-label="Demo slot time" className={`${EDIT_FIELD} !w-32`} />
          </div>
        </div>
        {manual ? (
          <label>
            <span className={EDIT_LABEL}>How they reached us *</span>
            <select name="manualSource" required defaultValue={values.manualSource} className={EDIT_FIELD}>
              {editOptions.sources.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="manualSource" value="" />
        )}
      </div>
      {row.verification === "verified" ? (
        <p className="mt-2 text-[11px] text-slate-500">Changing the WhatsApp number removes the Verified mark, because the code was checked on the old number.</p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <SaveDetailsButton />
        <button type="button" onClick={() => setOpen(false)} className="btn-outline h-10 text-xs">Cancel</button>
        {state.error ? <p role="alert" className="text-xs font-semibold text-rose-700">{state.error}</p> : null}
      </div>
    </form>
  );
}

function LogEntry({ entry }: { entry: DemoLeadSheetRow["log"][number] }) {
  if (entry.kind === "call") {
    const [, ...remarks] = entry.text.split("\n");
    return (
      <li className="text-sm leading-6">
        <OutcomeBadge outcome={entry.outcome} label={entry.outcome === "picked_up" ? "Picked up" : "Missed"} />
        <span className="ml-1.5 text-xs font-semibold text-slate-600">{entry.at}</span>
        {remarks.length ? <span className="block whitespace-pre-line text-slate-900">{remarks.join("\n")}</span> : <span className="block text-xs text-slate-400">No remarks</span>}
        <span className="block text-xs text-slate-500">{entry.byName || "System"}</span>
      </li>
    );
  }
  return (
    <li className="text-sm leading-6">
      <span className={entry.kind === "note" ? "whitespace-pre-line text-slate-900" : entry.kind === "details" ? "whitespace-pre-line font-semibold text-slate-600" : "font-semibold text-slate-500"}>{entry.text}</span>
      <span className="block text-xs text-slate-500">{entry.byName || "System"} · {entry.at}</span>
    </li>
  );
}

function WhatsAppSendButton({ which, label }: { which: string; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button name="which" value={which} disabled={pending} className="btn-outline text-xs disabled:opacity-60">
      {pending ? "Sending..." : label}
    </button>
  );
}

/**
 * The new-lead WhatsApp (2026-11-20): what went out automatically, and buttons
 * to send the welcome or the fee PDFs by hand, first time or again.
 */
function WhatsAppPanel({ row, sendWhatsApp }: Pick<Shared, "sendWhatsApp"> & { row: DemoLeadSheetRow }) {
  const [state, action] = useFormState(sendWhatsApp, { error: "", saved: 0 });
  const wa = row.whatsapp;
  return (
    <form action={action} className="rounded-xl border border-slate-200 bg-white p-3">
      <input type="hidden" name="lead" value={row.id} />
      <p className={SECTION_LABEL}>WhatsApp messages</p>
      <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-slate-500">Welcome</dt>
        <dd className="break-words text-slate-900">{wa.welcome}</dd>
        <dt className="font-semibold text-slate-500">Fee PDFs</dt>
        <dd className="break-words text-slate-900">{wa.brochures}</dd>
        <dt className="font-semibold text-slate-500">Call-back</dt>
        <dd className="text-slate-900">{wa.confirmed ? `Confirmed ${wa.confirmed}` : "Not confirmed yet"}</dd>
        {wa.callLinkOpened ? (
          <>
            <dt className="font-semibold text-slate-500">Call link</dt>
            <dd className="text-slate-900">Opened {wa.callLinkOpened}</dd>
          </>
        ) : null}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <WhatsAppSendButton which="welcome" label={wa.welcome.startsWith("Sent") ? "Send welcome again" : "Send welcome"} />
        <WhatsAppSendButton which="brochures" label={wa.brochures.startsWith("Sent") ? "Send fee PDFs again" : "Send fee PDFs"} />
      </div>
      {state.error ? <p className="mt-2 text-xs font-semibold text-red-700">{state.error}</p> : state.saved ? <p className="mt-2 text-xs font-semibold text-emerald-700">Sent.</p> : null}
    </form>
  );
}

function NurtureButton({ action, label, tone = "outline" }: { action: string; label: string; tone?: "outline" | "danger" }) {
  const { pending } = useFormStatus();
  return (
    <button name="action" value={action} disabled={pending} className={`${tone === "danger" ? "btn-outline border-rose-200 text-rose-700" : "btn-outline"} text-xs disabled:opacity-60`}>
      {pending ? "Working..." : label}
    </button>
  );
}

/**
 * The WhatsApp nurture sequence (2026-12-02): where it stands, what went out,
 * and buttons to start, stop or push the next message.
 */
function NurturePanel({ row, nurtureAction }: Pick<Shared, "nurtureAction"> & { row: DemoLeadSheetRow }) {
  const [state, action] = useFormState(nurtureAction, { error: "", saved: 0 });
  const nurture = row.nurture;
  return (
    <form action={action} className="rounded-xl border border-slate-200 bg-white p-3">
      <input type="hidden" name="lead" value={row.id} />
      <p className={SECTION_LABEL}>Nurture WhatsApp sequence</p>
      <p className="text-xs text-slate-900">{nurture.summary}</p>
      {nurture.booked ? <p className="mt-1 text-xs font-semibold text-emerald-800">Parent tapped Book assessment {nurture.booked}.</p> : null}
      {nurture.sent.length ? (
        <ul className="mt-2 space-y-0.5 text-[11px]">
          {nurture.sent.map((entry, index) => (
            <li key={index} className={entry.ok ? "text-slate-700" : "text-amber-800"}>
              {index + 1}. {entry.label}
            </li>
          ))}
        </ul>
      ) : null}
      {nurture.optedOut ? (
        <p className="mt-2 rounded-lg bg-rose-50 p-2 text-[11px] font-semibold text-rose-900">
          This number opted out of promotional WhatsApp, so no nurture or offer messages go to it. Class, fee and other service messages still do.{" "}
          <a href="/admin/whatsapp/opt-outs" className="underline">
            Opt-out list
          </a>
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {nurture.status === "active" ? (
            <>
              <NurtureButton action="next" label="Send next message now" />
              <NurtureButton action="stop" label="Stop sequence" tone="danger" />
            </>
          ) : nurture.status ? (
            <NurtureButton action="restart" label="Restart from message 1" />
          ) : (
            <NurtureButton action="start" label="Start nurture sequence" />
          )}
        </div>
      )}
      {state.error ? <p className="mt-2 text-xs font-semibold text-red-700">{state.error}</p> : state.saved ? <p className="mt-2 text-xs font-semibold text-emerald-700">Done.</p> : null}
    </form>
  );
}

type CallEntry = DemoLeadSheetRow["log"][number];

/** A logged call's remarks: the entry's text minus its first line (the outcome). */
function callRemarks(entry: CallEntry) {
  const [, ...remarks] = entry.text.split("\n");
  return remarks.join("\n").trim();
}

/**
 * Every call made to the lead, newest first, numbered from the first call
 * (2026-12-08, user: "the calls should have a tab that lists all the calls").
 */
function CallsList({ row }: { row: DemoLeadSheetRow }) {
  const calls = row.log.filter((entry) => entry.kind === "call");
  const pickedUp = calls.filter((entry) => entry.outcome === "picked_up").length;
  const missed = calls.filter((entry) => entry.outcome === "missed").length;
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5">
        <p className="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">All calls ({calls.length})</p>
        {calls.length ? (
          <div className="flex gap-1.5 text-[11px] font-black">
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">{pickedUp} picked up</span>
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">{missed} missed</span>
          </div>
        ) : null}
      </div>
      {calls.length ? (
        <ol className="divide-y divide-slate-100">
          {calls.map((entry, index) => {
            const remarks = callRemarks(entry);
            return (
              <li key={index} className="flex gap-3 px-3 py-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-black text-slate-600">
                  {calls.length - index}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <OutcomeBadge outcome={entry.outcome} label={entry.outcome === "picked_up" ? "Picked up" : "Missed"} />
                    <span className="text-xs font-bold text-slate-800">{entry.at}</span>
                    <span className="text-xs text-slate-500">by {entry.byName || "System"}</span>
                  </div>
                  {remarks ? (
                    <p className="mt-1 whitespace-pre-line break-words text-sm leading-5 text-slate-900">{remarks}</p>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-400">No remarks</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="px-3 py-6 text-center text-sm text-slate-500">No calls logged yet. Press Picked up or Missed after each call.</p>
      )}
    </section>
  );
}

function NoteForm({ row, addNote }: Pick<Shared, "addNote"> & { row: DemoLeadSheetRow }) {
  return (
    <form key={row.noteCount} action={addNote} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-end">
      <input type="hidden" name="lead" value={row.id} />
      <textarea
        name="note"
        required
        maxLength={1000}
        rows={2}
        aria-label={`Note about ${row.name}`}
        placeholder="A note without a call (WhatsApp chat, a message from the family)"
        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-brand"
      />
      <button className="btn-outline h-10 text-xs">Add note</button>
    </form>
  );
}

function HistoryList({ row }: { row: DemoLeadSheetRow }) {
  if (!row.log.length) return <p className="rounded-xl border border-slate-200 bg-white px-3 py-6 text-center text-sm text-slate-500">Nothing logged yet.</p>;
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {row.log.map((entry, at) => (
        <li key={at} className="px-3 py-2">
          <ul>
            <LogEntry entry={entry} />
          </ul>
        </li>
      ))}
    </ul>
  );
}

function CopyDetails({ row, shared }: { row: DemoLeadSheetRow; shared: Shared }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">Lead details</p>
        <LeadCopyButton text={leadCopyText(row, shared.stages, shared.seesAll)} label={`Copy all details for ${row.name}`} caption="Copy all" />
      </div>
      <dl className="grid gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
        {leadCopyFields(row, shared.stages, shared.seesAll)
          // Calls and history have their own tabs.
          .filter(({ label }) => label !== "History (newest first)")
          .map(({ label, value }, index) => (
            <div key={`${label}-${index}`} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <dt className="font-semibold text-slate-500">{label}</dt>
                <dd className="whitespace-pre-line break-words text-slate-900">{value}</dd>
              </div>
              <LeadCopyButton text={value} label={`Copy ${label.toLowerCase()} for ${row.name}`} compact />
            </div>
          ))}
      </dl>
    </section>
  );
}

type DetailsTab = "calls" | "whatsapp" | "history" | "details";

const detailsLabel = (row: DemoLeadSheetRow) => {
  const count = row.callCount + row.noteCount;
  // "Details" first: this panel is also where the lead's details are edited.
  return count ? `Details & calls (${count})` : "Details & calls";
};

/**
 * "Details & calls" pop-up (2026-11-23), split into tabs on 2026-12-08 after
 * the one long scroll proved hard to use: Calls (log a call, call-backs and
 * every call made), WhatsApp, History and Details. Full screen on phones, a
 * fixed-height window with its own scroll on computers, so the header with the
 * Call and WhatsApp buttons never scrolls away.
 */
function LeadDetailsModal({ row, shared, onClose }: { row: DemoLeadSheetRow; shared: Shared; onClose: () => void }) {
  const { canManage } = shared;
  const [tab, setTab] = useState<DetailsTab>(canManage ? "calls" : "history");
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [tab]);

  const stageLabel = shared.stages.find((stage) => stage.value === row.stage)?.label || row.stage;
  const next = row.reminders[0];
  const tabs: Array<{ id: DetailsTab; label: string; count?: number }> = [
    { id: "calls", label: "Calls", count: row.callCount },
    ...(canManage ? [{ id: "whatsapp" as const, label: "WhatsApp" }] : []),
    { id: "history", label: "History", count: row.log.length },
    { id: "details", label: "Details" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-950/45 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`lead-details-${row.id}`}
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-50 shadow-2xl sm:h-[min(92vh,900px)] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-brand/10"
      >
        {/* Header: who, how to reach them, where things stand. Kept short so phones see the tab below it. */}
        <header className="shrink-0 border-b border-slate-200 bg-white px-3 pb-0 pt-2.5 sm:px-5 sm:pt-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h2 id={`lead-details-${row.id}`} className="break-words text-base font-black leading-tight text-slate-950 sm:text-lg">{row.name}</h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                <span className="font-bold text-slate-800">{row.phoneLabel}</span>
                <span>{row.childName ? `${row.childName}, ` : ""}{row.age} · {row.level}</span>
                {row.localTime ? <LocalTime info={row.localTime} /> : null}
              </p>
            </div>
            <a
              href={row.telHref}
              aria-label={`Call ${row.name}`}
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-brand/30 bg-brand/5 px-3 text-sm font-black text-brand hover:bg-brand/10"
            >
              <Phone size={17} aria-hidden="true" /> <span className="hidden sm:inline">Call</span>
            </a>
            {row.whatsappHref ? (
              <a
                href={row.whatsappHref}
                target="_blank"
                rel="noreferrer"
                aria-label={`WhatsApp ${row.name}`}
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-black text-emerald-800 hover:bg-emerald-100"
              >
                <MessageCircle size={17} aria-hidden="true" /> <span className="hidden sm:inline">WhatsApp</span>
              </a>
            ) : null}
            <button type="button" onClick={onClose} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close">
              <X size={20} />
            </button>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
            <span className={`rounded-full px-2 py-0.5 font-black uppercase tracking-[0.04em] ${STAGE_STYLES[row.stage] || "bg-slate-100 text-slate-700"}`}>{stageLabel}</span>
            {row.tier ? <span className={`rounded-full px-2 py-0.5 font-black uppercase tracking-[0.04em] ${TIER_STYLES[row.tier] || "bg-slate-100"}`}>{row.tierLabel}</span> : null}
            {row.urgent ? <span className="rounded-full bg-rose-100 px-2 py-0.5 font-black uppercase tracking-[0.04em] text-rose-800">Urgent</span> : null}
            {row.lastCall ? (
              <span className="flex items-center gap-1 text-slate-600">
                <OutcomeBadge outcome={row.lastCall.outcome} label={row.lastCall.label} /> {row.lastCall.at}
              </span>
            ) : (
              <span className="text-slate-400">No call logged</span>
            )}
            {next ? (
              <span className={`flex items-center gap-1 font-semibold ${next.status === "sent" ? "text-rose-700" : "text-amber-800"}`}>
                <AlarmClock size={12} aria-hidden="true" />
                {next.status === "sent" ? `Call-back due (${next.dueLabel})` : `Call-back ${next.dueLabel}`}
              </span>
            ) : null}
          </div>

          <nav role="tablist" aria-label="Lead sections" className="-mx-3 mt-1 flex overflow-x-auto px-1 sm:-mx-5 sm:px-3">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-black transition-colors ${
                  tab === item.id ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {item.label}
                {item.count ? (
                  <span className={`rounded-full px-1.5 text-[10px] ${tab === item.id ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>{item.count}</span>
                ) : null}
              </button>
            ))}
          </nav>
        </header>

        <div ref={body} role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
          {tab === "calls" ? (
            // Phones: log a call, then every call, then call-backs. Computers: the call list fills the right column.
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
              {canManage ? (
                <div className="lg:col-start-1 lg:row-start-1">
                  <CallLogForm row={row} logCall={shared.logCall} />
                </div>
              ) : null}
              <div className={canManage ? "lg:col-start-2 lg:row-span-2 lg:row-start-1" : "lg:col-span-2"}>
                <CallsList row={row} />
              </div>
              {canManage ? (
                <div className="lg:col-start-1 lg:row-start-2">
                  <ReminderPanel
                    row={row}
                    setReminder={shared.setReminder}
                    cancelReminder={shared.cancelReminder}
                    reminderMin={shared.reminderMin}
                    reminderPresets={shared.reminderPresets}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "whatsapp" && canManage ? (
            <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
              <WhatsAppPanel row={row} sendWhatsApp={shared.sendWhatsApp} />
              <NurturePanel row={row} nurtureAction={shared.nurtureAction} />
            </div>
          ) : null}

          {tab === "history" ? (
            <div className="space-y-3">
              {canManage ? <NoteForm row={row} addNote={shared.addNote} /> : null}
              <HistoryList row={row} />
            </div>
          ) : null}

          {tab === "details" ? (
            <div className="space-y-3">
              {canManage ? <EditDetailsPanel row={row} editLead={shared.editLead} editOptions={shared.editOptions} /> : null}
              {row.tier ? (
                <section className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className={SECTION_LABEL}>Assessment answers</p>
                  <IntentSummary row={row} />
                </section>
              ) : null}
              <CopyDetails row={row} shared={shared} />
              {row.source.details.length ? (
                <dl className="grid gap-x-6 gap-y-1 rounded-xl border border-slate-200 bg-white p-3 text-xs sm:grid-cols-2">
                  <div className="font-black text-slate-700 sm:col-span-2">Where this lead came from: {row.source.headline}</div>
                  {row.source.details.map((item) => (
                    <div key={item.label} className="flex gap-2">
                      <dt className="shrink-0 font-semibold text-slate-500">{item.label}</dt>
                      <dd className="break-all text-slate-900">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Phones: one card per lead, the call buttons first, no sideways scrolling. */
function LeadCard({ row, openDetails, shared }: { row: DemoLeadSheetRow; openDetails: () => void; shared: Shared }) {
  const { stages, owners, canManage, seesAll, canDelete, moveStage, convertLead, moveOffline, changeOwner, deleteLead } = shared;
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-black leading-snug text-slate-950">{row.name} <LeadCopyButton text={row.name} label={`Copy name for ${row.name}`} compact /></p>
          {row.email ? (
            <span className="block break-all text-xs">
              <a href={`mailto:${row.email}`} className="font-semibold text-brand hover:underline">{row.email}</a>
              <LeadCopyButton text={row.email} label={`Copy email for ${row.name}`} compact />
            </span>
          ) : null}
          <p className="mt-0.5 text-[11px] text-slate-500">{row.received}</p>
        </div>
        {canDelete ? <DeleteControl row={row} deleteLead={deleteLead} className="-mr-1 -mt-1 p-2" /> : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-slate-900">{row.phoneLabel}</span>
        <LeadCopyButton text={row.phoneLabel} label={`Copy WhatsApp number for ${row.name}`} compact />
        <VerificationBadge row={row} />
        <LocalTime info={row.localTime} edit={{ target: "lead", id: row.id }} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {/* Opening the panel as the call starts means Picked up / Missed is waiting when they come back. */}
        <a href={row.telHref} onClick={canManage ? openDetails : undefined} className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-brand/30 bg-brand/5 text-sm font-black text-brand">
          <Phone size={16} aria-hidden="true" /> Call
        </a>
        {row.whatsappHref ? (
          <a
            href={row.whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-black text-emerald-800"
          >
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
        ) : null}
      </div>
      <div className="mt-2">
        <CallSummary row={row} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <div>
          <dt className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Child</dt>
          <dd className="text-slate-900">{row.childName ? `${row.childName}, ` : ""}{row.age} · {row.level}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Lead type</dt>
          <dd>
            <IntentSummary row={row} />
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Time to call</dt>
          <dd className="text-slate-900">{row.callTime || <span className="text-slate-400">Not given</span>}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Demo slot</dt>
          <dd className="text-slate-900">{row.demoSlot || <span className="text-slate-400">Not chosen</span>}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Source</dt>
          <dd className="break-words">
            <SourceDetails row={row} />
          </dd>
        </div>
      </dl>

      <div className={`mt-3 grid gap-2 ${seesAll ? "grid-cols-2" : "grid-cols-1"}`}>
        <div className="min-w-0">
          <p className="mb-1 text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Stage</p>
          <StageControl row={row} stages={stages} canManage={canManage} moveStage={moveStage} convertLead={convertLead} moveOffline={moveOffline} className="h-10 text-sm" />
        </div>
        {seesAll ? (
          <div className="min-w-0 text-sm">
            <p className="mb-1 text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Salesperson</p>
            <OwnerControl row={row} owners={owners} changeOwner={changeOwner} className="h-10 text-sm" />
          </div>
        ) : null}
      </div>

      <div className="mt-3">
        <LeadCopyButton text={leadCopyText(row, stages, seesAll)} label={`Copy full lead for ${row.name}`} caption="Copy full lead" />
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={openDetails}
        className="mt-3 h-9 w-full rounded-lg bg-slate-100 text-xs font-black text-brand"
      >
        {detailsLabel(row)}
      </button>
    </li>
  );
}

export function DemoLeadsSheet({ rows, initialOpen = null, ...shared }: Props) {
  const { stages, owners, canManage, seesAll, canDelete, moveStage, convertLead, moveOffline, changeOwner, deleteLead } = shared;
  const [open, setOpen] = useState<string | null>(initialOpen);
  const closeDetails = useCallback(() => setOpen(null), []);
  const openRow = open ? rows.find((row) => row.id === open) ?? null : null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">Copy a detail, a full lead, or all leads shown with the current filters.</p>
        <LeadCopyButton text={rows.map((row) => leadCopyText(row, stages, seesAll)).join("\n\n--------------------\n\n")} label={`Copy all displayed leads (${rows.length})`} />
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <LeadCard key={row.id} row={row} openDetails={() => setOpen(row.id)} shared={shared} />
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
        {/* Fixed column shares and wrapping cells: every column, the delete button included, is on screen without scrolling sideways. */}
        <table className="w-full min-w-[960px] table-fixed border-collapse text-xs text-slate-800">
          <colgroup>
            <col style={{ width: "7%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "7%" }} />
            <col style={{ width: "7%" }} />
            <col style={{ width: "9%" }} />
            {seesAll ? <col style={{ width: "9%" }} /> : null}
            <col style={{ width: "10%" }} />
            {canDelete ? <col style={{ width: "3%" }} /> : null}
          </colgroup>
          <thead>
            <tr>
              <th className={TH}>Received</th>
              <th className={TH}>Parent</th>
              <th className={TH}>WhatsApp</th>
              <th className={TH}>Child</th>
              <th className={TH}>Lead type</th>
              <th className={TH}>Source</th>
              <th className={TH}>Time to call</th>
              <th className={TH}>Demo slot</th>
              <th className={TH}>Stage</th>
              {seesAll ? <th className={TH}>Salesperson</th> : null}
              <th className={TH}>Calls</th>
              {canDelete ? <th className={TH}><span className="sr-only">Delete</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              return (
                <Fragment key={row.id}>
                  <tr className={index % 2 ? "bg-slate-50/60" : "bg-white"}>
                    <td className={`${TD} text-[11px] text-slate-600`}>{row.received}</td>
                    <td className={TD}>
                      <span className="block font-bold text-slate-950">{row.name} <LeadCopyButton text={row.name} label={`Copy name for ${row.name}`} compact /></span>
                      {row.email ? (
                        <span className="block break-all text-[11px]">
                          <a href={`mailto:${row.email}`} className="font-semibold text-brand hover:underline">{row.email}</a>
                          <LeadCopyButton text={row.email} label={`Copy email for ${row.name}`} compact />
                        </span>
                      ) : null}
                    </td>
                    <td className={TD}>
                      <a href={row.telHref} onClick={canManage ? () => setOpen(row.id) : undefined} className="whitespace-nowrap font-bold text-brand hover:underline">
                        {row.phoneLabel}
                      </a>
                      <LeadCopyButton text={row.phoneLabel} label={`Copy WhatsApp number for ${row.name}`} compact />
                      {row.whatsappHref ? (
                        <a
                          href={row.whatsappHref}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`WhatsApp ${row.name}`}
                          title="Open WhatsApp chat"
                          className="ml-1 inline-flex align-middle text-emerald-700 hover:text-emerald-900"
                        >
                          <MessageCircle size={15} />
                        </a>
                      ) : null}
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <VerificationBadge row={row} />
                        <LocalTime info={row.localTime} edit={{ target: "lead", id: row.id }} />
                      </span>
                    </td>
                    <td className={TD}>
                      {row.childName ? <span className="block font-semibold text-slate-950">{row.childName}</span> : null}
                      <span className="block">{row.age}</span>
                      <span className="block text-slate-600">{row.level}</span>
                    </td>
                    <td className={TD}>
                      <IntentSummary row={row} />
                    </td>
                    <td className={TD}>
                      <SourceDetails row={row} />
                    </td>
                    <td className={TD}>{row.callTime || <span className="text-slate-400">Not given</span>}</td>
                    <td className={TD}>{row.demoSlot || <span className="text-slate-400">Not chosen</span>}</td>
                    <td className={TD}>
                      <StageControl row={row} stages={stages} canManage={canManage} moveStage={moveStage} convertLead={convertLead} moveOffline={moveOffline} />
                    </td>
                    {seesAll ? (
                      <td className={TD}>
                        <OwnerControl row={row} owners={owners} changeOwner={changeOwner} />
                      </td>
                    ) : null}
                    <td className={TD}>
                      <CallSummary row={row} />
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => setOpen(row.id)}
                        className="mt-1 text-xs font-black text-brand hover:underline"
                      >
                        {detailsLabel(row)}
                      </button>
                      <div className="mt-2">
                        <LeadCopyButton text={leadCopyText(row, stages, seesAll)} label={`Copy full lead for ${row.name}`} caption="Copy full lead" />
                      </div>
                    </td>
                    {canDelete ? (
                      <td className={`${TD} !px-0 text-center`}>
                        <DeleteControl row={row} deleteLead={deleteLead} />
                      </td>
                    ) : null}
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {openRow ? <LeadDetailsModal key={openRow.id} row={openRow} shared={shared} onClose={closeDetails} /> : null}
    </>
  );
}
