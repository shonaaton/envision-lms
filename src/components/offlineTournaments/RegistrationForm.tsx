"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Copy, Check, MessageCircle, Smartphone, Upload } from "lucide-react";
import { DIAL_CODE_OPTIONS } from "@/lib/phoneCountryCodes";
import { SCREENSHOT_ACCEPT, SCREENSHOT_MAX_BYTES, validateRegistration, type CustomQuestion } from "@/lib/offlineTournaments/config";
import type { PublicOfflineTournament } from "@/lib/offlineTournaments/service";
import { FIDE_ID_PATTERN, type FideProfile } from "@/lib/offlineTournaments/fideProfile";

type FideLookup = { status: "idle" | "loading" | "found" | "error"; profile?: FideProfile; message?: string };

type Values = {
  name: string;
  countryCode: string;
  phone: string;
  email: string;
  dob: string;
  category: string;
  fideId: string;
  fideRating: string;
  lunch: string;
  branch: string;
  website: string;
};

type Done = { regNo: number; name: string; email: string; whatsappGroupLink: string; whatsappSent: boolean; emailSent: boolean; confirmed?: boolean };

/** Fixing a rejected registration from the private link in the rejection email. */
export type EditRegistration = {
  token: string;
  regNo: number;
  rejectReason: string;
  hasScreenshot: boolean;
  values: Omit<Values, "website">;
  answers: { id: string; type: string; answer: string }[];
};

function startingAnswers(edit?: EditRegistration) {
  const out: Record<string, string | string[]> = {};
  for (const item of edit?.answers || []) out[item.id] = item.type === "checkboxes" ? item.answer.split(", ").filter(Boolean) : item.answer;
  return out;
}

const inputClass = "w-full rounded-xl border border-brand/15 bg-white px-3.5 py-2.5 text-[15px] text-brand-900 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

function Label({ text, required, children, error }: { text: string; required?: boolean; children: React.ReactNode; error?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-bold text-brand-900">
        {text} {required ? <span className="text-rose-600">*</span> : <span className="font-normal text-brand-900/50">(optional)</span>}
      </span>
      <div className="mt-1.5">{children}</div>
      {error ? <span className="mt-1 block text-xs font-bold text-rose-600">{error}</span> : null}
    </label>
  );
}

/** Short choices sit two to a row even on a phone, so the form stays short. */
function choiceGrid(options: string[]) {
  return options.every((option) => option.length <= 20) ? "grid grid-cols-2 gap-2" : "grid gap-2 sm:grid-cols-2";
}

function Choices({ name, options, value, onChange, clearable = false }: { name: string; options: string[]; value: string; onChange: (value: string) => void; clearable?: boolean }) {
  return (
    <div className={choiceGrid(options)}>
      {clearable && value ? (
        <button type="button" onClick={() => onChange("")} className="col-span-2 text-left text-xs font-bold text-brand hover:underline">
          Clear my choice
        </button>
      ) : null}
      {options.map((option) => (
        <label key={option} className={`flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[15px] leading-tight transition ${value === option ? "border-brand bg-brand/5 font-bold" : "border-brand/15 hover:border-brand/40"}`}>
          <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="h-4 w-4 shrink-0 accent-[#5a1372]" />
          {option}
        </label>
      ))}
    </div>
  );
}

