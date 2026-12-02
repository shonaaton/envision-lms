import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ACADEMY_LOGO_URL } from "@/lib/branding";
import { optOutRecord, setPromotionalOptOut } from "@/lib/messagingOptOut";
import { digitsFromOptOutToken, maskOptOutNumber } from "@/lib/messagingOptOutRules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "WhatsApp messages | Envision Chess Academy", robots: { index: false, follow: false } };

/**
 * One number's promotional-message setting, reached from the link in our
 * opt-out confirmations or after the WhatsApp-code check. Opening the link
 * changes nothing (link scanners open links); the parent presses the button.
 */
export default async function WhatsAppPreferencesPage({ params, searchParams }: { params: { token: string }; searchParams: { saved?: string } }) {
  const digits = digitsFromOptOutToken(decodeURIComponent(params.token));
  if (!digits) notFound();
  const record = await optOutRecord(digits);
  const optedOut = Boolean(record?.optedOut);
  const path = `/unsubscribe/whatsapp/${params.token}`;

  async function choose(formData: FormData) {
    "use server";
    const number = digitsFromOptOutToken(decodeURIComponent(params.token));
    if (!number) notFound();
    const stop = formData.get("choice") === "stop";
    const reason = String(formData.get("reason") || "").trim().slice(0, 200);
    await setPromotionalOptOut({ phone: number, optedOut: stop, via: "web", byName: "Website", note: reason });
    redirect(`${path}?saved=${stop ? "stopped" : "started"}`);
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 text-slate-950">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="bg-brand px-5 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ACADEMY_LOGO_URL} alt="Envision Chess Academy" className="h-8 w-auto" />
        </div>
        <div className="space-y-4 p-5">
          <h1 className="text-xl font-black">{optedOut ? "Promotional messages are off" : "WhatsApp messages from us"}</h1>
          {searchParams.saved ? (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              {searchParams.saved === "stopped" ? "Done. We will not send you any more promotional messages." : "Done. Updates are switched back on."}
            </p>
          ) : null}
          <p className="text-sm text-slate-600">
            {optedOut
              ? `${maskOptOutNumber(digits)} will not get programme updates, offers or weekly progress messages from Envision Chess Academy.`
              : `${maskOptOutNumber(digits)} can get programme updates, offers and weekly progress messages from Envision Chess Academy.`}
          </p>
          <p className="text-sm text-slate-600">
            Class reminders, schedule changes, fee messages and verification codes are not affected: those are needed to run your child&apos;s classes.
          </p>
          <form action={choose} className="space-y-3">
            <input type="hidden" name="choice" value={optedOut ? "start" : "stop"} />
            {!optedOut ? (
              <label className="block text-sm text-slate-700">
                Tell us why (optional)
                <select name="reason" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm" defaultValue="">
                  <option value="">Prefer not to say</option>
                  <option value="Too many messages">Too many messages</option>
                  <option value="Not interested any more">Not interested any more</option>
                  <option value="Already joined another academy">Already joined another academy</option>
                  <option value="I never asked for these">I never asked for these</option>
                </select>
              </label>
            ) : null}
            <button
              type="submit"
              className={optedOut ? "w-full rounded-lg border border-brand px-4 py-2.5 text-sm font-bold text-brand" : "w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-bold text-white"}
            >
              {optedOut ? "Get updates again" : "Stop promotional messages"}
            </button>
          </form>
          <p className="text-xs text-slate-500">
            You can also reply STOP or START on WhatsApp at any time. <Link href="/unsubscribe/whatsapp" className="underline">Use a different number</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
