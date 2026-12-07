"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Baby, ChevronDown, Clock3, Loader2, MessageCircle, UserRound } from "lucide-react";
import { captureLeadSource, readLeadSource } from "@/lib/leadSource";
import {
  DEMO_AGE_GROUPS,
  DEMO_CHILD_LEVELS,
  DEMO_COACHING_FORMATS,
  DEMO_FEE_COMFORT,
  DEMO_GOALS,
  DEMO_START_TIMELINES,
  DEMO_STARTING_FEE,
  DEMO_THANKS_PATH,
  DEMO_THANKS_STORAGE_KEY,
} from "@/lib/demoRequest";
import { DIAL_CODE_OPTIONS, dialCodeEntry, exactPhoneNumberProblem } from "@/lib/phoneCountryCodes";
import { LEGAL_LINKS } from "@/lib/publicLinks";
import { trackConversion } from "@/lib/siteAnalytics";

const CODE_LENGTH = 6;

const initialForm = {
  parentName: "",
  countryCode: "+91",
  phone: "",
  childName: "",
  ageGroup: "",
  childLevel: "",
  goal: "",
  coachingFormat: "",
  feeComfort: "",
  startTimeline: "",
  preferredTime: "",
  parentConfirmed: false,
  website: "",
};

type Step = "details" | "code";

async function post(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, payload };
}

