"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { comparableReference, isCheckableReference } from "@/lib/paymentReferenceShared";

export type ReusedReferenceMatch = {
  reference: string;
  invoiceNumber: string;
  studentName: string;
  amount: number;
  paidAt: string;
};

/**
 * Looks up the typed references (debounced) and returns earlier paid invoices
 * that already used them. The caller must ask for confirmation while any are found.
 */
export function useReusedReferences(references: string[], excludeInvoiceId?: string) {
  const key = useMemo(
    () => Array.from(new Set(references.map(comparableReference).filter(isCheckableReference))).sort().join("|"),
    [references]
  );
  const [matches, setMatches] = useState<ReusedReferenceMatch[]>([]);

  useEffect(() => {
    if (!key) {
      setMatches([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams();
      key.split("|").forEach((reference) => params.append("ref", reference));
      if (excludeInvoiceId) params.set("invoice", excludeInvoiceId);
      try {
        const response = await fetch(`/api/fees/payment-references?${params.toString()}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        setMatches(Array.isArray(data?.matches) ? data.matches : []);
      } catch {
        // Aborted or offline: the server action still checks before saving.
      }
    }, 400);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [key, excludeInvoiceId]);

  return key ? matches : [];
}

export function ReusedReferenceWarning({
  matches,
  confirmed,
  onConfirmedChange,
}: {
  matches: ReusedReferenceMatch[];
  confirmed: boolean;
  onConfirmedChange: (value: boolean) => void;
}) {
  if (!matches.length) return null;
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <div className="flex items-start gap-2">
        <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
        <div className="space-y-1">
          <p className="font-bold">This reference number was already used</p>
          <ul className="space-y-0.5 text-xs">
            {matches.map((match) => (
              <li key={`${match.reference}-${match.invoiceNumber}`}>
                <span className="font-semibold">{match.reference}</span> paid {match.invoiceNumber} for {match.studentName} ({formatINR(match.amount)}, {new Date(match.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })})
              </li>
            ))}
          </ul>
          <p className="text-xs">One bank payment pays one invoice. Check the bank statement before recording it again.</p>
          <label className="mt-1 flex items-start gap-2 text-xs font-semibold">
            <input type="checkbox" name="confirmReusedReference" checked={confirmed} onChange={(event) => onConfirmedChange(event.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-600" />
            I checked the bank statement: this is a separate payment, or one payment split across these invoices.
          </label>
        </div>
      </div>
    </div>
  );
}
