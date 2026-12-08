"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  UsersRound,
} from "lucide-react";
import { ACADEMY_LOGO_URL } from "@/lib/branding";
import { trackConversion } from "@/lib/siteAnalytics";
import { LEGAL_LINKS } from "@/lib/publicLinks";
import { captureLeadSource, readLeadSource } from "@/lib/leadSource";
import { DIAL_CODE_OPTIONS, dialCodeEntry, exactPhoneNumberProblem } from "@/lib/phoneCountryCodes";
import {
  DEMO_AGE_GROUPS,
  DEMO_CHILD_LEVELS,
  DEMO_COACHING_FORMATS,
  DEMO_FEE_COMFORT,
  DEMO_GOALS,
  DEMO_START_TIMELINES,
  DEMO_STARTING_FEE,
} from "@/lib/demoRequest";

const countryOptions = ["India", "United States", "Canada", "United Kingdom", "Australia", "Singapore", "United Arab Emirates", "Qatar", "Saudi Arabia", "Other"];

const CODE_LENGTH = 6;

const initialForm = {
  name: "",
  parentName: "",
  email: "",
  password: "",
  confirmPassword: "",
  countryCode: "+91",
  phone: "",
  city: "",
  country: "",
  ageGroup: "",
  childLevel: "",
  goal: "",
  coachingFormat: "",
  feeComfort: "",
  startTimeline: "",
  preferredTime: "",
  acceptedPrivacy: true,
  acceptedTerms: true,
  acceptedRefund: true,
  parentConfirmed: false,
  academyUpdates: true,
  website: "",
};

type FormState = typeof initialForm;

/**
 * 2026-12-08: the campaign assessment form's questions (age, level, goal,
 * format, fee comfort, start, best time to call, parent confirmation) were
 * added, and "Create Demo Account" now sends a WhatsApp code first. The answers
 * become a Demo Leads CRM lead with the visitor's source (ad tags, search,
 * referrer) - see src/lib/registerLead.ts.
 */
const STEPS = [
  { id: "account", title: "Account", subtitle: "Contact details", icon: UserRound },
  { id: "profile", title: "Student", subtitle: "Age, level, location", icon: GraduationCap },
  { id: "programme", title: "Programme", subtitle: "Goals and format", icon: Target },
  { id: "security", title: "Security", subtitle: "Password", icon: ShieldCheck },
  { id: "consent", title: "Review", subtitle: "Verify WhatsApp", icon: FileText },
];

const journeyNotes = [
  { title: "Free assessment", detail: "Demo account and trial request.", icon: CalendarDays },
  { title: "Correct placement", detail: "Level, location, and learning context.", icon: BookOpen },
  { title: "Connected portal", detail: "Practice, homework, tournaments, reports.", icon: Target },
];

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, payload };
}

function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

function choiceLabel(list: ReadonlyArray<{ value: string; label: string }>, value: string) {
  return list.find((item) => item.value === value)?.label || "Not selected";
}

