import { NextResponse } from "next/server";
import { PREVIEW_COOKIE, PREVIEW_MARKER_COOKIE } from "@/lib/preview-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Beendet nur die Vorschau-Sitzung dieses Browsers. Widerruft keine echte Sitzung. */
export async function GET(request: Request) {
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  for (const name of [PREVIEW_COOKIE, PREVIEW_MARKER_COOKIE]) {
    response.cookies.set({ name, value: "", path: "/", maxAge: 0 });
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
