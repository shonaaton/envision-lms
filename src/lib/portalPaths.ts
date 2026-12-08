/**
 * The routes that live behind a login, as URL prefixes.
 *
 * This list mirrors the route folders in `app/(dashboard)`. It is shared rather
 * than local to one caller because two unrelated things depend on it being
 * right:
 *
 *  - `app/robots.ts` keeps the portal out of search results, and
 *  - `components/marketing/PublicPageTracking` keeps advertising and analytics
 *    scripts off every page a signed-in student can reach.
 *
 * The second one is the reason this must not drift. Our students are children,
 * and section 9(3) of the Digital Personal Data Protection Act, 2023 prohibits
 * tracking and behavioural monitoring of children outright - a parent's consent
 * does not make it lawful. A dashboard route missing from this list would be
 * tracked, so `portalPaths.test.ts` asserts the list still covers every folder
 * in `app/(dashboard)`.
 */
export const portalPaths = [
  "/admin",
  "/analysis",
  "/ask-coach",
  "/attendance",
  "/availability",
  "/booking",
  "/bowbazar",
  "/calendar",
  "/certificates",
  "/chess-profile",
  "/class-monitor",
  "/classrooms",
  "/coach-pay",
  "/dashboard",
  "/demo-feedback",
  "/demo-preview",
  "/exams",
  "/feedback",
  "/fees",
  "/homework",
  "/instructor",
  "/invoices",
  "/king-hunt",
  "/leaderboard",
  "/learn",
  "/leave",
  "/openings",
  "/pgn",
  "/play",
  "/profile",
  "/ptm",
  "/sales",
  "/square-trainer",
  "/staff-invoices",
  "/tactics-trainer",
  "/tasks",
  "/tournaments",
] as const;

/** Endpoints that serve machines rather than readers. */
export const machinePaths = ["/api/", "/v1/", "/fishnet", "/health", "/tournament-join"] as const;

/** Sign-in surfaces. `/register` is deliberately absent: it is a public landing page. */
export const authPaths = ["/login", "/forgot-password", "/reset-password"] as const;

/**
 * True when `pathname` is inside the signed-in portal.
 *
 * Prefix matching, so "/fees" covers "/fees/invoices" as well, but "/playground"
 * is not matched by "/play" - the next character has to end the segment.
 */
export function isPortalPath(pathname: string | null | undefined) {
  if (!pathname) return false;
  const path = pathname.split("?")[0].split("#")[0];
  return portalPaths.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Transactional public pages that are not marketing: the UPI payment page
 * already carries its own WhatsApp link, pre-filled with the invoice number.
 */
const transactionalPaths = ["/pay"] as const;

/**
 * True when `pathname` is a marketing or landing page - public, and not a
 * sign-in screen, a machine endpoint or a payment page. The floating WhatsApp
 * button shows only here; it would sit over the board in a live classroom.
 */
export function isMarketingPath(pathname: string | null | undefined) {
  if (!pathname) return false;
  const path = pathname.split("?")[0].split("#")[0];
  if (isPortalPath(path)) return false;
  const matches = (prefix: string) => {
    const bare = prefix.replace(/\/$/, "");
    return path === bare || path.startsWith(`${bare}/`);
  };
  return ![...authPaths, ...machinePaths, ...transactionalPaths].some(matches);
}
