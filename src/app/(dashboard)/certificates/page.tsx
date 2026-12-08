import { redirect } from "next/navigation";
import { requireCertificateViewer } from "@/lib/certificates/certificateAccess";
import CertificatesClient from "@/components/certificates/CertificatesClient";

export const dynamic = "force-dynamic";

export default async function CertificatesPage() {
  const viewer = await requireCertificateViewer();
  if (!viewer) redirect("/dashboard?restricted=1");
  return <CertificatesClient role={viewer.role} can={viewer.can} />;
}
