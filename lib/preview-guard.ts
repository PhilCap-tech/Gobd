/**
 * Zentrale Nur-Lese-Sperre der Vorschau-Sitzung (siehe `preview-session.ts`).
 * Reine Funktion ohne Importe, damit `proxy.ts` sie unverändert nutzt.
 */

const OWNER_LOGIN_PATH = "/auth/owner-login";
const STATIC_PREFIXES = ["/_next/"];
const STATIC_FILES = new Set(["/favicon.ico", "/icon.png", "/apple-icon.png", "/robots.txt", "/sitemap.xml"]);
const PAGE_EXACT = new Set(["/", "/fragebogen", "/fragebogen/paket", "/intake", "/meine-dokumente", "/checkout", "/impressum", "/datenschutz", "/agb"]);
const PAGE_PREFIXES = ["/account"];
/**
 * `GET /checkout?entity_id=…ohne Paketparameter` ist die Variante des Karten-Knopfs ohne Entwurf.
 * Die Seite liest nur (Firmen, Abdeckung, Schnellversion-Käufe). Die Stripe-Session entsteht
 * erst mit `POST /api/checkout`, und der bleibt gesperrt.
 */
const API_GET = new Set(["/api/auth/session", "/api/intake/draft", "/api/preview/start", "/api/preview/ende"]);

/**
 * Zentrale Sperre. Erlaubt nur Lesen (GET/HEAD) auf Seiten und wenigen Lese-Schnittstellen.
 * Alles andere — Speichern, Checkout, Einladungen, Uploads, Mails, Abmelden mit
 * Sitzungswiderruf, PDF, Stripe-Portal, Admin — liefert 403.
 */
export function previewRequestAllowed(method: string, pathname: string): boolean {
  const verb = method.toUpperCase();
  // Inhaber-Login: Der Einmal-Link ersetzt die Vorschau-Sitzung (löscht das Cookie), sonst blockierte sie ihn selbst.
  if ((pathname.replace(/\/+$/, "") || "/") === OWNER_LOGIN_PATH) return verb === "GET" || verb === "HEAD" || verb === "POST";
  if (verb !== "GET" && verb !== "HEAD") return false;
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path.startsWith("/api/")) return API_GET.has(path);
  if (STATIC_PREFIXES.some((prefix) => path.startsWith(prefix)) || STATIC_FILES.has(path)) return true;
  if (PAGE_EXACT.has(path)) return true;
  return PAGE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
