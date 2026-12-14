/**
 * „Nicht relevant“: Korrekturen nach der Fachprüfung vom 14.12.2026 (F-F1 bis F-F6, F-S1, Beschriftung).
 * Erfundene Testkonten und Mustermandanten, Sheets-Stub, Entwurf im Speicher. Kein Netz, keine Mail.
 *
 *   npm run check:nicht-relevant-fixes
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { putIntakeDraft, type DraftWriteIo } from "../app/api/intake/draft/route";
import { submitIntake, type IntakeIo } from "../app/api/intake/route";
import { postModulRelevanz } from "../app/api/intake/modul-relevanz/route";
import { buildDashboard } from "../lib/account-dashboard";
import { AUDIT_SHEET_COLUMNS } from "../lib/audit-log";
import { SESSION_COOKIE, createSessionToken } from "../lib/auth";
import { ENTITY_SHEET_COLUMNS, emptyEntity, entitySheetValues } from "../lib/entities";
import { clearEntityOwnerCache, sessionOwnsEntity } from "../lib/entity-owner-cache";
import { renderGesamtChapters } from "../lib/gesamt-document";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { normalizeDraftKey } from "../lib/intake-draft-shared";
import { INTAKE_REVIEW } from "../lib/intake-questions";
import { DASH_ABSENDEN_LABEL } from "../lib/abschluss-schritt";
import { clearMembershipReadCache, findActiveMembership } from "../lib/membership-store";
import { MODULE } from "../lib/module/katalog";
import { getGesamtMuster } from "../lib/module-muster";
import {
  NICHT_RELEVANT_BESTAETIGEN,
  NICHT_RELEVANT_GRUNDMODUL,
  NICHT_RELEVANT_GRUND_FEHLT,
  NICHT_RELEVANT_GRUND_MAX,
  NICHT_RELEVANT_SPERRE_CHECK,
  NICHT_RELEVANT_SPERRE_STAMMDATEN,
  NICHT_RELEVANT_WARNUNG_ANGABEN,
  bereinigeGrund,
  nichtRelevantAbwaehlbar,
  nimmNichtRelevantZurueck,
  setzeNichtRelevant,
} from "../lib/module/nicht-relevant";
import {
  effectiveModulStatus,
  ensureGesamt,
  modulZustand,
  nichtRelevantSperre,
  setCheckAntwort,
  setModulEintrag,
} from "../lib/module/status";
import { installSheetsHandler } from "../lib/sheets-client";
import { MEMBERSHIP_SHEET_COLUMNS } from "../lib/memberships";
import {
  clearAllSheetReadCaches,
  findDocumentById,
  findLatestDocumentByStripeSessionId,
  getEntity,
  listDocumentFamily,
} from "../lib/store";
import { emptyAnswers, emptySheetRow, type IntakeAnswers, type SheetRow } from "../lib/types";

for (const key of ["RESEND_API_KEY", "BLOB_READ_WRITE_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) delete process.env[key];
const lifecycle = process.env.npm_lifecycle_event ?? "";
if (!lifecycle.startsWith("check:") && lifecycle !== "prebuild" && lifecycle !== "build") {
  process.env.npm_lifecycle_event = "check:nicht-relevant-fixes";
}
process.env.VERCEL = "1";
process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "stub";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "stub@example.com";
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "stub";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const chapter = (answers: IntakeAnswers, id: string) => renderGesamtChapters(answers, "T").find((c) => c.id === id);
const banned = /\b(fertig|reicht|garantiert|Garantie|rechtssicher|GoBD-konform|prüfungssicher|Bestseller|Minute|Minuten)\b|(\bdu\b|\bdich\b|\bdein\b)/i;

/** Muster, in dem der Betriebs-Check das Thema des Moduls verneint (nichts sperrt „Nicht relevant“). */
function ohneSperre(answers: IntakeAnswers, modulId: string): IntakeAnswers {
  let next = clone(answers);
  const zustand = modulZustand(next);
  const modul = MODULE.find((m) => m.id === modulId)!;
  const keys = modulId === "m13" ? ["online", "retouren"] : modulId === "m12" ? ["personal", "zeiterfassung"] : modul.trigger ? [modul.trigger] : [];
  for (const key of keys) next = setCheckAntwort(next, key as never, "nein");
  const stamm = { ...(zustand.stammdaten ?? {}) } as Record<string, string>;
  for (const key of ["kasse", "warenwirtschaft", "lohn", "shop"]) delete stamm[key];
  next = { ...next, module: { ...modulZustand(next), stammdaten: stamm } };
  return next;
}

