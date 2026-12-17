/**
 * Reads a player's name and ratings from their public FIDE profile page
 * (ratings.fide.com/profile/<id>), the fallback when Lichess is down. FIDE offers no API, so this parses the
 * page's rating boxes; an unrated or missing box reads as null.
 */
export type FideProfile = { fideId: string; name: string; standard: number | null; rapid: number | null; blitz: number | null; birthYear: number | null };

export const FIDE_ID_PATTERN = /^\d{4,12}$/;

function ratingBox(html: string, kind: "standart" | "rapid" | "blitz") {
  const match = html.match(new RegExp(`class="profile-${kind} profile-game[^"]*"[\\s\\S]{0,400}?<p>\\s*([^<]*?)\\s*</p>`));
  const value = match ? Number.parseInt(match[1], 10) : Number.NaN;
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Null when the page is not a player profile (wrong ID). */
export function parseFideProfile(fideId: string, html: string): FideProfile | null {
  const name = html.match(/<h1 class="player-title">\s*([^<]+?)\s*<\/h1>/)?.[1]?.trim() || "";
  if (!name || !html.includes("profile-rapid")) return null;
  const year = Number.parseInt(html.match(/profile-info-byear[^>]*>\s*(\d{4})/)?.[1] || "", 10);
  return {
    fideId,
    name: name.replace(/&amp;/g, "&").replace(/&#039;|&apos;/g, "'"),
    standard: ratingBox(html, "standart"),
    rapid: ratingBox(html, "rapid"),
    blitz: ratingBox(html, "blitz"),
    birthYear: Number.isFinite(year) ? year : null,
  };
}

/** Lichess mirrors the FIDE list as JSON (lichess.org/api/fide/player/<id>). */
export function fromLichessFide(fideId: string, data: unknown): FideProfile | null {
  const row = data as Record<string, unknown> | null;
  const name = typeof row?.name === "string" ? row.name.trim() : "";
  if (!name) return null;
  const rating = (value: unknown) => (typeof value === "number" && value > 0 ? value : null);
  return {
    fideId,
    name,
    standard: rating(row?.standard),
    rapid: rating(row?.rapid),
    blitz: rating(row?.blitz),
    birthYear: typeof row?.year === "number" ? row.year : null,
  };
}
