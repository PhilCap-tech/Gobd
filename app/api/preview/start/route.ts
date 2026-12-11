import { NextResponse } from "next/server";
import { logError } from "@/lib/log-error";
import { PREVIEW_COOKIE, PREVIEW_MARKER_COOKIE, sessionFromPreviewLink } from "@/lib/preview-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Löst den Einmal-Vorschau-Link ein (wird dabei verbraucht). Setzt nur Cookies, schreibt nichts, sendet keine Mail. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const session = await sessionFromPreviewLink(url.searchParams.get("t"));
  if (!session) {
    return new NextResponse("Der Link ist abgelaufen, bereits verwendet oder ungültig.", {
      status: 403,
      headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const maxAge = Math.max(1, Math.floor((session.expiresAt - Date.now()) / 1000));
  const secure = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  const response = NextResponse.redirect(new URL("/account", request.url), 303);
  response.cookies.set({ name: PREVIEW_COOKIE, value: session.cookie, httpOnly: true, sameSite: "lax", secure, path: "/", maxAge });
  response.cookies.set({ name: PREVIEW_MARKER_COOKIE, value: "1", httpOnly: false, sameSite: "lax", secure, path: "/", maxAge });
  response.headers.set("Cache-Control", "private, no-store");
  logError("[preview] Vorschau gestartet", "preview.start", { level: "info", extra: { seconds: maxAge } });
  return response;
}