const gastro = getGesamtMuster("gastro")!.answers;
const dienst = getGesamtMuster("dienstleister")!.answers;

// ---- F-F1: Begründung bleibt im Kapitel stehen --------------------------------------------------
{
  const faelle: Array<[IntakeAnswers, string, string]> = [
    [gastro, "m08", "Keine Kasse, nur Kartenzahlung"],
    [gastro, "m13", "Wir haben keinen Shop"],
    [dienst, "m12", "Keine Lohnabrechnung im Haus, macht die Kanzlei"],
    [dienst, "m12", "Keine Mitarbeitenden"],
    [gastro, "m08", "Wir arbeiten ohne Bargeld"],
    [dienst, "m13", "Wir haben keinen Onlineshop"],
  ];
  for (const [muster, id, grund] of faelle) {
    const a = setzeNichtRelevant(ohneSperre(muster, id), id, grund);
    const body = chapter(a, "modul-" + id)?.body ?? "";
    ok(effectiveModulStatus(a, id).status === "nicht_relevant", id + ": Status nicht relevant (Betriebs-Check verneint)");
    ok(body.includes("Begründung: " + grund), "F-F1 " + id + ": Begründung im PDF-Kapitel: „" + grund + "“");
  }
}

// ---- F-F2: Sperre statt Widerspruch -----------------------------------------------------------
{
  const zuordnung: Array<[string, string[]]> = [
    ["m05", ["erechnung"]],
    ["m06", ["papier"]],
    ["m08", ["bargeld"]],
    ["m10", ["lager"]],
    ["m11", ["anlagen"]],
    ["m12", ["personal", "zeiterfassung"]],
    ["m13", ["online", "retouren"]],
    ["m14", ["branche"]],
  ];
  for (const [id, keys] of zuordnung) {
    for (const key of keys) {
      const ja = setCheckAntwort(ensureGesamt(emptyAnswers()), key as never, "ja");
      const nein = setCheckAntwort(ensureGesamt(emptyAnswers()), key as never, "nein");
      ok(nichtRelevantSperre(modulZustand(ja), id) === "check", "Sperre: Betriebs-Check „" + key + "“ = ja sperrt " + id);
      ok(nichtRelevantSperre(modulZustand(nein), id) === null, "keine Sperre: „" + key + "“ = nein, " + id + " abwählbar");
    }
  }
  const leer = ensureGesamt(emptyAnswers());
  const alleJa = ["bargeld", "lager", "personal", "zeiterfassung", "online", "retouren", "papier", "erechnung", "anlagen", "kanzlei", "branche", "zahlungsdienstleister"].reduce(
    (acc, key) => setCheckAntwort(acc, key as never, "ja"),
    leer,
  );
  for (const id of ["m02", "m03", "m04", "m07"]) {
    ok(nichtRelevantAbwaehlbar(id) && nichtRelevantSperre(modulZustand(alleJa), id) === null, "F-F6: " + id + " bleibt abwählbar (auch bei allen Betriebs-Check-Antworten „ja“)");
  }
  for (const id of MODULE.filter((m) => m.typ === "kern").map((m) => m.id)) {
    ok(nichtRelevantSperre(modulZustand(alleJa), id) === null && !nichtRelevantAbwaehlbar(id), "Grundmodul " + id + ": weiter nicht abwählbar");
  }
  for (const [id, key] of [["m08", "kasse"], ["m10", "warenwirtschaft"], ["m12", "lohn"], ["m13", "shop"]] as const) {
    const mit = { ...leer, module: { ...modulZustand(leer), stammdaten: { [key]: "System Beispiel" } } } as IntakeAnswers;
    const verneint = { ...leer, module: { ...modulZustand(leer), stammdaten: { [key]: "Keine Kasse" } } } as IntakeAnswers;
    ok(nichtRelevantSperre(modulZustand(mit), id) === "stammdaten", "Sperre: Stammdaten „" + key + "“ gefüllt sperrt " + id);
    ok(nichtRelevantSperre(modulZustand(verneint), id) === null, "keine Sperre: Stammdaten „" + key + "“ verneint (" + id + ")");
  }
  ok(NICHT_RELEVANT_SPERRE_CHECK === "Im Betriebs-Check ist dieser Bereich als zutreffend angegeben. Bitte passen Sie die Angabe dort an.", "Hinweistext der Sperre wörtlich");
  const versuch = setzeNichtRelevant(gastro, "m08", "Kein Kassensystem");
  ok(effectiveModulStatus(versuch, "m08").status === "tool", "Gastro-Muster: m08 bleibt „Im Tool beschreiben“ trotz Eintrag");
  ok(!(chapter(versuch, "modul-m08")?.body ?? "").includes("Dieser Bereich ist für das Unternehmen nicht einschlägig."), "Gastro-Muster: Kapitel 8 sagt nicht „nicht einschlägig“");
  ok(!renderGesamtChapters(versuch, "T").some((c) => c.body.includes("Dieser Bereich ist für das Unternehmen nicht einschlägig.")), "Gastro-Muster: kein Kapitel behauptet „nicht einschlägig“ neben den Kassenabläufen");
  const zeile = chapter(versuch, "vollstaendigkeit")!.body.split("\n").find((l) => l.startsWith("| 8 |")) ?? "";
  ok(!zeile.includes("Nicht relevant"), "Gastro-Muster: Vollständigkeitsübersicht zeigt m08 nicht als „Nicht relevant“");
  ok(effectiveModulStatus(ohneSperre(versuch, "m08"), "m08").status === "nicht_relevant", "Betriebs-Check verneint: der gespeicherte Eintrag gilt wieder");
  const dash = buildDashboard(gastro, { hrefFor: () => "" });
  const row = dash.module.find((m) => m.modul === "m08")!;
  ok(row.nichtRelevantSperre === NICHT_RELEVANT_SPERRE_CHECK && row.abwaehlbar, "Dashboard m08: Sperre mit Hinweis");
  ok(dash.module.find((m) => m.modul === "m03")!.nichtRelevantSperre === "", "Dashboard m03: keine Sperre");
  ok(dash.module.find((m) => m.modul === "m01")!.nichtRelevantSperre === "", "Dashboard m01: Grundmodul ohne Sperrtext");
}

