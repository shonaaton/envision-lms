"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type AdminGoogleReview = {
  id: string;
  name: string;
  rating: number;
  text: string;
  publishedAt?: string;
  isPublished: boolean;
  source: "places" | "business_profile";
};

type Props = {
  connected: boolean;
  connectedAt?: string;
  locations: string[];
  lastSyncedAt?: string;
  lastSyncError?: string;
  averageRating?: number;
  totalReviewCount?: number;
  activeSource: "places" | "business_profile" | null;
  minPublicRating: number;
  reviews: AdminGoogleReview[];
  canManage: boolean;
  canEdit: boolean;
};

const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "never";

/**
 * Google reviews on /admin/settings: connect the Business Profile, run a sync,
 * and hide any review from the homepage and /book-free-demo-class.
 */
export function GoogleReviewsPanel(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [published, setPublished] = useState<Record<string, boolean>>(
    Object.fromEntries(props.reviews.map((review) => [review.id, review.isPublished]))
  );

  async function sync() {
    setBusy("sync");
    setMessage("");
    const res = await fetch("/api/admin/google-reviews/sync", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) return setMessage(data.error || "Sync failed.");
    setMessage(
      `Synced ${data.syncedCount} review${data.syncedCount === 1 ? "" : "s"} from ${
        data.source === "business_profile" ? "Google Business Profile" : "the public listing (Places API)"
      }.${data.warning ? ` Note: ${data.warning}` : ""}`
    );
    router.refresh();
  }

  async function toggle(id: string) {
    const next = !published[id];
    setBusy(id);
    const res = await fetch(`/api/admin/google-reviews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: next }),
    });
    setBusy("");
    if (res.ok) setPublished((current) => ({ ...current, [id]: next }));
    else setMessage((await res.json().catch(() => ({})))?.error || "Could not change that review.");
  }

  const shown = props.reviews.filter(
    (review) => published[review.id] && review.rating >= props.minPublicRating && review.text && review.source === props.activeSource
  ).length;

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Google reviews on the website</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            The homepage and /book-free-demo-class show {props.minPublicRating}–5 star reviews with text, newest first,
            synced from Google twice a day. Hide removes a review from the website only; it stays on Google.
          </p>
        </div>
        {props.canManage ? (
          <div className="flex shrink-0 gap-2">
            <a
              href="/api/admin/google-business/connect"
              className="rounded-md border border-purple-200 px-3 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-50"
            >
              {props.connected ? "Reconnect Google Business" : "Connect Google Business"}
            </a>
            <button
              type="button"
              onClick={sync}
              disabled={busy === "sync"}
              className="rounded-md bg-purple-700 px-3 py-2 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-60"
            >
              {busy === "sync" ? "Syncing…" : "Sync now"}
            </button>
          </div>
        ) : null}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <div className="rounded-md bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Source in use</dt>
          <dd className="font-semibold">
            {props.activeSource === "business_profile"
              ? "Business Profile (all reviews)"
              : props.activeSource === "places"
                ? "Public listing (max 5)"
                : "Nothing synced yet"}
          </dd>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Google rating</dt>
          <dd className="font-semibold">
            {props.averageRating ? `${props.averageRating.toFixed(1)} ★ · ${props.totalReviewCount ?? "?"} reviews` : "—"}
          </dd>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Business Profile</dt>
          <dd className="font-semibold">
            {props.connected ? `Connected ${when(props.connectedAt)}` : "Not connected"}
          </dd>
          {props.locations.length ? <dd className="mt-1 text-xs text-slate-500">{props.locations.join(" · ")}</dd> : null}
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Last sync</dt>
          <dd className="font-semibold">{when(props.lastSyncedAt)}</dd>
        </div>
      </dl>

      {props.lastSyncError ? (
        <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Last sync warning: {props.lastSyncError}
        </p>
      ) : null}
      {message ? <p className="mt-3 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">{message}</p> : null}

      <div className="mt-4 text-sm text-slate-500">{shown} shown on the website · {props.reviews.length} stored</div>
      <ul className="mt-2 divide-y divide-slate-100">
        {props.reviews.map((review) => {
          const eligible = review.rating >= props.minPublicRating && review.text && review.source === props.activeSource;
          return (
            <li key={review.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold">{review.name}</span>
                  <span className="text-amber-500">{"★".repeat(review.rating)}<span className="text-slate-300">{"★".repeat(5 - review.rating)}</span></span>
                  {review.publishedAt ? <span className="text-xs text-slate-400">{when(review.publishedAt)}</span> : null}
                  {!eligible ? (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                      {review.source !== props.activeSource ? "older source" : !review.text ? "no text" : `below ${props.minPublicRating}★`}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">{review.text || <em>Star rating only</em>}</p>
              </div>
              {props.canEdit ? (
                <button
                  type="button"
                  onClick={() => toggle(review.id)}
                  disabled={busy === review.id}
                  className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold ${
                    published[review.id] ? "border border-slate-300 text-slate-700 hover:bg-slate-50" : "bg-emerald-600 text-white hover:bg-emerald-700"
                  }`}
                >
                  {published[review.id] ? "Hide" : "Show"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
