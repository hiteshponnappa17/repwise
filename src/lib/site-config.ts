/**
 * Central branding for the self-hostable product (white-label via env).
 *
 * "Repwise" is the default end-user app name and is white-labelable.
 * Self-hosters override NEXT_PUBLIC_APP_NAME at build time.
 */
export const APP_NAME = (process.env.NEXT_PUBLIC_APP_NAME || "Repwise").trim();

/** Short descriptor shown beside the app name in chrome. */
export const APP_TAGLINE = "Gym Management";

/** One-line product description for metadata/manifest. */
export const APP_DESCRIPTION =
  "Repwise gym management platform for members, memberships, attendance, payments and reports";

/** Full title used in <title> and the PWA manifest. */
export const APP_TITLE = `${APP_NAME} - ${APP_TAGLINE} System`;

/** Default currency and timezone for gym operations. */
export const DEFAULT_CURRENCY = "INR";
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Optional marketing site. Empty by default so the product works without a
 * separate commercial site.
 */
export const MARKETING_SITE_URL = (
  process.env.NEXT_PUBLIC_MARKETING_SITE_URL || ""
)
  .trim()
  .replace(/\/$/, "");

/** Short label for marketing links. */
export const MARKETING_SITE_LABEL = (() => {
  if (!MARKETING_SITE_URL) return APP_NAME;
  try {
    return new URL(MARKETING_SITE_URL).hostname.replace(/^www\./, "");
  } catch {
    return APP_NAME;
  }
})();

export function marketingPath(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return MARKETING_SITE_URL ? `${MARKETING_SITE_URL}${p}` : p;
}
