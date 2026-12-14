/**
 * „Nicht relevant“ je Modul (Philip 14.12.2026).
 * Setzen/Zurücknehmen über POST /api/intake/modul-relevanz (dieselbe Berechtigung wie Draft-PUT),
 * Grundmodule abgelehnt, Vorschau 403 im Proxy, Fortschritt zählt als erledigt, PDF-Satz mit/ohne
 * Grund, Grund bereinigt und begrenzt, keine Offenen Punkte, keine Migration.
 * Erfundene Testkonten, Sheets-Stub, Entwurf im Speicher. Kein Netz, keine Mail.
 *
 *   npm run check:nicht-relevant
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { putIntakeDraft, type DraftWriteIo } from "../app/api/intake/draft/route";
import { postModulRelevanz } from "../app/api/intake/modul-relevanz/route";
import { proxy } from "../proxy";
import { buildDashboard } from "../lib/account-dashboard";
import { accountDraftProgress } from "../lib/account-progress";
import { AUDIT_SHEET_COLUMNS } from "../lib/audit-log";
import { SESSION_COOKIE, createSessionToken } from "../lib/auth";
import { ENTITY_SHEET_COLUMNS, emptyEntity, entitySheetValues } from "../lib/entities";
import { clearEntityOwnerCache, sessionOwnsEntity } from "../lib/entity-owner-cache";
import { renderGesamtChapters } from "../lib/gesamt-document";
import { catalogOpenPoints } from "../lib/intake-catalog";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { normalizeDraftKey } from "../lib/intake-draft-shared";
import { reviewOpenItems } from "../lib/intake-offene-punkte";
import { clearMembershipReadCache, findActiveMembership } from "../lib/membership-store";
import { MEMBERSHIP_SHEET_COLUMNS, membershipSheetValues, type Membership } from "../lib/memberships";
import { MODULE } from "../lib/module/katalog";
import {
  GRUNDMODULE,
  NICHT_RELEVANT_GRUND_MAX,
  NICHT_RELEVANT_GRUNDMODUL,
  NICHT_RELEVANT_LABEL,
  NICHT_RELEVANT_SATZ,
  NICHT_RELEVANT_VORSCHAU,
  bereinigeGrund,
  nimmNichtRelevantZurueck,
  setzeNichtRelevant,
} from "../lib/module/nicht-relevant";
import { effectiveModulStatus, ensureGesamt, setModulEintrag, STATUS_LABEL, toolModules } from "../lib/module/status";
import { previewRequestAllowed } from "../lib/preview-guard";
import { installSheetsHandler } from "../lib/sheets-client";
import {
  clearAllSheetReadCaches,
  findDocumentById,
  findLatestDocumentByStripeSessionId,
  getEntity,
  listDocumentFamily,
} from "../lib/store";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";
import { offeneVorschlaegeAnzahl } from "../lib/vorschlag-status";

for (const key of ["RESEND_API_KEY", "BLOB_READ_WRITE_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) {
  delete process.env[key];
}
const lifecycle = process.env.npm_lifecycle_event ?? "";
if (!lifecycle.startsWith("check:") && lifecycle !== "prebuild" && lifecycle !== "build") {
  process.env.npm_lifecycle_event = "check:nicht-relevant";
}
process.env.VERCEL = "1";
process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "stub";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "stub@example.com";
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "stub";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const OWNER = "inhaber-nr@example.com";
const MEMBER = "mitwirkende-nr@example.com";
const STRANGER = "fremd-nr@example.com";
const ENT = "ent-nr-1";
const KEY = normalizeDraftKey({ email: OWNER, entityId: ENT, modus: "gesamt" });

// ---- 1) Grundmodule ------------------------------------------------------------------------
const kern = MODULE.filter((m) => m.typ === "kern").map((m) => m.id);
ok(GRUNDMODULE.includes("m01"), "m01 Stammdaten ist Grundmodul");
ok(JSON.stringify(GRUNDMODULE) === JSON.stringify(kern), "Grundmodule = alle Kernmodule: " + GRUNDMODULE.join(", "));
ok(!GRUNDMODULE.includes("m03") && !GRUNDMODULE.includes("m08"), "Regel- und Betriebsmodule sind abwählbar (z. B. m03, m08)");

// ---- 2) Grund bereinigt und begrenzt ---------------------------------------------------------
ok(bereinigeGrund("  Kein   Einkauf\n<script>alert(1)<\/script> **fett** | x ") === "Kein Einkauf <script>alert(1)</script> fett x", "Grund: Steuerzeichen und Markdown-Zeichen entfernt, Leerraum zusammengefasst („<“ bleibt, Ausgabe escaped)");
ok(bereinigeGrund("x".repeat(500)).length === NICHT_RELEVANT_GRUND_MAX, "Grund auf " + NICHT_RELEVANT_GRUND_MAX + " Zeichen begrenzt");
ok(bereinigeGrund(42) === "" && bereinigeGrund(undefined) === "", "Grund ohne Text: leer");

// ---- 3) Setzen / Zurücknehmen (rein) ----------------------------------------------------------
const base = ensureGesamt(emptyAnswers());
const derived = effectiveModulStatus(base, "m03").status;
let a = setzeNichtRelevant(base, "m03", "Kein Einkauf");
ok(effectiveModulStatus(a, "m03").status === "nicht_relevant" && effectiveModulStatus(a, "m03").reason === "Kein Einkauf", "gesetzt: Status nicht_relevant mit Grund");
ok(!toolModules(a).some((m) => m.id === "m03"), "nicht relevant: keine Fragen mehr (kein Tool-Modul)");
a = nimmNichtRelevantZurueck(a, "m03");
ok(effectiveModulStatus(a, "m03").status === derived && !a.module?.status?.m03, "zurückgenommen: abgeleiteter Status wie vorher, kein Eintrag");
let b = setModulEintrag(base, "m05", { status: "offen" });
b = nimmNichtRelevantZurueck(setzeNichtRelevant(b, "m05", ""), "m05");
ok(JSON.stringify(b.module?.status?.m05) === JSON.stringify({ status: "offen" }), "zurückgenommen: ausdrücklicher Status „später“ (offen) kommt zurück");
ok(STATUS_LABEL.nicht_relevant === NICHT_RELEVANT_LABEL && NICHT_RELEVANT_LABEL === "Nicht relevant", "eigener sichtbarer Status „Nicht relevant“");

// ---- 4) Fortschritt, Dashboard, Vorschläge -----------------------------------------------------
{
  const withImport: IntakeAnswers = JSON.parse(JSON.stringify(base));
  const before = buildDashboard(withImport, { hrefFor: () => "" });
  const set = setzeNichtRelevant(withImport, "m03", "Kein Einkauf");
  const after = buildDashboard(set, { hrefFor: () => "" });
  const row = after.module.find((m) => m.modul === "m03");
  ok(row?.nichtRelevant === true && row.kategorie === "abgeschlossen", "Dashboard: m03 „Nicht relevant“, zählt als abgeschlossen");
  ok(after.metrics.abgeschlossen === before.metrics.abgeschlossen + 1, "Fortschritt: abgeschlossen +1");
  ok(after.module.find((m) => m.modul === "m01")?.abwaehlbar === false && row?.abwaehlbar === true, "Dashboard: m01 nicht abwählbar, m03 abwählbar");
  ok(offeneVorschlaegeAnzahl(set) === offeneVorschlaegeAnzahl(withImport), "Zähler „Vorschläge offen“ unverändert");
  const p0 = accountDraftProgress(withImport, "gesamt");
  const p1 = accountDraftProgress(set, "gesamt");
  ok(p1.done === p0.done + 1, "Kontofortschritt: Modul zählt als erledigt (" + p0.done + "/" + p0.total + " → " + p1.done + "/" + p1.total + ")");
}

// ---- 5) PDF-Kapitel, Offene Punkte ----------------------------------------------------------
{
  const mit = setzeNichtRelevant(setModulEintrag(base, "m03", { status: "offen" }), "m03", "Kein Einkauf über Bestellungen");
  const ohne = setModulEintrag(base, "m03", { status: "nicht_relevant" });
  const chap = (x: IntakeAnswers) => renderGesamtChapters(x, "").find((c) => c.id === "modul-m03");
  const m = MODULE.find((x) => x.id === "m03")!;
  const head = "# " + m.nr + " " + m.titel;
  ok(chap(mit)?.body === head + "\n\n" + NICHT_RELEVANT_SATZ + "\n\nBegründung: Kein Einkauf über Bestellungen", "PDF mit Grund: nur Überschrift, neutraler Satz, „Begründung: …“");
  ok(!(chap(ohne)?.body ?? "").includes(NICHT_RELEVANT_SATZ), "PDF ohne Grund (Alteintrag): kein Satz „nicht einschlägig“ (N-2, siehe check:nicht-relevant-fixes)");
  ok(NICHT_RELEVANT_SATZ === "Dieser Bereich ist für das Unternehmen nicht einschlägig.", "Satz wörtlich wie beauftragt");
  ok(!catalogOpenPoints(mit).some((p) => p.id.includes("m03")), "keine Offenen Punkte für das Modul (vorher „später“)");
  ok(!reviewOpenItems(mit).some((item) => item.id.includes("m03")), "keine Offene-Punkte-Liste im Fragebogen für das Modul");
}

// ---- 6) Verbotene Wörter, Sie-Form -----------------------------------------------------------
{
  const src = readFileSync("lib/module/nicht-relevant.ts", "utf8") + readFileSync("components/nicht-relevant-aktion.tsx", "utf8");
  const texts = [NICHT_RELEVANT_SATZ, NICHT_RELEVANT_LABEL, NICHT_RELEVANT_VORSCHAU, NICHT_RELEVANT_GRUNDMODUL, STATUS_LABEL.nicht_relevant];
  const banned = /\b(fertig|reicht|garantiert|Garantie|rechtssicher|GoBD-konform|prüfungssicher|Bestseller|Minute|Minuten)\b|(\bdu\b|\bdich\b|\bdein\b)/i;
  for (const t of texts) ok(!banned.test(t), "keine verbotenen Wörter: " + t);
  ok(!banned.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "Quelltexte ohne verbotene Wörter");
  ok(NICHT_RELEVANT_VORSCHAU === "In der Vorschau nicht verfügbar.", "Vorschau-Hinweis wörtlich");
}

// ---- 7) Keine Migration ---------------------------------------------------------------------
{
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  };
  for (const d of ["app", "lib", "components"]) walk(d);
  const writers = files.filter((f) => /status:\s*"nicht_relevant"/.test(readFileSync(f, "utf8")));
  ok(JSON.stringify(writers.sort()) === JSON.stringify(["lib/module/nicht-relevant.ts"]), "nur lib/module/nicht-relevant.ts schreibt den Status (keine Migration, kein Admin-Pfad): " + writers.join(", "));
  const auto = files.filter((f) => !f.endsWith("nicht-relevant.ts") && /setzeNichtRelevant\(/.test(readFileSync(f, "utf8")));
  ok(JSON.stringify(auto) === JSON.stringify(["app/api/intake/modul-relevanz/route.ts"]), "setzeNichtRelevant nur in der Aktion (POST), nichts automatisch");
  const old = ensureGesamt(emptyAnswers());
  ok(MODULE.every((m) => effectiveModulStatus(old, m.id).status !== "nicht_relevant"), "bestehender Entwurf ohne Aktion: kein Modul nicht relevant");
}

// ---- 8) Vorschau: Proxy 403, UI deaktiviert --------------------------------------------------
{
  ok(!previewRequestAllowed("POST", "/api/intake/modul-relevanz"), "Vorschau-Sperre erlaubt den POST nicht");
  const res = proxy(new NextRequest("http://localhost/api/intake/modul-relevanz", { method: "POST", headers: { cookie: "gobd_preview=x", accept: "application/json" } }));
  ok(res.status === 403, "Vorschau: Server antwortet 403 (Proxy)");
  const ui = readFileSync("components/nicht-relevant-aktion.tsx", "utf8");
  ok(ui.includes("disabled>") && ui.includes("{NICHT_RELEVANT_VORSCHAU}") && ui.includes("if (previewReadOnly || pending) return;"), "Vorschau: Knopf deaktiviert mit Hinweis, kein fetch");
  const liste = readFileSync("components/account-modul-liste.tsx", "utf8");
  ok(liste.includes("<NichtRelevantAktion") && liste.includes("previewReadOnly={previewReadOnly}"), "Modulübersicht im Dashboard zeigt die Aktion");
  const page = readFileSync("app/account/page.tsx", "utf8");
  ok(page.includes("previewReadOnly={previewReadOnly}") && page.includes("relevanzDraftKey"), "Konto-Seite reicht Vorschau und Entwurf durch");
}

// ---- 9) Server: Berechtigung wie Draft-PUT ---------------------------------------------------
const grids = new Map<string, string[][]>();
function membership(moduleIds: string): Membership {
  const at = "2026-12-14T08:00:00.000Z";
  return {
    membershipId: "mem-nr-1", ownerEmail: OWNER, memberEmail: MEMBER, entityId: ENT, status: "active",
    moduleIds, tokenHash: "", invitedAt: at, acceptedAt: at, revokedAt: "", invitedBy: OWNER, updatedAt: at,
  };
}
function sliceRange(range: string): string[][] {
  const grid = grids.get(range.split("!")[0] ?? "") ?? [];
  if (/!A1:/.test(range) && !/!A2/.test(range)) return grid.slice(0, 1);
  return grid.slice(1);
}
installSheetsHandler(async ({ op, args }) => {
  const range = typeof args.range === "string" ? args.range : "";
  if (op === "spreadsheets.get") {
    return { data: { sheets: [...grids.keys()].map((title) => ({ properties: { title, gridProperties: { columnCount: 40 } } })) } };
  }
  if (op === "values.batchGet") return { data: { valueRanges: (args.ranges as string[]).map((item) => ({ values: sliceRange(item) })) } };
  if (op === "values.get") return { data: { values: sliceRange(range) } };
  if (op === "values.append") {
    const body = args.requestBody as { values?: string[][] };
    grids.get(range.split("!")[0] ?? "")?.push(...(body.values ?? []));
  }
  return { data: {} };
});
function reset(moduleIds = "m03"): void {
  grids.set("audit_log", [[...AUDIT_SHEET_COLUMNS]]);
  const entity = { ...emptyEntity(), entityId: ENT, userEmail: OWNER, name: "Test Nicht-Relevant GmbH", updatedAt: "2026-12-14T08:00:00.000Z" };
  grids.set("entities", [[...ENTITY_SHEET_COLUMNS], entitySheetValues(entity, [...ENTITY_SHEET_COLUMNS])]);
  grids.set("memberships", [[...MEMBERSHIP_SHEET_COLUMNS], membershipSheetValues(membership(moduleIds))]);
  clearMembershipReadCache();
  clearAllSheetReadCaches();
  clearEntityOwnerCache();
}
const drafts = new Map<string, IntakeDraft>();
const io: DraftWriteIo = {
  loadIntakeDraft: async (key) => drafts.get(key) ?? null,
  saveIntakeDraft: async (draft) => {
    drafts.set(draft.draftKey, draft);
    return { backend: "file" };
  },
  clearIntakeDraft: async (key) => {
    drafts.delete(key);
  },
  rememberOpenDraft: async () => true,
  forgetOpenDraft: async () => {},
  lookup: { findDocumentById, listDocumentFamily, findLatestDocumentByStripeSessionId },
  resolveCheckout: async () => ({ error: "invalid" as const }),
  findActiveMembership,
  sessionOwnsEntity: (entityId, email) => sessionOwnsEntity(entityId, email, getEntity),
};
function seed(): void {
  const answers = ensureGesamt(emptyAnswers());
  answers.katalog = { ...(answers.katalog ?? {}), A01: { status: "bestaetigt", values: { company: "Test Nicht-Relevant GmbH" } } };
  drafts.set(KEY, { draftKey: KEY, email: OWNER, stripeSessionId: "", documentId: "", entityId: ENT, step: 3, answers, revision: 4, updatedAt: "2026-12-14T08:00:00.000Z", updatedBy: OWNER });
}
const cookie = (email: string) => SESSION_COOKIE + "=" + createSessionToken(email);
function post(email: string, body: Record<string, unknown>): Request {
  return new Request("http://localhost/api/intake/modul-relevanz", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie(email), origin: "http://localhost", host: "localhost" },
    body: JSON.stringify({ draftKey: KEY, entityId: ENT, ...body }),
  });
}
const stored = (id: string) => drafts.get(KEY)?.answers.module?.status?.[id];

async function main(): Promise<void> {
  reset();
  seed();
  const r1 = await postModulRelevanz(post(OWNER, { modulId: "m03", aktion: "setzen", grund: "  Kein <b>Einkauf</b>\n" + "y".repeat(150) }), io);
  ok(r1.status === 200 && stored("m03")?.status === "nicht_relevant", "Inhaber: setzen 200, gespeichert im Modulstatus des Entwurfs");
  ok((stored("m03")?.reason ?? "").startsWith("Kein <b>Einkauf</b> y") && (stored("m03")?.reason ?? "").length === 170 && !(stored("m03")?.reason ?? "").includes("\n"), "Server: Grund bereinigt (Zeilenumbruch → Leerzeichen); über 200 Zeichen lehnt check:nicht-relevant-fixes ab (N-7)");
  ok((drafts.get(KEY)?.revision ?? 0) === 5 && drafts.get(KEY)?.step === 3, "Revision +1, Schritt unverändert");
  const r2 = await postModulRelevanz(post(OWNER, { modulId: "m03", aktion: "zuruecknehmen" }), io);
  ok(r2.status === 200 && !stored("m03"), "Inhaber: zurücknehmen 200, Eintrag entfernt");
  const r3 = await postModulRelevanz(post(OWNER, { modulId: "m01", aktion: "setzen" }), io);
  ok(r3.status === 400 && !stored("m01"), "Grundmodul m01: 400, nichts gespeichert");
  for (const id of ["m09", "m24"]) {
    const r = await postModulRelevanz(post(OWNER, { modulId: id, aktion: "setzen" }), io);
    ok(r.status === 400, "Grundmodul " + id + ": 400");
  }
  const r4 = await postModulRelevanz(post(OWNER, { modulId: "m99", aktion: "setzen" }), io);
  ok(r4.status === 400, "unbekanntes Modul: 400");

  // Draft-PUT mit Grundmodul nicht_relevant (am Endpunkt vorbei): 400
  {
    const answers = JSON.parse(JSON.stringify(drafts.get(KEY)!.answers)) as IntakeAnswers;
    answers.module!.status.m01 = { status: "nicht_relevant" };
    const res = await putIntakeDraft(new Request("http://localhost/api/intake/draft", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookie(OWNER) },
      body: JSON.stringify({ draftKey: KEY, entityId: ENT, email: OWNER, step: 3, answers, revision: 99 }),
    }), io);
    ok(res.status === 400 && !stored("m01"), "Draft-PUT mit Grundmodul „nicht relevant“: 400");
  }

  // Mitwirkende: nur zugewiesene Module
  reset("m03");
  const m1 = await postModulRelevanz(post(MEMBER, { modulId: "m03", aktion: "setzen", grund: "Nur Dienstleistung" }), io);
  ok(m1.status === 200 && stored("m03")?.status === "nicht_relevant", "Mitwirkende mit Freigabe m03: setzen 200");
  clearMembershipReadCache();
  const m2 = await postModulRelevanz(post(MEMBER, { modulId: "m03", aktion: "zuruecknehmen" }), io);
  ok(m2.status === 200 && !stored("m03"), "Mitwirkende mit Freigabe m03: zurücknehmen 200");
  clearMembershipReadCache();
  const m3 = await postModulRelevanz(post(MEMBER, { modulId: "m05", aktion: "setzen", grund: "Kein E-Rechnungs-Eingang" }), io);
  ok(m3.status === 403 && !stored("m05"), "Mitwirkende ohne Freigabe für m05: 403");
  clearMembershipReadCache();
  const s1 = await postModulRelevanz(post(STRANGER, { modulId: "m03", aktion: "setzen", grund: "Kein Einkauf" }), io);
  ok((s1.status === 403 || s1.status === 401) && !stored("m03"), "Fremde Person: " + s1.status + ", nichts gespeichert");
  const anon = await postModulRelevanz(new Request("http://localhost/api/intake/modul-relevanz", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ draftKey: KEY, entityId: ENT, modulId: "m03", aktion: "setzen" }) }), io);
  ok((anon.status === 401 || anon.status === 403) && !stored("m03"), "Ohne Anmeldung: " + anon.status);
  const cross = await postModulRelevanz(new Request("http://localhost/api/intake/modul-relevanz", { method: "POST", headers: { "content-type": "application/json", cookie: cookie(OWNER), origin: "https://evil.example" }, body: JSON.stringify({ draftKey: KEY, entityId: ENT, modulId: "m03", aktion: "setzen" }) }), io);
  ok(cross.status === 403, "fremde Origin: 403");
  console.log("check-nicht-relevant: alles ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
