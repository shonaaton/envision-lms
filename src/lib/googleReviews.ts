import { dbConnect } from "@/lib/db";
import { verifiedReviews } from "@/lib/achievementData";
import { getGoogleBusinessAccessToken } from "@/lib/googleBusinessAuth";
import { GoogleBusinessIntegration } from "@/models/GoogleBusinessIntegration";
import { GoogleReview } from "@/models/GoogleReview";
import { GoogleReviewSummary } from "@/models/GoogleReviewSummary";

/**
 * Google reviews of the academy, read from Google and shown on the homepage and
 * /book-free-demo-class (they replaced the Elfsight widget in 2026-12).
 *
 * Two sources, best first:
 *  - Business Profile API (OAuth, "Connect Google Business" on /admin/settings):
 *    every review on every location the connected account manages. Needs Google
 *    to approve the Cloud project for Business Profile API access; until then
 *    each call fails with a quota error and the Places fallback is used.
 *  - Places API (GOOGLE_PLACES_API_KEY): the public listing, but Google only
 *    ever returns 5 reviews from it.
 *
 * The `google_reviews_sync` job runs this twice a day; the pages only read the
 * stored copy, so a Google outage never slows or breaks them.
 */

/** The academy's main listing; the same place the review-request links point at. */
const ACADEMY_PLACE_ID = "ChIJCyzcAPt3AjoRok7LxzV7m04";
const defaultPlaceQuery = "Envision Chess Academy Kolkata";

/** Reviews below this are stored (and listed for admins) but not shown publicly. */
export const PUBLIC_MIN_RATING = 4;
const PUBLIC_REVIEW_LIMIT = 12;

type NormalizedGoogleReview = {
  googleReviewId: string;
  name: string;
  rating: number;
  text: string;
  profilePhotoUrl?: string;
  publishTime?: Date;
  updateTime?: Date;
  source: "places" | "business_profile";
  placeId?: string;
  placeName?: string;
  googleMapsUrl?: string;
  relativePublishTimeDescription?: string;
};

type ReviewSummary = {
  averageRating?: number;
  totalReviewCount?: number;
  googleMapsUrl?: string;
};

type FetchResult = { reviews: NormalizedGoogleReview[]; summary: ReviewSummary };

function starRatingToNumber(value: any) {
  if (typeof value === "number") return Math.max(1, Math.min(5, value));
  const map: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  return map[String(value || "").toUpperCase()] || 0;
}

/**
 * Business Profile comments in another language arrive with Google's
 * translation glued on: "original\n\n(Translated by Google)\nEnglish" or
 * "(Translated by Google) English\n\n(Original)\noriginal". Keep the English.
 */
export function cleanReviewText(raw: string) {
  let text = String(raw || "").replace(/<[^>]*>/g, "").trim();
  const translatedFirst = text.match(/^\(Translated by Google\)\s*([\s\S]*?)\s*\(Original\)/);
  if (translatedFirst) return translatedFirst[1].trim();
  const translatedAfter = text.split(/\n*\(Translated by Google\)\s*/);
  if (translatedAfter.length > 1) text = translatedAfter[translatedAfter.length - 1];
  return text.trim();
}

function reviewText(value: any) {
  return cleanReviewText(value?.text?.text ?? value?.text ?? value?.comment ?? value?.originalText?.text ?? "");
}

function reviewerName(value: any) {
  return String(value?.reviewer?.displayName || value?.authorAttribution?.displayName || "Google user").trim();
}

async function findPlaceId(apiKey: string) {
  if (process.env.GOOGLE_PLACE_ID) return process.env.GOOGLE_PLACE_ID;
  if (!process.env.GOOGLE_PLACE_QUERY) return ACADEMY_PLACE_ID;

  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.id",
    },
    body: JSON.stringify({ textQuery: process.env.GOOGLE_PLACE_QUERY || defaultPlaceQuery, regionCode: "IN" }),
    cache: "no-store",
  });
  const data = await response.json();
  return (data?.places?.[0]?.id as string) || ACADEMY_PLACE_ID;
}

