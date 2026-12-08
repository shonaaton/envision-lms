import { describe, expect, it } from "vitest";
import { certificateDateLabel, certificateNumberForManual, driveFileId, officialCertificateLinks, parseAwardedOn, slidesTextFor } from "./certificateRules";

describe("certificate rules", () => {
  it("numbers a hand-issued certificate by kind, year and id", () => {
    const date = new Date(Date.UTC(2026, 11, 9, 12));
    expect(certificateNumberForManual("6756f0c2a1b2c3d4e5f6a7b8", "tournament", date)).toBe("ECA-T-2026-E5F6A7B8");
    expect(certificateNumberForManual("6756f0c2a1b2c3d4e5f6a7b8", "course_completion", date)).toBe("ECA-CC-2026-E5F6A7B8");
  });

  it("never collides with an exam certificate number (ECA-B1-…)", () => {
    const manual = certificateNumberForManual("6756f0c2a1b2c3d4e5f6a7b8", "other", new Date());
    expect(manual).toMatch(/^ECA-[A-Z]{1,2}-\d{4}-/);
    expect(manual).not.toMatch(/^ECA-[A-Z]\d-/);
  });

  it("reads a date-input value as that calendar day everywhere", () => {
    const date = parseAwardedOn("2026-12-09")!;
    expect(date.toISOString()).toBe("2026-12-09T12:00:00.000Z");
    expect(certificateDateLabel(date.toISOString())).toBe("9 December 2026");
  });

  it("rejects malformed or impossible dates", () => {
    expect(parseAwardedOn("")).toBeNull();
    expect(parseAwardedOn("09/12/2026")).toBeNull();
    expect(parseAwardedOn("2026-02-30")).toBeNull();
  });
});

describe("official certificate links", () => {
  it("turns the n8n Drive link into preview and download links", () => {
    const links = officialCertificateLinks("https://drive.google.com/file/d/1AbC_def-GHIjkl12345/view");
    expect(links.previewUrl).toBe("https://drive.google.com/file/d/1AbC_def-GHIjkl12345/preview");
    expect(links.downloadUrl).toBe("https://drive.google.com/uc?export=download&id=1AbC_def-GHIjkl12345");
    expect(driveFileId("https://drive.google.com/open?id=1AbC_def-GHIjkl12345")).toBe("1AbC_def-GHIjkl12345");
  });

  it("leaves a non-Drive link as it is, with no preview", () => {
    expect(officialCertificateLinks("https://example.test/cert.pdf")).toEqual({ previewUrl: "", downloadUrl: "https://example.test/cert.pdf", openUrl: "https://example.test/cert.pdf" });
  });
});

describe("Slides template text", () => {
  it("picks the subtitle from the type and falls back to the academy line", () => {
    expect(slidesTextFor({ kind: "participation", title: " taking part in the Rapid Arena " })).toEqual({
      subtitle: "OF PARTICIPATION",
      awardTitle: "taking part in the Rapid Arena",
      awardDetail: "at Envision Chess Academy",
    });
    expect(slidesTextFor({ kind: "tournament", title: "1st place", description: "Under-12 section" }).awardDetail).toBe("Under-12 section");
  });
});
