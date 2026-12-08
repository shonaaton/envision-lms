import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireCertificateViewer } from "@/lib/certificates/certificateAccess";
import { CertificateError, getCertificate } from "@/lib/certificates/certificateService";
import CertificateSheet from "@/components/certificates/CertificateSheet";
import PrintButton from "@/components/certificates/PrintButton";

export const dynamic = "force-dynamic";

export default async function CertificateViewPage({ params }: { params: { id: string } }) {
  const viewer = await requireCertificateViewer();
  if (!viewer) redirect("/dashboard?restricted=1");
  const row = await getCertificate(viewer, params.id).catch((error) => {
    if (error instanceof CertificateError) return null;
    throw error;
  });
  if (!row) notFound();

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="cert-toolbar flex flex-wrap items-center gap-2">
        <Link href="/certificates" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand">
          <ArrowLeft size={14} /> Certificates
        </Link>
        <div className="ml-auto flex gap-2">
          {row.downloadUrl && (
            <a href={row.downloadUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-brand hover:bg-brand/5">
              Official PDF
            </a>
          )}
          {row.status !== "revoked" && <PrintButton />}
        </div>
      </div>
      {row.status === "revoked" && (
        <div className="cert-toolbar rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
          Revoked{row.revokeReason ? `: ${row.revokeReason}` : ""}. It can no longer be printed or sent.
        </div>
      )}
      <CertificateSheet row={row} />
    </div>
  );
}
