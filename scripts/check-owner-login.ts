/**
 * Inhaber-Login-Link (Admin-Modus owner-login-link, Route /auth/owner-login), synthetisch, kein Netz.
 * Prüft: Modus nur mit Admin-Bearer, keine Mail, GET/HEAD verbrauchen nichts, POST einmal
 * (zweiter POST 403), fremder Origin 403 ohne Verbrauch, Safari-Fälle (Origin null + same-origin,
 * ohne Sec-Fetch-Site), Link höchstens 15 Minuten, Sitzung höchstens 120 Minuten, normale
 * Sitzung ohne Vorschau-Sperre, reguläre Logins unverändert, Logzeilen ohne Link.
 *
 *   npx tsx scripts/check-owner-login.ts
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { GET, HEAD, POST } from "../app/auth/owner-login/route";
import {
  applySessionCookie,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  SESSION_TTL_MS,
  sessionEmailFromCookieHeader,
  verifySessionToken,
} from "../lib/auth";
import { CASE_BACKUP_PREFIX, CASE_OWNER } from "../lib/czichos-case";
import { handleCzichosAdmin, type CaseIo } from "../lib/czichos-admin";
import { consumeOwnerLoginLink, createOwnerLoginLink, ownerLoginLinkUsable } from "../lib/owner-login";
import { previewRequestAllowed } from "../lib/preview-guard";
import { PREVIEW_COOKIE, PREVIEW_MARKER_COOKIE, previewSessionEmail } from "../lib/preview-session";
import { proxy } from "../proxy";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const ORIGIN = "https://example.invalid";
const ADMIN = "a".repeat(40);
const INVALID = "Der Link ist abgelaufen, bereits verwendet oder ungültig.";

// Kein Netz, keine Mail: jeder fetch-Aufruf wäre ein Fehler.
let fetchCalls = 0;
globalThis.fetch = (async () => {
  fetchCalls += 1;
  throw new Error("kein Netz in diesem Check");
}) as typeof fetch;

// Alle Konsolenzeilen mitlesen, um zu belegen, dass der Link nirgends im Log steht.
const logged: string[] = [];
for (const level of ["log", "info", "warn", "error"] as const) {
  const original = console[level].bind(console);
  console[level] = (...args: unknown[]) => {
    if (!String(args[0]).startsWith("ok:")) logged.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    original(...args);
  };
}

const writes: { path: string; body: string }[] = [];
const io = new Proxy({} as CaseIo, {
  get(_t, prop) {
    if (prop === "writeBlob") return async (p: string, body: string) => void writes.push({ path: p, body });
    throw new Error(`Der Modus darf ${String(prop)} nicht aufrufen`);
  },
});

function admin(body: unknown, bearer: string | null = ADMIN) {
  return handleCzichosAdmin(
    new Request(`${ORIGIN}/api/admin/czichos`, {
      method: "POST",
      headers: bearer === null ? {} : { authorization: `Bearer ${bearer}` },
      body: JSON.stringify(body),
    }),
    { io, token: ADMIN, now: new Date() },
  );
}

const tokenOf = (url: string) => new URL(url).searchParams.get("t")!;
async function newToken(): Promise<string> {
  const res = await admin({ mode: "owner-login-link" });
  assert.equal(res.status, 200);
  return tokenOf(res.body.url as string);
}

function get(token: string | null, method = "GET") {
  const q = token === null ? "" : `?t=${encodeURIComponent(token)}`;
  return (method === "HEAD" ? HEAD : GET)(new Request(`${ORIGIN}/auth/owner-login${q}`, { method }));
}

function post(token: string | null, headers: Record<string, string> = {}) {
  const body = new URLSearchParams();
  if (token !== null) body.set("t", token);
  return POST(
    new Request(`${ORIGIN}/auth/owner-login`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", host: "example.invalid", ...headers },
      body: body.toString(),
    }),
  );
}

const cookies = (r: Response) => r.headers.getSetCookie?.() ?? [];
const sessionCookie = (r: Response) => cookies(r).find((c) => c.startsWith(`${SESSION_COOKIE}=`) && !c.startsWith(`${SESSION_COOKIE}=;`));
const hasSession = (r: Response) => Boolean(sessionCookie(r));

async function main() {
  process.env.MAGIC_LINK_SECRET = "check-owner-login-secret";
  process.chdir(mkdtempSync(path.join(tmpdir(), "owner-login-")));

  // Admin-Bearer ist Pflicht
  const before = writes.length;
  ok((await admin({ mode: "owner-login-link" }, null)).status === 401, "ohne Bearer: 401");
  ok((await admin({ mode: "owner-login-link" }, "x".repeat(40))).status === 401, "falscher Bearer: 401");
  ok(writes.length === before, "ohne gültigen Bearer entsteht weder Link noch Audit");
  ok((await admin({ mode: "owner-login-link", email: "x@y.invalid" })).status === 400, "Adressangabe im Body wird abgelehnt (fest verdrahtetes Konto)");
  const method = await handleCzichosAdmin(new Request(`${ORIGIN}/api/admin/czichos`, { method: "GET" }), { io, token: ADMIN });
  ok(method.status === 405, "GET auf den Admin-Endpunkt: 405");

  // Antwort des Modus
  const issued = Date.now();
  const res = await admin({ mode: "owner-login-link" });
  ok(res.status === 200 && res.body.ok === true && res.body.mode === "owner-login-link", "Modus liefert 200");
  const url = res.body.url as string;
  const t = tokenOf(url);
  ok(new URL(url).pathname === "/auth/owner-login" && /^[A-Za-z0-9_-]{43}$/.test(t), "Antwort: Link auf /auth/owner-login mit zufälliger ID");
  ok(res.body.singleUse === true && res.body.mailSent === false, "Antwort: einmalig, mailSent false");
  const linkMs = Date.parse(res.body.linkExpiresAt as string) - issued;
  ok(linkMs > 0 && linkMs <= 15 * 60_000 + 2_000, "Link höchstens 15 Minuten gültig (Standard)");
  ok(res.body.sessionMinutes === 120, "Sitzung Standard 120 Minuten");
  const clamped = await admin({ mode: "owner-login-link", linkMinutes: 999, sessionMinutes: 9999 });
  ok(clamped.body.sessionMinutes === 120 && Date.parse(clamped.body.linkExpiresAt as string) - Date.now() <= 15 * 60_000 + 2_000, "linkMinutes/sessionMinutes werden auf 15/120 gekappt");
  const short = await admin({ mode: "owner-login-link", linkMinutes: 5, sessionMinutes: 30 });
  ok(short.body.sessionMinutes === 30 && Date.parse(short.body.linkExpiresAt as string) - Date.now() <= 5 * 60_000 + 2_000, "kürzere Werte bleiben erhalten");

  // Audit ohne Link und ohne Adresse
  const audit = writes.at(-3)!;
  ok(audit.path.startsWith(CASE_BACKUP_PREFIX) && audit.path.endsWith("-owner-login-link/audit.json"), "Audit-Datei unter dem Backup-Präfix");
  ok(!audit.body.includes(t) && !audit.body.includes("@") && audit.body.includes('"mailSent": false'), "Audit enthält weder Link noch Adresse");
  ok(res.body.audit === audit.path.replace("/audit.json", ""), "Antwort nennt das Audit-Verzeichnis");

  // GET und HEAD verbrauchen nichts
  for (let i = 0; i < 3; i += 1) {
    const r = await get(t);
    const html = await r.text();
    ok(r.status === 200 && html.includes('method="post"') && html.includes('action="/auth/owner-login"') && html.includes('name="t"'), `GET ${i + 1}: Bestätigungsseite mit Formular`);
    ok(!hasSession(r), `GET ${i + 1}: setzt keine Sitzung`);
    ok((r.headers.get("cache-control") ?? "").includes("no-store") && (r.headers.get("x-robots-tag") ?? "").includes("noindex"), `GET ${i + 1}: no-store, noindex`);
    ok(r.headers.get("referrer-policy") === "same-origin", `GET ${i + 1}: Referrer-Policy same-origin`);
  }
  const h = await get(t, "HEAD");
  ok(h.status === 200 && !hasSession(h) && (await h.text()) === "", "HEAD: 200 ohne Körper und ohne Sitzung");
  ok(await ownerLoginLinkUsable(t), "nach GET und HEAD ist der Link unverbraucht");

  // Fremder Origin: 403, verbraucht nichts
  const foreign: Record<string, string>[] = [{ origin: "https://fremd.invalid" }, { origin: "https://fremd.invalid", "sec-fetch-site": "same-origin" }, { origin: "null", "sec-fetch-site": "cross-site" }, { origin: "null", "sec-fetch-site": "same-site" }, { "sec-fetch-site": "cross-site" }];
  for (const headers of foreign) {
    const r = await post(t, headers);
    ok(r.status === 403 && !hasSession(r), `POST ${JSON.stringify(headers)}: 403`);
  }
  ok(await ownerLoginLinkUsable(t), "nach abgelehnten POSTs ist der Link unverbraucht");
  ok((await post("abc", { origin: ORIGIN })).status === 403 && (await post(null, { origin: ORIGIN })).status === 403, "POST mit ungültigem oder fehlendem Token: 403");

  // POST einmal
  const logStart = logged.length;
  const p1 = await post(t, { origin: ORIGIN });
  ok(p1.status === 303 && p1.headers.get("location") === `${ORIGIN}/account` && hasSession(p1), "POST: 303 auf /account mit Sitzung");
  const p2 = await post(t, { origin: ORIGIN });
  ok(p2.status === 403 && !hasSession(p2) && (await p2.text()) === INVALID, "zweiter POST: 403");
  const g2 = await get(t);
  ok(g2.status === 403 && !hasSession(g2), "GET nach Verbrauch: 403");

  // Sitzung: normale Sitzung, höchstens 120 Minuten, Vorschau-Cookie wird geleert
  const cookie = sessionCookie(p1)!;
  const maxAge = Number(/Max-Age=(\d+)/i.exec(cookie)![1]);
  ok(maxAge <= 120 * 60 && maxAge > 119 * 60, `Cookie Max-Age ${maxAge} s (höchstens 7200)`);
  const value = cookie.split(";")[0]!.slice(SESSION_COOKIE.length + 1);
  const claims = JSON.parse(Buffer.from(value.split(".")[0]!, "base64url").toString("utf8")) as { typ: string; iat: number; exp: number; email: string };
  ok(claims.typ === "session" && claims.exp - claims.iat <= 120 * 60_000, "signierter Token läuft höchstens 120 Minuten");
  ok(verifySessionToken(value) === CASE_OWNER, "Token ist eine gültige Sitzung des Inhaber-Kontos");
  ok((await sessionEmailFromCookieHeader(`${SESSION_COOKIE}=${value}`)) === CASE_OWNER, "Anfrage mit Cookie gilt als eingeloggt");
  ok(/HttpOnly/i.test(cookie) && /SameSite=lax/i.test(cookie) && /Path=\//.test(cookie), "Cookie HttpOnly, SameSite=Lax, Path=/");
  ok(cookies(p1).some((c) => c.startsWith(`${PREVIEW_COOKIE}=;`) && /Max-Age=0/i.test(c)) && cookies(p1).some((c) => c.startsWith(`${PREVIEW_MARKER_COOKIE}=;`)), "löscht ein vorhandenes Vorschau-Cookie samt Marker");
  ok(!cookies(p1).some((c) => c.startsWith(`${PREVIEW_COOKIE}=`) && !c.startsWith(`${PREVIEW_COOKIE}=;`)), "setzt kein Vorschau-Cookie (keine Nur-Lese-Sperre)");
  ok(previewSessionEmail(value) === null, "Sitzung ist keine Vorschau-Sitzung");
  ok((p1.headers.get("cache-control") ?? "").includes("no-store"), "Antwort no-store");

  // Reguläre Logins bleiben unverändert (30 Tage)
  const regular = NextResponse.redirect(new URL("/account", ORIGIN), 303);
  applySessionCookie(regular, "kunde@example.invalid");
  const regCookie = sessionCookie(regular)!;
  const regValue = regCookie.split(";")[0]!.slice(SESSION_COOKIE.length + 1);
  const regClaims = JSON.parse(Buffer.from(regValue.split(".")[0]!, "base64url").toString("utf8")) as { iat: number; exp: number };
  ok(Number(/Max-Age=(\d+)/i.exec(regCookie)![1]) === SESSION_MAX_AGE_SECONDS && regClaims.exp - regClaims.iat === SESSION_TTL_MS, "regulärer Login: weiter 30 Tage (Cookie und Token)");
  const longer = NextResponse.redirect(new URL("/account", ORIGIN), 303);
  applySessionCookie(longer, "kunde@example.invalid", { ttlMs: SESSION_TTL_MS * 10 });
  ok(Number(/Max-Age=(\d+)/i.exec(sessionCookie(longer)!)![1]) === SESSION_MAX_AGE_SECONDS, "ttlMs kann nur kürzen, nie über 30 Tage verlängern");

  // Safari-Fälle: Origin null + same-origin, ohne Sec-Fetch-Site, mit none
  const s1 = await newToken();
  const safari = await post(s1, { origin: "null", "sec-fetch-site": "same-origin" });
  ok(safari.status === 303 && hasSession(safari), "Safari-artig: Origin null + Sec-Fetch-Site same-origin: 303 mit Sitzung");
  ok((await post(s1, { origin: "null", "sec-fetch-site": "same-origin" })).status === 403, "derselbe Link ein zweites Mal: 403");
  const s2 = await newToken();
  const older = await post(s2);
  ok(older.status === 303 && hasSession(older), "ohne Origin und ohne Sec-Fetch-Site: 303 mit Sitzung");
  const s3 = await newToken();
  ok((await post(s3, { origin: "null" })).status === 303, "Origin null ohne Sec-Fetch-Site: 303");
  const s4 = await newToken();
  ok((await post(s4, { origin: "null", "sec-fetch-site": "none" })).status === 303, "Origin null + Sec-Fetch-Site none: 303");

  // Link: höchstens 15 Minuten, Ablauf; Link gilt nicht für /auth/verify
  const now = Date.now();
  const l = tokenOf((await createOwnerLoginLink({}, now))!.url);
  ok(await ownerLoginLinkUsable(l, now + 14 * 60_000), "Link nach 14 Minuten noch gültig");
  ok(!(await ownerLoginLinkUsable(l, now + 16 * 60_000)), "Link nach 16 Minuten abgelaufen");
  ok((await consumeOwnerLoginLink(l, now + 16 * 60_000)) === null && (await ownerLoginLinkUsable(l, now + 60_000)), "abgelaufen verbraucht nichts");
  const { magicLinkState } = await import("../lib/auth");
  ok((await magicLinkState(l)).state === "invalid", "der Link gilt nicht als normaler Anmeldelink (/auth/verify)");
  const consumed = await consumeOwnerLoginLink(l, now + 60_000);
  ok(consumed !== null && consumed.email === CASE_OWNER && consumed.sessionMs <= 120 * 60_000, "Verbrauch liefert das Inhaber-Konto, Sitzung höchstens 120 Minuten");
  ok((await consumeOwnerLoginLink(l, now + 61_000)) === null, "zweiter Verbrauch: null");

  // Vorschau-Sperre: nur dieser Pfad ist offen, mit Vorschau-Cookie bleibt der Login möglich
  ok(previewRequestAllowed("GET", "/auth/owner-login") && previewRequestAllowed("HEAD", "/auth/owner-login") && previewRequestAllowed("POST", "/auth/owner-login"), "Vorschau-Sperre lässt /auth/owner-login zu (GET, HEAD, POST)");
  ok(!previewRequestAllowed("PUT", "/auth/owner-login") && !previewRequestAllowed("POST", "/auth/verify") && !previewRequestAllowed("GET", "/auth/verify") && !previewRequestAllowed("POST", "/api/auth/magic-link"), "alle anderen Auth-Pfade bleiben in der Vorschau gesperrt");
  const viaProxy = proxy(new NextRequest(`${ORIGIN}/auth/owner-login`, { method: "POST", headers: { cookie: `${PREVIEW_COOKIE}=x` } }));
  ok(viaProxy.headers.get("x-middleware-next") === "1", "Proxy: POST /auth/owner-login mit Vorschau-Cookie geht durch");

  // Keine Mail
  ok(fetchCalls === 0, "kein Netzaufruf (also kein Mailversand über Resend)");
  for (const file of ["lib/owner-login.ts", "app/auth/owner-login/route.ts", "lib/post-same-origin.ts"]) {
    const src = readFileSync(path.join(__dirname, "..", file), "utf8");
    const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]!);
    ok(!imports.some((i) => i === "resend" || /\/(mail|[a-z-]+-mail|mail-layout|owner-notice|login-complete|measure-record)$/.test(i)), `${file}: importiert keinen Mailversand, kein Owner-Notice, keine Konto-Zählung`);
  }
  const adminSrc = readFileSync(path.join(__dirname, "..", "lib/czichos-admin.ts"), "utf8");
  const fn = adminSrc.slice(adminSrc.indexOf("async function ownerLoginLink("), adminSrc.indexOf("export async function handleCzichosAdmin("));
  ok(fn.length > 200 && !/mail|resend|sendMail/i.test(fn.replace(/mailSent/g, "")), "Admin-Modus ruft keine Mailfunktion auf");

  // Logzeilen: vorhanden, ohne Link und ohne Adresse
  ok(logged.some((l) => l.includes("[czichos] Inhaber-Login-Link ausgestellt")) && logged.some((l) => l.includes("[owner-login] Sitzung gestartet")), "Logzeilen: ausgestellt und Sitzung gestartet");
  ok(logged.length > logStart && logged.every((l) => !l.includes(t) && !l.includes("@") && !l.includes(value)), "keine Logzeile enthält Link, Sitzung oder Adresse");

  console.log("\ncheck-owner-login: alle Prüfungen bestanden");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