async function fetchPlacesReviews(): Promise<FetchResult | null> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return null;

  const placeId = await findPlaceId(apiKey);
  const response = await fetch(`https://places.googleapis.com/v1/places/${placeId}?languageCode=en`, {
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "id,displayName,rating,userRatingCount,reviews,googleMapsUri",
    },
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || "Could not fetch Google Place reviews.");

  const placeName = data?.displayName?.text || "Google Business Profile";
  const googleMapsUrl = data?.googleMapsUri || process.env.GOOGLE_BUSINESS_SHARE_URL;
  const reviews = (data?.reviews || [])
    .map((item: any, index: number): NormalizedGoogleReview => ({
      googleReviewId: item.name || `places:${placeId}:${item.publishTime || index}:${reviewerName(item)}`,
      name: reviewerName(item),
      rating: starRatingToNumber(item.rating),
      text: cleanReviewText(item.originalText?.languageCode === "en" ? item.originalText.text : item.text?.text || ""),
      profilePhotoUrl: item.authorAttribution?.photoUri,
      publishTime: item.publishTime ? new Date(item.publishTime) : undefined,
      relativePublishTimeDescription: item.relativePublishTimeDescription,
      source: "places",
      placeId,
      placeName,
      googleMapsUrl,
    }))
    .filter((item: NormalizedGoogleReview) => item.rating > 0);

  return {
    reviews,
    summary: { averageRating: data?.rating, totalReviewCount: data?.userRatingCount, googleMapsUrl },
  };
}

async function fetchBusinessProfileReviews(): Promise<FetchResult | null> {
  const accessToken = await getGoogleBusinessAccessToken();
  if (!accessToken) return null;

  const accountId = process.env.GOOGLE_BUSINESS_ACCOUNT_ID;
  const locationId = process.env.GOOGLE_BUSINESS_LOCATION_ID;
  let parents: string[] = [];
  if (accountId && locationId) parents = [`accounts/${accountId}/locations/${locationId}`];
  if (!parents.length) {
    const integration: any = await GoogleBusinessIntegration.findOne({ singletonKey: "google-business" }).lean();
    parents = (integration?.locations || []).map((location: any) => location.reviewParent).filter(Boolean);
  }
  if (!parents.length) return null;

  const reviews: NormalizedGoogleReview[] = [];
  let ratingSum = 0;
  let totalReviewCount = 0;

  for (const parent of parents) {
    let pageToken = "";
    let firstPage = true;
    do {
      const url = new URL(`https://mybusiness.googleapis.com/v4/${parent}/reviews`);
      url.searchParams.set("pageSize", "50");
      url.searchParams.set("orderBy", "updateTime desc");
      if (pageToken) url.searchParams.set("pageToken", pageToken);

      const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || `Could not fetch Google reviews for ${parent}.`);

      if (firstPage) {
        const count = Number(data.totalReviewCount || 0);
        totalReviewCount += count;
        ratingSum += Number(data.averageRating || 0) * count;
        firstPage = false;
      }

      for (const item of data.reviews || []) {
        const rating = starRatingToNumber(item.starRating);
        if (!rating) continue;
        reviews.push({
          googleReviewId: item.name || `business:${parent}:${item.reviewId}`,
          name: item.reviewer?.isAnonymous ? "Google user" : reviewerName(item),
          rating,
          text: reviewText(item),
          profilePhotoUrl: item.reviewer?.profilePhotoUrl,
          publishTime: item.createTime ? new Date(item.createTime) : undefined,
          updateTime: item.updateTime ? new Date(item.updateTime) : undefined,
          source: "business_profile",
        });
      }
      pageToken = data.nextPageToken || "";
    } while (pageToken);
  }

  return {
    reviews,
    summary: {
      averageRating: totalReviewCount ? Math.round((ratingSum / totalReviewCount) * 10) / 10 : undefined,
      totalReviewCount,
      googleMapsUrl: process.env.GOOGLE_BUSINESS_SHARE_URL,
    },
  };
}

/** Whether there is anything to sync from: the pages fall back to stored reviews otherwise. */
export async function googleReviewsConfigured() {
  if (process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_BUSINESS_ACCESS_TOKEN) return true;
  await dbConnect();
  return Boolean(await GoogleBusinessIntegration.exists({ singletonKey: "google-business" }));
}

/**
 * Pulls reviews from the best source that answers and stores them. Business
 * Profile wins when it works; the Places fallback only runs when it does not.
 * An admin's Hide survives every sync: `isPublished` is only set on insert.
 */
