"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Award, Ban, Download, Eye, Loader2, Plus, Search, Send, X } from "lucide-react";
import { CERTIFICATE_KIND_LABELS, certificateDateLabel, type CertificateRow } from "@/lib/certificates/certificateRules";

type Can = { create: boolean; share: boolean };
type StudentOption = { id: string; name: string; username: string; active: boolean };

const ISSUE_KINDS = ["course_completion", "tournament", "achievement", "participation", "other"] as const;
const SIGNATORY_KEY = "certificates:signatory";

async function readJson(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function todayIst() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function StatusBadge({ status }: { status: CertificateRow["status"] }) {
  const styles: Record<CertificateRow["status"], string> = {
    issued: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    failed: "bg-red-50 text-red-700 ring-red-200",
    revoked: "bg-slate-100 text-slate-600 ring-slate-200",
  };
  const label = { issued: "Issued", pending: "Being prepared", failed: "PDF failed", revoked: "Revoked" }[status];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${styles[status]}`}>{label}</span>;
}

export default function CertificatesClient({ role, can }: { role: string; can: Can }) {
  const student = role === "student";
  const [rows, setRows] = useState<CertificateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [issueOpen, setIssueOpen] = useState(false);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async (query: string, kindFilter: string) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (kindFilter) params.set("kind", kindFilter);
      const data = await readJson(await fetch(`/api/certificates?${params}`, { cache: "no-store" }));
      setRows(data.certificates || []);
    } catch (reason: any) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(q, kind), q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [q, kind, load]);

  async function act(body: Record<string, unknown>, done: string) {
    setBusyId(String(body.id || ""));
    setError("");
    setNotice("");
    try {
      await readJson(await fetch("/api/certificates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
      setNotice(done);
      await load(q, kind);
    } catch (reason: any) {
      setError(reason.message);
    } finally {
      setBusyId("");
    }
  }

  function revoke(row: CertificateRow) {
    const reason = window.prompt(`Revoke ${row.number} (${row.recipientName})? It disappears for the student. Reason:`);
    if (reason === null) return;
    if (!reason.trim()) return setError("A reason is needed to revoke a certificate.");
    void act({ action: "revoke", id: row.id, reason }, "Certificate revoked.");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="rounded-xl bg-brand/10 p-2.5 text-brand">
          <Award size={22} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-950">Certificates</h1>
          <p className="text-sm text-slate-600">
            {student
              ? "Every certificate you have earned at the academy. Open one to print it or save it as a PDF."
              : role === "instructor"
                ? "Certificates of the students you teach."
                : "Every certificate the academy has issued: level exams and the ones issued here."}
          </p>
        </div>
        {can.create && (
          <button type="button" className="btn btn-primary ml-auto inline-flex items-center gap-1.5" onClick={() => setIssueOpen((open) => !open)}>
            {issueOpen ? <X size={14} /> : <Plus size={14} />} {issueOpen ? "Close" : "Issue certificate"}
          </button>
        )}
      </header>

      {issueOpen && can.create && (
        <IssueForm
          onDone={(count) => {
            setIssueOpen(false);
            setNotice(`${count} certificate${count === 1 ? "" : "s"} issued. The student${count === 1 ? " has" : "s have"} been told in the LMS.`);
            void load(q, kind);
          }}
        />
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={student ? "Search title or certificate number" : "Search student, title or certificate number"}
            className="input w-full !pl-9"
          />
        </label>
        <select value={kind} onChange={(event) => setKind(event.target.value)} className="input sm:w-56">
          <option value="">All types</option>
          {Object.entries(CERTIFICATE_KIND_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">{notice}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div>}

      {loading ? (
        <div className="flex items-center gap-2 p-5 text-sm text-slate-500">
          <Loader2 size={16} className="animate-spin" /> Loading certificates...
        </div>
      ) : !rows.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {q || kind ? "No certificate matches this search." : student ? "No certificates yet. You get one for every level exam you complete." : "No certificates yet."}
        </div>
      ) : (
        <>
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {rows.length} certificate{rows.length === 1 ? "" : "s"}
          </div>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {rows.map((row) => (
              <div key={row.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${row.status === "revoked" ? "opacity-60" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">{row.kindLabel}</span>
                    <StatusBadge status={row.status} />
                  </div>
                  <div className="mt-1 font-black text-slate-950">{row.title}</div>
                  <div className="text-xs text-slate-500">
                    {!student && (
                      <>
                        <span className="font-semibold text-slate-700">{row.recipientName}</span>
                        {row.student.username && <> @{row.student.username}</>}
                        {" · "}
                      </>
                    )}
                    {certificateDateLabel(row.awardedOn)} · {row.number}
                    {row.sharedAt && <> · sent to family</>}
                  </div>
                  {row.status === "revoked" && row.revokeReason && <div className="text-xs text-red-600">Revoked: {row.revokeReason}</div>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {row.status !== "revoked" && (
                    <Link href={`/certificates/${row.id}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-bold text-brand hover:bg-brand/5">
                      <Eye size={14} /> View
                    </Link>
                  )}
                  {row.downloadUrl && (
                    <a href={row.downloadUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-black text-brand">
                      <Download size={14} /> PDF
                    </a>
                  )}
                  {can.share && row.status !== "revoked" && (
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => void act({ action: "share", id: row.id }, `Sent to ${row.recipientName}'s family by email.`)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Send size={14} /> Send to family
                    </button>
                  )}
                  {can.create && row.source === "manual" && row.status !== "revoked" && (
                    <button type="button" disabled={busyId === row.id} onClick={() => revoke(row)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-50">
                      <Ban size={14} /> Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function IssueForm({ onDone }: { onDone: (count: number) => void }) {
  const [picked, setPicked] = useState<StudentOption[]>([]);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<StudentOption[]>([]);
  const [kind, setKind] = useState<string>("course_completion");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [awardedOn, setAwardedOn] = useState(todayIst());
  const [signatoryName, setSignatoryName] = useState("");
  const [signatoryTitle, setSignatoryTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SIGNATORY_KEY) || "{}");
      setSignatoryName(saved.name || "");
      setSignatoryTitle(saved.title || "");
    } catch {
      /* nothing saved */
    }
  }, []);

  useEffect(() => {
    const text = search.trim();
    if (text.length < 2) {
      setOptions([]);
      return;
    }
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      try {
        const data = await readJson(await fetch(`/api/certificates?view=students&q=${encodeURIComponent(text)}`, { cache: "no-store" }));
        if (mine === seq.current) setOptions(data.students || []);
      } catch {
        if (mine === seq.current) setOptions([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!picked.length) return setError("Choose at least one student.");
    setSaving(true);
    try {
      localStorage.setItem(SIGNATORY_KEY, JSON.stringify({ name: signatoryName, title: signatoryTitle }));
      const data = await readJson(
        await fetch("/api/certificates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "create", studentIds: picked.map((student) => student.id), kind, title, description, awardedOn, signatoryName, signatoryTitle }),
        })
      );
      onDone(Number(data.created || picked.length));
    } catch (reason: any) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  const available = options.filter((option) => !picked.some((student) => student.id === option.id));

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-brand/20 bg-white p-4 shadow-sm">
      <div className="text-sm font-black text-slate-950">Issue a certificate</div>

      <div>
        <label className="text-xs font-bold text-slate-600">Students (one certificate each)</label>
        {picked.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {picked.map((student) => (
              <span key={student.id} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">
                {student.name || student.username}
                <button type="button" aria-label={`Remove ${student.name}`} onClick={() => setPicked((list) => list.filter((item) => item.id !== student.id))}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="relative mt-1">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Type a student's name or username" className="input w-full" />
          {available.length > 0 && (
            <div className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {available.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"
                  onClick={() => {
                    setPicked((list) => [...list, option]);
                    setSearch("");
                    setOptions([]);
                  }}
                >
                  <span>
                    <span className="font-semibold">{option.name || option.username}</span> <span className="text-slate-500">@{option.username}</span>
                  </span>
                  {!option.active && <span className="text-xs text-slate-400">inactive</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-600">
          Type
          <select value={kind} onChange={(event) => setKind(event.target.value)} className="input mt-1 w-full">
            {ISSUE_KINDS.map((value) => (
              <option key={value} value={value}>{CERTIFICATE_KIND_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-600 sm:col-span-2">
          Awarded for (printed after &ldquo;for&rdquo;)
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={140} placeholder="e.g. winning 1st place in the December Rapid Arena" className="input mt-1 w-full" required />
        </label>
      </div>

      <label className="block text-xs font-bold text-slate-600">
        Extra line (optional)
        <input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={400} placeholder="e.g. Scored 6/7 in the under-12 section" className="input mt-1 w-full" />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-600">
          Date
          <input type="date" value={awardedOn} onChange={(event) => setAwardedOn(event.target.value)} className="input mt-1 w-full" required />
        </label>
        <label className="text-xs font-bold text-slate-600">
          Signed by (optional)
          <input value={signatoryName} onChange={(event) => setSignatoryName(event.target.value)} maxLength={80} placeholder="Envision Chess Academy" className="input mt-1 w-full" />
        </label>
        <label className="text-xs font-bold text-slate-600">
          Signer&apos;s title (optional)
          <input value={signatoryTitle} onChange={(event) => setSignatoryTitle(event.target.value)} maxLength={80} placeholder="Academy Director" className="input mt-1 w-full" />
        </label>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm font-semibold text-red-700">{error}</div>}
      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="btn btn-primary inline-flex items-center gap-1.5 disabled:opacity-60">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Award size={14} />}
          Issue {picked.length > 1 ? `${picked.length} certificates` : "certificate"}
        </button>
      </div>
    </form>
  );
}
