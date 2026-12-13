/**
 * Anmelde-Verlauf: Anmeldungen (Anmeldelink, Code, Einladung) werden je Firma gespeichert,
 * der Inhaber-Login per Support-Link und die Vorschau nicht. Anzeige im Verlauf und in der
 * Mitwirkenden-Karte. Synthetisch, kein Netz.
 *
 *   npx tsx scripts/check-login-verlauf.ts
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { POST as verifyPost } from "../app/auth/verify/route";
import { GET as ownerGet, POST as ownerPost } from "../app/auth/owner-login/route";
import { POST as previewPost } from "../app/api/preview/start/route";
import { Aenderungen } from "../app/account/firma/aenderungen";
import { AccountDashboard } from "../components/account-dashboard";
import { createMagicToken } from "../lib/auth";
import { toAuditListItem, type AuditEvent } from "../lib/audit-log";
import { listAuditForEntity, listAuditStored, setAuditStoreTestHooks } from "../lib/audit-store";
import { CASE_OWNER } from "../lib/czichos-case";
import { lastLoginByActor, lastLoginText, loginTargets, recordLogin, type LoginDeps } from "../lib/login-verlauf";
import { createOwnerLoginLink } from "../lib/owner-login";
import { createPreviewLink } from "../lib/preview-session";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const ORIGIN = "https://example.invalid";
const OWNER = "inhaber@firma.example";
const MEMBER = "bearbeiter@firma.example";
const FIRM = "ent_login_1";
const FIRM2 = "ent_login_2";


/** Legt die Testfirma in die Datei-Ablage (auch im Vercel-Build, der sonst Sheets verlangt). */
async function seedFirm(): Promise<void> {
  process.env.GOBD_BLOB_SMOKE = "1";
  const { mkdirSync, writeFileSync } = await import("node:fs");
  const { getFileFallbackDir } = await import("../lib/store");
  mkdirSync(getFileFallbackDir(), { recursive: true });
  const now = new Date().toISOString();
  writeFileSync(path.join(getFileFallbackDir(), "entities.json"), JSON.stringify([{ entityId: FIRM, userEmail: CASE_OWNER, name: "Testfirma", street: "", zip: "", city: "", stnr: "", ustId: "", createdAt: now, updatedAt: now, checkoutPrefill: "", offerDauerhaftCard: "" }]));
}

/** Entfernt die angelegte Testfirma wieder, damit kein späterer Lauf sie vorfindet (geteiltes /tmp im Vercel-Build). */
async function unseedFirm(): Promise<void> {
  const { rmSync } = await import("node:fs");
  const { getFileFallbackDir } = await import("../lib/store");
  rmSync(path.join(getFileFallbackDir(), "entities.json"), { force: true });
}