function QuestionField({ question, value, onChange, error }: { question: CustomQuestion; value: string | string[] | undefined; onChange: (value: string | string[]) => void; error?: string }) {
  const one = typeof value === "string" ? value : "";
  const many = Array.isArray(value) ? value : [];
  let control: React.ReactNode;
  if (question.type === "paragraph") {
    control = <textarea className={`${inputClass} min-h-[96px]`} value={one} onChange={(e) => onChange(e.target.value)} maxLength={2000} />;
  } else if (question.type === "choice") {
    control = <Choices name={question.id} options={question.options} value={one} onChange={onChange} clearable={!question.required} />;
  } else if (question.type === "yesno") {
    control = <Choices name={question.id} options={["Yes", "No"]} value={one} onChange={onChange} clearable={!question.required} />;
  } else if (question.type === "checkboxes") {
    control = (
      <div className={choiceGrid(question.options)}>
        {question.options.map((option) => {
          const checked = many.includes(option);
          return (
            <label key={option} className={`flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[15px] leading-tight transition ${checked ? "border-brand bg-brand/5 font-bold" : "border-brand/15 hover:border-brand/40"}`}>
              <input type="checkbox" checked={checked} onChange={() => onChange(checked ? many.filter((item) => item !== option) : [...many, option])} className="h-4 w-4 shrink-0 accent-[#5a1372]" />
              {option}
            </label>
          );
        })}
      </div>
    );
  } else {
    control = (
      <input
        className={inputClass}
        type={question.type === "date" ? "date" : "text"}
        inputMode={question.type === "number" ? "decimal" : undefined}
        value={one}
        onChange={(e) => onChange(e.target.value)}
        maxLength={300}
      />
    );
  }
  return (
    <Label text={question.text} required={question.required} error={error}>
      {question.help ? <span className="-mt-0.5 mb-1.5 block text-xs text-brand-900/60">{question.help}</span> : null}
      {control}
    </Label>
  );
}

