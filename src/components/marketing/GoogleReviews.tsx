import type { PublicGoogleReviews } from "@/lib/googleReviews";
import { ReviewText } from "@/components/marketing/GoogleReviewText";

/**
 * The academy's Google reviews, rendered by the LMS itself from the copy the
 * `google_reviews_sync` job keeps (see lib/googleReviews.ts). Replaced the
 * Elfsight widget: no third-party script, no shadow DOM, and the reviews are in
 * the HTML search engines read. Used on the homepage and /book-free-demo-class.
 *
 * Phones get a sideways-swiping row; wider screens a grid.
 */
// `!text-*` on the two links: the campaign page sets `.bfd a { color: inherit }`, which outranks a plain utility.
export default function GoogleReviews({ data }: { data: PublicGoogleReviews }) {
  const { reviews, averageRating, totalReviewCount, listingUrl, writeReviewUrl } = data;
  if (!reviews.length) return null;

  return (
    <div className="text-left">
      <div className="mb-5 flex flex-col gap-4 rounded-2xl border border-brand/10 bg-white px-5 py-4 shadow-sm shadow-brand-900/5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <GoogleLogo className="h-8 w-8 shrink-0" />
          <div>
            <div className="text-sm font-bold text-slate-900">Reviews on Google</div>
            {averageRating ? (
              <div className="mt-0.5 flex items-center gap-2 text-sm text-slate-600">
                <span className="text-lg font-black text-slate-900">{averageRating.toFixed(1)}</span>
                <Stars rating={averageRating} />
                {totalReviewCount ? <span>{totalReviewCount} reviews</span> : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={listingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-full border border-brand/25 bg-white px-4 py-2 text-sm font-bold !text-brand no-underline transition hover:border-brand/50 hover:bg-brand-50"
          >
            See all on Google
          </a>
          <a
            href={writeReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-full bg-brand px-4 py-2 text-sm font-bold !text-white no-underline transition hover:bg-brand-700"
          >
            Write a review
          </a>
        </div>
      </div>

      <ul className="-mx-4 flex snap-x snap-mandatory list-none gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-3">
        {reviews.map((review) => (
          <li
            key={review.id}
            className="flex w-[82%] shrink-0 snap-start flex-col rounded-2xl border border-brand/10 bg-white p-5 shadow-sm shadow-brand-900/5 md:w-auto"
          >
            <div className="flex items-center gap-3">
              <Avatar name={review.name} photoUrl={review.photoUrl} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-slate-900">{review.name}</div>
                {review.publishedAt ? (
                  <div className="text-xs text-slate-500">{timeAgo(review.publishedAt)}</div>
                ) : null}
              </div>
              <GoogleLogo className="h-5 w-5 shrink-0" />
            </div>
            <div className="mt-3">
              <Stars rating={review.rating} />
            </div>
            <ReviewText text={review.text} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stars({ rating }: { rating: number }) {
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex text-[#fbbc04]" role="img" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 20 20" className="h-4 w-4" fill={n <= rounded ? "currentColor" : "#e2e8f0"} aria-hidden>
          <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
        </svg>
      ))}
    </span>
  );
}

function Avatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
  if (photoUrl) {
    return (
      // Google's avatar host serves any size and is not worth an image-optimizer entry.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-10 w-10 shrink-0 rounded-full bg-slate-100 object-cover"
      />
    );
  }
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-sm font-black text-white" aria-hidden>
      {name.trim().charAt(0).toUpperCase() || "G"}
    </span>
  );
}

function GoogleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** "3 weeks ago", like Google writes it. Pages regenerate every 30 minutes, so this stays close. */
function timeAgo(iso: string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
  if (days < 1) return "Today";
  if (days < 7) return days === 1 ? "Yesterday" : `${days} days ago`;
  if (days < 30) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.floor(days / 30), "month");
  return plural(Math.floor(days / 365), "year");
}

function plural(n: number, unit: string) {
  return n === 1 ? `a ${unit} ago` : `${n} ${unit}s ago`;
}