export default function RegisterForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState<FormState>(initialForm);
  // The WhatsApp code step, shown in place of the Review step once the answers are saved.
  const [leadId, setLeadId] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const verifying = Boolean(leadId && sentTo);

  // Student demo signup only. Staff hiring moved to /careers (2026-11-24).
  const steps = STEPS;

  const activeStep = steps[stepIndex];
  const progress = ((stepIndex + 1) / steps.length) * 100;
  const dial = dialCodeEntry(form.countryCode);

  // The ad tags (utm_*, campaign/ad set/ad ids, fbclid/gclid) or referrer this visit
  // arrived with. Public pages keep the first ones of the visit too (DemoFormModal).
  useEffect(() => {
    captureLeadSource();
  }, []);

  useEffect(() => {
    if (!verifying || resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [verifying, resendIn]);

  useEffect(() => {
    if (verifying) codeInput.current?.focus();
  }, [verifying]);

  const passwordScore = useMemo(() => {
    let score = 0;
    if (form.password.length >= 8) score += 1;
    if (/[A-Z]/.test(form.password)) score += 1;
    if (/[0-9]/.test(form.password)) score += 1;
    if (/[^A-Za-z0-9]/.test(form.password)) score += 1;
    return score;
  }, [form.password]);

  function setField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function validateCurrentStep() {
    const requireText = (value: string, message: string) => {
      if (!value.trim()) {
        toast.error(message);
        return false;
      }
      return true;
    };

    if (activeStep.id === "account") {
      if (!requireText(form.name, "Please enter the student name.")) return false;
      if (!requireText(form.parentName, "Please enter the parent or guardian name.")) return false;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        toast.error("Please enter a valid email address.");
        return false;
      }
      const numberProblem = exactPhoneNumberProblem(form.phone, form.countryCode);
      if (numberProblem) {
        toast.error(numberProblem);
        return false;
      }
    }

    if (activeStep.id === "profile") {
      if (!requireText(form.ageGroup, "Please choose the student's age.")) return false;
      if (!requireText(form.childLevel, "Please choose the current chess level.")) return false;
      if (!requireText(form.city, "Please enter the city.")) return false;
      if (!requireText(form.country, "Please select the country.")) return false;
    }

    if (activeStep.id === "programme") {
      if (!requireText(form.goal, "Please choose what you would like to achieve through chess.")) return false;
      if (!requireText(form.coachingFormat, "Please choose a coaching format.")) return false;
      if (!requireText(form.feeComfort, "Please tell us whether you are comfortable with the programme fees.")) return false;
      if (!requireText(form.startTimeline, "Please tell us when you are looking to start.")) return false;
    }

    if (activeStep.id === "security") {
      if (form.password.length < 8) {
        toast.error("Password must be at least 8 characters.");
        return false;
      }
      if (form.password !== form.confirmPassword) {
        toast.error("Passwords do not match.");
        return false;
      }
    }

    if (activeStep.id === "consent") {
      if (!form.acceptedPrivacy || !form.acceptedTerms || !form.acceptedRefund) {
        toast.error("Please accept the academy policies to continue.");
        return false;
      }
      if (!form.parentConfirmed) {
        toast.error("Please confirm that you are the child's parent or legal guardian.");
        return false;
      }
    }

    return true;
  }

  function goNext() {
    if (!validateCurrentStep()) return;
    setStepIndex((current) => Math.min(current + 1, steps.length - 1));
  }

  function goBack() {
    if (verifying) {
      leaveCodeStep();
      return;
    }
    setStepIndex((current) => Math.max(current - 1, 0));
  }

  function leaveCodeStep() {
    setLeadId("");
    setSentTo("");
    setCode("");
    setCodeError("");
  }

  /** Step 1 of the submit: the answers become a CRM lead and a WhatsApp code goes out. */
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (verifying) {
      void checkCode(code);
      return;
    }
    if (!validateCurrentStep() || loading) return;

    setLoading(true);
    try {
      const { ok, payload } = await postJson("/api/register/start", {
        name: form.name.trim(),
        childName: form.name.trim(),
        parentName: form.parentName.trim(),
        email: form.email.trim(),
        countryCode: form.countryCode,
        phone: form.phone.trim(),
        city: form.city.trim(),
        country: form.country,
        ageGroup: form.ageGroup,
        childLevel: form.childLevel,
        goal: form.goal,
        coachingFormat: form.coachingFormat,
        feeComfort: form.feeComfort,
        startTimeline: form.startTimeline,
        preferredTime: form.preferredTime.trim(),
        parentConfirmed: form.parentConfirmed,
        sourcePath: window.location.pathname,
        source: readLeadSource(),
        timeZone: browserTimeZone(),
        website: form.website,
      });
      if (!ok) {
        toast.error(payload?.error || "Could not save your details. Please try again.");
        return;
      }
      if (payload.dropped) return;
      if (!payload.otpSent) {
        // WhatsApp could not send a code: the account is still made, as on the campaign form.
        await createAccount(String(payload.id));
        return;
      }
      setLeadId(String(payload.id));
      setSentTo(String(payload.sentTo || ""));
      setResendIn(Number(payload.resendInSeconds) || 30);
      setCode("");
      setCodeError("");
    } catch {
      toast.error("Could not reach us. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function checkCode(value: string) {
    if (loading || value.length !== CODE_LENGTH) return;
    setLoading(true);
    setCodeError("");
    try {
      const { ok, payload } = await postJson("/api/register/otp", { id: leadId, code: value });
      if (!ok) {
        setCodeError(payload?.error || "Could not check that code. Please try again.");
        setCode("");
        codeInput.current?.focus();
        return;
      }
      await createAccount(leadId);
    } catch {
      setCodeError("Could not reach us. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (loading || resendIn > 0) return;
    setLoading(true);
    setCodeError("");
    try {
      const { ok, payload } = await postJson("/api/register/otp", { id: leadId, action: "resend" });
      if (!ok) {
        setCodeError(payload?.error || "Could not send a new code. Please try again.");
        return;
      }
      if (!payload.otpSent) {
        await createAccount(leadId);
        return;
      }
      setCode("");
      setResendIn(Number(payload.resendInSeconds) || 30);
      codeInput.current?.focus();
    } catch {
      setCodeError("Could not reach us. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  /** Step 2: the number is cleared, so the demo account is made and signed in. */
  async function createAccount(demoRequestId: string) {
    const payload = {
      demoRequestId,
      name: form.name.trim(),
      parentName: form.parentName.trim(),
      email: form.email.trim(),
      password: form.password,
      role: "student",
      countryCode: form.countryCode,
      phone: form.phone.trim(),
      city: form.city.trim(),
      country: form.country,
      acceptedPrivacy: form.acceptedPrivacy,
      acceptedTerms: form.acceptedTerms,
      acceptedRefund: form.acceptedRefund,
    };
    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({ error: "Could not create the account. Please try again." }));
      if (verifying) setCodeError(error);
      else toast.error(error);
      return;
    }

    const result = await res.json();
    trackConversion("demo_registration");
    await signIn("credentials", { redirect: false, email: payload.email, password: payload.password });
    // Every self-registered student is a free-demo account, and the one thing
    // they still have to do is pick a date, time and slot. The dashboard's only
    // real call to action is a link to that page, so go straight there.
    router.push(result.type === "demo_student" ? "/booking" : "/dashboard");
    router.refresh();
  }

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#12031a] text-slate-950 lg:h-screen lg:overflow-hidden">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(253,231,90,0.16),transparent_28%),radial-gradient(circle_at_78%_16%,rgba(129,40,160,0.32),transparent_34%),linear-gradient(135deg,#12031a_0%,#250730_46%,#09020e_100%)]" />
      <div className="pointer-events-none fixed inset-0 opacity-[0.08] [background-image:linear-gradient(45deg,#fff_25%,transparent_25%),linear-gradient(-45deg,#fff_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#fff_75%),linear-gradient(-45deg,transparent_75%,#fff_75%)] [background-position:0_0,0_10px,10px_-10px,-10px_0px] [background-size:20px_20px]" />

      <div className="relative mx-auto grid min-h-screen max-w-7xl gap-5 px-4 py-5 sm:px-6 lg:h-screen lg:grid-cols-[minmax(330px,0.85fr)_minmax(620px,1.15fr)] lg:px-8">
        <aside className="register-visual-shell overflow-hidden rounded-lg border border-white/10 bg-white/[0.06] p-6 text-white shadow-2xl shadow-black/30 backdrop-blur lg:h-[calc(100vh-40px)] lg:flex-col">
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-white/10 bg-[#1a0622] p-5 xl:p-6">
            <Image src="/images/landing/anish-bijibilla.jpg" alt="Anish Bijibilla, Envision Chess Academy student and England Under-7 No. 1, who learned through online chess classes" fill priority sizes="34vw" className="object-cover object-top opacity-22" />
            <div className="absolute inset-0 bg-[linear-gradient(155deg,#17051f_0%,rgba(43,7,55,0.92)_50%,rgba(12,3,16,0.82)_100%)]" />
            <div className="relative z-10 flex h-full flex-col justify-between gap-4">
              <Image src={ACADEMY_LOGO_URL} alt="Envision Chess Academy" width={270} height={92} priority unoptimized className="h-12 w-auto object-contain xl:h-16" />
              <div className="max-w-[390px]">
                <p className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-black uppercase text-accent">
                  <Sparkles size={14} /> Guided onboarding
                </p>
                <p className="mt-3 max-w-[12ch] text-[1.85rem] font-black leading-[1.02] xl:text-[2.15rem] 2xl:text-[2.3rem]">A cleaner start for every academy journey.</p>
                <p className="mt-3 max-w-[34ch] text-xs leading-5 text-white/78">
                  Students request a free demo, and every account begins with the right level and context.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3">
            {journeyNotes.map((item, index) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="grid grid-cols-[42px_minmax(0,1fr)] gap-3 rounded-lg border border-white/10 bg-white/[0.06] p-3">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-accent text-sm font-black text-brand-900">{index + 1}</span>
                  <span>
                    <span className="flex items-center gap-2 text-sm font-black text-white"><Icon size={16} /> {item.title}</span>
                    <span className="mt-1 block text-xs leading-5 text-white/60">{item.detail}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </aside>

        <form onSubmit={onSubmit} className="flex min-h-[calc(100vh-40px)] flex-col rounded-lg border border-white/12 bg-white p-4 shadow-2xl shadow-black/25 sm:p-5 lg:h-[calc(100vh-40px)] lg:min-h-0">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-accent text-brand">
                <ShieldCheck size={22} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black uppercase text-brand">Student demo onboarding</p>
                <h1 className="text-xl font-black leading-tight sm:text-3xl">Book a Free Demo Chess Class</h1>
              </div>
            </div>
            <Link href="/login" className="rounded-lg border border-brand/20 px-4 py-2 text-sm font-black text-brand transition hover:bg-brand-50">
              Sign in
            </Link>
          </div>

          <div className="mt-4 shrink-0">
            <div className="mb-3 flex items-center justify-between text-xs font-black uppercase text-slate-500">
              <span>Step {stepIndex + 1} of {steps.length}</span>
              <span>{Math.round(progress)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-5">
              {steps.map((step, index) => {
                const Icon = step.icon;
                const isDone = index < stepIndex;
                const isActive = index === stepIndex;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => (index <= stepIndex && !verifying && !loading ? setStepIndex(index) : undefined)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition ${
                      isActive
                        ? "border-brand bg-brand text-white shadow-lg shadow-brand/20"
                        : isDone
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-white text-slate-500"
                    }`}
                  >
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ${isActive ? "bg-white/18" : "bg-slate-100"}`}>
                      {isDone ? <Check size={15} /> : <Icon size={15} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-black">{step.title}</span>
                      <span className="block truncate text-[11px] opacity-70">{step.subtitle}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <section className="relative mt-4 min-h-0 flex-1 overflow-y-auto rounded-lg border border-slate-200 bg-[#fbfcff] p-4">
            {verifying ? (
              <div className="grid gap-4">
                <StepHeader icon={MessageCircle} title="Check your WhatsApp" subtitle={`We sent a ${CODE_LENGTH}-digit code to ${sentTo}`} />
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <label htmlFor="register-code" className="mb-2 block text-xs font-black uppercase text-slate-500">Verification code</label>
                  <input
                    ref={codeInput}
                    id="register-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={CODE_LENGTH}
                    value={code}
                    aria-invalid={Boolean(codeError)}
                    onChange={(event) => {
                      const next = event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
                      setCode(next);
                      if (next.length === CODE_LENGTH) void checkCode(next);
                    }}
                    className="h-14 w-full max-w-xs rounded-lg border border-brand/20 bg-white px-4 text-center text-2xl font-black tracking-[0.5em] text-slate-950 outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
                  />
                  {codeError ? <p role="alert" className="mt-3 text-sm font-bold text-red-600">{codeError}</p> : null}
                  <div className="mt-4 flex flex-wrap gap-4 text-sm font-black text-brand">
                    <button type="button" onClick={resendCode} disabled={loading || resendIn > 0} className="underline underline-offset-2 disabled:no-underline disabled:opacity-50">
                      {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        leaveCodeStep();
                        setStepIndex(0);
                      }}
                      className="underline underline-offset-2"
                    >
                      Change number
                    </button>
                  </div>
                </div>
                <PremiumNote>Enter the code to confirm your number. Your demo account is created as soon as it is right, and you go straight on to pick a demo slot.</PremiumNote>
              </div>
            ) : (
              <StepHeader icon={activeStep.icon} title={activeStep.title} subtitle={activeStep.subtitle} />
            )}
            {!verifying && activeStep.id === "account" && (
              <div className="mt-5 grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField icon={<UserRound size={18} />} label="Student name" value={form.name} onChange={(value) => setField("name", value)} autoComplete="off" maxLength={60} />
                  <TextField icon={<UsersRound size={18} />} label="Parent or guardian name" value={form.parentName} onChange={(value) => setField("parentName", value)} autoComplete="name" maxLength={80} />
                  <TextField icon={<Mail size={18} />} label="Email address" value={form.email} onChange={(value) => setField("email", value)} type="email" autoComplete="email" />
                  <div className="grid grid-cols-[118px_minmax(0,1fr)] gap-3">
                    <label className="block">
                      <span className="mb-2 block text-xs font-black uppercase text-slate-500">Code</span>
                      {/* The open list shows country names; the closed control shows only the code. */}
                      <span className="relative flex h-12 items-center gap-2 rounded-lg border border-brand/15 bg-white px-3 text-sm font-bold text-slate-950 shadow-sm focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
                        <Phone size={16} className="text-slate-500" />
                        <span aria-hidden="true">{form.countryCode}</span>
                        <ChevronDown size={15} className="ml-auto text-slate-500" />
                        <select aria-label="Country code" value={form.countryCode} onChange={(event) => setField("countryCode", event.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
                          {DIAL_CODE_OPTIONS.map((entry) => (
                            <option key={entry.country} value={`+${entry.code}`}>{entry.country} (+{entry.code})</option>
                          ))}
                        </select>
                      </span>
                    </label>
                    <TextField
                      icon={<Phone size={18} />}
                      label="WhatsApp number"
                      value={form.phone}
                      onChange={(value) => setField("phone", value)}
                      type="tel"
                      autoComplete="tel-national"
                      inputMode="numeric"
                      maxLength={20}
                      placeholder={dial ? `${dial.nationalLengths.join(" or ")}-digit number` : "Your number"}
                    />
                  </div>
                </div>
                <PremiumNote>We send a code to this WhatsApp number before the account is created, so use a number the parent can open now.</PremiumNote>
              </div>
            )}

            {!verifying && activeStep.id === "profile" && (
              <div className="mt-5 grid gap-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <SelectField label="Student's age" value={form.ageGroup} onChange={(value) => setField("ageGroup", value)}>
                    <option value="">Select age</option>
                    {DEMO_AGE_GROUPS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </SelectField>
                  <TextField icon={<MapPin size={18} />} label="City" value={form.city} onChange={(value) => setField("city", value)} maxLength={80} />
                  <SelectField label="Country" value={form.country} onChange={(value) => setField("country", value)}>
                    <option value="">Select country</option>
                    {countryOptions.map((country) => <option key={country} value={country}>{country}</option>)}
                  </SelectField>
                </div>
                <RadioList name="childLevel" label="What is the student's current chess level?" options={DEMO_CHILD_LEVELS} value={form.childLevel} onChange={(value) => setField("childLevel", value)} />
              </div>
            )}

            {!verifying && activeStep.id === "programme" && (
              <div className="mt-5 grid gap-5">
                <RadioList name="goal" label="What would you like your child to achieve through chess?" options={DEMO_GOALS} value={form.goal} onChange={(value) => setField("goal", value)} />
                <RadioList name="coachingFormat" label="Which coaching format are you interested in?" options={DEMO_COACHING_FORMATS} value={form.coachingFormat} onChange={(value) => setField("coachingFormat", value)} />
                <RadioList name="feeComfort" label="Are you comfortable with the programme fees?" options={DEMO_FEE_COMFORT} value={form.feeComfort} onChange={(value) => setField("feeComfort", value)} />
                <RadioList name="startTimeline" label="When are you looking to start?" options={DEMO_START_TIMELINES} value={form.startTimeline} onChange={(value) => setField("startTimeline", value)} />
                <TextField icon={<Clock3 size={18} />} label="Best time to call you (optional)" value={form.preferredTime} onChange={(value) => setField("preferredTime", value)} maxLength={80} placeholder="e.g., 4:00 PM - 5:00 PM" />
                <p className="text-sm font-semibold text-slate-600">
                  Coaching starts at <strong>{DEMO_STARTING_FEE} per month</strong> (group) and <strong>₹4,000 per month</strong> (individual). The demo itself is free.
                </p>
              </div>
            )}

            {!verifying && activeStep.id === "security" && (
              <div className="mt-5 grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <PasswordField label="Password" value={form.password} onChange={(value) => setField("password", value)} show={showPassword} onToggle={() => setShowPassword((value) => !value)} />
                  <PasswordField label="Confirm password" value={form.confirmPassword} onChange={(value) => setField("confirmPassword", value)} show={showPassword} />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="font-black text-slate-700">Password strength</span>
                    <span className="font-bold text-slate-500">{["Too short", "Basic", "Good", "Strong", "Excellent"][passwordScore]}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <span key={index} className={`h-2 rounded-full ${index < passwordScore ? "bg-brand" : "bg-slate-200"}`} />
                    ))}
                  </div>
                  <div className="mt-4 grid gap-2 text-xs font-semibold text-slate-500 sm:grid-cols-2">
                    <span className={form.password.length >= 8 ? "text-emerald-700" : ""}>Minimum 8 characters</span>
                    <span className={/[0-9]|[^A-Za-z0-9]/.test(form.password) ? "text-emerald-700" : ""}>Number or symbol recommended</span>
                  </div>
                </div>
              </div>
            )}

            {!verifying && activeStep.id === "consent" && (
              <div className="mt-5 grid gap-4">
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-sm font-black text-slate-900">Review before submission</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <ReviewItem label="Student" value={form.name || "Not added"} />
                    <ReviewItem label="Parent" value={form.parentName || "Not added"} />
                    <ReviewItem label="Email" value={form.email || "Not added"} />
                    <ReviewItem label="WhatsApp" value={`${form.countryCode} ${form.phone}`.trim()} />
                    <ReviewItem label="Age" value={choiceLabel(DEMO_AGE_GROUPS, form.ageGroup)} />
                    <ReviewItem label="Location" value={[form.city, form.country].filter(Boolean).join(", ") || "Not added"} />
                    <ReviewItem label="Level" value={choiceLabel(DEMO_CHILD_LEVELS, form.childLevel)} />
                    <ReviewItem label="Goal" value={choiceLabel(DEMO_GOALS, form.goal)} />
                    <ReviewItem label="Format" value={choiceLabel(DEMO_COACHING_FORMATS, form.coachingFormat)} />
                    <ReviewItem label="Start" value={choiceLabel(DEMO_START_TIMELINES, form.startTimeline)} />
                  </div>
                </div>
                <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm">
                  <PolicyCheck checked={form.acceptedPrivacy} onChange={(value) => setField("acceptedPrivacy", value)} label="I accept the Privacy Policy" href={LEGAL_LINKS.privacy} />
                  <PolicyCheck checked={form.acceptedTerms} onChange={(value) => setField("acceptedTerms", value)} label="I accept the Terms and Conditions" href={LEGAL_LINKS.terms} />
                  <PolicyCheck checked={form.acceptedRefund} onChange={(value) => setField("acceptedRefund", value)} label="I accept the Refund Policy" href={LEGAL_LINKS.refund} />
                  <PlainCheck
                    checked={form.parentConfirmed}
                    onChange={(value) => setField("parentConfirmed", value)}
                    label="I am the child's parent or legal guardian and I am submitting this on their behalf. I understand that this assessment is for families considering paid chess coaching."
                  />
                  <PlainCheck checked={form.academyUpdates} onChange={(value) => setField("academyUpdates", value)} label="Receive academy updates and event announcements." />
                </div>
                <p className="text-xs leading-5 text-slate-500">
                  Envision Chess Academy may contact you on WhatsApp or phone about this request. We will send a code to your WhatsApp to confirm the number.
                </p>
              </div>
            )}

            {/* Hidden from people; a bot that fills it is answered as a success and dropped. */}
            <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(event) => setField("website", event.target.value)} />
              </label>
            </div>
          </section>

          <div className="mt-4 flex shrink-0 items-center justify-between gap-3">
            <button type="button" onClick={goBack} disabled={(stepIndex === 0 && !verifying) || loading} className="inline-flex h-12 items-center gap-2 rounded-lg border border-slate-200 px-5 text-sm font-black text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
              <ArrowLeft size={17} /> Back
            </button>
            {verifying ? (
              <button key="verify" className="btn-primary h-12 px-6" disabled={loading || code.length !== CODE_LENGTH}>
                {loading ? <Loader2 size={17} className="animate-spin" /> : null}
                {loading ? "Checking..." : "Verify and create account"}
              </button>
            ) : stepIndex < steps.length - 1 ? (
              <button key="next" type="button" onClick={goNext} className="btn-primary h-12 px-6">
                Continue <ArrowRight size={17} />
              </button>
            ) : (
              <button key="send" className="btn-primary h-12 px-6" disabled={loading}>
                {loading ? <Loader2 size={17} className="animate-spin" /> : null}
                {loading ? "Sending code..." : "Send WhatsApp code"} {loading ? null : <ArrowRight size={17} />}
              </button>
            )}
          </div>
        </form>

        {/*
          The one way out of the funnel. This page is indexed and is linked from
          most of the site, but it used to link nowhere except the login screen,
          so everything pointing at it terminated here. Kept to a plain text row
          rather than a card wall: the form is still the point of the page.
          Written out inline rather than read from `internalLinks` so the course
          and centre data does not get pulled into this client bundle.
        */}
        <nav aria-label="Explore the academy" className="mt-4 shrink-0 rounded-lg border border-white/12 bg-white/[0.06] p-4 text-center text-white">
          <p className="text-[11px] font-black uppercase tracking-[0.14em] text-accent">Not ready to sign up?</p>
          <ul className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-semibold text-white/75">
            {[
              ["Online Chess Coaching Courses", "/online-chess-coaching-courses"],
              ["Chess Academy in Kolkata", "/chess-academy-in-kolkata"],
              ["Student Success Stories", "/success-stories"],
              ["Contact Us", "/contact-us"],
            ].map(([label, href]) => (
              <li key={href}>
                <Link href={href} className="hover:text-accent hover:underline">{label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </main>
  );
}

function StepHeader({ icon: Icon, title, subtitle }: { icon: any; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-11 w-11 place-items-center rounded-lg bg-brand-50 text-brand">
        <Icon size={21} />
      </div>
      <div>
        <h2 className="text-2xl font-black text-slate-950">{title}</h2>
        <p className="text-sm font-semibold text-slate-500">{subtitle}</p>
      </div>
    </div>
  );
}

function TextField({
  icon,
  label,
  value,
  onChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  icon: ReactNode;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-black uppercase text-slate-500">{label}</span>
      <span className="flex h-12 items-center gap-3 rounded-lg border border-brand/15 bg-white px-3 text-slate-500 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
        {icon}
        <input className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-950 outline-none placeholder:text-slate-400" value={value} onChange={(event) => onChange(event.target.value)} {...props} />
      </span>
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-black uppercase text-slate-500">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-12 w-full rounded-lg border border-brand/15 bg-white px-3 text-sm text-slate-950 shadow-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10" {...props}>
        {children}
      </select>
    </label>
  );
}

function PasswordField({
  label,
  show,
  onToggle,
  value,
  onChange,
}: {
  label: string;
  show: boolean;
  onToggle?: () => void;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-black uppercase text-slate-500">{label}</span>
      <span className="flex h-12 items-center gap-3 rounded-lg border border-brand/15 bg-white px-3 text-slate-500 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
        <ShieldCheck size={18} />
        <input
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-950 outline-none"
          type={show ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="new-password"
        />
        {onToggle && (
          <button type="button" onClick={onToggle} className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-slate-100" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </span>
    </label>
  );
}

function PolicyCheck({ checked, onChange, label, href }: { checked: boolean; onChange: (checked: boolean) => void; label: string; href: string }) {
  return (
    <label className="flex items-start gap-3 text-slate-700">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
      <span>{label} <Link href={href} target="_blank" className="font-black text-brand underline">View</Link></span>
    </label>
  );
}

function PlainCheck({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className="flex items-start gap-3 text-slate-700">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
      <span>{label}</span>
    </label>
  );
}

function RadioList({
  name,
  label,
  options,
  value,
  onChange,
}: {
  name: string;
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 block text-xs font-black uppercase text-slate-500">{label}</legend>
      <div className="grid gap-2">
        {options.map((item) => (
          <label
            key={item.value}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition ${
              value === item.value ? "border-brand bg-brand-50 font-bold text-brand" : "border-slate-200 bg-white text-slate-700 hover:border-brand/40"
            }`}
          >
            <input type="radio" name={name} value={item.value} checked={value === item.value} onChange={() => onChange(item.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <span className="block text-[11px] font-black uppercase text-slate-500">{label}</span>
      <span className="mt-1 block truncate text-sm font-black text-slate-950">{value}</span>
    </div>
  );
}

function PremiumNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-brand/15 bg-brand-50 p-4 text-sm font-semibold leading-6 text-brand">
      {children}
    </div>
  );
}
