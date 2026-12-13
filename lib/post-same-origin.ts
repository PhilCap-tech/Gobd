/**
 * Nur Anfragen von derselben Herkunft (für Einmal-Link-Formulare per POST).
 * - Ein echter Origin-Wert muss zum Host passen.
 * - Ist Origin „null“ (z. B. wegen no-referrer) oder fehlt er, entscheidet Sec-Fetch-Site:
 *   erlaubt sind same-origin und none, dazu der Fall, dass auch dieser Header fehlt
 *   (ältere Browser, Werkzeuge). same-site und cross-site werden abgelehnt.
 * Das Token bleibt in jedem Fall das Geheimnis.
 */
export function postIsSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin && origin !== "null") {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}
