import { NextResponse } from "next/server";
import { logError } from "@/lib/log-error";
import { PREVIEW_COOKIE, PREVIEW_MARKER_COOKIE, previewLinkUsable, sessionFromPreviewLink } from "@/lib/preview-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  // same-origin statt no-referrer: sonst sendet der Browser beim Formular-POST „Origin: null“.
  "Referrer-Policy": "same-origin",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function invalidLink(): NextResponse {
  return new NextResponse("Der Link ist abgelaufen, bereits verwendet oder ungültig.", {
    status: 403,
    headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" },
  });
}

/**
 * Zeigt nur die Bestätigungsseite. Prüft den Einmal-Link, verbraucht ihn aber nicht,
 * damit Link-Vorschauen und Prefetch den Link nicht entwerten. HEAD nutzt denselben Weg.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  if (!(await previewLinkUsable(token))) return invalidLink();
  const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Vorschau öffnen</title>
</head>
<body>
<main>
<h1>Vorschau öffnen</h1>
<p>Sie öffnen die Nur-Lese-Vorschau. Der Link gilt nur einmal.</p>
<form method="post" action="/api/preview/start">
<input type="hidden" name="t" value="${escapeHtml(token!)}">
<button type="submit">Vorschau öffnen</button>
</form>
</main>
</body>
</html>
`;
  return new NextResponse(html, {
    status: 200,
    headers: { ...NO_STORE, "Content-Type": "text/html; charset=utf-8" },
  });
}

/**
 * Nur Anfragen von derselben Herkunft.
 * - Ein echter Origin-Wert muss zum Host passen.
 * - Ist Origin „null“ (z. B. wegen no-referrer) oder fehlt er, entscheidet Sec-Fetch-Site:
 *   erlaubt sind same-origin und none, dazu der Fall, dass auch dieser Header fehlt
 *   (ältere Browser, Werkzeuge). same-site und cross-site werden abgelehnt.
 * Das Token bleibt in jedem Fall das Geheimnis.
 */
function sameOrigin(request: Request): boolean {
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

/** Löst den Einmal-Link ein (wird dabei verbraucht). Setzt nur Cookies, schreibt nichts, sendet keine Mail. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return invalidLink();
  let token: string | null = null;
  try {
    const form = await request.formData();
    const value = form.get("t");
    token = typeof value === "string" ? value : null;
  } catch {
    token = null;
  }
  const session = await sessionFromPreviewLink(token);
  if (!session) return invalidLink();
  const maxAge = Math.max(1, Math.floor((session.expiresAt - Date.now()) / 1000));
  const secure = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  const response = NextResponse.redirect(new URL("/account", request.url), 303);
  response.cookies.set({ name: PREVIEW_COOKIE, value: session.cookie, httpOnly: true, sameSite: "lax", secure, path: "/", maxAge });
  response.cookies.set({ name: PREVIEW_MARKER_COOKIE, value: "1", httpOnly: false, sameSite: "lax", secure, path: "/", maxAge });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  logError("[preview] Vorschau gestartet", "preview.start", { level: "info", extra: { seconds: maxAge } });
  return response;
}