// ---- F-F3: Pflichtgrund, Warnung, Rückgängig stellt die Angaben wieder her ----------------------
{
  ok(bereinigeGrund("###") === "" && bereinigeGrund("   ") === "" && bereinigeGrund("x") === "x", "Grund: nur Sonderzeichen oder Leerraum = leer, 1 Zeichen genügt");
  ok(bereinigeGrund("y".repeat(201)).length === NICHT_RELEVANT_GRUND_MAX, "Grund: höchstens 200 Zeichen");
  const ui = readFileSync("components/nicht-relevant-aktion.tsx", "utf8");
  ok(ui.includes("required") && ui.includes("disabled={pending || !text.trim()}") && ui.includes("NICHT_RELEVANT_GRUND_FEHLT"), "UI: Grund ist Pflicht (Knopf gesperrt ohne Text)");
  ok(ui.includes("NICHT_RELEVANT_WARNUNG_ANGABEN") && ui.includes("hatAngaben ? NICHT_RELEVANT_BESTAETIGEN"), "UI: Warnung und Bestätigung bei vorhandenen Angaben");
  ok(ui.includes('data-nicht-relevant="gesperrt"') && ui.includes("{sperre}"), "UI: Sperre zeigt den Hinweis statt der Aktion");
  ok(NICHT_RELEVANT_WARNUNG_ANGABEN === "In diesem Modul sind bereits Angaben vorhanden. Wenn Sie es als nicht relevant markieren, erscheinen diese Angaben nicht in der Dokumentation. Die Angaben bleiben gespeichert und sind über Rückgängig wieder verfügbar.", "Warntext wörtlich");
  for (const t of [NICHT_RELEVANT_WARNUNG_ANGABEN, NICHT_RELEVANT_GRUND_FEHLT, NICHT_RELEVANT_SPERRE_CHECK, NICHT_RELEVANT_SPERRE_STAMMDATEN, NICHT_RELEVANT_BESTAETIGEN]) {
    ok(!banned.test(t), "keine verbotenen Wörter: " + t.slice(0, 50));
  }
  const vorher = ohneSperre(gastro, "m10");
  const dashVorher = buildDashboard(vorher, { hrefFor: () => "" }).module.find((m) => m.modul === "m10")!;
  ok(dashVorher.hatAngaben && dashVorher.beantwortet > 0, "Dashboard: m10 mit Angaben meldet hatAngaben");
  const kapitelVorher = chapter(vorher, "modul-m10")!.body;
  const gesetzt = setzeNichtRelevant(vorher, "m10", "Kein eigenes Lager");
  ok(chapter(gesetzt, "modul-m10")!.body.includes("nicht einschlägig") && !chapter(gesetzt, "modul-m10")!.body.includes("Warenausgang"), "gesetzt: Angaben erscheinen nicht im Dokument");
  ok(JSON.stringify(gesetzt.katalog) === JSON.stringify(vorher.katalog), "gesetzt: Angaben bleiben im Entwurf gespeichert (katalog unverändert)");
  const zurueck = nimmNichtRelevantZurueck(gesetzt, "m10");
  ok(JSON.stringify(zurueck) === JSON.stringify(vorher), "Rückgängig: Entwurf identisch zum Stand davor");
  ok(chapter(zurueck, "modul-m10")!.body === kapitelVorher, "Rückgängig: Kapitel mit allen Angaben wieder da");
  ok(buildDashboard(zurueck, { hrefFor: () => "" }).module.find((m) => m.modul === "m10")!.beantwortet === dashVorher.beantwortet, "Rückgängig: Fortschritt wie vorher");
}

