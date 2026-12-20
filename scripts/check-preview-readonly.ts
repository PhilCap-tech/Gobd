/**
 * Befristete Nur-Lese-Ansicht (Vorschau-Sitzung). Kein Netz, kein Speicher.
 * Prüft: Link und Sitzung (Signatur, Frist, nur die feste Adresse, kein Tausch
 * der Token-Arten), Session-Lesepfad, zentrale Sperre (proxy + Regel) gegen
 * ALLE Schreib-Routen der App, Cookie-Matcher, keine Anmelde-Mail.
 *
 *   npx tsx scripts/check-preview-readonly.ts
 */
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { createMagicToken, createSessionToken, SESSION_COOKIE, sessionEmailFromCookieHeader } from "../lib/auth";
import { CASE_OWNER } from "../lib/czichos-case";
import { newOpaqueMailLinkToken, saveMailLinkToken } from "../lib/mail-link-token-store";
import { previewRequestAllowed } from "../lib/preview-guard";
import {
  PREVIEW_COOKIE,
  PREVIEW_MAX_SESSION_MINUTES,
  createPreviewLink,
  previewSessionEmail,
  sessionFromPreviewLink,
} from "../lib/preview-session";
import { config, proxy } from "../proxy";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const REPO = process.cwd();
const T0 = 1_800_000_000_000;
const MIN = 60_000;
const tokenOf = (url: string) => new URL(url).searchParams.get("t");

