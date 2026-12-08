import { certificateDateLabel, type CertificateRow } from "@/lib/certificates/certificateRules";

/**
 * The academy's certificate, A4 landscape. On print only this sheet shows:
 * the dashboard shell and toolbar are hidden and the sheet fills the page.
 */
export default function CertificateSheet({ row }: { row: CertificateRow }) {
  const heading = row.kind === "participation" ? "Certificate of Participation" : row.kind === "course_completion" || row.kind === "exam" ? "Certificate of Completion" : "Certificate of Achievement";
  return (
    <>
      <style>{`
        .cert-sheet { aspect-ratio: 297 / 210; container-type: inline-size; }
        @media print {
          @page { size: A4 landscape; margin: 0; }
          body * { visibility: hidden !important; }
          .cert-sheet, .cert-sheet * { visibility: visible !important; }
          .cert-sheet { position: fixed; inset: 0; width: 297mm; height: 210mm; aspect-ratio: auto; border-radius: 0 !important; box-shadow: none !important; margin: 0; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <div className="cert-sheet relative w-full overflow-hidden rounded-xl bg-white shadow-lg" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
        <div className="absolute inset-[2.2%] border-[0.6cqw] border-brand" />
        <div className="absolute inset-[3.6%] border border-accent-500" />
        {row.status === "revoked" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 text-[12cqw] font-black uppercase tracking-widest text-red-500/25">Revoked</span>
          </div>
        )}
        <div className="absolute inset-[6%] flex flex-col items-center justify-between text-center text-slate-900">
          <div className="flex flex-col items-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/app-logo.png" alt="" className="h-[9cqw] w-auto" />
            <div className="text-[1.5cqw] font-bold uppercase tracking-[0.3em] text-brand">Envision Chess Academy</div>
          </div>

          <div className="flex flex-col items-center gap-[1.4cqw]">
            <div className="text-[4.6cqw] font-bold text-brand">{heading}</div>
            <div className="text-[1.7cqw] italic text-slate-600">This is proudly presented to</div>
            <div className="border-b-2 border-accent-500 px-6 pb-1 text-[5.2cqw] font-bold">{row.recipientName}</div>
            <div className="max-w-[80%] text-[2.1cqw]">
              for <span className="font-bold">{row.title}</span>
            </div>
            {row.description && <div className="max-w-[75%] text-[1.6cqw] text-slate-600">{row.description}</div>}
          </div>

          <div className="flex w-full items-end justify-between gap-4 text-[1.35cqw]">
            <div className="text-left">
              <div className="font-bold">{certificateDateLabel(row.awardedOn)}</div>
              <div className="border-t border-slate-400 pt-0.5 text-slate-500">Date</div>
            </div>
            <div className="text-slate-500">Certificate no. {row.number}</div>
            <div className="text-right">
              <div className="font-bold">{row.signatoryName || "Envision Chess Academy"}</div>
              <div className="border-t border-slate-400 pt-0.5 text-slate-500">{row.signatoryTitle || "Academy Director"}</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
