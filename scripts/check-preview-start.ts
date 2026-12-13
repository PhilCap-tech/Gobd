/**
 * /api/preview/start: GET und HEAD zeigen nur die Bestätigungsseite und verbrauchen
 * den Einmal-Link nicht. Erst POST verbraucht ihn, genau einmal. Kein Netz.
 *
 *   npx tsx scripts/check-preview-start.ts
 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { GET, POST } from "../app/api/preview/start/route";
import { PREVIEW_COOKIE, createPreviewLink } from "../lib/preview-session";
import { config, proxy } from "../proxy";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const ORIGIN = "https://example.invalid";
const tokenOf = (url: string) => new URL(url).searchParams.get("t")!;

async function newToken(): Promise<string> {
  return tokenOf((await createPreviewLink({}, Date.now()))!.url);
}

function get(token: string | null, method = "GET") {
  const q = token === null ? "" : `?t=${encodeURIComponent(token)}`;
  return GET(new Request(`${ORIGIN}/api/preview/start${q}`, { method }));
}

function post(token: string | null, headers: Record<string, string> = {}) {
  const body = new URLSearchParams();
  if (token !== null) body.set("t", token);
  return POST(
    new Request(`${ORIGIN}/api/preview/start`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", host: "example.invalid", ...headers },
      body: body.toString(),
    }),
  );
}

const hasCookie = (r: Response) => (r.headers.getSetCookie?.() ?? []).some((c) => c.startsWith(`${PREVIEW_COOKIE}=`) && !c.startsWith(`${PREVIEW_COOKIE}=;`));

async function main() {
  process.env.MAGIC_LINK_SECRET = "check-preview-start-secret";
  process.chdir(mkdtempSync(path.join(tmpdir(), "preview-start-")));

  // GET zeigt die Bestätigung, verbraucht nichts
  const t = await newToken();
  for (let i = 0; i < 3; i += 1) {
    const r = await get(t);
    const html = await r.text();
    ok(r.status === 200, `GET ${i + 1}: 200`);
    ok(html.includes('method="post"') && html.includes('action="/api/preview/start"') && html.includes("Vorschau öffnen"), `GET ${i + 1}: Formular mit Knopf „Vorschau öffnen“`);
    ok(html.includes(`value="${t}"`), `GET ${i + 1}: Token im Formular`);
    ok(html.includes('<meta name="robots" content="noindex, nofollow">'), `GET ${i + 1}: meta noindex`);
    ok((r.headers.get("x-robots-tag") ?? "").includes("noindex"), `GET ${i + 1}: X-Robots-Tag noindex`);
    ok((r.headers.get("cache-control") ?? "").includes("no-store"), `GET ${i + 1}: Cache-Control no-store`);
    ok(!hasCookie(r), `GET ${i + 1}: setzt kein Vorschau-Cookie`);
  }

  // HEAD verbraucht nichts (Next ruft dafür GET auf)
  const h = await get(t, "HEAD");
  ok(h.status === 200 && !hasCookie(h), "HEAD: 200, kein Cookie");

  // POST verbraucht einmal
  const p1 = await post(t, { origin: ORIGIN });
  ok(p1.status === 303 && p1.headers.get("location")?.endsWith("/account") && hasCookie(p1), "POST: 303 auf /account und setzt das Vorschau-Cookie");
  const p2 = await post(t, { origin: ORIGIN });
  ok(p2.status === 403 && (await p2.text()) === "Der Link ist abgelaufen, bereits verwendet oder ungültig." && !hasCookie(p2), "zweiter POST: 403 mit bisheriger Meldung");
  const g2 = await get(t);
  ok(g2.status === 403 && (await g2.text()) === "Der Link ist abgelaufen, bereits verwendet oder ungültig.", "GET nach Verbrauch: bisherige Fehlermeldung");

  // Ungültige Links
  for (const bad of [null, "", "abc", `${t}x`]) {
    const r = await get(bad);
    ok(r.status === 403 && (await r.text()) === "Der Link ist abgelaufen, bereits verwendet oder ungültig.", `GET ungültig (${JSON.stringify(bad === t ? "x" : bad)}): bisherige Meldung`);
  }
  ok((await post(null)).status === 403 && (await post("abc")).status === 403, "POST ohne oder mit ungültigem Token: 403");

  // Fremde Herkunft wird abgelehnt und verbraucht nichts
  const t2 = await newToken();
  const foreign = await post(t2, { origin: "https://fremd.invalid" });
  ok(foreign.status === 403 && !hasCookie(foreign), "POST von fremder Herkunft: abgelehnt");
  ok((await get(t2)).status === 200, "nach fremder Herkunft ist der Link noch gültig");
  const good = await post(t2, { origin: ORIGIN });
  ok(good.status === 303 && hasCookie(good), "danach klappt der POST von derselben Herkunft");

  // Bestätigungsseite: Referrer-Policy same-origin, damit der Formular-POST keinen „Origin: null“ erzeugt
  {
    const r = await get(await newToken());
    ok(r.headers.get("referrer-policy") === "same-origin", "Bestätigungsseite: Referrer-Policy same-origin");
  }

  // Browser-POST mit Origin: null und Sec-Fetch-Site: same-origin (Fall aus der Nachprüfung)
  const t3 = await newToken();
  const b1 = await post(t3, { origin: "null", "sec-fetch-site": "same-origin" });
  ok(b1.status === 303 && b1.headers.get("location")?.endsWith("/account") && hasCookie(b1), "Origin null + Sec-Fetch-Site same-origin: 303 und Cookie");
  const b2 = await post(t3, { origin: "null", "sec-fetch-site": "same-origin" });
  ok(b2.status === 403 && !hasCookie(b2), "zweiter solcher POST: 403, Token war einmal verbraucht");

  // Origin null + cross-site: 403, verbraucht nichts
  const t4 = await newToken();
  const c1 = await post(t4, { origin: "null", "sec-fetch-site": "cross-site" });
  ok(c1.status === 403 && !hasCookie(c1), "Origin null + Sec-Fetch-Site cross-site: 403");
  const c2 = await post(t4, { origin: "null", "sec-fetch-site": "same-site" });
  ok(c2.status === 403 && !hasCookie(c2), "Origin null + Sec-Fetch-Site same-site: 403");
  ok((await get(t4)).status === 200, "nach cross-site/same-site ist der Link noch gültig");
  const c3 = await post(t4, { "sec-fetch-site": "cross-site" });
  ok(c3.status === 403 && !hasCookie(c3), "ohne Origin + Sec-Fetch-Site cross-site: 403");
  ok((await get(t4)).status === 200, "danach ist der Link weiterhin gültig");
  const c4 = await post(t4, { origin: "null", "sec-fetch-site": "none" });
  ok(c4.status === 303 && hasCookie(c4), "Origin null + Sec-Fetch-Site none: erlaubt");

  // Fremder Origin bleibt 403, auch mit Sec-Fetch-Site same-origin
  const t5 = await newToken();
  const f1 = await post(t5, { origin: "https://fremd.invalid", "sec-fetch-site": "same-origin" });
  ok(f1.status === 403 && !hasCookie(f1), "fremder Origin bleibt 403");
  ok((await get(t5)).status === 200, "nach fremdem Origin ist der Link noch gültig");

  // Token wird im HTML escaped
  const evil = await get('"><script>x</script>');
  ok(evil.status === 403, "ungültiges Token mit Sonderzeichen: 403");

  // Proxy: ohne Vorschau-Cookie greift die Sperre nicht; mit Cookie bleibt POST gesperrt
  const matcher = config.matcher[0] as { has: { key: string }[] };
  ok(matcher.has[0]!.key === PREVIEW_COOKIE, "Proxy läuft nur mit Cookie gobd_preview");
  const blocked = proxy(new NextRequest(`${ORIGIN}/api/preview/start`, { method: "POST", headers: { cookie: `${PREVIEW_COOKIE}=x` } }));
  ok(blocked.status === 403, "in einer laufenden Vorschau bleibt POST /api/preview/start gesperrt");
  const open = proxy(new NextRequest(`${ORIGIN}/api/preview/start?t=x`, { method: "GET", headers: { cookie: `${PREVIEW_COOKIE}=x` } }));
  ok(open.headers.get("x-middleware-next") === "1", "GET /api/preview/start bleibt in der Vorschau erlaubt");

  console.log("\ncheck-preview-start: alle Prüfungen bestanden");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
