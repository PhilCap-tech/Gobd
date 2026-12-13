/**
 * Vorschau-Sperre: Seitenaufrufe und Formular-Absenden bekommen eine Hinweisseite (HTML),
 * fetch/XHR weiter JSON. Kein Netz.
 *
 *   npx tsx scripts/check-preview-sperre-seite.ts
 */
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { PREVIEW_COOKIE } from "../lib/preview-session";
import { proxy } from "../proxy";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const call = (method: string, url: string, headers: Record<string, string> = {}) =>
  proxy(new NextRequest(`https://example.invalid${url}`, { method, headers: { cookie: `${PREVIEW_COOKIE}=x`, ...headers } }));

async function main() {
  // Seitenaufruf per Link/Adresse
  const nav = call("GET", "/api/account/export", { accept: "text/html,application/xhtml+xml", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" });
  const html = await nav.text();
  ok(nav.status === 403, "Seitenaufruf gesperrter Adresse: 403");
  ok((nav.headers.get("content-type") ?? "").includes("text/html"), "Seitenaufruf: HTML statt JSON");
  ok(html.includes("Sie sind in der Nur-Lese-Vorschau. Diese Aktion ist hier gesperrt."), "Hinweisseite mit Text in Sie-Form");
  ok(html.includes('href="/account"'), "Hinweisseite mit Link zu /account");
  ok(html.includes('name="robots" content="noindex, nofollow"') && (nav.headers.get("x-robots-tag") ?? "").includes("noindex"), "Hinweisseite: noindex (meta und Header)");
  ok((nav.headers.get("cache-control") ?? "").includes("no-store"), "Hinweisseite: no-store");

  // Nur Accept: text/html (ohne Sec-Fetch-Header, ältere Browser)
  const acceptOnly = call("GET", "/login", { accept: "text/html" });
  ok(acceptOnly.status === 403 && (acceptOnly.headers.get("content-type") ?? "").includes("text/html"), "Accept text/html allein: Hinweisseite");

  // Formular-POST (Navigation)
  const form = call("POST", "/api/stripe/portal", { accept: "text/html", "sec-fetch-mode": "navigate" });
  ok(form.status === 403 && (form.headers.get("content-type") ?? "").includes("text/html"), "Formular-POST: Hinweisseite");

  // fetch/XHR bleibt JSON
  for (const [m, p, h] of [
    ["PUT", "/api/intake/draft", { accept: "*/*", "sec-fetch-mode": "cors" }],
    ["POST", "/api/checkout", { accept: "application/json" }],
    ["GET", "/api/module-upload/file", { accept: "*/*" }],
    ["GET", "/api/account/audit", {}],
  ] as [string, string, Record<string, string>][]) {
    const r = call(m, p, h);
    ok(r.status === 403 && (r.headers.get("content-type") ?? "").includes("application/json") && (await r.json()).error.startsWith("Testansicht"), `${m} ${p} per fetch: weiter JSON 403`);
  }

  // Erlaubte Seiten bleiben offen
  ok(call("GET", "/account", { accept: "text/html", "sec-fetch-mode": "navigate" }).headers.get("x-middleware-next") === "1", "GET /account bleibt erlaubt");
  ok(call("GET", "/fragebogen", { accept: "text/html", "sec-fetch-mode": "navigate" }).headers.get("x-middleware-next") === "1", "GET /fragebogen bleibt erlaubt");

  console.log("\ncheck-preview-sperre-seite: alle Prüfungen bestanden");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
