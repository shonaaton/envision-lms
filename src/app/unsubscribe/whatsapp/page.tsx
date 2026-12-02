import type { Metadata } from "next";
import { ACADEMY_LOGO_URL } from "@/lib/branding";
import { DIAL_CODES } from "@/lib/phoneCountryCodes";
import { OptOutLookup } from "./OptOutLookup";

export const metadata: Metadata = { title: "WhatsApp messages | Envision Chess Academy", robots: { index: false, follow: false } };

/**
 * Self-service opt-out for anyone without the link from a message: confirm the
 * number with a WhatsApp code, then choose on that number's own page.
 */
export default function WhatsAppPreferencesLookupPage() {
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 text-slate-950">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="bg-brand px-5 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ACADEMY_LOGO_URL} alt="Envision Chess Academy" className="h-8 w-auto" />
        </div>
        <div className="space-y-4 p-5">
          <h1 className="text-xl font-black">Manage WhatsApp messages</h1>
          <p className="text-sm text-slate-600">
            Stop programme updates, offers and weekly progress messages from Envision Chess Academy, or switch them back on. To make sure it is your
            number, we will send you a code on WhatsApp first.
          </p>
          <p className="text-sm text-slate-600">
            Quicker: reply <strong>STOP</strong> to any of our WhatsApp messages (or <strong>START</strong> to get them again).
          </p>
          <OptOutLookup dialCodes={DIAL_CODES.map(({ code, country }) => ({ code, country }))} />
        </div>
      </div>
    </main>
  );
}
