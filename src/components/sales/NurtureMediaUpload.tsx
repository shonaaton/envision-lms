"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Replace or reset one nurture step's image / PDF (admins). Posts to /api/sales/nurture/media. */
export function NurtureMediaUpload({ step, media, custom }: { step: string; media: "image" | "document"; custom: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(body: FormData | string) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/sales/nurture/media", {
        method: "POST",
        ...(typeof body === "string" ? { headers: { "Content-Type": "application/json" }, body } : { body }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ ok: false, text: payload?.error || "Could not save the file." });
        return;
      }
      setMessage({ ok: true, text: typeof body === "string" ? "Back to the default file." : "Uploaded. The next messages send this file." });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`btn-outline cursor-pointer text-xs ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? "Uploading..." : media === "image" ? "Replace image (JPG/PNG)" : "Replace PDF"}
          <input
            ref={input}
            type="file"
            className="sr-only"
            accept={media === "image" ? "image/jpeg,image/png" : "application/pdf"}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const form = new FormData();
              form.set("step", step);
              form.set("file", file);
              void send(form);
            }}
          />
        </label>
        {custom ? (
          <button type="button" disabled={busy} onClick={() => void send(JSON.stringify({ step, reset: true }))} className="text-xs font-bold text-slate-500 hover:text-brand disabled:opacity-60">
            Use the default again
          </button>
        ) : null}
      </div>
      {message ? <p className={`text-xs font-semibold ${message.ok ? "text-emerald-700" : "text-red-700"}`}>{message.text}</p> : null}
    </div>
  );
}
