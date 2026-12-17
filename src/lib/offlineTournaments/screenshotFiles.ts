import "server-only";

import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { uploadsRoot } from "@/lib/uploads";
import { cleanFileName, fileExtension, matchesSignature } from "@/lib/askCoachAttachmentRules";
import { SCREENSHOT_MAX_BYTES } from "@/lib/offlineTournaments/config";

/**
 * Payment screenshots sent with an offline tournament registration. Stored in
 * an area the public /uploads route does not serve: only
 * /api/admin/offline-tournaments/registrations/[id]/screenshot hands them out,
 * to staff. Same pattern as careers resumes.
 */
const AREA = "offline-tournament-payments";
const STORED_NAME = /^[a-f0-9-]{36}\.[a-z0-9]{1,8}$/;

const RULES: Record<string, { mimeType: string; signature: "jpeg" | "png" | "webp" | "pdf" }> = {
  ".jpg": { mimeType: "image/jpeg", signature: "jpeg" },
  ".jpeg": { mimeType: "image/jpeg", signature: "jpeg" },
  ".png": { mimeType: "image/png", signature: "png" },
  ".webp": { mimeType: "image/webp", signature: "webp" },
  ".pdf": { mimeType: "application/pdf", signature: "pdf" },
};

export type StoredScreenshot = { storedName: string; name: string; mimeType: string; size: number };

function filePath(storedName: string) {
  if (!STORED_NAME.test(storedName)) throw new Error("Invalid file name.");
  return path.join(uploadsRoot(), AREA, storedName);
}

/** Why this file can't be a payment screenshot, or "" when it can. */
export function screenshotProblem(name: string, size: number, bytes?: Uint8Array) {
  const rule = RULES[fileExtension(name)];
  if (!rule) return "Please upload the payment screenshot as a JPG, PNG, WebP or PDF.";
  if (!size) return "The screenshot file is empty.";
  if (size > SCREENSHOT_MAX_BYTES) return "The screenshot must be 3 MB or smaller.";
  if (bytes && !matchesSignature(rule.signature, bytes)) return "That file does not look like a real image or PDF.";
  return "";
}

export async function saveScreenshot(file: File): Promise<StoredScreenshot> {
  const data = Buffer.from(await file.arrayBuffer());
  const problem = screenshotProblem(file.name, data.length, data);
  if (problem) throw new ScreenshotError(problem);
  const extension = fileExtension(file.name);
  await mkdir(path.join(uploadsRoot(), AREA), { recursive: true });
  const storedName = `${globalThis.crypto.randomUUID()}${extension}`;
  await writeFile(filePath(storedName), data);
  return { storedName, name: cleanFileName(file.name), mimeType: RULES[extension].mimeType, size: data.length };
}

export async function readScreenshot(storedName: string) {
  try {
    return await readFile(filePath(storedName));
  } catch {
    return null;
  }
}

export async function removeScreenshot(storedName?: string | null) {
  if (!storedName) return;
  await unlink(filePath(storedName)).catch(() => undefined);
}

export class ScreenshotError extends Error {}
