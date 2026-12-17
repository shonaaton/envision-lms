"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Plus, Save, X } from "lucide-react";
import { DEFAULT_BRANCH_OPTIONS, DEFAULT_LUNCH_OPTIONS, type ChoiceMode, type FieldMode } from "@/lib/offlineTournaments/config";
import type { TournamentFormValues } from "@/lib/offlineTournaments/formDefaults";
import QuestionBuilder from "@/components/offlineTournaments/QuestionBuilder";

export type { TournamentFormValues };

const MODE_LABEL: Record<FieldMode, string> = { off: "Don't ask", optional: "Optional", required: "Required" };

/** datetime-local value (India time) <-> ISO. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(new Date(iso).getTime() + 5.5 * 3600_000);
  return date.toISOString().slice(0, 16);
}
function fromLocalInput(value: string) {
  return value ? new Date(`${value}:00+05:30`).toISOString() : null;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="text-base font-black text-brand-900">{title}</h2>
        {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{label}</span>
      <div className="mt-1">{children}</div>
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

/** Like Field, but not a <label>: for rows holding buttons or several inputs. */
function Block({ label, hint, action, children }: { label: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{label}</span>
        {action}
      </div>
      <div className="mt-1">{children}</div>
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </div>
  );
}

function PosterUpload({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [uploading, setUploading] = useState(false);
  async function upload(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/admin/offline-tournaments/poster", { method: "POST", body });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Could not upload the poster.");
      onChange(payload.posterUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload the poster.");
    } finally {
      setUploading(false);
    }
  }
  return (
    <div className="flex flex-wrap items-start gap-4">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="Event poster" className="h-40 w-auto rounded-xl border border-slate-200 object-contain" />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <label className="btn-outline inline-flex cursor-pointer items-center gap-1.5">
          <ImagePlus size={15} /> {uploading ? "Uploading…" : value ? "Change poster" : "Upload poster"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = "";
            }}
          />
        </label>
        {value ? (
          <button type="button" className="btn-ghost text-rose-700" onClick={() => onChange("")}>
            Remove
          </button>
        ) : null}
      </div>
    </div>
  );
}

function FixedRequired() {
  return <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-600">Always required</span>;
}

/** Required / Optional / Don't ask for a choice list. "Don't ask" keeps the choices for later. */
function ListModeToggle({ value, onChange }: { value: FieldMode; onChange: (value: FieldMode) => void }) {
  const modes: [FieldMode, string][] = [["required", "Required"], ["optional", "Optional"], ["off", "Don't ask"]];
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
      {modes.map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
          className={`rounded-md px-2.5 py-1 ${value === mode ? (mode === "off" ? "bg-slate-600 text-white" : "bg-brand text-white") : "text-slate-600 hover:bg-slate-100"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function OptionList({ values, onChange, placeholder, presets, off = false }: { values: string[]; onChange: (next: string[]) => void; placeholder: string; presets?: string[]; off?: boolean }) {
  const [draft, setDraft] = useState("");
  if (off) {
    return (
      <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">
        Not asked on the form.{values.length ? ` Your choices (${values.join(", ")}) are kept: pick Required or Optional to ask it again.` : ""}
      </p>
    );
  }
  const add = (value: string) => {
    const clean = value.trim();
    if (clean && !values.includes(clean)) onChange([...values, clean]);
    setDraft("");
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <span key={value} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1 text-sm font-bold text-brand">
            {value}
            <button type="button" aria-label={`Remove ${value}`} onClick={() => onChange(values.filter((item) => item !== value))} className="rounded-full p-0.5 hover:bg-brand/20">
              <X size={13} />
            </button>
          </span>
        ))}
        {!values.length ? <span className="text-sm text-slate-500">Not asked on the form.</span> : null}
      </div>
      <div className="flex gap-2">
        <input
          className="input flex-1"
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
            }
          }}
        />
        <button type="button" className="btn-outline inline-flex items-center gap-1" onClick={() => add(draft)}>
          <Plus size={15} /> Add
        </button>
      </div>
      {presets && !values.length ? (
        <button type="button" className="text-xs font-bold text-brand hover:underline" onClick={() => onChange([...presets])}>
          Use: {presets.join(", ")}
        </button>
      ) : null}
    </div>
  );
}

/** Required / Optional for a choice list, shown once the list has choices. */
function ChoiceModeToggle({ value, onChange, show }: { value: ChoiceMode; onChange: (value: ChoiceMode) => void; show: boolean }) {
  if (!show) return null;
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
      {(["required", "optional"] as ChoiceMode[]).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
          className={`rounded-md px-2.5 py-1 ${value === mode ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100"}`}
        >
          {mode === "required" ? "Required" : "Optional"}
        </button>
      ))}
    </div>
  );
}

