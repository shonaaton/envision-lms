"use client";

import { useEffect } from "react";
import { useDeviceClock } from "@/lib/viewerTime";

/**
 * Tells the server which timezone this device is in, through a cookie the
 * dashboard layout reads on the next page load (lib/localTime/stampTimeZone).
 * No request of its own, so nothing refreshes and nothing is shown.
 *
 * Written only after the device clock has been checked against the server's:
 * a device with a wrong clock usually has the wrong zone too (lib/deviceClock.ts),
 * so it sends the corrected zone, or nothing when no zone fits its wall clock,
 * rather than putting its broken zone on the family's account for staff to see.
 */
export default function TimeZoneCookie() {
  const clock = useDeviceClock();

  useEffect(() => {
    if (!clock) return;
    if (clock.clockWrong && !clock.zoneCorrected) return;
    try {
      const zone = clock.clockWrong ? clock.timeZone : Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!zone) return;
      const value = encodeURIComponent(zone);
      if (document.cookie.split("; ").includes(`ec_tz=${value}`)) return;
      document.cookie = `ec_tz=${value}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    } catch {
      // Older browsers: staff fall back to the city or phone code.
    }
  }, [clock]);
  return null;
}
