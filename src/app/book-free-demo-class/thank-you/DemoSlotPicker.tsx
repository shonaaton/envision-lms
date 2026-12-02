"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Check, ChevronDown, Loader2 } from "lucide-react";
import { DEMO_THANKS_STORAGE_KEY, demoRequestEventId } from "@/lib/demoRequest";
import { CONSENT_EVENT } from "@/lib/cookieConsent";
import { trackMetaLead } from "@/lib/metaPixel";
import { demoSlotDays, demoSlotLabel, demoSlotTimes } from "@/lib/demoRequestSlots";

type Handoff = { id: string; firstName: string; verified: boolean; slot?: { date: string; time: string }; tracked?: boolean };

function readHandoff(): Handoff | null {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(DEMO_THANKS_STORAGE_KEY) || "null");
    if (!stored || typeof stored !== "object") return null;
    return {
      id: String(stored.id || ""),
      firstName: String(stored.firstName || ""),
      verified: Boolean(stored.verified),
      slot: stored.slot,
      tracked: Boolean(stored.tracked),
    };
  } catch {
    return null;
  }
}

/**
 * The thank-you, with the demo slot picker under it.
 *
 * Everything it knows about the family comes from what the form left in
 * sessionStorage, so the first render is the same for everyone and the rest
 * fills in on the client. Without a request id (a bookmark, a shared link) it
 * points back to the form instead of offering slots it could not save.
 */
export default function DemoSlotPicker() {
  const [ready, setReady] = useState(false);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [days, setDays] = useState<Array<{ key: string; label: string }>>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saved, setSaved] = useState<{ date: string; time: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const stored = readHandoff();
    // The browser half of the form's Lead event (the server sends the same event
    // with the same id from /api/demo-request, and Meta keeps one). Sent when a
    // family lands here from the form; a visit with no request behind it (a
    // bookmark) sends nothing. The mark in sessionStorage is written only once
    // the event has really gone out: without marketing consent the pixel sends
    // nothing, so the page waits for a decision on the banner instead of marking
    // the lead as counted and losing it.
    let stopWaiting = () => {};
    if (stored?.id && !stored.tracked) {
      const sendLead = () => {
        if (!trackMetaLead(demoRequestEventId(stored.id))) return false;
        try {
          window.sessionStorage.setItem(DEMO_THANKS_STORAGE_KEY, JSON.stringify({ ...stored, tracked: true }));
        } catch {
          // Without storage a refresh sends it again; Meta drops the repeat by its event id.
        }
        return true;
      };
      if (!sendLead()) {
        const onDecision = () => {
          if (sendLead()) stopWaiting();
        };
        window.addEventListener(CONSENT_EVENT, onDecision);
        stopWaiting = () => window.removeEventListener(CONSENT_EVENT, onDecision);
      }
    }
    setHandoff(stored);
    setDays(demoSlotDays());
    if (stored?.slot?.date && stored.slot.time) {
      setDate(stored.slot.date);
      setTime(stored.slot.time);
      setSaved(stored.slot);
    }
    setReady(true);
    return () => stopWaiting();
  }, []);

  const times = date ? demoSlotTimes(date) : [];
  const isSaved = Boolean(saved && saved.date === date && saved.time === time);

  async function confirm() {
    if (busy || !handoff?.id || !date || !time) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/demo-request/slot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: handoff.id, date, time }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload?.error || "Could not save your slot. Please try again.");
        return;
      }
      const slot = { date, time };
      setSaved(slot);
      try {
        window.sessionStorage.setItem(DEMO_THANKS_STORAGE_KEY, JSON.stringify({ ...handoff, slot }));
      } catch {
        // The slot is saved on the server; only a refresh would forget it here.
      }
    } catch {
      setError("Could not reach us. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const canPick = Boolean(handoff?.id);

  return (
    <section className="dform-card dthx-card">
      <span className="dthx-success" aria-hidden="true">
        <Check size={34} strokeWidth={3} />
      </span>
      <p className="dthx-eyebrow">Enquiry received</p>
      <h1>{handoff?.firstName ? `Thank you for your enquiry, ${handoff.firstName}!` : "Thank you for your enquiry!"}</h1>
      <p className="dthx-intro">
        Our team has received your details. We&apos;ll contact you on WhatsApp or phone to understand your child&apos;s current chess level, recommend the
        right programme and confirm an assessment slot. Please keep your phone available.
        {canPick || !ready ? (
          <>
            {" "}
            <strong>If you like, pick a time that suits you below</strong> and we will try to confirm it.
          </>
        ) : null}
      </p>

      {ready && !canPick ? (
        <div className="dthx-booking dthx-restart">
          <p>Have you not shared your details yet? It takes two minutes.</p>
          <Link className="dform-btn" href="/book-free-demo-class/form">
            Book My Child&apos;s Assessment
          </Link>
        </div>
      ) : (
        <div className="dthx-booking">
          <div className="dthx-heading">
            <span aria-hidden="true">
              <CalendarDays size={18} />
            </span>
            <h2>Preferred assessment time</h2>
          </div>
          <p className="dthx-sub">Choose a date to see the assessment times available on that day.</p>

          <div className="dthx-date">
            <label htmlFor="demo-slot-date">Select a date</label>
            <div className="dform-input dform-select">
              <select
                id="demo-slot-date"
                value={date}
                disabled={!ready}
                onChange={(event) => {
                  setDate(event.target.value);
                  setTime("");
                  setError("");
                }}
              >
                <option value="">Choose a date</option>
                {days.map((day) => (
                  <option key={day.key} value={day.key}>
                    {day.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
          </div>

          {date ? (
            <div className="dthx-times">
              <p className="dthx-times-title" id="demo-slot-times">
                Available time slots
              </p>
              {times.length ? (
                <div className="dthx-slots" role="group" aria-labelledby="demo-slot-times">
                  {times.map((slot) => (
                    <button
                      key={slot.time}
                      type="button"
                      className="dthx-slot"
                      aria-pressed={time === slot.time}
                      onClick={() => {
                        setTime(slot.time);
                        setError("");
                      }}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="dthx-none">No slots are available on this date. Please select another date.</p>
              )}
              <p className="dthx-zone">All times are in Indian Standard Time (IST).</p>

              {error ? (
                <p className="dform-error" role="alert">
                  {error}
                </p>
              ) : null}

              <button className="dform-btn dthx-confirm" type="button" disabled={busy || !time || isSaved} onClick={confirm}>
                {busy ? <Loader2 className="dform-spin" size={18} aria-hidden="true" /> : null}
                {isSaved ? "Slot selected" : "Confirm selected slot"}
              </button>

              <p className="dthx-status" role="status" aria-live="polite">
                {isSaved && saved ? (
                  <span>
                    Your preferred assessment slot is {demoSlotLabel(saved.date, saved.time)}. Our team will confirm it with you on WhatsApp or phone.
                  </span>
                ) : null}
              </p>
            </div>
          ) : null}

          {isSaved ? null : <p className="dthx-note">Our team will contact you on WhatsApp or phone to confirm your assessment slot.</p>}
        </div>
      )}
    </section>
  );
}
