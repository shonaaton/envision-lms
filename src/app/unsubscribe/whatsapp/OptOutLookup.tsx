"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import { optOutLookup, type LookupState } from "./actions";

type DialOption = { code: string; country: string };

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
      {pending ? "Please wait..." : children}
    </button>
  );
}

const START: LookupState = { step: "number" };

export function OptOutLookup({ dialCodes }: { dialCodes: DialOption[] }) {
  const router = useRouter();
  const [state, action] = useFormState(optOutLookup, START);

  useEffect(() => {
    if (state.step === "done") router.replace(`/unsubscribe/whatsapp/${state.token}`);
  }, [state, router]);

  if (state.step === "code") {
    return (
      <form action={action} className="space-y-3">
        <input type="hidden" name="intent" value="check" />
        <p className="text-sm text-slate-600">
          We sent a 6-digit code on WhatsApp to <strong>{state.sentTo}</strong>. Enter it below.
        </p>
        <input type="hidden" name="digits" value={state.digits} />
        <input type="hidden" name="sentTo" value={state.sentTo} />
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          autoFocus
          aria-label="WhatsApp code"
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-center text-lg tracking-[0.4em]"
        />
        {state.error ? <p className="text-sm font-semibold text-red-700">{state.error}</p> : null}
        <Submit>Continue</Submit>
      </form>
    );
  }

  if (state.step === "done") return <p className="text-sm text-slate-600">Opening your settings...</p>;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="intent" value="send" />
      <label className="block text-sm font-semibold text-slate-700" htmlFor="optout-phone">
        Your WhatsApp number
      </label>
      <div className="flex gap-2">
        <select name="countryCode" defaultValue="91" aria-label="Country code" className="rounded-lg border border-slate-300 px-2 py-2.5 text-sm">
          {dialCodes.map((entry) => (
            <option key={entry.country} value={entry.code}>
              +{entry.code} {entry.country}
            </option>
          ))}
        </select>
        <input id="optout-phone" name="phone" inputMode="tel" required className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm" placeholder="98xxxxxxxx" />
      </div>
      {state.error ? <p className="text-sm font-semibold text-red-700">{state.error}</p> : null}
      <Submit>Send me a WhatsApp code</Submit>
    </form>
  );
}
