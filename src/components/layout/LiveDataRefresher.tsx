"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

declare global {
  interface Window {
    __lmsFetchPatched?: boolean;
  }
}

type RefreshDetail = {
  source?: string;
};

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const quietMutationPatterns = [
  // The blog announcement card follows its own send; a refresh would close its dialog.
  /^\/api\/admin\/blog-announcements$/,
  // The WhatsApp inbox reconciles its own messages, read receipts and triage.
  // A dashboard refresh after each reply would disturb the open conversation.
  /^\/api\/admin\/whatsapp(\/|$)/,
  /^\/api\/ptm(\/|$)/,
  // The Bowbazar branch screens reload their own lists. A refresh would wipe the
  // login details shown once after adding a student and the import preview.
  /^\/api\/bowbazar(\/|$)/,
  // Game Review saves its engine results when the analysis finishes; a refresh
  // would remount the review and throw the player back to the start of the game.
  /^\/api\/chess\/games\/[^/]+\/review$/,
  // The leave page reloads its own lists; a refresh would close its drawers.
  /^\/api\/leave(\/|$)/,
  // Class Monitor reloads its own list; a refresh would close the open form.
  /^\/api\/class-monitor(\/|$)/,
  // The homework automation events panel reloads its own list; a refresh
  // would drop its selection, loaded pages and the open assign dialog.
  /^\/api\/admin\/assignment-templates\/automation-events(\/|$)/,
  // The Retention Center reloads its own lists; a refresh would wipe the call
  // form's "saved" view and close the question editor and the flag drawer.
  /^\/api\/admin\/retention(\/|$)/,
  // Careers screens reload their own lists; a refresh would close the
  // application drawer and drop unsaved edits in the opening editor.
  /^\/api\/admin\/careers(\/|$)/,
  // The local-time badge updates itself after staff set a family's zone.
  /^\/api\/local-time$/,
  // The finance dashboard reloads its own figures after fetching Razorpay fees;
  // a refresh would drop the chosen date range.
  /^\/api\/fees\/razorpay-fees\//,
  /^\/api\/classrooms\/[^/]+\/live\/move$/,
  /^\/api\/classrooms\/[^/]+\/live\/chat$/,
  /^\/api\/classrooms\/[^/]+\/live\/responses$/,
  /^\/api\/tournaments\/games\/[^/]+\/move$/,
  // The tournament room keeps its board, clocks and queue state itself. Its
  // board ping runs every 10 s per player, and a resign or a Resume click would
  // otherwise re-render the whole dashboard on the server each time - load the
  // free database tier felt during the 14 Nov 2026 Arena.
  /^\/api\/tournaments\/games\/[^/]+\/(presence|result)$/,
  /^\/api\/tournaments\/[^/]+\/queue$/,
  // The registration dialog shows its own confirmation; a remount would wipe it.
  /^\/api\/tournaments\/[^/]+\/join$/,
  // Monthly feedback updates its own list after every action. A router refresh
  // remounts the page mid-flow, closing the coach's "Submit & next" drawer and
  // resetting the admin's filters.
  /^\/api\/feedback(\/|$)/,
  // Learn Chess shows stars and "Next exercise" from its own state after a solve.
  // A refresh remounts the player, which snaps the board back to the start.
  /^\/api\/learn\/attempt$/,
  // The openings player saves progress on every step; a refresh would remount it
  // and throw away a half-solved quiz.
  /^\/api\/openings(\/|$)/,
  // The achievements page updates its own gallery from each response; a refresh
  // would close the view pop-up right after Feature/Hide, and the add/edit pop-up
  // right after a photo upload.
  /^\/api\/admin\/achievements(\/|$)/,
  // The Certificates Center reloads its own list and shows a notice after issue/send/revoke.
  /^\/api\/certificates$/,
  // Closing a pop-up records it; a refresh would remount the frame and re-open it.
  // The admin Pop-ups page reloads its own lists.
  /^\/api\/popups(\/|$)/,
  /^\/api\/admin\/popups(\/|$)/,
  // The Retention page reloads its own lists; a refresh would close the open flag.
  /^\/api\/admin\/retention(\/|$)/,
  // Academy Holidays reloads its own list. Its preview is a POST, and a refresh
  // would close the drawer the moment the preview came back.
  /^\/api\/admin\/holidays(\/|$)/,
  // The exam runner keeps the board, the clock and the answers in its own state:
  // a refresh after each move would remount it mid-exam. The admin Exams page
  // reloads its own lists and would lose the open paper.
  /^\/api\/exams(\/|$)/,
  /^\/api\/admin\/exams(\/|$)/,
  // A homework board asks the server about every move; a refresh would remount
  // the page and lose the half-solved assignment.
  /^\/api\/homework\/[^/]+\/move$/,
  // Payment Links reloads its own list; a refresh would close the attach dialog.
  /^\/api\/sales\/payment-links(\/|$)/,
];

