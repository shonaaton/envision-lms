import { NextResponse } from "next/server";
import { CERTIFICATE_SIGNATURE_HEADER, verifyCertificateSignature } from "@/lib/exams/examCertificate";
import { CertificateError, recordCertificatePdf } from "@/lib/certificates/certificateService";

export const dynamic = "force-dynamic";

/**
 * n8n posts a hand-issued certificate's finished PDF here: `{ certificateId, url }`,
 * signed like the request it answers (`x-lms-signature: sha256=<hmac of the body>`
 * with EXAM_CERTIFICATE_WEBHOOK_SECRET). No session: /api/webhooks is public
 * in auth.config.ts, so the signature is the only gate.
 */
export async function POST(req: Request) {
  const secret = String(process.env.EXAM_CERTIFICATE_WEBHOOK_SECRET || "").trim();
  const raw = await req.text();
  if (!verifyCertificateSignature(raw, req.headers.get(CERTIFICATE_SIGNATURE_HEADER), secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  try {
    const body = JSON.parse(raw || "{}");
    return NextResponse.json(await recordCertificatePdf(String(body.certificateId || ""), String(body.url || "").trim()));
  } catch (error) {
    if (error instanceof CertificateError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    console.error("Certificate webhook failed", error);
    return NextResponse.json({ error: "Could not record the certificate." }, { status: 500 });
  }
}
