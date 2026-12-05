/**
 * The five course pages used to live under `/online-chess-coaching-courses/`.
 * They are top-level pages now, so the old paths are 301'd rather than left to
 * 404 - those URLs are indexed and linked to.
 */
const COURSE_SLUG_REDIRECTS = [
  "beginner-chess-course",
  "intermediate-chess-course",
  "semi-pro-chess-course",
  "pro-chess-course",
  "masters-chess-course",
].map((slug) => ({
  source: `/online-chess-coaching-courses/${slug}`,
  destination: `/${slug}`,
  // An explicit 301 rather than Next's default 308, so the redirect reads the
  // way every SEO tool and server log expects a permanent move to read.
  statusCode: 301,
}));

/**
 * The Wix site this app replaced.
 *
 * Google still holds the old slugs - they are the sitelinks under our result -
 * and every one of them 404s today. Each entry below points at the page that
 * now does that job, so the link equity and the bookmarks move across instead
 * of dying at a 404.
 *
 * Only pages with a real successor are listed. `/blog` is a real page again
 * (the new blog, built from `src/lib/blog`), but the old Wix articles
 * (`/post/...`, `/blog/tags/...`, `/blog/categories/...`) have no equivalent, so
 * those stay 404: funnelling a hundred article URLs into one page is a soft 404
 * that Google discards anyway, and it would bury the pages that do rank. An old
 * `/post/` slug whose topic a new article covers can be added here, one by one. Same for the Wix plumbing (`/cart-page`, `/profile/...`,
 * `/pages-sitemap.xml` and the other Wix sitemaps) - it should leave the index,
 * not be redirected.
 */
const LEGACY_WIX_REDIRECTS = [
  // Booking funnel. The thank-you page lands on the demo form, which is where
  // every call to action on the new site goes. /book-free-demo-class is not
  // here: it is a real page again (the screen-time campaign landing page).
  ["/thank-you-for-booking-demo", "/register"],
  ["/service-page/free-demo-assessment-session", "/register"],

  // Courses and pricing. There is no standalone pricing page now; the course
  // hub is the closest successor - it is the same ladder of plans.
  ["/plans-pricing", "/online-chess-coaching-courses"],
  ["/service-page/sayan-bose-individual-class-online", "/online-chess-coaching-courses"],
  ["/service-page/sayan-bose-individual-class-offline", "/chess-academy-in-kolkata"],

  // Contact, under a slug that lost its suffix in the move.
  ["/contact", "/contact-us"],
  // The old Wix careers page.
  ["/career-kolkata", "/careers"],

  // The coach's own page. The success stories are the nearest thing to it.
  ["/sayan-bose", "/success-stories"],

  // Legal pages. These are app routes now, under shorter slugs.
  ["/privacy-policy", "/privacy"],
  ["/terms-and-conditions", "/terms"],
].map(([source, destination]) => ({ source, destination, statusCode: 301 }));

/**
 * Story pages for students who were recorded under two names. Mirrors
 * `STUDENT_SLUG_ALIASES` in `src/lib/achievementData.ts`, which folds both
 * names onto the full one - this sends the short URL there too.
 */
const STUDENT_STORY_REDIRECTS = [["/success-stories/anish", "/success-stories/anish-bijibilla"]].map(([source, destination]) => ({
  source,
  destination,
  statusCode: 301,
}));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Maia bot loads ONNX Runtime's glue as an ES module from /ort; browsers refuse a module
  // served with a non-JavaScript type, and Next's static server does not know ".mjs".
  async headers() {
    return [
      { source: "/ort/:file*.mjs", headers: [{ key: "Content-Type", value: "text/javascript; charset=utf-8" }] },
      { source: "/ort/:file*.wasm", headers: [{ key: "Content-Type", value: "application/wasm" }] },
      { source: "/(ort|maia)/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
    ];
  },
  async redirects() {
    return [...COURSE_SLUG_REDIRECTS, ...LEGACY_WIX_REDIRECTS, ...STUDENT_STORY_REDIRECTS];
  },
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  output: "standalone",
  experimental: {
    serverComponentsExternalPackages: ["mongoose"],
    instrumentationHook: true,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.googleusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
};
export default nextConfig;