function ModeSelect({ value, onChange }: { value: FieldMode; onChange: (value: FieldMode) => void }) {
  return (
    <select className="input" value={value} onChange={(event) => onChange(event.target.value as FieldMode)}>
      {(Object.keys(MODE_LABEL) as FieldMode[]).map((mode) => (
        <option key={mode} value={mode}>
          {MODE_LABEL[mode]}
        </option>
      ))}
    </select>
  );
}

export default function TournamentForm({ id, initial, seatsTaken = 0 }: { id?: string; initial: TournamentFormValues; seatsTaken?: number }) {
  const router = useRouter();
  const [values, setValues] = useState<TournamentFormValues>(initial);
  const [emails, setEmails] = useState(initial.notifyEmails.join(", "));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof TournamentFormValues>(key: K, value: TournamentFormValues[K]) => setValues((current) => ({ ...current, [key]: value }));
  const fee = Number(values.entryFee) || 0;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const body = {
        ...values,
        seats: Number(values.seats),
        entryFee: Number(values.entryFee) || 0,
        notifyEmails: emails.split(/[,\s;]+/).map((item) => item.trim()).filter(Boolean),
      };
      const response = await fetch(id ? `/api/admin/offline-tournaments/${id}` : "/api/admin/offline-tournaments", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Could not save.");
      toast.success(id ? "Tournament saved." : "Tournament created.");
      router.push(`/admin/offline-tournaments/${payload.tournament.id}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <Section title="Tournament">
        <Field label="Name">
          <input className="input" required value={values.title} onChange={(e) => set("title", e.target.value)} placeholder="7th ECA Invitational Chess Championship (Open)" />
        </Field>
        <Field label="Badge (optional)" hint="A short line shown on top, like “FIDE rated players only”.">
          <input className="input" value={values.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={80} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">
            <input className="input" type="date" required value={values.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          <Field label="Reporting time">
            <input className="input" value={values.reportingTime} onChange={(e) => set("reportingTime", e.target.value)} placeholder="11:00 AM" />
          </Field>
        </div>
        <Field label="Venue">
          <input className="input" value={values.venue} onChange={(e) => set("venue", e.target.value)} placeholder="Haridevpur Branch, Near Vivekananda Sporting Club, Tollygunge, Kolkata" />
        </Field>
        <Field label="Location link (optional)" hint="In Google Maps, find the venue → Share → Copy link, and paste it here. Players get an “Open in Maps” button.">
          <input className="input" type="url" value={values.venueMapUrl} onChange={(e) => set("venueMapUrl", e.target.value)} placeholder="https://maps.app.goo.gl/..." />
        </Field>
        <Block label="Event poster (optional)" hint="JPG, PNG or WEBP up to 5 MB. Shown on the public page beside the description.">
          <PosterUpload value={values.posterUrl} onChange={(v) => set("posterUrl", v)} />
        </Block>
        <Field label="Tournament description" hint="Rounds, time control, lunch, prize ceremony… Shown on the public registration page and in the confirmation email. Start a line with - for a bullet point.">
          <textarea className="input min-h-[160px]" value={values.description} onChange={(e) => set("description", e.target.value)} placeholder={"- The tournament will consist of 6 rounds.\n- Time control: 20 minutes + 5 seconds increment per move.\n- Lunch will be provided to all participants."} />
        </Field>
      </Section>

      <Section title="Seats & entry fee" hint="The form closes by itself when every seat is taken.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Number of seats" hint={seatsTaken ? `${seatsTaken} already registered.` : undefined}>
            <input className="input" type="number" min={Math.max(1, seatsTaken)} required value={values.seats} onChange={(e) => set("seats", e.target.value)} />
          </Field>
          <Field label="Entry fee (₹)" hint="0 for a free event: then no payment is asked.">
            <input className="input" type="number" min={0} step={1} value={values.entryFee} onChange={(e) => set("entryFee", e.target.value)} />
          </Field>
        </div>
        {fee > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="UPI ID the fee is paid to" hint="The QR code and Pay button are made from this, with the amount filled in.">
              <input className="input" required value={values.upiId} onChange={(e) => set("upiId", e.target.value)} placeholder="name@okhdfcbank" />
            </Field>
            <Field label="Name on the UPI account">
              <input className="input" required value={values.upiName} onChange={(e) => set("upiName", e.target.value)} placeholder="Sayan Bose" />
            </Field>
          </div>
        ) : null}
        {fee > 0 ? (
          <Block label="Payment screenshot" hint="Optional: players who will pay at the venue can register without one. Their payment shows as “To check”." action={<ChoiceModeToggle value={values.screenshotMode} onChange={(v) => set("screenshotMode", v)} show />}>
            <span className="text-sm text-slate-600">{values.screenshotMode === "required" ? "Players must upload the UPI screenshot (up to 3 MB) to register." : "Players may upload the UPI screenshot (up to 3 MB)."}</span>
          </Block>
        ) : null}
      </Section>

      <Section title="Questions on the form" hint="Choose Required, Optional or Don&rsquo;t ask for each. A choice list left empty is not asked either.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Block label="Player name">
            <FixedRequired />
          </Block>
          <Block label="WhatsApp number" hint="Needed for the confirmation and to stop double entries.">
            <FixedRequired />
          </Block>
          <Block label="Email address" hint="Optional: no confirmation email if left blank.">
            <ChoiceModeToggle value={values.emailMode} onChange={(v) => set("emailMode", v)} show />
          </Block>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date of birth">
            <ModeSelect value={values.dobMode} onChange={(v) => set("dobMode", v)} />
          </Field>
          <Field label="FIDE ID">
            <ModeSelect value={values.fideIdMode} onChange={(v) => set("fideIdMode", v)} />
          </Field>
          <Field label="FIDE rating">
            <ModeSelect value={values.fideRatingMode} onChange={(v) => set("fideRatingMode", v)} />
          </Field>
        </div>
        <Block label="Categories" hint="Players pick one, e.g. Open, Under 9, Under 13, Women." action={<ListModeToggle value={values.categoryMode} onChange={(v) => set("categoryMode", v)} />}>
          <OptionList off={values.categoryMode === "off"} values={values.categories} onChange={(v) => set("categories", v)} placeholder="Add a category" />
        </Block>
        <Block label="Lunch choices" action={<ListModeToggle value={values.lunchMode} onChange={(v) => set("lunchMode", v)} />}>
          <OptionList off={values.lunchMode === "off"} values={values.lunchOptions} onChange={(v) => set("lunchOptions", v)} placeholder="Add a lunch choice" presets={DEFAULT_LUNCH_OPTIONS} />
        </Block>
        <Block label="Branch choices" action={<ListModeToggle value={values.branchMode} onChange={(v) => set("branchMode", v)} />}>
          <OptionList off={values.branchMode === "off"} values={values.branchOptions} onChange={(v) => set("branchOptions", v)} placeholder="Add a branch" presets={DEFAULT_BRANCH_OPTIONS} />
        </Block>
      </Section>

      <Section title="Your own questions" hint="Anything else you want to ask: school, rating category, T-shirt size, a parent's name… Answers show in the participants list, the organisers' email and the Excel.">
        <QuestionBuilder questions={values.questions} onChange={(v) => set("questions", v)} />
      </Section>

      <Section title="After registering">
        <Field label="Tournament WhatsApp group link" hint="Shown after registering, and sent in the email and WhatsApp.">
          <input className="input" value={values.whatsappGroupLink} onChange={(e) => set("whatsappGroupLink", e.target.value)} placeholder="https://chat.whatsapp.com/..." />
        </Field>
        <Field label="Message in the confirmation email (optional)" hint="Shown in a box in the player's email, e.g. “Please do not leave the venue before all 6 rounds are complete.”">
          <textarea className="input min-h-[110px]" value={values.confirmationMessage} onChange={(e) => set("confirmationMessage", e.target.value)} />
        </Field>
        <Field label="Emails told about every registration" hint="Separate with commas.">
          <input className="input" value={emails} onChange={(e) => setEmails(e.target.value)} />
        </Field>
      </Section>

      <Section title="Registration">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Status" hint="Draft: only staff can see it. Open: the public link takes registrations. Closed: the link says registration is closed.">
            <select className="input" value={values.status} onChange={(e) => set("status", e.target.value as TournamentFormValues["status"])}>
              <option value="draft">Draft</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
            </select>
          </Field>
          <Field label="Close registration at (optional, India time)" hint="Otherwise it closes when the seats are full or the day ends.">
            <input className="input" type="datetime-local" value={toLocalInput(values.closesAt)} onChange={(e) => set("closesAt", fromLocalInput(e.target.value))} />
          </Field>
        </div>
      </Section>

      <div className="sticky bottom-0 z-10 -mx-1 flex justify-end gap-2 bg-gradient-to-t from-white via-white/95 to-white/0 px-1 py-3">
        <button type="button" className="btn-ghost" onClick={() => router.back()}>
          Cancel
        </button>
        <button type="submit" className="btn-primary inline-flex items-center gap-2" disabled={saving}>
          <Save size={16} /> {saving ? "Saving…" : id ? "Save changes" : "Create tournament"}
        </button>
      </div>
    </form>
  );
}
