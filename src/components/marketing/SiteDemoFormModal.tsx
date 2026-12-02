"use client";

import { usePathname } from "next/navigation";
import DemoFormModal from "@/app/book-free-demo-class/DemoFormModal";
import { isMarketingPath } from "@/lib/portalPaths";

const LANDING_PATH = "/book-free-demo-class";
const FORM_PATH = "/book-free-demo-class/form";

/**
 * The free demo form as a pop-up on every public page.
 *
 * Every "Book a Chess Assessment" button, header CTA, footer link and blog CTA
 * links to the landing page or the form page. A normal click on either opens
 * this pop-up instead, so a parent fills the form without leaving the page.
 * The hrefs stay as they are: crawlers keep following the indexed landing page,
 * and a new tab or a visitor without JavaScript still reaches the form.
 *
 * Not on the campaign pages themselves: the landing page mounts its own copy
 * (where a link back to the landing page must stay a link), and the form and
 * thank-you pages need none. Never in the portal.
 */
export default function SiteDemoFormModal() {
  const pathname = usePathname();
  if (!isMarketingPath(pathname)) return null;
  if (pathname === LANDING_PATH || pathname?.startsWith(`${LANDING_PATH}/`)) return null;
  return <DemoFormModal formHref={FORM_PATH} alsoOpenFor={[LANDING_PATH]} />;
}
