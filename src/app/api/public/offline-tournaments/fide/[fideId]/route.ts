import { NextResponse } from "next/server";
import { FIDE_ID_PATTERN, fromLichessFide, parseFideProfile, type FideProfile } from "@/lib/offlineTournaments/fideProfile";
import { consumeRateLimit, getClientIp, jsonRateLimitHeaders } from "@/lib/requestSecurity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Ratings change once a month, so a found profile is kept for 6 hours.
const cache = new Map<string, { at: number; profile: FideProfile | null }>();
const CACHE_MS = 6 * 60 * 60 * 1000;

/**
 * Looks up a FIDE ID for the offline tournament form, so the player's rapid
 * rating fills itself in. Public: the registration form has no sign-in.
 * Lichess's FIDE mirror (JSON) first; the FIDE profile page if Lichess fails.
 */
export async function GET(req: Request, { params }: { params: { fideId: string } }) {
  const fideId = String(params.fideId || "").trim();
  if (!FIDE_ID_PATTERN.test(fideId)) return NextResponse.json({ error: "A FIDE ID is 4 to 12 digits." }, { status: 400 });
  const limit = consumeRateLimit(`offline-tournament-fide:ip:${getClientIp(req.headers)}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many lookups. Please type the rating." }, { status: 429, headers: jsonRateLimitHeaders(limit) });

  const hit = cache.get(fideId);
  if (hit && Date.now() - hit.at < CACHE_MS) return reply(hit.profile);
  try {
    const profile = await fromLichess(fideId).catch(() => fromFideWebsite(fideId));
    cache.set(fideId, { at: Date.now(), profile });
    if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
    return reply(profile);
  } catch {
    return NextResponse.json({ error: "Couldn't reach the FIDE website. Please type the rating." }, { status: 502 });
  }
}

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; chess-academy-registration)" };

/** null = Lichess knows no such player; throws when Lichess can't be asked. */
async function fromLichess(fideId: string) {
  const response = await fetch(`https://lichess.org/api/fide/player/${fideId}`, { headers: { ...HEADERS, Accept: "application/json" }, signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Lichess answered ${response.status}`);
  return fromLichessFide(fideId, await response.json());
}

async function fromFideWebsite(fideId: string) {
  const response = await fetch(`https://ratings.fide.com/profile/${fideId}`, { headers: HEADERS, signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new Error(`FIDE answered ${response.status}`);
  return parseFideProfile(fideId, await response.text());
}

function reply(profile: FideProfile | null) {
  if (!profile) return NextResponse.json({ error: "No FIDE player has this ID. Please check it." }, { status: 404 });
  return NextResponse.json({ profile });
}
