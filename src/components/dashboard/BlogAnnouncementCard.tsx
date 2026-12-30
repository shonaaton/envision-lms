"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Megaphone, Send } from "lucide-react";
import { Modal } from "@/components/common/Modal";

type Overview = {
  enabled: boolean;
  audience: number;
  posts: { slug: string; title: string; publishedAt: string }[];
  last: null | {
    titles: string[];
    status: "pending" | "sending" | "sent";
    usersDone: number;
    emailsSent: number;
    emailsFailed: number;
    startedByName: string;
    startedAt: string;
    finishedAt: string | null;
  };
};

const API = "/api/admin/blog-announcements";
const people = (count: number) => `${count.toLocaleString("en-IN")} ${count === 1 ? "person" : "people"}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** New blog posts wait here; nobody is told about them until an admin presses Send. */
export default function BlogAnnouncementCard() {
  const [data, setData] = useState<Overview | null>(null);
  const [unticked, setUnticked] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<"send" | "skip" | null>(null);
  const [busy, setBusy] = useState(false);
  const sendingRef = useRef(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(API);
      if (!response.ok) throw new Error();
      setData(await response.json());
      setError("");
    } catch {
      setError("Could not load the blog announcements. Refresh the page to try again.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const inProgress = data?.last?.status === "pending" || data?.last?.status === "sending";
  useEffect(() => {
    if (!inProgress) return;
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [inProgress, load]);

  const chosen = (data?.posts || []).filter((post) => !unticked.includes(post.slug));

  async function act(action: "send" | "skip") {
    // State updates a moment after a click; the ref stops a double click straight away.
    if (sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, slugs: chosen.map((post) => post.slug) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        await load();
        setError(body.error || "Something went wrong. Please try again.");
      } else {
        setData(body);
      }
    } catch {
      setError("No reply from the server. Refresh the page to see whether it was sent before trying again.");
    } finally {
      sendingRef.current = false;
      setBusy(false);
      setConfirming(null);
    }
  }

  const last = data?.last;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_16px_42px_rgba(15,23,42,0.07)]" aria-label="Announce blog posts">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Megaphone size={20} /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-black text-slate-950">Announce blog posts</h2>
            <p className="text-xs font-semibold text-slate-500">
              {!data ? (error ? "" : "Loading...") : data.posts.length ? "New articles are live. Nobody is told until you press Send." : "No new articles are waiting to be sent."}
            </p>
          </div>
        </div>
        {!!data?.posts.length && (
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" disabled={busy || !chosen.length} onClick={() => setConfirming("skip")} className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600 transition hover:border-brand/30 hover:text-brand disabled:opacity-50">
              Don&apos;t announce
            </button>
            <button type="button" disabled={busy || !chosen.length || !data.enabled} onClick={() => setConfirming("send")} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-black text-white shadow-sm transition hover:bg-brand/90 disabled:opacity-50">
              <Send size={16} /> Send email &amp; notifications
            </button>
          </div>
        )}
      </div>

      {!!data?.posts.length && (
        <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {data.posts.map((post) => (
            <li key={post.slug} className="flex items-center gap-3 px-3 py-2.5">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm font-bold text-slate-800">
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-[#5a1372]"
                  checked={!unticked.includes(post.slug)}
                  onChange={(event) => setUnticked((current) => (event.target.checked ? current.filter((slug) => slug !== post.slug) : [...current, post.slug]))}
                />
                <span className="min-w-0">{post.title}</span>
              </label>
              <a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs font-black text-brand hover:underline">
                View <ExternalLink size={13} />
              </a>
            </li>
          ))}
        </ul>
      )}

      {data && !data.enabled && <p className="mt-3 text-xs font-bold text-amber-700">Sending is switched off on the server (BLOG_NEW_POST_EMAILS=off).</p>}
      {error && <p role="alert" className="mt-3 text-sm font-bold text-rose-700">{error}</p>}
      {last && (
        <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500" aria-live="polite">
          {inProgress && <Loader2 size={14} className="animate-spin text-brand" />}
          {inProgress
            ? `Sending: ${last.usersDone.toLocaleString("en-IN")} of ${people(data!.audience)} done.`
            : `Last sent ${when(last.finishedAt || last.startedAt)}${last.startedByName ? ` by ${last.startedByName}` : ""}: ${last.titles.join(", ")}. ${last.emailsSent.toLocaleString("en-IN")} emails sent${last.emailsFailed ? `, ${last.emailsFailed.toLocaleString("en-IN")} failed` : ""}.`}
        </p>
      )}

      {confirming && (
        <Modal
          title={confirming === "send" ? "Send email and notifications?" : "Don't announce these articles?"}
          subtitle={
            confirming === "send"
              ? `Goes to all ${people(data!.audience)} with an active account, and by email to students' parents too. Anyone who unsubscribed gets no email. This cannot be undone.`
              : "They stay on the blog, but leave this list and can't be sent from here later."
          }
          onClose={() => !busy && setConfirming(null)}
        >
          <ul className="list-disc space-y-1 pl-5 text-sm font-semibold text-slate-800">
            {chosen.map((post) => <li key={post.slug}>{post.title}</li>)}
          </ul>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => setConfirming(null)} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-slate-600 disabled:opacity-50">Cancel</button>
            <button type="button" disabled={busy} onClick={() => void act(confirming)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-black text-white disabled:opacity-50">
              {busy && <Loader2 size={16} className="animate-spin" />}
              {confirming === "send" ? "Send now" : "Don't announce"}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