// ---- F-F4: Erklärung in der Vollständigkeitsübersicht -------------------------------------------
{
  const body = chapter(gastro, "vollstaendigkeit")!.body;
  ok(body.includes("„Nicht relevant“ bedeutet: Das Unternehmen hat diesen Bereich als für sich nicht einschlägig bezeichnet; die Begründung steht in der Spalte Angabe."), "F-F4: Einleitung erklärt „Nicht relevant“");
  ok(body.includes("| Nr. | Modul | Status | Angabe |"), "F-F4: Die Spalte heißt „Angabe“");
}

// ---- F-F5: Reinigung verändert den Sinn nicht ---------------------------------------------------
{
  ok(bereinigeGrund("Umsatz <22.000 € ab_2026") === "Umsatz <22.000 € ab_2026", "F-F5: „<“ und „_“ bleiben stehen");
  ok(bereinigeGrund("A **fett** [x] {y} | #z \u0060 \\ ~ ^") === "A fett x y z", "F-F5: Markdown-Zeichen weiter entfernt");
  const src = ["components/nicht-relevant-aktion.tsx", "components/account-modul-liste.tsx", "app/account/mitwirkung/[entityId]/page.tsx", "lib/pdf-markdown.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
  ok(!src.includes("dangerouslySetInnerHTML"), "F-F5: Anzeige und PDF setzen keinen Text als HTML");
  const a = setzeNichtRelevant(ohneSperre(dienst, "m13"), "m13", "Umsatz <22.000 € ab_2026");
  ok((chapter(a, "modul-m13")?.body ?? "").includes("Begründung: Umsatz <22.000 € ab_2026"), "F-F5: Zeichen erscheinen unverändert im PDF-Text");
}

// ---- Beschriftung ------------------------------------------------------------------------------
{
  ok(INTAKE_REVIEW.stepLabel === "Angaben prüfen und absenden" && DASH_ABSENDEN_LABEL === "Angaben prüfen und absenden", "Beschriftung: Schritt und Dashboard-Knopf einheitlich");
  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  ok(form.includes(": DASH_ABSENDEN_LABEL}") && !form.includes('"Fragebogen absenden"'), "Beschriftung: Knopf im Fragebogen „Angaben prüfen und absenden“");
}

// ---- Server: Pflichtgrund, Sperre, Entwurf-PUT, Absenden ------------------------------------------
const OWNER = "inhaber-nrf@example.com";
const ENT = "ent-nrf-1";
const KEY = normalizeDraftKey({ email: OWNER, entityId: ENT, modus: "gesamt" });
const grids = new Map<string, string[][]>();
function sliceRange(range: string): string[][] {
  const grid = grids.get(range.split("!")[0] ?? "") ?? [];
  if (/!A1:/.test(range) && !/!A2/.test(range)) return grid.slice(0, 1);
  return grid.slice(1);
}
installSheetsHandler(async ({ op, args }) => {
  const range = typeof args.range === "string" ? args.range : "";
  if (op === "spreadsheets.get") return { data: { sheets: [...grids.keys()].map((title) => ({ properties: { title, gridProperties: { columnCount: 40 } } })) } };
  if (op === "values.batchGet") return { data: { valueRanges: (args.ranges as string[]).map((item) => ({ values: sliceRange(item) })) } };
  if (op === "values.get") return { data: { values: sliceRange(range) } };
  return { data: {} };
});
grids.set("audit_log", [[...AUDIT_SHEET_COLUMNS]]);
grids.set("entities", [[...ENTITY_SHEET_COLUMNS], entitySheetValues({ ...emptyEntity(), entityId: ENT, userEmail: OWNER, name: "Test NRF GmbH", updatedAt: "2026-12-14T08:00:00.000Z" }, [...ENTITY_SHEET_COLUMNS])]);
grids.set("memberships", [[...MEMBERSHIP_SHEET_COLUMNS]]);
clearMembershipReadCache();
clearAllSheetReadCaches();
clearEntityOwnerCache();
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
const cookie = SESSION_COOKIE + "=" + createSessionToken(OWNER);
function seed(answers: IntakeAnswers): void {
  drafts.set(KEY, { draftKey: KEY, email: OWNER, stripeSessionId: "", documentId: "", entityId: ENT, step: 3, answers: clone(answers), revision: 4, updatedAt: "2026-12-14T08:00:00.000Z", updatedBy: OWNER });
}
function post(body: Record<string, unknown>): Request {
  return new Request("http://localhost/api/intake/modul-relevanz", {
    method: "POST",
    headers: { "content-type": "application/json", cookie, origin: "http://localhost", host: "localhost" },
    body: JSON.stringify({ draftKey: KEY, entityId: ENT, ...body }),
  });
}
async function put(answers: IntakeAnswers): Promise<Response> {
  const current = drafts.get(KEY)!;
  return putIntakeDraft(
    new Request("http://localhost/api/intake/draft", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ draftKey: KEY, entityId: ENT, email: OWNER, step: 3, answers, revision: (current.revision ?? 0) + 1, clientUpdatedAt: current.updatedAt }),
    }),
    io,
  );
}
const errorOf = async (res: Response) => ((await res.json()) as { error?: string }).error ?? "";
const stored = (id: string) => drafts.get(KEY)?.answers.module?.status?.[id];