export default function RegistrationForm({ event, upiUri, qrSvg, edit }: { event: PublicOfflineTournament; upiUri: string; qrSvg: string; edit?: EditRegistration }) {
  const [values, setValues] = useState<Values>(
    edit ? { ...edit.values, website: "" } : { name: "", countryCode: "+91", phone: "", email: "", dob: "", category: "", fideId: "", fideRating: "", lunch: "", branch: "", website: "" }
  );
  const [answers, setAnswers] = useState<Record<string, string | string[]>>(() => startingAnswers(edit));
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Typing a FIDE ID looks the player up on FIDE and fills in their rapid rating.
  const [fide, setFide] = useState<FideLookup>({ status: "idle" });
  const askFide = event.fideIdMode !== "off";
  const fideIdValue = values.fideId.trim();
  useEffect(() => {
    if (!askFide || !FIDE_ID_PATTERN.test(fideIdValue)) {
      setFide({ status: "idle" });
      return;
    }
    let stale = false;
    setFide({ status: "loading" });
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/public/offline-tournaments/fide/${fideIdValue}`);
        const payload = await response.json().catch(() => ({}));
        if (stale) return;
        if (!response.ok || !payload.profile) {
          setFide({ status: "error", message: payload?.error || "Couldn't check this FIDE ID. Please type the rating." });
          return;
        }
        const profile = payload.profile as FideProfile;
        setFide({ status: "found", profile });
        setValues((current) => ({ ...current, fideRating: String(profile.rapid ?? 0) }));
      } catch {
        if (!stale) setFide({ status: "error", message: "Couldn't reach FIDE. Please type the rating." });
      }
    }, 600);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [askFide, fideIdValue]);
  const ratingFromFide = fide.status === "found";

  const set = (key: keyof Values, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };
  const fee = event.entryFee;
  // When fixing a form, the screenshot already sent counts unless a new one is chosen.
  const screenshotRequired = fee > 0 && event.screenshotMode === "required" && !edit?.hasScreenshot;
  const setAnswer = (id: string, value: string | string[]) => {
    setAnswers((current) => ({ ...current, [id]: value }));
    setErrors((current) => ({ ...current, [`q_${id}`]: "" }));
  };

  // A rejected player keeps their seat, so their fix link works even when the event is full.
  if (!edit && event.state !== "open") {
    return (
      <div className="rounded-2xl border border-brand/10 bg-[#fbf8fc] p-6">
        <h2 className="text-lg font-black">{event.state === "full" ? "All seats are filled" : "Registration is closed"}</h2>
        <p className="mt-2 text-sm leading-6 text-brand-900/70">
          {event.state === "full"
            ? `All ${event.seats} seats for this tournament have been taken, so the form is closed.`
            : "We are no longer taking registrations for this tournament."}{" "}
          For any question, please contact Envision Chess Academy.
        </p>
      </div>
    );
  }

  if (done && edit) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto text-emerald-600" size={44} />
        <h2 className="mt-2 text-xl font-black text-brand-900">Thank you, your form has been sent again</h2>
        <p className="mt-1 text-sm text-brand-900/75">Registration</p>
        <p className="mt-1 text-4xl font-black text-brand">#{done.regNo}</p>
        <p className="mt-3 text-sm leading-6 text-brand-900/75">
          The organisers will check it again. You will get your confirmation email, with the tournament WhatsApp group link, once your payment is verified.
        </p>
      </div>
    );
  }

  if (done) {
    const confirmed = done.confirmed !== false;
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto text-emerald-600" size={44} />
        <h2 className="mt-2 text-xl font-black text-brand-900">{confirmed ? "You're registered!" : "Registration received!"}</h2>
        <p className="mt-1 text-sm text-brand-900/75">{done.name}, your registration number is</p>
        <p className="mt-1 text-4xl font-black text-brand">#{done.regNo}</p>
        <p className="mt-3 text-sm leading-6 text-brand-900/75">
          {confirmed ? (
            !done.email ? <>Your confirmation will come on WhatsApp. </> : done.emailSent ? <>A confirmation has been emailed to <b>{done.email}</b>. </> : <>A confirmation email is on its way to <b>{done.email}</b>. </>
          ) : (
            <>
              {done.email ? <>We have emailed <b>{done.email}</b> that your form was received. </> : null}
              {file ? "The organisers will check your payment" : "Please pay the entry fee as the organisers have told you"}. Once it is verified, you will get your confirmation{done.email ? " email" : ""} with the tournament WhatsApp group link.
            </>
          )}
        </p>
        {done.whatsappGroupLink ? (
          <a href={done.whatsappGroupLink} target="_blank" rel="noreferrer" className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1f8f4e] px-6 font-black text-white hover:bg-[#187a42]">
            <MessageCircle size={18} /> Join the tournament WhatsApp group
          </a>
        ) : null}
        <button
          type="button"
          className="mt-4 block w-full text-sm font-bold text-brand hover:underline"
          onClick={() => {
            setDone(null);
            setValues((current) => ({ ...current, name: "", dob: "", category: "", fideId: "", fideRating: "", lunch: "" }));
            setFile(null);
            setAnswers({});
          }}
        >
          Register another player
        </button>
      </div>
    );
  }

  async function submit(eventSubmit: React.FormEvent) {
    eventSubmit.preventDefault();
    setFormError("");
    const checked = validateRegistration(event, { ...values, answers });
    const nextErrors: Record<string, string> = {};
    if (!checked.ok) nextErrors[checked.field] = checked.error;
    if (screenshotRequired && !file) nextErrors.screenshot = "Please upload the screenshot of your UPI payment.";
    if (file && file.size > SCREENSHOT_MAX_BYTES) nextErrors.screenshot = "The screenshot must be 3 MB or smaller.";
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      const first = Object.keys(nextErrors)[0];
      document.querySelector(`[data-field="${first}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSending(true);
    try {
      const body = new FormData();
      body.set("payload", JSON.stringify({ ...values, answers, slug: event.slug, ...(edit ? { token: edit.token } : {}) }));
      if (file) body.set("screenshot", file);
      const response = await fetch(edit ? "/api/public/offline-tournaments/resubmit" : "/api/public/offline-tournaments/register", { method: "POST", body });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload?.field) setErrors({ [payload.field]: payload.error });
        setFormError(payload?.error || "Could not complete your registration. Please try again.");
        return;
      }
      setDone(payload);
      document.getElementById("register")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
      setFormError("Could not reach the server. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5 rounded-2xl border border-brand/10 bg-white p-5 shadow-[0_18px_50px_-30px_rgba(90,19,114,0.45)] sm:p-6">
      {edit ? (
        <div className="space-y-3">
          <div>
            <h2 className="text-xl font-black">Fix your registration #{edit.regNo}</h2>
            <p className="mt-0.5 text-sm text-brand-900/70">Correct anything needed, upload a new payment screenshot if you paid again, and send the form.</p>
          </div>
          {edit.rejectReason ? (
            <div className="rounded-xl border border-rose-200 border-l-4 border-l-rose-600 bg-rose-50 px-4 py-3 text-sm">
              <p className="text-xs font-black uppercase tracking-wide text-rose-700">Why the payment was not accepted</p>
              <p className="mt-1 whitespace-pre-line text-brand-900">{edit.rejectReason}</p>
            </div>
          ) : null}
        </div>
      ) : (
        <div>
          <h2 className="text-xl font-black">Register</h2>
          <p className={`mt-0.5 text-sm font-bold ${event.seatsLeft <= 5 ? "text-rose-700" : "text-brand"}`}>{event.seatsLeft} of {event.seats} slots left</p>
        </div>
      )}

      {fee > 0 ? (
        <div className="space-y-3 rounded-2xl border-2 border-brand/20 bg-[#fbf8fc] p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-black uppercase tracking-wide text-brand-900/70">Step 1 · Pay the entry fee</p>
            <span className="rounded-xl bg-accent px-3 py-1 text-xl font-black text-brand-900">₹{fee}</span>
          </div>
          <a href={upiUri} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 font-black text-white shadow hover:bg-brand-700">
            <Smartphone size={18} /> Pay ₹{fee} with a UPI app
          </a>
          <p className="text-center text-xs text-brand-900/60">On your phone this opens Google Pay, PhonePe, Paytm or BHIM with ₹{fee} filled in.</p>
          <div className="grid items-center gap-3 sm:grid-cols-[9.5rem_1fr]">
            <div className="mx-auto w-36 rounded-xl border border-brand/15 bg-white p-2" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <div className="text-sm">
              <p className="font-bold">Or scan the QR with any UPI app</p>
              <p className="mt-1 text-brand-900/70">Pay to: <b>{event.upiName}</b></p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="break-all font-bold">{event.upiId}</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(event.upiId);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {
                      /* select it by hand */
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-brand/15 bg-white px-2 py-0.5 text-xs font-bold"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>
          <p className="text-sm font-black uppercase tracking-wide text-brand-900/70">Step 2 · Fill in the form below</p>
        </div>
      ) : null}

      <input type="text" name="website" value={values.website} onChange={(e) => set("website", e.target.value)} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden />

      <div data-field="name">
        <Label text="Player name" required error={errors.name}>
          <input className={inputClass} value={values.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" maxLength={100} />
        </Label>
      </div>
      <div data-field="phone">
        <Label text="WhatsApp number" required error={errors.phone}>
          <div className="flex gap-2">
            <select aria-label="Country code" className={`${inputClass} w-28`} value={values.countryCode} onChange={(e) => set("countryCode", e.target.value)}>
              {DIAL_CODE_OPTIONS.map((option) => (
                <option key={`${option.code}-${option.country}`} value={option.code}>
                  {option.code} {option.country}
                </option>
              ))}
            </select>
            <input className={inputClass} value={values.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" autoComplete="tel-national" maxLength={20} />
          </div>
        </Label>
      </div>
      <div data-field="email">
        <Label text="Email address" required={event.emailMode !== "optional"} error={errors.email}>
          <input className={inputClass} type="email" value={values.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" maxLength={120} />
        </Label>
      </div>
      {event.dobMode !== "off" ? (
        <div data-field="dob">
          <Label text="Date of birth" required={event.dobMode === "required"} error={errors.dob}>
            <input className={inputClass} type="date" value={values.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set("dob", e.target.value)} />
          </Label>
        </div>
      ) : null}
      {event.categories.length && event.categoryMode !== "off" ? (
        <div data-field="category">
          <Label text="Category" required={event.categoryMode !== "optional"} error={errors.category}>
            <Choices name="category" options={event.categories} value={values.category} onChange={(v) => set("category", v)} clearable={event.categoryMode === "optional"} />
          </Label>
        </div>
      ) : null}
      {event.fideIdMode !== "off" || event.fideRatingMode !== "off" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {event.fideIdMode !== "off" ? (
            <div data-field="fideId">
              <Label text="FIDE ID" required={event.fideIdMode === "required"} error={errors.fideId}>
                <input className={inputClass} value={values.fideId} onChange={(e) => set("fideId", e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={12} />
              </Label>
              {fide.status === "loading" ? <p className="mt-1 text-xs text-slate-500">Checking FIDE…</p> : null}
              {fide.status === "found" && fide.profile ? (
                <p className="mt-1 text-xs font-semibold text-emerald-700">
                  ✓ {fide.profile.name}
                  {fide.profile.birthYear ? ` (born ${fide.profile.birthYear})` : ""} · Rapid {fide.profile.rapid ?? "unrated"}
                  {fide.profile.standard ? ` · Standard ${fide.profile.standard}` : ""}
                </p>
              ) : null}
              {fide.status === "error" ? <p className="mt-1 text-xs font-semibold text-amber-700">{fide.message}</p> : null}
            </div>
          ) : null}
          {event.fideRatingMode !== "off" ? (
            <div data-field="fideRating">
              <Label text="FIDE rapid rating" required={event.fideRatingMode === "required"} error={errors.fideRating}>
                <input
                  className={`${inputClass} ${ratingFromFide ? "bg-slate-50" : ""}`}
                  value={values.fideRating}
                  onChange={(e) => set("fideRating", e.target.value)}
                  readOnly={ratingFromFide}
                  inputMode="numeric"
                  maxLength={4}
                  placeholder={askFide ? "Fills in from your FIDE ID" : "0 if unrated"}
                />
              </Label>
              {ratingFromFide ? <p className="mt-1 text-xs text-slate-500">FIDE rating list{fide.profile?.rapid ? "" : ": not rated in rapid, so 0"}.</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {event.lunchOptions.length && event.lunchMode !== "off" ? (
        <div data-field="lunch">
          <Label text="Lunch" required={event.lunchMode !== "optional"} error={errors.lunch}>
            <Choices name="lunch" options={event.lunchOptions} value={values.lunch} onChange={(v) => set("lunch", v)} clearable={event.lunchMode === "optional"} />
          </Label>
        </div>
      ) : null}
      {event.branchOptions.length && event.branchMode !== "off" ? (
        <div data-field="branch">
          <Label text="Branch" required={event.branchMode !== "optional"} error={errors.branch}>
            <Choices name="branch" options={event.branchOptions} value={values.branch} onChange={(v) => set("branch", v)} clearable={event.branchMode === "optional"} />
          </Label>
        </div>
      ) : null}
      {event.questions.map((question) => (
        <div key={question.id} data-field={`q_${question.id}`}>
          <QuestionField question={question} value={answers[question.id]} onChange={(v) => setAnswer(question.id, v)} error={errors[`q_${question.id}`]} />
        </div>
      ))}
      {fee > 0 ? (
        <div data-field="screenshot">
          <Label text={edit?.hasScreenshot ? "New payment screenshot (up to 3 MB)" : "Payment screenshot (up to 3 MB)"} required={screenshotRequired} error={errors.screenshot}>
            <input
              ref={fileRef}
              type="file"
              accept={SCREENSHOT_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                setFile(picked);
                setErrors((current) => ({ ...current, screenshot: picked && picked.size > SCREENSHOT_MAX_BYTES ? "The screenshot must be 3 MB or smaller." : "" }));
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className={`flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-4 text-sm font-bold ${file ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-brand/25 text-brand hover:bg-brand/5"}`}>
              <Upload size={17} /> {file ? `${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB) · change` : "Upload screenshot (JPG, PNG or PDF)"}
            </button>
            {edit?.hasScreenshot && !file ? <p className="mt-1 text-xs text-brand-900/60">Leave this empty to keep the screenshot you sent before.</p> : null}
          </Label>
        </div>
      ) : null}

      {formError ? <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-700">{formError}</p> : null}

      <button type="submit" disabled={sending} className="btn-primary flex h-12 w-full items-center justify-center text-base disabled:opacity-60">
        {sending ? "Sending…" : edit ? "Send my form again" : "Register"}
      </button>
      <p className="text-center text-xs text-brand-900/55">
        {fee > 0 ? "You will get your confirmation by email and WhatsApp once the organisers verify your payment." : "You will get a confirmation by email and WhatsApp."}
      </p>
    </form>
  );
}