/** One single-select question, as a stacked list of answers: they are full sentences, too long for chips. */
function Options({
  name,
  label,
  options,
  value,
  onChange,
  hint,
}: {
  name: string;
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  return (
    <fieldset className="dform-field dform-wide">
      <legend>
        {label} <span aria-hidden="true">*</span>
      </legend>
      {hint ? <small className="dform-hint">{hint}</small> : null}
      <div className="dform-options">
        {options.map((item) => (
          <label className="dform-option" key={item.value}>
            <input type="radio" name={name} required value={item.value} checked={value === item.value} onChange={() => onChange(item.value)} />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The child's assessment form (2026-12-02, Form Optimization guide: its ten
 * parent-facing questions in its order, every qualification question
 * required, the starting fee shown before submit; question 8 has two answers,
 * the "lower-priced option" one removed at the user's request), then the
 * WhatsApp code, then on to the thank-you page, where the family picks a slot.
 *
 * The real rules live in `demoRequestSchema` on the server, so what this shows
 * as an error is what the server said. The details stay in state through the
 * code step, so "Change number" never makes a parent retype them.
 */
export default function DemoRequestForm({ embedded = false, titleId }: { embedded?: boolean; titleId?: string } = {}) {
  // In the landing page's pop-up the page already has its h1, and the pop-up scrolls instead of the window.
  const Title = embedded ? "h2" : "h1";
  const card = useRef<HTMLElement>(null);
  const [form, setForm] = useState(initialForm);
  const [step, setStep] = useState<Step>("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [leadId, setLeadId] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const router = useRouter();
  const codeInput = useRef<HTMLInputElement>(null);

  const dial = dialCodeEntry(form.countryCode);
  const phonePlaceholder = dial ? `Enter ${dial.nationalLengths.join(" or ")}-digit number` : "Enter your number";

  // On the form's own page (no pop-up), the ad tags arrive on this URL.
  useEffect(() => {
    captureLeadSource();
  }, []);

  useEffect(() => {
    if (step !== "code" || resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [step, resendIn]);

  useEffect(() => {
    if (embedded) card.current?.closest(".dform-modal-body")?.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
    if (step === "code") codeInput.current?.focus();
  }, [step, embedded]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  /**
   * The request id rides in sessionStorage, not the URL: it is what lets the
   * thank-you page save a slot against this request, and a URL gets shared.
   *
   * No Meta event is fired here: the thank-you page sends the one form-submit
   * event when the family lands on it.
   */
  function finish(id: unknown, verified: boolean) {
    trackConversion("demo_request");
    try {
      const firstName = form.parentName.trim().split(/\s+/)[0] || "";
      window.sessionStorage.setItem(DEMO_THANKS_STORAGE_KEY, JSON.stringify({ id: id ? String(id) : "", firstName, verified }));
    } catch {
      // Private browsing can refuse storage. The page still thanks them, without the slot picker.
    }
    router.push(DEMO_THANKS_PATH);
  }

  async function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // The server says the same; checking here first saves a round trip on the commonest slip.
    const numberProblem = exactPhoneNumberProblem(form.phone, form.countryCode);
    if (numberProblem) {
      setError(numberProblem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { ok, payload } = await post("/api/demo-request", { ...form, sourcePath: window.location.pathname, source: readLeadSource(), timeZone: browserTimeZone() });
      if (!ok) {
        setError(payload?.error || "Could not save your details. Please try again.");
        return;
      }
      if (!payload.otpSent) {
        finish(payload.id, false);
        return;
      }
      setLeadId(payload.id);
      setSentTo(payload.sentTo);
      setResendIn(payload.resendInSeconds || 30);
      setCode("");
      setStep("code");
    } catch {
      setError("Could not reach us. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function checkCode(value: string) {
    if (busy || value.length !== CODE_LENGTH) return;
    setBusy(true);
    setError("");
    try {
      const { ok, payload } = await post("/api/demo-request/otp", { id: leadId, code: value });
      if (!ok) {
        setError(payload?.error || "Could not check that code. Please try again.");
        setCode("");
        codeInput.current?.focus();
        return;
      }
      finish(leadId, true);
    } catch {
      setError("Could not reach us. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy || resendIn > 0) return;
    setBusy(true);
    setError("");
    try {
      const { ok, payload } = await post("/api/demo-request/otp", { id: leadId, action: "resend" });
      if (!ok) {
        setError(payload?.error || "Could not send a new code. Please try again.");
        return;
      }
      if (payload.verified) {
        finish(leadId, true);
        return;
      }
      if (!payload.otpSent) {
        finish(leadId, false);
        return;
      }
      setCode("");
      setResendIn(payload.resendInSeconds || 30);
      codeInput.current?.focus();
    } catch {
      setError("Could not reach us. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (step === "code") {
    return (
      <section className="dform-card" ref={card}>
        <div className="dform-head">
          <Title id={titleId} className="dform-title">Check your WhatsApp</Title>
          <p>
            We sent a {CODE_LENGTH}-digit code to <strong>{sentTo}</strong>. Enter it here to send your enquiry: we receive it only once the code is
            entered.
          </p>
        </div>
        <form
          className="dform-code"
          onSubmit={(event) => {
            event.preventDefault();
            void checkCode(code);
          }}
        >
          <label htmlFor="demo-code">Verification code</label>
          <input
            ref={codeInput}
            id="demo-code"
            className="dform-code-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            value={code}
            aria-invalid={Boolean(error)}
            onChange={(event) => {
              const next = event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
              setCode(next);
              if (next.length === CODE_LENGTH) void checkCode(next);
            }}
          />
          {error ? (
            <p className="dform-error" role="alert">
              {error}
            </p>
          ) : null}
          <button className="dform-btn" type="submit" disabled={busy || code.length !== CODE_LENGTH}>
            {busy ? <Loader2 className="dform-spin" size={18} aria-hidden="true" /> : null}
            Verify and submit
          </button>
        </form>
        <div className="dform-code-actions">
          <button type="button" className="dform-link" onClick={resend} disabled={busy || resendIn > 0}>
            {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
          </button>
          <button
            type="button"
            className="dform-link"
            onClick={() => {
              setError("");
              setStep("details");
            }}
          >
            Change number
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="dform-card" ref={card}>
      <div className="dform-head">
        <Title id={titleId} className="dform-title">Book Your Child&apos;s Chess Assessment</Title>
        <p>
          For parents interested in structured online chess coaching. Share a few details about your child so our team can recommend the right learning
          programme and arrange an assessment.
        </p>
      </div>
      <form className="dform-fields" onSubmit={submitDetails}>
        <div className="dform-field">
          <label htmlFor="demo-name">
            Parent / Guardian&apos;s Full Name <span aria-hidden="true">*</span>
          </label>
          <div className="dform-input">
            <UserRound size={18} aria-hidden="true" />
            <input
              id="demo-name"
              required
              maxLength={80}
              autoComplete="name"
              placeholder="Please enter your full name"
              value={form.parentName}
              onChange={(event) => update("parentName", event.target.value)}
            />
          </div>
        </div>

        <div className="dform-field">
          <label htmlFor="demo-phone">
            Parent / Guardian&apos;s WhatsApp Number <span aria-hidden="true">*</span>
          </label>
          <div className="dform-phone">
            {/* The native list shows country names, while the closed control shows only the code. */}
            <div className="dform-dial">
              <span aria-hidden="true">{form.countryCode}</span>
              <ChevronDown size={16} aria-hidden="true" />
              <select aria-label="Country code" value={form.countryCode} onChange={(event) => update("countryCode", event.target.value)}>
                {DIAL_CODE_OPTIONS.map((entry) => (
                  <option key={entry.country} value={`+${entry.code}`}>
                    {entry.country} (+{entry.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="dform-input">
              <MessageCircle size={18} aria-hidden="true" />
              <input
                id="demo-phone"
                required
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={20}
                placeholder={phonePlaceholder}
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
              />
            </div>
          </div>
          <small>Enter an active number that our admissions team can use to contact you. Change the country code if needed.</small>
        </div>

        <div className="dform-field">
          <label htmlFor="demo-child">
            Child&apos;s Name <span aria-hidden="true">*</span>
          </label>
          <div className="dform-input">
            <Baby size={18} aria-hidden="true" />
            <input
              id="demo-child"
              required
              maxLength={60}
              autoComplete="off"
              placeholder="Please enter your child's first name"
              value={form.childName}
              onChange={(event) => update("childName", event.target.value)}
            />
          </div>
        </div>

        <div className="dform-field">
          <label htmlFor="demo-age">
            Child&apos;s Age <span aria-hidden="true">*</span>
          </label>
          <div className="dform-input dform-select">
            <select id="demo-age" required value={form.ageGroup} onChange={(event) => update("ageGroup", event.target.value)}>
              <option value="" disabled>
                Select your child&apos;s age
              </option>
              {DEMO_AGE_GROUPS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
        </div>

        <Options
          name="childLevel"
          label="What is your child's current chess level?"
          options={DEMO_CHILD_LEVELS}
          value={form.childLevel}
          onChange={(value) => update("childLevel", value)}
        />
        <Options
          name="goal"
          label="What would you like your child to achieve through chess?"
          options={DEMO_GOALS}
          value={form.goal}
          onChange={(value) => update("goal", value)}
        />
        <Options
          name="coachingFormat"
          label="Which coaching format are you interested in?"
          options={DEMO_COACHING_FORMATS}
          value={form.coachingFormat}
          onChange={(value) => update("coachingFormat", value)}
        />
        <Options
          name="feeComfort"
          label="Are you comfortable with the programme fees?"
          options={DEMO_FEE_COMFORT}
          value={form.feeComfort}
          onChange={(value) => update("feeComfort", value)}
        />
        <Options
          name="startTimeline"
          label="When are you looking to start?"
          options={DEMO_START_TIMELINES}
          value={form.startTimeline}
          onChange={(value) => update("startTimeline", value)}
        />

        <div className="dform-field dform-wide">
          <label htmlFor="demo-time">Best time to call you (optional)</label>
          <div className="dform-input">
            <Clock3 size={18} aria-hidden="true" />
            <input
              id="demo-time"
              maxLength={80}
              placeholder="e.g., 4:00 PM - 5:00 PM"
              value={form.preferredTime}
              onChange={(event) => update("preferredTime", event.target.value)}
            />
          </div>
        </div>

        <fieldset className="dform-field dform-wide">
          <legend>
            Parent / Guardian Confirmation <span aria-hidden="true">*</span>
          </legend>
          <label className="dform-confirm">
            <input type="checkbox" required checked={form.parentConfirmed} onChange={(event) => update("parentConfirmed", event.target.checked)} />
            <span>
              I am the child&apos;s parent or legal guardian and I am submitting this enquiry on their behalf. I understand that this assessment is for
              families considering paid chess coaching.
            </span>
          </label>
        </fieldset>

        {/* Hidden from people; a bot that fills it is answered as a success and dropped. */}
        <div className="dform-trap" aria-hidden="true">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(event) => update("website", event.target.value)} />
          </label>
        </div>

        {error ? (
          <p className="dform-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="dform-submit">
          {/* The guide: show the monthly starting price before the final submit, never only after the demo. */}
          <p className="dform-price">
            Coaching starts at <strong>{DEMO_STARTING_FEE} per month</strong> (group) and <strong>₹4,000 per month</strong> (individual).
          </p>
          <button className="dform-btn" type="submit" disabled={busy}>
            {busy ? <Loader2 className="dform-spin" size={18} aria-hidden="true" /> : null}
            Book My Child&apos;s Assessment
          </button>
          <p className="dform-legal">
            By submitting, you agree to our <a href={LEGAL_LINKS.privacy}>Privacy Policy</a> and <a href={LEGAL_LINKS.terms}>Terms</a>, and that Envision Chess
            Academy may contact you on WhatsApp or phone about this enquiry, including information about our coaching programme. We will send a code to your
            WhatsApp to confirm the number. Reply STOP on WhatsApp at any time to stop programme updates.
          </p>
        </div>
      </form>
    </section>
  );
}

function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}