async function submitHarness(): Promise<void> {
  const BUYER = "buyer-nrf@example.com";
  const SESSION = "cs_test_nicht_relevant_fixes";
  const rows: SheetRow[] = [];
  const intakeIo: IntakeIo = {
    findDocumentById: async () => null,
    listDocumentFamily: async () => [],
    findLatestDocumentByStripeSessionId: async () => null,
    listEntitiesByEmail: async () => [],
    getOwnedEntity: async () => null,
    findLatestStripeCustomerIdByEmail: async () => null,
    resolveCheckoutSession: async (sessionId) =>
      sessionId === SESSION ? { email: BUYER, company: "Test NRF GmbH", stripeSessionId: SESSION, stripeCustomerId: "cus_test_nrf", stub: false, entityId: "ent_nrf" } : { error: "invalid" as const },
    prepareDurableIntakeRow: async (row) => row,
    appendRecord: async (row) => {
      const storedRow = { ...emptySheetRow(), ...row };
      rows.push(storedRow);
      return { backend: "file", row: storedRow };
    },
    generatePdf: async (input) => ({ buffer: Buffer.from("%PDF-1.4\n"), documentId: input.documentId || "pdf", plan: { status: "ready", chapters: [], openItems: [], pdf: null } }),
    storePdf: async () => ({ url: "", pathname: "memory/a.pdf", backend: "file" as const }),
    sendDeliveryMail: async () => ({ stub: true, sent: false, action: "delivery" }),
    deliverLoginLink: async () => "stub" as const,
  };
  const submit = (answers: IntakeAnswers) =>
    submitIntake(
      new Request("http://localhost/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: SESSION_COOKIE + "=" + createSessionToken(BUYER) },
        body: JSON.stringify({ sessionId: SESSION, email: BUYER, company: "Test NRF GmbH", entityId: "ent_nrf", answers }),
      }),
      intakeIo,
    );
  const gut = ensureGesamt({ ...emptyAnswers(), branchen: ["Handel"], rechtsform: "GmbH", mitarbeitende: "3", gf: "Ada Beispiel", buchhaltung: "intern", it: "extern", steuerberater: "Kanzlei Nord" });
  const control = await submit(gut);
  ok(control.status === 200, "F-S1 Kontrolle: Absenden ohne „nicht relevant“ ist 200 (war " + control.status + ")");
  for (const id of ["m01", "m09", "m15", "m24"]) {
    const rowsBefore = rows.length;
    const res = await submit(setModulEintrag(gut, id, { status: "nicht_relevant", reason: "manipuliert" }));
    ok(res.status === 400 && (await errorOf(res)) === NICHT_RELEVANT_GRUNDMODUL && rows.length === rowsBefore, "F-S1: Absenden mit Grundmodul " + id + " „nicht relevant“: 400, nichts gespeichert");
  }
  const generator = renderGesamtChapters(setModulEintrag(gut, "m15", { status: "nicht_relevant", reason: "manipuliert" }), "T").find((c) => c.id === "modul-m15")?.body ?? "";
  ok(effectiveModulStatus(setModulEintrag(gut, "m15", { status: "nicht_relevant" }), "m15").status === "tool" && !generator.includes("nicht einschlägig"), "F-S1: auch der Generator ignoriert „nicht relevant“ bei einem Grundmodul");
  const regel = await submit(setModulEintrag(gut, "m03", { status: "nicht_relevant", reason: "Kein Einkauf" }));
  ok(regel.status === 200, "F-S1: Absenden mit abwählbarem Modul m03 bleibt möglich (200)");
}

