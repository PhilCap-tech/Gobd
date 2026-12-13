import { NextResponse, type NextRequest } from "next/server";
import { previewRequestAllowed } from "@/lib/preview-guard";

/**
 * Nur-Lese-Sperre der Vorschau-Sitzung. Läuft ausschließlich bei Anfragen mit dem
 * Cookie `gobd_preview` (siehe `config.matcher`). Das Cookie genügt als Auslöser:
 * ein gefälschtes sperrt nur den eigenen Browser, es gibt kein Konto frei.
 */

/** Seitenaufruf oder Formular-Absenden im Browser, kein fetch/XHR. */
function isDocumentNavigation(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-mode") === "navigate") return true;
  if (request.headers.get("sec-fetch-dest") === "document") return true;
  return (request.headers.get("accept") ?? "").includes("text/html");
}

const LOCKED_PAGE = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Nur-Lese-Vorschau</title>
</head>
<body>
<main>
<h1>Nur-Lese-Vorschau</h1>
<p>Sie sind in der Nur-Lese-Vorschau. Diese Aktion ist hier gesperrt.</p>
<p><a href="/account">Zurück zu Ihrem Konto</a></p>
</main>
</body>
</html>
`;

export function proxy(request: NextRequest) {
  if (previewRequestAllowed(request.method, request.nextUrl.pathname)) return NextResponse.next();
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
  if (isDocumentNavigation(request)) {
    return new NextResponse(LOCKED_PAGE, {
      status: 403,
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    });
  }
  return NextResponse.json({ error: "Testansicht – nur lesen." }, { status: 403, headers });
}

export const config = {
  matcher: [{ source: "/:path*", has: [{ type: "cookie", key: "gobd_preview" }] }],
};
