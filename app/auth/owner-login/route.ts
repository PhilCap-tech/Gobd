import { NextResponse } from "next/server";
import { applySessionCookie } from "@/lib/auth";
import { buildVerifyInterstitial, VERIFY_INTERSTITIAL_HEADERS } from "@/lib/auth-verify-page";
import { logError } from "@/lib/log-error";
import { consumeOwnerLoginLink, ownerLoginLinkUsable, OWNER_LOGIN_PATH } from "@/lib/owner-login";
import { postIsSameOrigin } from "@/lib/post-same-origin";
import { PREVIEW_COOKIE, PREVIEW_MARKER_COOKIE } from "@/lib/preview-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  // same-origin statt no-referrer: sonst sendet der Browser beim Formular-POST „Origin: null“.
  "Referrer-Policy": "same-origin",
};

const INVALID = "Der Link ist abgelaufen, bereits verwendet oder ungültig.";

function invalidLink(): NextResponse {
  return new NextResponse(INVALID, { status: 403, headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" } });
}

/**
 * Zeigt nur die Bestätigungsseite. Prüft den Link, verbraucht ihn aber nicht und setzt kein Cookie,
 * damit Link-Vorschauen und Prefetch ihn nicht entwerten.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const token = new URL(request.url).searchParams.get("t");
  if (!(await ownerLoginLinkUsable(token))) return invalidLink();
  const html = buildVerifyInterstitial({
    token: token!,
    next: null,
    variant: { action: OWNER_LOGIN_PATH, field: "t", hint: "Der Link gilt nur einmal. Die Sitzung endet nach höchstens 2 Stunden." },
  });
  return new NextResponse(html, { status: 200, headers: { ...VERIFY_INTERSTITIAL_HEADERS, ...NO_STORE, "Content-Type": "text/html; charset=utf-8" } });
}

/** HEAD verbraucht nichts: nur Status und Kopfzeilen von GET. */
export async function HEAD(request: Request): Promise<NextResponse> {
  const res = await GET(request);
  return new NextResponse(null, { status: res.status, headers: res.headers });
}

/** Löst den Link ein (wird dabei verbraucht), setzt die befristete Sitzung. Sendet keine Mail. */
export async function POST(request: Request): Promise<NextResponse> {
  if (!postIsSameOrigin(request)) return invalidLink();
  let token: string | null = null;
  try {
    const value = (await request.formData()).get("t");
    token = typeof value === "string" ? value : null;
  } catch {
    token = null;
  }
  const login = await consumeOwnerLoginLink(token);
  if (!login) return invalidLink();
  const response = NextResponse.redirect(new URL("/account", request.url), 303);
  applySessionCookie(response, login.email, { ttlMs: login.sessionMs });
  // Eine noch laufende Nur-Lese-Vorschau würde sonst die neue Sitzung überdecken.
  for (const name of [PREVIEW_COOKIE, PREVIEW_MARKER_COOKIE]) response.cookies.set({ name, value: "", path: "/", maxAge: 0 });
  for (const [key, value] of Object.entries(NO_STORE)) response.headers.set(key, value);
  logError("[owner-login] Sitzung gestartet", "owner-login.start", { level: "info", extra: { sessionMinutes: Math.round(login.sessionMs / 60_000) } });
  return response;
}