export async function syncGoogleReviews() {
  await dbConnect();
  const errors: string[] = [];
  let result: FetchResult | null = null;

  try {
    result = await fetchBusinessProfileReviews();
  } catch (error: any) {
    errors.push(`Business Profile: ${error?.message || "sync failed"}`);
  }
  if (!result?.reviews.length) {
    try {
      const places = await fetchPlacesReviews();
      if (places) result = places;
    } catch (error: any) {
      errors.push(`Places: ${error?.message || "sync failed"}`);
    }
  }

  const syncedAt = new Date();
  const reviews = result?.reviews || [];
  const unique = Array.from(new Map(reviews.map((review) => [review.googleReviewId, review])).values());

  for (const review of unique) {
    await GoogleReview.updateOne(
      { googleReviewId: review.googleReviewId },
      {
        $set: {
          reviewerName: review.name,
          rating: review.rating,
          text: review.text,
          profilePhotoUrl: review.profilePhotoUrl,
          relativePublishTimeDescription: review.relativePublishTimeDescription,
          publishTime: review.publishTime,
          updateTime: review.updateTime,
          source: review.source,
          placeId: review.placeId,
          placeName: review.placeName,
          googleMapsUrl: review.googleMapsUrl,
          syncedAt,
        },
        $setOnInsert: { isPublished: true },
      },
      { upsert: true }
    );
  }

  // Business Profile returns every review, so one missing from a full answer was
  // deleted on Google (by its author, or removed by Google) and must go here too.
  if (unique.length && unique[0].source === "business_profile") {
    await GoogleReview.deleteMany({
      source: "business_profile",
      googleReviewId: { $nin: unique.map((review) => review.googleReviewId) },
    });
  }

  if (result && unique.length) {
    await GoogleReviewSummary.updateOne(
      { singletonKey: "google-reviews" },
      { $set: { ...result.summary, source: unique[0].source, syncedAt } },
      { upsert: true }
    );
  }

  const syncError = errors.join(" · ");
  await GoogleBusinessIntegration.updateOne(
    { singletonKey: "google-business" },
    { $set: { lastSyncedAt: syncedAt, lastSyncError: syncError } }
  ).catch(() => undefined);

  if (!unique.length && syncError) throw new Error(syncError);
  return { count: unique.length, source: unique[0]?.source || null, warning: syncError };
}

/** The scheduler's entry point: quietly does nothing until a source is set up. */
export async function processGoogleReviewSync() {
  if (!(await googleReviewsConfigured())) return { skipped: true };
  return syncGoogleReviews();
}

export type PublicGoogleReview = {
  id: string;
  name: string;
  rating: number;
  text: string;
  photoUrl?: string;
  publishedAt?: string;
};

export type PublicGoogleReviews = {
  reviews: PublicGoogleReview[];
  averageRating?: number;
  totalReviewCount?: number;
  /** The listing on Google Maps, where every review can be read. */
  listingUrl: string;
  /** Opens Google's "write a review" box for the listing. */
  writeReviewUrl: string;
  /** True when nothing has synced yet and the hand-kept quotes are shown. */
  isFallback: boolean;
};

const writeReviewUrl =
  process.env.GOOGLE_REVIEW_URL || `https://search.google.com/local/writereview?placeid=${ACADEMY_PLACE_ID}`;
const defaultListingUrl =
  process.env.GOOGLE_BUSINESS_SHARE_URL || `https://www.google.com/maps/place/?q=place_id:${ACADEMY_PLACE_ID}`;

/**
 * What the public pages show: 4-5 star reviews with text that no admin hid,
 * newest first. Once Business Profile reviews exist the 5 Places ones are
 * ignored, since they are the same reviews under different ids.
 */
export async function getPublicGoogleReviews(): Promise<PublicGoogleReviews> {
  const fallback: PublicGoogleReviews = {
    reviews: verifiedReviews.map((review, index) => ({
      id: `verified-${index}`,
      name: review.name,
      rating: review.rating,
      text: review.text,
    })),
    listingUrl: defaultListingUrl,
    writeReviewUrl,
    isFallback: true,
  };

  try {
    await dbConnect();
    const hasBusiness = await GoogleReview.exists({ source: "business_profile" });
    const [docs, summary]: [any[], any] = await Promise.all([
      GoogleReview.find({
        source: hasBusiness ? "business_profile" : "places",
        isPublished: { $ne: false },
        rating: { $gte: PUBLIC_MIN_RATING },
        text: { $nin: ["", null] },
      })
        .sort({ publishTime: -1, updateTime: -1 })
        .limit(PUBLIC_REVIEW_LIMIT)
        .lean(),
      GoogleReviewSummary.findOne({ singletonKey: "google-reviews" }).lean(),
    ]);
    if (!docs.length) return fallback;

    return {
      reviews: docs.map((doc) => ({
        id: String(doc._id),
        name: doc.reviewerName,
        rating: doc.rating,
        text: doc.text,
        photoUrl: doc.profilePhotoUrl || undefined,
        publishedAt: doc.publishTime ? new Date(doc.publishTime).toISOString() : undefined,
      })),
      averageRating: summary?.averageRating || undefined,
      totalReviewCount: summary?.totalReviewCount || undefined,
      listingUrl: summary?.googleMapsUrl || defaultListingUrl,
      writeReviewUrl,
      isFallback: false,
    };
  } catch {
    return fallback;
  }
}
