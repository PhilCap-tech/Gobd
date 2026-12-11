import { NextResponse, type NextRequest } from "next/server";
import { previewRequestAllowed } from "@/lib/preview-guard";

/**
 * Nur-Lese-Sperre der Vorschau-Sitzung. Läuft ausschließlich bei Anfragen mit dem
 * Cookie `gobd_preview` (siehe `config.matcher`). Das Cookie genügt als Auslöser:
 * ein gefälschtes sperrt nur den eigenen Browser, es gibt kein Konto frei.
 */
export function proxy(request: NextRequest) {
  if (previewRequestAllowed(request.method, request.nextUrl.pathname)) return NextResponse.next();
  return NextResponse.json(
    { error: "Testansicht – nur lesen." },
    { status: 403, headers: { "Cache-Control": "private, no-store" } },
  );
}

export const config = {
  matcher: [{ source: "/:path*", has: [{ type: "cookie", key: "gobd_preview" }] }],
};
