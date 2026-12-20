/**
 * Download-Cookie der Schnellversion (kurzlebig, nur derselbe Browser nach dem Checkout).
 *
 * Hinweis: Der 50/50-A/B-Test (sv49_arm) ist seit 15.12.2026 beendet. Das Cookie
 * sv49_arm wird nicht mehr gesetzt oder gelesen; SV_ARM_COOKIE bleibt nur zum
 * Bereinigen alter Browser-Cookies (Max-Age=0).
 */

/** Alt-Cookie des beendeten A/B-Tests; wird nur noch mit Max-Age=0 gelöscht. */
export const SV_ARM_COOKIE = "sv49_arm";
/** Kurzlebig, nur derselbe Browser nach dem Checkout. Kein Token in der Danke-URL. */
export const SV_DOWNLOAD_COOKIE = "sv49_dl";
export const SV_DOWNLOAD_COOKIE_MAX_AGE = 60 * 60 * 2;

export function svDownloadCookieHeader(token: string): string {
  const secure = process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview" ? "; Secure" : "";
  return `${SV_DOWNLOAD_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${SV_DOWNLOAD_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}
