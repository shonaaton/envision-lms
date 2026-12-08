import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Ban, Download, ExternalLink, Hourglass } from "lucide-react";
import { requireCertificateViewer } from "@/lib/certificates/certificateAccess";
import { CertificateError, getCertificate } from "@/lib/certificates/certificateService";
import { officialCertificateLinks } from "@/lib/certificates/certificateRules";

export const dynamic = "force-dynamic";

/**
 * One certificate. Every certificate is the official Google Slides one that
 * n8n fills in and saves to Drive (exam and hand-issued templates); the LMS
 * never draws its own copy. Until the link comes back it says so.
 */
export default async function CertificateViewPage({ params }: { params: { id: string } }) {
  const viewer = await requireCertificateViewer();
  if (!viewer) redirect("/dashboard?restricted=1");
  const row = await getCertificate(viewer, params.id).catch((error) => {
    if (error instanceof CertificateError) return null;
    throw error;
  });
  if (!row) notFound();

  const links = row.downloadUrl && row.status !== "revoked" ? officialCertificateLinks(row.downloadUrl) : null;
  const student = viewer.role === "student";

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/certificates" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand">
          <ArrowLeft size={14} /> Certificates
        </Link>
        {links && (
          <div className="ml-auto flex gap-2">
            <a href={links.openUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-brand hover:bg-brand/5">
              <ExternalLink size={14} /> Open
            </a>
            <a href={links.downloadUrl} target="_blank" rel="noreferrer" className="btn btn-primary inline-flex items-center gap-1.5">
              <Download size={14} /> Download PDF
            </a>
          </div>
        )}
      </div>

      {row.status === "revoked" ? (
        <Notice icon={<Ban size={28} className="text-red-500" />} title="This certificate was revoked" number={row.number}>
          {row.revokeReason ? `Reason: ${row.revokeReason}` : "It can no longer be viewed or sent."}
        </Notice>
      ) : links?.previewUrl ? (
        <iframe
          src={links.previewUrl}
          title={`${row.recipientName}: ${row.title} certificate`}
          className="w-full rounded-xl border border-slate-200 bg-white shadow-lg"
          style={{ aspectRatio: "16 / 9" }}
          allow="autoplay"
        />
      ) : links ? (
        <Notice icon={<ExternalLink size={28} className="text-brand" />} title="Open the certificate" number={row.number}>
          Use <span className="font-bold">Open</span> or <span className="font-bold">Download PDF</span> above.
        </Notice>
      ) : (
        <Notice
          icon={<Hourglass size={28} className="text-brand" />}
          title={row.status === "failed" && !student ? "The certificate PDF could not be made" : "The certificate is being prepared"}
          number={row.number}
        >
          {student
            ? `Your "${row.title}" certificate will appear here as soon as it is ready. You will get a notification.`
            : row.status === "failed"
              ? row.source === "exam"
                ? "Use “Resend certificate request” on the admin Exams page once the n8n workflow is fixed."
                : "Use “Retry PDF” on the Certificates list once the n8n workflow is fixed."
              : "n8n is making it from the Google Slides template; it appears here once the link comes back, usually within a minute."}
        </Notice>
      )}
    </div>
  );
}

function Notice({ icon, title, number, children }: { icon: React.ReactNode; title: string; number: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-10 text-center">
      {icon}
      <div className="text-lg font-black text-slate-950">{title}</div>
      <p className="max-w-md text-sm text-slate-600">{children}</p>
      <div className="text-xs text-slate-400">Certificate no. {number}</div>
    </div>
  );
}