async function main() {
  process.env.MAGIC_LINK_SECRET = "check-preview-readonly-secret";
  process.chdir(mkdtempSync(path.join(tmpdir(), "preview-readonly-")));
  // --- Einmal-Link und Sitzung
  const link = (await createPreviewLink({}, T0))!;
  const t = tokenOf(link.url);
  ok(link.url.includes("/api/preview/start?t=") && link.sessionMinutes === 60 && link.singleUse === true, "Link mit Standard-Sitzung 60 min, Einmal-Link");
  ok(!link.url.includes(CASE_OWNER) && !/[.@]/.test(t ?? "x."), "Link enthält weder Adresse noch Signatur-Körper (zufällige ID)");
  ok((await sessionFromPreviewLink(`${t}x`, T0)) === null && (await sessionFromPreviewLink("a.b", T0)) === null && (await sessionFromPreviewLink(null, T0)) === null, "manipulierter oder fehlender Link abgelehnt");
  const first = await sessionFromPreviewLink(t, T0 + 14 * MIN);
  ok(first !== null && first.expiresAt === T0 + 60 * MIN, "Link gilt innerhalb der Frist, Sitzung endet nach 60 min ab Ausstellung");
  ok((await sessionFromPreviewLink(t, T0 + 15 * MIN)) === null, "Link ist nach dem ersten Öffnen verbraucht");
  const late = (await createPreviewLink({}, T0))!;
  ok((await sessionFromPreviewLink(tokenOf(late.url), T0 + 16 * MIN)) === null, "Link abgelaufen nach 15 min");
  const long = (await createPreviewLink({ linkMinutes: 9999, sessionMinutes: 9999 }, T0))!;
  const session = (await sessionFromPreviewLink(tokenOf(long.url), T0))!;
  ok(session.expiresAt - T0 === PREVIEW_MAX_SESSION_MINUTES * MIN, "Sitzung höchstens 120 min");
  const lateOpen = (await createPreviewLink({ linkMinutes: 120, sessionMinutes: 120 }, T0))!;
  const lateSession = (await sessionFromPreviewLink(tokenOf(lateOpen.url), T0 + 100 * MIN))!;
  ok(lateSession.expiresAt === T0 + 120 * MIN, "spätes Öffnen verlängert die Sitzung nicht über 2 h ab Ausstellung");
  ok(previewSessionEmail(session.cookie, T0 + 119 * MIN) === CASE_OWNER, "Sitzung gilt für die feste Adresse");
  ok(previewSessionEmail(session.cookie, T0 + 121 * MIN) === null, "Sitzung endet nach der Frist");
  ok(previewSessionEmail(t, T0) === null, "Link-ID ist keine Sitzung");
  ok((await sessionFromPreviewLink(session.cookie, T0)) === null, "Sitzung ist kein Link");
  const normal = createSessionToken(CASE_OWNER);
  ok(previewSessionEmail(normal) === null, "normales Sitzungs-Cookie ist keine Vorschau");
  ok(previewSessionEmail(`${session.cookie.split(".")[0]}.AAAA`, T0) === null, "falsche Signatur abgelehnt");
  const foreignId = newOpaqueMailLinkToken();
  await saveMailLinkToken(foreignId, { purpose: "owner-preview", email: "other@example.invalid", exp: T0 + MIN, sessionExp: T0 + MIN, iat: T0 });
  ok((await sessionFromPreviewLink(foreignId, T0)) === null, "Link für eine andere Adresse wird nie eingelöst");
  const magicId = (await createMagicToken("someone@example.invalid", T0))!;
  ok((await sessionFromPreviewLink(magicId, T0)) === null, "Magic-Link ist kein Vorschau-Link");

  // --- Lesepfad der App
  const realNow = Date.now();
  const live = (await createPreviewLink({}, realNow))!;
  const liveSession = (await sessionFromPreviewLink(tokenOf(live.url), realNow))!;
  ok((await sessionEmailFromCookieHeader(`${PREVIEW_COOKIE}=${liveSession.cookie}`)) === CASE_OWNER, "App liest die Vorschau als Konto der festen Adresse");
  ok((await sessionEmailFromCookieHeader(`${PREVIEW_COOKIE}=${liveSession.cookie}x`)) === null, "gefälschtes Vorschau-Cookie öffnet kein Konto");
  ok((await sessionEmailFromCookieHeader(`${SESSION_COOKIE}=${normal}`)) === CASE_OWNER, "normale Sitzung unverändert");

  // --- Regel: erlaubt nur Lesen
  const allowed: [string, string][] = [
    ["GET", "/account"], ["GET", "/account/mitwirkung/abc12345"], ["GET", "/fragebogen"], ["GET", "/fragebogen/paket"], ["GET", "/"],
    ["GET", "/_next/static/chunk.js"], ["GET", "/api/intake/draft"], ["GET", "/api/auth/session"], ["GET", "/api/preview/ende"], ["HEAD", "/account"],
  ];
  for (const [m, p] of allowed) ok(previewRequestAllowed(m, p), `erlaubt: ${m} ${p}`);
  const denied: [string, string][] = [
    ["PUT", "/api/intake/draft"], ["POST", "/api/intake/draft"], ["DELETE", "/api/intake/draft"], ["POST", "/api/checkout"], ["POST", "/api/schnellversion/checkout"],
    ["GET", "/api/stripe/portal"], ["GET", "/api/checkout/grant"], ["POST", "/api/auth/invite"], ["POST", "/api/auth/invite/revoke"], ["POST", "/api/auth/magic-link"],
    ["POST", "/api/auth/code"], ["POST", "/api/auth/logout"], ["POST", "/api/module-upload"], ["GET", "/api/module-upload/file"], ["POST", "/api/entities"],
    ["POST", "/api/profile"], ["POST", "/api/document"], ["GET", "/api/docs/abc/download"], ["GET", "/api/account/export"], ["GET", "/api/schnellversion/pdf"],
    ["GET", "/api/cron/loeschlauf"], ["POST", "/api/admin/czichos"], ["GET", "/fragebogen/bezahlt"], ["GET", "/success"],
    ["POST", "/account"], ["POST", "/fragebogen"], ["GET", "/auth/verify"], ["GET", "/api/ampel/abmelden"],
  ];
  for (const [m, p] of denied) ok(!previewRequestAllowed(m, p), `gesperrt: ${m} ${p}`);

  // --- Weg der Karte „Jetzt Paket buchen“ bis zur Paketwahl
  const cardPaths: [string, string][] = [
    ["GET", "/account"],
    ["GET", "/fragebogen/paket"],
   
  ];
  for (const [m, p] of cardPaths) ok(previewRequestAllowed(m, p), `Kartenweg offen: ${m} ${p}`);
  ok(!previewRequestAllowed("POST", "/api/checkout"), "POST /api/checkout (Stripe-Session) bleibt gesperrt");
  ok(!previewRequestAllowed("GET", "/api/checkout"), "GET /api/checkout gesperrt");
  ok(!previewRequestAllowed("POST", "/fragebogen/paket"), "POST auf die Paketwahl gesperrt");
  ok(!previewRequestAllowed("GET", "/checkout/jahrespaket") && !previewRequestAllowed("GET", "/checkout/reaktivieren"), "Unterseiten von /checkout bleiben gesperrt");
  ok(!previewRequestAllowed("GET", "/fragebogen/bezahlt"), "/fragebogen/bezahlt (übernimmt bezahlten Entwurf) bleibt gesperrt");
  const hrefDraft = `/fragebogen/paket?${new URLSearchParams({ draftKey: "email:x:y:gesamt", entity_id: "y", paket: "mitglied" })}`;
  const hrefNoDraft = `/checkout?${new URLSearchParams({ entity_id: "y", paket: "mitglied" })}`;
  ok(previewRequestAllowed("GET", new URL(hrefDraft, "https://example.invalid").pathname), "Karten-Ziel mit Entwurf: Pfad erlaubt (Query zählt nicht)");
  ok(previewRequestAllowed("GET", new URL(hrefNoDraft, "https://example.invalid").pathname), "Karten-Ziel ohne Entwurf: Pfad erlaubt");
  const card = readFileSync(path.join(REPO, "components/account-dashboard.tsx"), "utf8");
  ok(card.includes("href={bookingHref}") && !card.includes("fetch("), "Karten-Knopf ist ein Link, kein fetch");
  const checkoutPage = readFileSync(path.join(REPO, "app/checkout/page.tsx"), "utf8");
  ok(!/stripe\.checkout|sessions\.create|saveIntakeDraft|rememberOpenDraft|createEntity|updateEntity|insertMembership|recordAudit/i.test(checkoutPage), "GET /checkout legt keine Stripe-Session an und schreibt nichts");
  const paketPage = readFileSync(path.join(REPO, "app/fragebogen/paket/page.tsx"), "utf8");
  ok(!/sessions\.create|saveIntakeDraft|rememberOpenDraft|createEntity|updateEntity|insertMembership|recordAudit/i.test(paketPage), "GET /fragebogen/paket schreibt nichts");
  const form = readFileSync(path.join(REPO, "app/checkout/checkout-form.tsx"), "utf8");
  ok((form.match(/fetch\(/g) ?? []).length === 1 && form.includes('fetch("/api/checkout"'), "Paketwahl-Formular ruft nur POST /api/checkout auf (gesperrt), keine Lese-API nötig");

  // --- /account und /fragebogen schreiben in der Vorschau nichts
  const { listOpenDraftsForEmail, rememberOpenDraft } = await import("../lib/open-drafts");
  const { saveIntakeDraft } = await import("../lib/intake-draft");
  const idxEmail = "index.vorschau@example.invalid";
  const liveDraft = { draftKey: `email:${idxEmail}:default:gesamt`, email: idxEmail, stripeSessionId: "", documentId: "", entityId: "", step: 1, answers: { katalog: { A01: { values: { company: "Synthetic" } } } }, revision: 1, updatedAt: "2026-12-01T10:00:00.000Z" } as never;
  await saveIntakeDraft(liveDraft);
  await rememberOpenDraft(liveDraft);
  const { getFileFallbackDir } = await import("../lib/store");
  const idxFile = path.join(getFileFallbackDir(), "draft-index", (await import("node:crypto")).createHash("sha256").update(idxEmail).digest("hex").slice(0, 40) + ".json");
  const idx = JSON.parse(readFileSync(idxFile, "utf8")) as { entries: { draftKey: string; updatedAt: string }[] };
  idx.entries.push({ draftKey: `email:${idxEmail}:verwaist:gesamt`, updatedAt: "2026-12-01T10:00:00.000Z" });
  const { writeFileSync } = await import("node:fs");
  writeFileSync(idxFile, JSON.stringify(idx));
  const stale = readFileSync(idxFile, "utf8");
  const listed = await listOpenDraftsForEmail(idxEmail, { readOnly: true });
  ok(listed.length === 1, "Vorschau: verwaister Index-Eintrag wird nicht angezeigt");
  ok(readFileSync(idxFile, "utf8") === stale, "Vorschau: Index wird nicht neu geschrieben");
  await listOpenDraftsForEmail(idxEmail);
  const cleaned = JSON.parse(readFileSync(idxFile, "utf8")) as { entries: { draftKey: string }[] };
  ok(cleaned.entries.length === 1 && cleaned.entries[0]!.draftKey === `email:${idxEmail}:default:gesamt`, "normale Sitzung: Index wird wie bisher bereinigt");

  const account = readFileSync(path.join(REPO, "app/account/page.tsx"), "utf8");
  ok(account.includes("const previewReadOnly = await isPreviewSession();"), "/account ermittelt die Vorschau über isPreviewSession");
  ok(account.includes("previewReadOnly ? await readAccountCheckout(email) : await prepareAccountCheckout(email)"), "/account: Vorschau liest nur, normale Sitzung bereitet wie bisher vor");
  ok(account.includes("listOpenDraftsForEmail(email, { readOnly: previewReadOnly })"), "/account: Index-Bereinigung in der Vorschau aus");
  const fragebogen = readFileSync(path.join(REPO, "app/fragebogen/page.tsx"), "utf8");
  ok(fragebogen.includes("readOnly: await isPreviewSession()"), "/fragebogen: Index-Bereinigung in der Vorschau aus");
  const prefill = readFileSync(path.join(REPO, "lib/account-checkout-prefill.ts"), "utf8");
  const readFn = prefill.slice(prefill.indexOf("export async function readAccountCheckout"), prefill.indexOf("export async function prepareAccountCheckout"));
  ok(readFn.length > 100 && !/ensureAccountEntities|upsertAccountProfile|updateEntity|setDocumentsEntityId|createEntity/.test(readFn), "readAccountCheckout ruft keine Schreibfunktion auf");
  ok(prefill.includes("ensureAccountEntities(email)") && prefill.includes("upsertAccountProfile") && prefill.includes("updateEntity("), "normale Vorbereitung unverändert (Firmen-Anlage, Profil- und Firmen-Vorausfüllung)");

  // --- Gegenprobe gegen den Code: jede Route unter app/api
  const routes: { file: string; url: string; methods: string[] }[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name === "route.ts") {
        const src = readFileSync(full, "utf8");
        const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((m) =>
          new RegExp(`export (?:async )?function ${m}\\b|export const ${m}\\b`).test(src),
        );
        const url = "/" + path.relative(path.join(REPO, "app"), path.dirname(full)).replaceAll(path.sep, "/").replace(/\[[^\]]+\]/g, "abc");
        routes.push({ file: full, url, methods });
      }
    }
  };
  walk(path.join(REPO, "app/api"));
  ok(routes.length > 40, `${routes.length} API-Routen gefunden`);
  const readAllowed = new Set(["/api/auth/session", "/api/intake/draft", "/api/preview/start", "/api/preview/ende"]);
  for (const route of routes) {
    for (const method of route.methods) {
      const allow = previewRequestAllowed(method, route.url);
      const expected = method === "GET" && readAllowed.has(route.url);
      assert.equal(allow, expected, `${method} ${route.url}`);
    }
  }
  ok(true, "jede Schreib-Route der App liefert in der Vorschau 403, nur vier Lese-Routen sind frei");

  // --- proxy() und Matcher
  const call = (method: string, url: string) => proxy(new NextRequest(`https://example.invalid${url}`, { method, headers: { cookie: `${PREVIEW_COOKIE}=x` } }));
  const blocked = await call("PUT", "/api/intake/draft");
  ok(blocked.status === 403 && (await blocked.json()).error.startsWith("Testansicht"), "proxy: PUT Entwurf 403 mit Hinweis");
  ok((await call("POST", "/api/checkout")).status === 403, "proxy: Checkout 403");
  ok((await call("POST", "/api/auth/magic-link")).status === 403, "proxy: Anmelde-Mail 403");
  ok((await call("POST", "/api/auth/invite")).status === 403, "proxy: Einladung 403");
  ok((await call("POST", "/api/module-upload")).status === 403, "proxy: Upload 403");
  ok((await call("GET", "/api/stripe/portal")).status === 403, "proxy: Stripe-Portal 403");
  ok((await call("GET", "/account")).status === 200 && (await call("GET", "/account")).headers.get("x-middleware-next") === "1", "proxy: Lesen auf /account weiter");
  ok((await call("GET", "/fragebogen/paket?draftKey=x&entity_id=y&paket=mitglied")).headers.get("x-middleware-next") === "1", "proxy: Paketwahl weiter");
  ok((await call("GET", "/checkout?entity_id=y&paket=mitglied")).headers.get("x-middleware-next") === "1", "proxy: /checkout weiter");
  ok((await call("POST", "/api/checkout")).status === 403, "proxy: POST /api/checkout 403");
  const matcher = config.matcher[0] as { source: string; has: { type: string; key: string }[] };
  ok(matcher.has.length === 1 && matcher.has[0]!.type === "cookie" && matcher.has[0]!.key === PREVIEW_COOKIE && matcher.source === "/:path*", "Matcher: nur Anfragen mit Cookie gobd_preview");

  // --- keine Mail aus Link/Start
  for (const file of ["lib/preview-session.ts", "app/api/preview/start/route.ts", "app/api/preview/ende/route.ts"]) {
    const src = readFileSync(path.join(REPO, file), "utf8");
    ok(!/resend|sendMail|magicLinkUrl|createMagicToken|applySessionCookie|revokeSessions|login-mail/i.test(src), `${file}: keine Mail, kein echtes Login, kein Widerruf`);
  }


  // --- Fragebogen in der Vorschau: Client sendet keinen PUT/DELETE, Server sperrt mit 403
  for (const m of ["PUT", "POST", "DELETE"]) {
    const res = await call(m, "/api/intake/draft");
    ok(res.status === 403, "proxy: " + m + " /api/intake/draft in der Vorschau 403");
  }
  const proxySrc = readFileSync(path.join(REPO, "proxy.ts"), "utf8");
  ok(proxySrc.includes("previewRequestAllowed(request.method, request.nextUrl.pathname)") && proxySrc.includes("status: 403"), "proxy antwortet vor der Route mit 403, die Route schreibt nichts");
  const formSrc = readFileSync(path.join(REPO, "app/intake/intake-form.tsx"), "utf8");
  const guardAt = formSrc.indexOf("if (previewReadOnlyRef.current) return Promise.resolve(true);");
  const putAt = formSrc.indexOf('method: "PUT"', guardAt);
  ok(guardAt > 0 && putAt > guardAt && formSrc.slice(guardAt, putAt).includes("const attempt = async"), "Fragebogen: Vorschau beendet jeden Speicherweg vor dem PUT");
  ok(formSrc.includes("if (draftKey && !previewReadOnlyRef.current && guestMayTransferAnswers"), "Fragebogen: Vorschau sendet kein DELETE");
  for (const file of ["app/fragebogen/page.tsx", "app/intake/page.tsx"]) {
    const src = readFileSync(path.join(REPO, file), "utf8");
    // Das Gastformular (guestMode) schreibt nur lokal und nie auf den Server.
    // /fragebogen zeigt seit Philip 17.12. 11:26 die Basisseite; das Gastformular schreibt nur lokal.
    const forms =
      file === "app/fragebogen/page.tsx"
        ? src.split("<BasisAngabenForm").length - 1 - (src.split("            gast\n").length - 1)
        : src.split("<IntakeForm").length - 1 - (src.split("guestMode\n").length - 1);
    const flags = src.split("previewReadOnly={await isPreviewSession()}").length - 1;
    ok(forms > 0 && forms === flags, file + ": jedes Formular bekommt previewReadOnly aus der Vorschau-Sitzung (" + flags + "/" + forms + ")");
  }
  ok(formSrc.includes("answersUnchangedExceptModuleStatus(serverStateRef.current, answersNow, changeNow)"), "Fragebogen: ohne Eingabe kein PUT, wenn sich nur Schritt oder Modulstatus geaendert hat");


  // --- Konto- und Firmenseite in der Vorschau: Schreib-Routen der Schaltflächen liefern 403
  const kontoRouten: [string, string][] = [
    ["POST", "/api/auth/invite/modules"], // „Module ändern“
    ["POST", "/api/auth/invite/revoke"], // „Zugriff entziehen“
    ["PATCH", "/api/entities"], // „Stammdaten speichern“
    ["POST", "/api/entities"],
    ["PATCH", "/api/profile"], // „Name speichern“
    ["POST", "/api/auth/invite"],
  ];
  for (const [m, p] of kontoRouten) {
    const res = await call(m, p);
    ok(!previewRequestAllowed(m, p) && res.status === 403, "proxy: " + m + " " + p + " in der Vorschau 403 (" + res.status + ")");
  }
  for (const [file, needle] of [
    ["app/account/firma/mitwirkende-panel.tsx", 'fetch("/api/auth/invite/modules"'],
    ["app/account/firma/mitwirkende-panel.tsx", 'fetch("/api/auth/invite/revoke"'],
    ["app/account/firma/firma-form.tsx", 'fetch("/api/entities"'],
    ["components/account-admin-name.tsx", 'fetch("/api/profile"'],
  ] as const) {
    ok(readFileSync(path.join(REPO, file), "utf8").includes(needle), file + " nutzt " + needle.slice(6));
  }
  const panelSrc = readFileSync(path.join(REPO, "app/account/firma/mitwirkende-panel.tsx"), "utf8");
  ok(panelSrc.includes("disabled={pending || previewReadOnly} onClick={() => startEdit(item)}"), "„Module ändern“ in der Vorschau deaktiviert");
  ok(panelSrc.includes("disabled={pending || previewReadOnly} onClick={() => askRevoke(item)}"), "„Zugriff entziehen“ in der Vorschau deaktiviert");
  ok(panelSrc.includes("if (pending || previewReadOnly) return;") && panelSrc.includes("if (previewReadOnly) return;"), "Mitwirkende: Speicher- und Entzugsweg in der Vorschau beendet");
  const firmaSrc = readFileSync(path.join(REPO, "app/account/firma/firma-form.tsx"), "utf8");
  ok(firmaSrc.includes("disabled={pending || previewReadOnly}") && firmaSrc.includes("if (previewReadOnly) return;"), "„Stammdaten speichern“ in der Vorschau deaktiviert");
  const nameSrc = readFileSync(path.join(REPO, "components/account-admin-name.tsx"), "utf8");
  ok(nameSrc.includes("disabled={pending || previewReadOnly}") && nameSrc.includes("if (previewReadOnly) return;"), "„Name speichern“ in der Vorschau deaktiviert");
  ok(readFileSync(path.join(REPO, "lib/preview-copy.ts"), "utf8").includes('"In der Vorschau nicht verfügbar."'), "Hinweis „In der Vorschau nicht verfügbar.“");
  for (const file of ["app/account/firma/[id]/daten/page.tsx", "app/account/firma/[id]/page.tsx"]) {
    const src = readFileSync(path.join(REPO, file), "utf8");
    for (const tag of ["<FirmaForm", "<MitwirkendePanel", "<AccountAdminName"]) {
      const n = src.split(tag).length - 1;
      if (!n) continue;
      const passed = src.split(tag).slice(1).filter((rest) => rest.slice(0, 200).includes("previewReadOnly={await isPreviewSession()}")).length;
      ok(n === passed, file + ": " + tag.slice(1) + " bekommt previewReadOnly aus der Vorschau-Sitzung (" + passed + "/" + n + ")");
    }
  }

  console.log("\ncheck-preview-readonly: alle Prüfungen bestanden");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
