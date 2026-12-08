import { NextResponse } from "next/server";
import { requireCertificateViewer as viewer } from "@/lib/certificates/certificateAccess";
import {
  CertificateError,
  createCertificates,
  listCertificates,
  resendCertificatePdf,
  revokeCertificate,
  searchStudents,
  shareCertificate,
} from "@/lib/certificates/certificateService";

export const dynamic = "force-dynamic";

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });

function errorResponse(error: unknown) {
  if (error instanceof CertificateError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  console.error("Certificate request failed", error);
  return NextResponse.json({ error: "Could not process the certificate request." }, { status: 500 });
}

/** GET ?q=&kind=  |  ?view=students&q= (for the issue form) */
export async function GET(req: Request) {
  const actor = await viewer();
  if (!actor) return forbidden();
  const url = new URL(req.url);
  try {
    if (url.searchParams.get("view") === "students") {
      if (!actor.can.create) return forbidden();
      return NextResponse.json({ students: await searchStudents(url.searchParams.get("q") || "") });
    }
    const certificates = await listCertificates(actor, { q: url.searchParams.get("q") || "", kind: url.searchParams.get("kind") || "" });
    return NextResponse.json({ certificates, can: actor.can });
  } catch (error) {
    return errorResponse(error);
  }
}

/** { action: "create", ... } | { action: "revoke", id, reason } | { action: "resend_pdf", id } | { action: "share", id } */
export async function POST(req: Request) {
  const actor = await viewer();
  if (!actor) return forbidden();
  try {
    const body = await req.json();
    if (body?.action === "create") {
      if (!actor.can.create) return forbidden();
      return NextResponse.json(await createCertificates(body, actor.id));
    }
    if (body?.action === "revoke") {
      if (!actor.can.create) return forbidden();
      return NextResponse.json(await revokeCertificate(String(body.id || ""), body.reason, actor.id));
    }
    if (body?.action === "resend_pdf") {
      if (!actor.can.create) return forbidden();
      return NextResponse.json(await resendCertificatePdf(String(body.id || "")));
    }
    if (body?.action === "share") {
      if (!actor.can.share) return forbidden();
      return NextResponse.json(await shareCertificate(actor, String(body.id || ""), req));
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return errorResponse(error);
  }
}