async function main(): Promise<void> {
  seed(ensureGesamt(emptyAnswers()));
  for (const grund of [undefined, "", "   ", "###", 42]) {
    const res = await postModulRelevanz(post({ modulId: "m03", aktion: "setzen", ...(grund === undefined ? {} : { grund }) }), io);
    ok(res.status === 400 && (await errorOf(res)) === NICHT_RELEVANT_GRUND_FEHLT && !stored("m03"), "F-F3 Server: Grund " + JSON.stringify(grund) + " → 400, nichts gespeichert");
  }
  const r1 = await postModulRelevanz(post({ modulId: "m03", aktion: "setzen", grund: "z" }), io);
  ok(r1.status === 200 && stored("m03")?.reason === "z", "F-F3 Server: Grund mit 1 Zeichen → 200");
  const r2 = await postModulRelevanz(post({ modulId: "m03", aktion: "zuruecknehmen" }), io);
  ok(r2.status === 200 && !stored("m03"), "Rückgängig braucht keinen Grund");
  const r3 = await postModulRelevanz(post({ modulId: "m07", aktion: "setzen", grund: "Alles über die Kanzlei" }), io);
  ok(r3.status === 200 && stored("m07")?.status === "nicht_relevant", "F-F6: m07 bleibt mit Grund abwählbar");
  await postModulRelevanz(post({ modulId: "m07", aktion: "zuruecknehmen" }), io);

  {
    const basis = clone(drafts.get(KEY)!.answers);
    const res = await put(setModulEintrag(basis, "m03", { status: "nicht_relevant" }));
    ok(res.status === 400 && (await errorOf(res)) === NICHT_RELEVANT_GRUND_FEHLT && !stored("m03"), "F-F3 Entwurf-PUT: neuer Eintrag ohne Grund → 400");
    const res2 = await put(setModulEintrag(basis, "m03", { status: "nicht_relevant", reason: "Kein Einkauf" }));
    ok(res2.status === 200 && stored("m03")?.reason === "Kein Einkauf", "Entwurf-PUT: Eintrag mit Grund → 200");
  }

  seed(setCheckAntwort(ensureGesamt(emptyAnswers()), "bargeld", "ja"));
  {
    const res = await postModulRelevanz(post({ modulId: "m08", aktion: "setzen", grund: "Keine Kasse" }), io);
    ok(res.status === 400 && (await errorOf(res)) === NICHT_RELEVANT_SPERRE_CHECK && !stored("m08"), "F-F2 Server: Betriebs-Check Bargeld = ja → m08 setzen: 400 mit Hinweis");
    const direkt = setModulEintrag(clone(drafts.get(KEY)!.answers), "m08", { status: "nicht_relevant", reason: "Keine Kasse" });
    const res2 = await put(direkt);
    ok(res2.status === 400 && (await errorOf(res2)) === NICHT_RELEVANT_SPERRE_CHECK && !stored("m08"), "F-F2 Entwurf-PUT: m08 direkt als nicht relevant → 400");
    const frei = await postModulRelevanz(post({ modulId: "m10", aktion: "setzen", grund: "Kein Lager" }), io);
    ok(frei.status === 200, "F-F2 Server: m10 ohne Betriebs-Check „ja“ bleibt abwählbar");
  }
  {
    const stale = setCheckAntwort(drafts.get(KEY)!.answers, "lager", "ja");
    const res = await put(stale);
    ok(res.status === 200, "F-F2: veralteter Eintrag blockiert das Speichern nicht");
    ok(effectiveModulStatus(drafts.get(KEY)!.answers, "m10").status === "tool", "F-F2: Betriebs-Check später auf „ja“: m10 gilt wieder als „Im Tool beschreiben“");
  }
  {
    seed(ohneSperre(gastro, "m10"));
    const vorher = clone(drafts.get(KEY)!.answers);
    const s = await postModulRelevanz(post({ modulId: "m10", aktion: "setzen", grund: "Kein eigenes Lager" }), io);
    const u = await postModulRelevanz(post({ modulId: "m10", aktion: "zuruecknehmen" }), io);
    const nachher = drafts.get(KEY)!.answers;
    ok(s.status === 200 && u.status === 200 && JSON.stringify(nachher.katalog) === JSON.stringify(vorher.katalog) && JSON.stringify(nachher.module?.status) === JSON.stringify(vorher.module?.status), "F-F3 Server: setzen und Rückgängig: Angaben (katalog) und Modulstatus wie vorher");
  }

  await submitHarness();
  console.log("check-nicht-relevant-fixes: alles ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