const liveClassroomPattern = /^\/api\/classrooms\/[^/]+\/live$/;

function requestUrl(input: Parameters<typeof fetch>[0]) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function requestMethod(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
  if (init?.method) return String(init.method).toUpperCase();
  if (typeof input !== "string" && !(input instanceof URL) && input.method) return input.method.toUpperCase();
  return "GET";
}

function bodyText(init?: Parameters<typeof fetch>[1]) {
  const body = init?.body;
  return typeof body === "string" ? body : "";
}

function isSameOriginAppApi(rawUrl: string) {
  try {
    const url = new URL(rawUrl, window.location.origin);
    return url.origin === window.location.origin && url.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

function shouldEmitRefresh(rawUrl: string, method: string, body: string) {
  if (!MUTATING_METHODS.has(method) || !isSameOriginAppApi(rawUrl)) return false;

  const url = new URL(rawUrl, window.location.origin);
  const path = url.pathname;

  if (quietMutationPatterns.some((pattern) => pattern.test(path))) return false;

  if (liveClassroomPattern.test(path)) {
    return /"endedAt"|"status"\s*:\s*"ended"|"status"\s*:\s*"completed"|"participants"\s*:\s*\[\]/i.test(body);
  }

  return true;
}

function freshApiFetchArgs(input: Parameters<typeof fetch>[0], init: Parameters<typeof fetch>[1] | undefined, method: string, url: string) {
  if ((method !== "GET" && method !== "HEAD") || !isSameOriginAppApi(url)) return [input, init] as Parameters<typeof fetch>;

  const requestCache = typeof input !== "string" && !(input instanceof URL) ? input.cache : undefined;
  if (init?.cache || requestCache === "no-store") return [input, init] as Parameters<typeof fetch>;

  return [input, { ...init, cache: "no-store" }] as Parameters<typeof fetch>;
}

function patchFetchOnce() {
  if (typeof window === "undefined" || window.__lmsFetchPatched) return;

  const originalFetch = window.fetch.bind(window);

  window.fetch = (async (...args: Parameters<typeof fetch>) => {
    const [input, init] = args;
    const method = requestMethod(input, init);
    const url = requestUrl(input);
    const body = bodyText(init);
    const freshArgs = freshApiFetchArgs(input, init, method, url);
    const response = await originalFetch(...freshArgs);

    if (response.ok && shouldEmitRefresh(url, method, body)) {
      window.dispatchEvent(
        new CustomEvent<RefreshDetail>("lms:data-changed", {
          detail: { source: new URL(url, window.location.origin).pathname },
        }),
      );
    }

    return response;
  }) as typeof fetch;

  window.__lmsFetchPatched = true;
}

export default function LiveDataRefresher() {
  const router = useRouter();
  const [showSync, setShowSync] = useState(false);
  const [, startTransition] = useTransition();
  const refreshTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    refreshTimerRef.current = null;
    hideTimerRef.current = null;
  }, []);

  const refreshNow = useCallback(
    (_detail: RefreshDetail = {}) => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);

      refreshTimerRef.current = window.setTimeout(() => {
        setShowSync(true);

        startTransition(() => {
          router.refresh();
        });

        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = window.setTimeout(() => setShowSync(false), 950);
      }, 450);
    },
    [router],
  );

  useEffect(() => {
    patchFetchOnce();
  }, []);

  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const detail = (event as CustomEvent<RefreshDetail>).detail || {};
      refreshNow(detail);
    };

    window.addEventListener("lms:data-changed", onDataChanged);

    return () => {
      window.removeEventListener("lms:data-changed", onDataChanged);
      clearTimers();
    };
  }, [clearTimers, refreshNow]);

  // A router refresh can remain pending when a client-only page has no new
  // server payload to commit. The indicator has its own bounded display time,
  // so it must never depend on the transition's pending state.
  if (!showSync) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex items-center gap-2 rounded-full border border-[#ead7ef] bg-white/95 px-4 py-2 text-sm font-semibold text-[#5a1372] shadow-[0_18px_50px_rgba(90,19,114,0.18)] backdrop-blur">
      <RefreshCw className="h-4 w-4 animate-spin" />
      Loading latest data
    </div>
  );
}
