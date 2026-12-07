"use client";

import { useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { describeSkew } from "@/lib/deviceClock";
import { formatAcademyDateTime } from "@/lib/academyTime";
import { serverNow } from "@/lib/serverClock";
import { useDeviceClock } from "@/lib/viewerTime";

const DISMISS_KEY = "ec_clock_warning_dismissed";

/**
 * Tells a student or coach their device clock is wrong (lib/deviceClock.ts).
 * Class times on screen are already corrected; this is so the family fixes
 * the device, which other apps (and Google Meet) still read. Hidden for the
 * rest of the browser session once closed.
 */
export default function DeviceClockWarning() {
  const clock = useDeviceClock();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return typeof window !== "undefined" && window.sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (!clock?.clockWrong || dismissed) return null;

  const direction = clock.skewMs > 0 ? "ahead of" : "behind";
  const realTime = formatAcademyDateTime(serverNow(), { year: undefined }, clock.timeZone);
  const zoneName = clock.timeZone === "Asia/Kolkata" ? "India time (IST)" : clock.timeZone.replace(/_/g, " ");

  function dismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Private mode: it simply comes back on the next page.
    }
  }

  return (
    <div role="alert" className="mb-3 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
      <div className="min-w-0 flex-1">
        <p className="font-bold">
          Your device&apos;s clock is wrong: it is {describeSkew(clock.skewMs)} {direction} the real time.
        </p>
        <p className="mt-1">
          The correct time now is <strong>{realTime}</strong> ({zoneName}). Class times on this page are already corrected
          {clock.zoneCorrected ? ` to ${zoneName}` : ""}, but please fix the device: open its date &amp; time settings, choose your correct
          time zone and turn on <strong>Set time automatically</strong>, then reload this page.
        </p>
      </div>
      <button type="button" onClick={dismiss} className="shrink-0 rounded-md p-1 text-amber-700 hover:bg-amber-100" aria-label="Hide this warning">
        <X size={16} />
      </button>
    </div>
  );
}
