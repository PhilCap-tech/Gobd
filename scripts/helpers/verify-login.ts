/**
 * Test-Helfer: Anmeldelink wie eine Person öffnen. GET zeigt nur die
 * Bestätigungsseite; der Klick auf „Jetzt anmelden“ ist ein same-origin POST.
 * Nimmt die GET-Adresse des Links und liefert die Antwort des POST.
 */
import type { NextResponse } from "next/server";
import { GET, POST } from "@/app/auth/verify/route";

export async function openAndConfirmMagicLink(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const page = await GET(request);
  if (page.status !== 200) return page;
  const form = new URLSearchParams({ token: url.searchParams.get("token") ?? "" });
  const next = url.searchParams.get("next");
  if (next) form.set("next", next);
  return POST(
    new Request(new URL("/auth/verify", url.origin), {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: url.origin,
        ...(request.headers.get("referer") ? { referer: request.headers.get("referer") ?? "" } : {}),
      },
      body: form,
    }),
  );
}
