import { NextResponse } from "next/server";
import { demoLeadViewer } from "@/lib/demoLeadCrm";
import { setNurtureStepMedia } from "@/lib/demoNurture";
import { nurtureStep } from "@/lib/demoNurtureRules";
import { logSalesAction, requireSalesViewer } from "@/lib/salesAudit";
import { saveUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

/** WhatsApp's own limits for a template header: images 5 MB (JPEG/PNG), documents 100 MB (we keep PDFs to 15). */
const IMAGE_TYPES: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png" };
const IMAGE_MAX = 5 * 1024 * 1024;
const PDF_MAX = 15 * 1024 * 1024;

/**
 * Replaces the image or PDF one nurture step sends (2026-12-02). Admins only.
 * A route rather than a server action, because server actions refuse bodies
 * over 1 MB. The file lands in the public "nurture" upload area, since Meta
 * fetches it by URL when the message is sent.
 *
 * multipart: step, file. Or JSON { step, reset: true } to go back to the default.
 */
export async function POST(request: Request) {
  const sales = await requireSalesViewer("contactEnquiries", ["manage"]);
  if (!sales) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const viewer = await demoLeadViewer(sales);
  if (!viewer.seesAll) return NextResponse.json({ error: "Only admins can change the campaign's media." }, { status: 403 });

  if ((request.headers.get("content-type") || "").includes("application/json")) {
    const body = await request.json().catch(() => ({}));
    const step = nurtureStep(String(body?.step || ""));
    if (!step || !body?.reset) return NextResponse.json({ error: "Unknown step." }, { status: 400 });
    await setNurtureStepMedia(step.key, null, sales.name);
    logSalesAction(sales, `${sales.name} reset the nurture media for "${step.title}"`, { step: step.key });
    return NextResponse.json({ ok: true });
  }

  const form = await request.formData().catch(() => null);
  const step = nurtureStep(String(form?.get("step") || ""));
  const file = form?.get("file");
  if (!step) return NextResponse.json({ error: "Unknown step." }, { status: 400 });
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Choose a file." }, { status: 400 });

  let extension: string | undefined;
  if (step.media === "image") {
    extension = IMAGE_TYPES[file.type];
    if (!extension) return NextResponse.json({ error: "This message sends an image: upload a JPG or PNG." }, { status: 400 });
    if (file.size > IMAGE_MAX) return NextResponse.json({ error: "WhatsApp takes images up to 5 MB." }, { status: 400 });
  } else {
    if (file.type !== "application/pdf") return NextResponse.json({ error: "This message sends a document: upload a PDF." }, { status: 400 });
    if (file.size > PDF_MAX) return NextResponse.json({ error: "Keep the PDF under 15 MB." }, { status: 400 });
    extension = ".pdf";
  }
  const data = Buffer.from(await file.arrayBuffer());
  if (extension === ".pdf" && data.subarray(0, 5).toString("latin1") !== "%PDF-") return NextResponse.json({ error: "That file is not a PDF." }, { status: 400 });

  const stored = `${step.key.replace(/_/g, "-")}-${Date.now()}${extension}`;
  const url = await saveUpload("nurture", stored, data);
  // The name WhatsApp shows under a PDF: the uploaded file's own name, tidied.
  const filename = step.media === "document" ? (file.name || step.documentName || "Envision Chess Academy.pdf").replace(/[^\w .()&-]/g, "").slice(0, 100) || "Envision Chess Academy.pdf" : "";
  await setNurtureStepMedia(step.key, { url, filename }, sales.name);
  logSalesAction(sales, `${sales.name} uploaded new nurture media for "${step.title}"`, { step: step.key, url });
  return NextResponse.json({ ok: true, url });
}