async function main() {
  process.env.MAGIC_LINK_SECRET = "check-login-verlauf-secret";
  const dir = mkdtempSync(path.join(tmpdir(), "login-verlauf-"));
  process.chdir(dir);
  setAuditStoreTestHooks({ dir });

  // Ziele je Anmeldung
  const targets = loginTargets(
    OWNER,
    [{ entityId: FIRM, userEmail: OWNER }, { entityId: "ent_fremd", userEmail: "andere@firma.example" }],
    [
      { entityId: FIRM2, ownerEmail: "andere@firma.example", memberEmail: OWNER, status: "active" },
      { entityId: "ent_offen", ownerEmail: "x@firma.example", memberEmail: OWNER, status: "pending" },
    ],
  );
  ok(targets.length === 2 && targets.some((t) => t.entityId === FIRM && t.role === "owner") && targets.some((t) => t.entityId === FIRM2 && t.role === "member"), "Ziele: eigene Firma und aktive Mitwirkung, keine fremde oder offene");

  // Schreiben über eigene Ablage-Attrappe: je Firma eine Zeile, Fehler bricht nicht ab
  const writes: { entityId: string; kind: string }[] = [];
  const deps: LoginDeps = {
    owned: async () => [{ entityId: FIRM, userEmail: OWNER }],
    memberships: async () => [],
    write: async (i) => void writes.push({ entityId: i.entityId, kind: i.kind }),
  };
  ok((await recordLogin({ email: OWNER, kind: "code" }, deps)) === 1 && writes[0]?.kind === "code", "recordLogin schreibt je Firma und merkt die Art");
  const failing: LoginDeps = { ...deps, write: async () => { throw new Error("kaputt"); } };
  ok((await recordLogin({ email: OWNER, kind: "link" }, failing)) === 0, "Schreibfehler wirft nicht");
  ok((await recordLogin({ email: OWNER, kind: "link" }, { ...deps, owned: async () => { throw new Error("x"); } })) === 0, "Lesefehler wirft nicht");

  process.env.GOBD_BLOB_SMOKE = "1";
  // Echter Kunden-Login per Anmeldelink (POST /auth/verify) schreibt in das echte Protokoll
  const token = await createMagicToken(CASE_OWNER);
  ok(Boolean(token), "Anmeldelink erzeugt");
  const body = new URLSearchParams({ token: token! });
  const login = await verifyPost(new Request(`${ORIGIN}/auth/verify`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, host: "example.invalid" }, body: body.toString() }));
  ok(login.status === 303, "Anmeldelink-POST meldet an (303)");
  // Ohne Firmen im Speicher gibt es keine Firma, für die geschrieben wird; der Ablauf bleibt heil.
  ok((await listAuditStored(FIRM)).length === 0, "ohne Firma keine Zeile, Anmeldung trotzdem erfolgreich");
  // Mit Firma: der echte Anmeldelink-POST schreibt das Ereignis
  // Im Prod-Build (VERCEL_ENV=production) bleibt die Datei-Ablage gesperrt, auch mit GOBD_BLOB_SMOKE=1.
  // Dann lässt sich der Weg über den echten Speicher nicht prüfen; die Anmeldung muss trotzdem gelingen.
  const prodBuild = process.env.VERCEL_ENV === "production";
  if (!prodBuild) {
    await seedFirm();
    ok(true, "Testfirma angelegt");
  }
  const token2 = await createMagicToken(CASE_OWNER);
  const login2 = await verifyPost(new Request(`${ORIGIN}/auth/verify`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, host: "example.invalid" }, body: new URLSearchParams({ token: token2! }).toString() }));
  const afterLogin = await listAuditStored(FIRM);
  if (prodBuild) {
    ok(login2.status === 303, "Prod-Build: Anmeldelink-POST meldet an, auch wenn der Speicher für den Check gesperrt ist");
  } else {
    ok(login2.status === 303 && afterLogin.length === 1 && afterLogin[0]!.action === "login" && afterLogin[0]!.actorEmail === CASE_OWNER && afterLogin[0]!.summary === "angemeldet · link", "Anmeldelink-POST schreibt ein Anmelde-Ereignis für die Firma");
  }

  // Inhaber-Login per Support-Link und Vorschau schreiben nichts
  const before = (await listAuditStored(FIRM)).length;
  const issued = await createOwnerLoginLink({}, Date.now());
  ok(Boolean(issued), "owner-login-link ausgestellt");
  const ot = new URL(issued!.url).searchParams.get("t")!;
  ok((await ownerGet(new Request(`${ORIGIN}/auth/owner-login?t=${ot}`))).status === 200, "Support-Link: Bestätigungsseite");
  const op = await ownerPost(new Request(`${ORIGIN}/auth/owner-login`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, host: "example.invalid" }, body: new URLSearchParams({ t: ot }).toString() }));
  ok(op.status === 303, "Support-Link: POST meldet an (303)");
  const pt = new URL((await createPreviewLink({}, Date.now()))!.url).searchParams.get("t")!;
  const pp = await previewPost(new Request(`${ORIGIN}/api/preview/start`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, host: "example.invalid" }, body: new URLSearchParams({ t: pt }).toString() }));
  ok(pp.status === 303, "Vorschau: POST startet (303)");
  ok((await listAuditStored(FIRM)).length === before && before === (prodBuild ? 0 : 1), "Support-Link und Vorschau schreiben kein Anmelde-Ereignis");
  for (const file of ["app/auth/owner-login/route.ts", "app/api/preview/start/route.ts", "lib/owner-login.ts", "lib/preview-session.ts"]) {
    ok(!readFileSync(path.join(__dirname, "..", file), "utf8").includes("login-verlauf"), `${file} ruft den Anmelde-Verlauf nicht auf`);
  }
  for (const file of ["app/auth/verify/route.ts", "app/api/auth/code/route.ts", "app/api/auth/invite/accept/route.ts"]) {
    ok(readFileSync(path.join(__dirname, "..", file), "utf8").includes("recordLogin("), `${file} schreibt die Anmeldung`);
  }
  ok(!readFileSync(path.join(__dirname, "..", "lib/checkout-session.ts"), "utf8").includes("recordLogin("), "Checkout-Sitzung zählt nicht als Anmeldung");

  // Anzeige: gespeicherte Ereignisse
  const ev = (over: Partial<AuditEvent>): AuditEvent => ({ eventId: "e" + Math.random(), at: "2026-12-13T10:05:00.000Z", actorEmail: OWNER, actorRole: "owner", ownerEmail: OWNER, entityId: FIRM, action: "draft.saved", moduleIds: "", draftRevision: 1, summary: "Inhaber · Entwurf gespeichert", ...over });
  const realDepsStore: LoginDeps = {
    owned: async (email) => (email === OWNER ? [{ entityId: FIRM, userEmail: OWNER }] : []),
    memberships: async (email) => (email === MEMBER ? [{ entityId: FIRM, ownerEmail: OWNER, memberEmail: MEMBER, status: "active" }] : []),
    write: async (i) => void (await (await import("../lib/audit-store")).recordAudit({ at: i.at, actorEmail: i.actorEmail, actorRole: i.actorRole, ownerEmail: i.ownerEmail, entityId: i.entityId, action: "login", moduleIds: "", summary: "angemeldet · " + i.kind })),
  };
  await recordLogin({ email: OWNER, kind: "link", at: "2026-12-13T10:05:00.000Z" }, realDepsStore);
  await recordLogin({ email: MEMBER, kind: "code", at: "2026-12-12T08:30:00.000Z" }, realDepsStore);
  await recordLogin({ email: OWNER, kind: "link", at: "2026-12-10T08:30:00.000Z" }, realDepsStore);
  const stored = (await listAuditForEntity(FIRM)).filter((e) => e.actorEmail !== CASE_OWNER);
  ok(stored.length === 3 && stored.every((e) => e.action === "login"), "drei Anmelde-Ereignisse gespeichert und ausgeliefert");
  ok(stored.some((e) => e.summary === "angemeldet · code" && e.actorEmail === MEMBER), "Art und E-Mail gespeichert");
  const items = stored.map(toAuditListItem);
  ok(items[0]!.when === "13.12.2026 11:05", "Zeit in Berliner Zeit (10:05 UTC = 11:05)");
  ok(items.every((i) => i.login === true && i.line === "angemeldet"), "Listeneintrag: angemeldet, Art nicht angezeigt");

  const html = renderToStaticMarkup(createElement(Aenderungen, { entityId: FIRM, firmName: "Testfirma", entries: [...items, toAuditListItem(ev({ at: "2026-12-11T09:00:00.000Z" }))], nextOffset: null, unavailable: false }));
  ok(html.includes(`13.12.2026 11:05 · ${OWNER} · angemeldet`), "Verlauf: „TT.MM.JJJJ HH:MM · Mail · angemeldet“");
  ok(html.includes("Entwurf gespeichert"), "bestehende Einträge bleiben");
  ok(!html.includes("angemeldet · "), "Art steht nicht im Verlauf");

  // Mitwirkenden-Karte
  const last = lastLoginByActor(stored);
  ok(last.get(OWNER) === "13.12.2026 11:05" && last.get(MEMBER) === "12.12.2026 09:30", "letzte Anmeldung je Person");
  ok(lastLoginText(undefined) === "noch nicht angemeldet" && lastLoginText("01.01.2026 10:00") === "zuletzt angemeldet: 01.01.2026 10:00", "Texte der Karte");
  const dash = (lastLogin?: ReadonlyMap<string, string>) =>
    renderToStaticMarkup(createElement(AccountDashboard, {
      entityId: FIRM, firmName: "Testfirma", writesOpen: true, bookingHref: "",
      board: { module: [], teile: [], filterCounts: {}, metrics: {} } as never,
      next: { title: "", text: "", href: "", action: "" },
      mitwirkende: { ownerEmail: OWNER, ownerName: "", members: [{ membershipId: "m1", memberEmail: MEMBER, status: "active", moduleIds: [] }, { membershipId: "m2", memberEmail: "neu@firma.example", status: "pending", moduleIds: [] }], activity: new Map(), lastLogin, inviteHref: "" },
    } as never));
  let card = "";
  try {
    card = dash(last);
  } catch (error) {
    console.log("render übersprungen:", (error as Error).message.slice(0, 120));
  }
  if (card) {
    ok(card.includes("zuletzt angemeldet: 13.12.2026 11:05") && card.includes("zuletzt angemeldet: 12.12.2026 09:30"), "Karte: zuletzt angemeldet je Person");
    ok(card.includes("noch nicht angemeldet"), "Karte: noch nicht angemeldet");
  } else {
    ok(false, "Karte konnte nicht gerendert werden");
  }

  console.log("\ncheck-login-verlauf: alle Prüfungen bestanden");
}

main().finally(() => unseedFirm()).catch((error) => {
  console.error(error);
  process.exit(1);
});
