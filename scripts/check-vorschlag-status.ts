/**
 * Vorschlag-Status der Fragebogen-Antworten: Standard bestätigt, Vorschlag bis zur
 * Änderung oder zu „Übernehmen“, „Alle Vorschläge übernehmen“ je Modul, Zähler im
 * Konto, Sperre von Erzeugen/Absenden (Bibliothek und POST /api/intake).
 * Synthetische Daten, kein Netz, kein Sheet, kein Blob.
 *
 *   npx tsx scripts/check-vorschlag-status.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountDashboard } from "../components/account-dashboard";
import { AccountModulListe } from "../components/account-modul-liste";
import { submitIntake, type IntakeIo } from "../app/api/intake/route";
import { buildDashboard } from "../lib/account-dashboard";
import { computeAngabenVorschlag, listAngabenVorschlaege } from "../lib/angaben-vorschlaege";
import { SESSION_COOKIE, createSessionToken } from "../lib/auth";
import { forgetCheckoutSessionGrant } from "../lib/checkout-session-grant";
import { applyAnswerFieldChange } from "../lib/intake-field-change";
import { setVorschlagFieldOk, setCatalogStatus } from "../lib/intake-catalog";
import { applyVorlageVorschlaege, ensureGesamt } from "../lib/module/status";
import { fieldIsUnconfirmedSuggestion } from "../lib/modul-verstaendnis";
import { planPrefillImport } from "../lib/vorschlag-import";
import { emptyAnswers, emptySheetRow, type IntakeAnswers, type SheetRow } from "../lib/types";
import {
  feldStatus,
  offeneVorschlaege,
  offeneVorschlaegeAnzahl,
  uebernehmeAlleVorschlaege,
  vorschlaegeOffenText,
  vorschlagSperre,
  VORSCHLAG_ALLE_UEBERNEHMEN,
  VORSCHLAG_LABEL,
  VORSCHLAG_UEBERNEHMEN,
} from "../lib/vorschlag-status";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const BASE = ensureGesamt(emptyAnswers());
const VORLAGE = {
  VK00: { verantwortlich: "Beispielperson A" },
  BA00: { verantwortlich: "Beispielperson B", vertretung: "Beispielperson C" },
};

/** Drei Vorschläge aus der Branchenvorlage (Modul 2 und Modul 7). */
const withVorlage = (): IntakeAnswers => applyVorlageVorschlaege(BASE, VORLAGE);

/** Dieselben drei Felder, aber per Admin-Import als Vorschlag gesetzt. */
const withSuggestions = (): IntakeAnswers =>
  planPrefillImport(BASE, [
    { feldId: "VK00.verantwortlich", wert: "Beispielperson A", status: "vorschlag" },
    { feldId: "BA00.verantwortlich", wert: "Beispielperson B", status: "vorschlag" },
    { feldId: "BA00.vertretung", wert: "Beispielperson C", status: "vorschlag" },
  ]).next;

function checkVorlage() {
  const v = withVorlage();
  ok(fieldIsUnconfirmedSuggestion(v.katalog?.VK00, "verantwortlich"), "Branchenvorlage: Feld ist weiter ein offener Vorlagenvorschlag");
  ok(v.katalog?.VK00?.vorschlagQuelle === undefined, "Branchenvorlage setzt keine Import-Quelle");
  ok(feldStatus(v.katalog?.VK00, "verantwortlich") === "bestaetigt", "Branchenvorlage: kein Vorschlag-Status im Sinne von #442");
  ok(offeneVorschlaegeAnzahl(v) === 0 && offeneVorschlaege(v).length === 0, "Vorschlag aus einer Branchenvorlage zählt nicht");
  ok(vorschlagSperre(v) === null, "Vorschlag aus einer Branchenvorlage sperrt nicht");
  ok(JSON.stringify(uebernehmeAlleVorschlaege(v, "m02")) === JSON.stringify(v), "Alle übernehmen lässt Branchenvorlagen unverändert");
  // Bearbeiten wie vor #442: Änderung nimmt die Bestätigung zurück, gleicher Wert lässt sie stehen.
  const confirmed = setVorschlagFieldOk(v, "VK00", "verantwortlich", true);
  const edited = applyAnswerFieldChange(confirmed, "VK00", "verantwortlich", "Beispielperson A, anders");
  ok(edited.katalog?.VK00?.vorschlagOk === undefined, "Branchenvorlage: Änderung nimmt die Bestätigung zurück wie bisher");
  const same = applyAnswerFieldChange(confirmed, "VK00", "verantwortlich", "Beispielperson A");
  ok(same.katalog?.VK00?.vorschlagOk?.includes("verantwortlich") === true, "Branchenvorlage: gleicher Wert lässt die Bestätigung stehen");
  const board = buildDashboard(v, { hrefFor: (id) => id });
  const liste = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: true }));
  const kopf = renderToStaticMarkup(createElement(AccountDashboard, { entityId: "e", firmName: "T", board, next: null, writesOpen: true, bookingHref: "", mitwirkende: null }));
  ok(!liste.includes("Vorschlag offen") && !kopf.includes("Vorschlag offen"), "Branchenvorlage: kein Zähler im Konto");
  // Gemischt: Vorlage in Modul 7, Import in Modul 2. Nur der Import zählt und sperrt.
  const mixed = planPrefillImport(withVorlage(), [{ feldId: "VK00.vertretung", wert: "Importiert", status: "vorschlag" }]).next;
  ok(offeneVorschlaegeAnzahl(mixed) === 1 && offeneVorschlaegeAnzahl(mixed, "m07") === 0, "gemischt: nur der importierte Vorschlag zählt");
  ok(vorschlagSperre(mixed)?.module.join(",") === "Modul 2", "gemischt: Sperre nennt nur das Modul mit Import");
}

async function checkVorlageServer() {
  const m = memoryIo();
  const res = await post(withVorlage(), m.io);
  ok(res.status === 200 && m.rows.length === 1 && m.pdfs() === 1, "Branchenvorlage: Absenden erzeugt PDF und Zeile wie bisher (got " + res.status + ")");
}

function checkStatus() {
  ok(feldStatus(undefined, "x") === "bestaetigt", "Antwort ohne Eintrag gilt als bestätigt");
  const plain = applyAnswerFieldChange(BASE, "VK00", "verantwortlich", "Eigene Angabe");
  ok(feldStatus(plain.katalog?.VK00, "verantwortlich") === "bestaetigt", "bestehende Antwort ohne Vorschlag: bestätigt, keine Migration");
  ok(offeneVorschlaege(plain).length === 0, "ohne Vorschläge nichts offen");

  const a = withSuggestions();
  ok(a.katalog?.VK00?.vorschlagQuelle?.verantwortlich === "import", "Import speichert die Quelle import");
  ok(feldStatus(a.katalog?.VK00, "verantwortlich") === "vorschlag", "vorausgefülltes Feld hat den Status Vorschlag");
  ok(feldStatus(a.katalog?.VK00, "vertretung") === "bestaetigt", "Feld ohne Vorschlag bleibt bestätigt");
  ok(offeneVorschlaegeAnzahl(a) === 3, "drei offene Vorschläge gezählt");

  const same = applyAnswerFieldChange(a, "VK00", "verantwortlich", "Beispielperson A");
  ok(feldStatus(same.katalog?.VK00, "verantwortlich") === "vorschlag", "derselbe Wert erneut geschrieben ändert nichts");

  const changed = applyAnswerFieldChange(a, "VK00", "verantwortlich", "Beispielperson A, Stellvertretung X");
  ok(feldStatus(changed.katalog?.VK00, "verantwortlich") === "bestaetigt", "Änderung durch den Nutzer bestätigt das Feld");
  const back = applyAnswerFieldChange(changed, "VK00", "verantwortlich", "Beispielperson A");
  ok(feldStatus(back.katalog?.VK00, "verantwortlich") === "bestaetigt", "zurück auf den Vorschlagswert bleibt bestätigt");
  const emptied = applyAnswerFieldChange(a, "VK00", "verantwortlich", "");
  ok(feldStatus(emptied.katalog?.VK00, "verantwortlich") === "bestaetigt", "bewusst geleertes Feld ist kein Vorschlag mehr");

  const taken = setVorschlagFieldOk(a, "VK00", "verantwortlich", true);
  ok(feldStatus(taken.katalog?.VK00, "verantwortlich") === "bestaetigt", "Übernehmen bestätigt das Feld");
  ok(taken.katalog?.VK00?.values?.verantwortlich === "Beispielperson A", "Übernehmen lässt den Wert unverändert");
  ok(offeneVorschlaegeAnzahl(taken) === 2, "andere Vorschläge bleiben offen");

  const m7 = uebernehmeAlleVorschlaege(a, "m07");
  ok(offeneVorschlaegeAnzahl(m7, "m07") === 0 && offeneVorschlaegeAnzahl(m7, "m02") === 1, "Alle übernehmen wirkt nur im eigenen Modul");
  ok(m7.katalog?.BA00?.values?.vertretung === "Beispielperson C", "Alle übernehmen ändert keine Werte");
  ok(offeneVorschlaegeAnzahl(uebernehmeAlleVorschlaege(m7, "m02")) === 0, "danach nichts mehr offen");
  ok(setCatalogStatus(a, "VK00", "bestaetigt").katalog?.VK00?.vorschlagOk === undefined, "Stand „bestätigt“ der Frage bestätigt keinen Vorschlag stillschweigend");
}

function checkTexts() {
  ok(vorschlaegeOffenText(0) === "", "Zähler bei 0 leer");
  ok(vorschlaegeOffenText(1) === "1 Vorschlag offen", "Zähler Singular");
  ok(vorschlaegeOffenText(2) === "2 Vorschläge offen", "Zähler Plural");
  const sperre = vorschlagSperre(withSuggestions());
  ok(sperre?.text === "Bitte prüfen Sie zuerst die offenen Vorschläge in: Modul 2, Modul 7.", "Sperre nennt die Module, aufsteigend");
  ok(vorschlagSperre(uebernehmeAlleVorschlaege(uebernehmeAlleVorschlaege(withSuggestions(), "m02"), "m07")) === null, "keine Sperre ohne offene Vorschläge");
  ok(vorschlagSperre(BASE) === null, "keine Sperre ohne Vorschläge");
  const excluded = setCatalogStatusModulNone(withSuggestions());
  ok(offeneVorschlaegeAnzahl(excluded, "m07") === 0, "Modul „nicht vorhanden“ zählt nicht");
  const all = [VORSCHLAG_LABEL, VORSCHLAG_UEBERNEHMEN, VORSCHLAG_ALLE_UEBERNEHMEN, sperre?.text ?? ""].join(" ");
  ok(!/fertig|reicht|garantiert|Garantie|rechtssicher|GoBD-konform|prüfungssicher|Bestseller|Minute/i.test(all), "keine verbotenen Wörter");
  ok(VORSCHLAG_LABEL === "Vorschlag – bitte bestätigen" && VORSCHLAG_UEBERNEHMEN === "Übernehmen", "Marke und Knopf wie vereinbart");
}

function setCatalogStatusModulNone(answers: IntakeAnswers): IntakeAnswers {
  return { ...answers, module: { ...answers.module!, status: { ...answers.module!.status, m07: { status: "nicht_vorhanden" } } } };
}

function checkAccount() {
  const a = withSuggestions();
  const board = buildDashboard(a, { hrefFor: (id) => `/fragebogen?modul=${id}` });
  ok(board.module.find((m) => m.modul === "m02")?.vorschlaege === 1, "Dashboard: Modul 2 hat 1 Vorschlag");
  ok(board.module.find((m) => m.modul === "m07")?.vorschlaege === 2, "Dashboard: Modul 7 hat 2 Vorschläge");
  const liste = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: true }));
  ok(liste.includes("1 Vorschlag offen") && liste.includes("2 Vorschläge offen"), "Modulliste zeigt „1 Vorschlag offen“ und „2 Vorschläge offen“");
  const kopf = renderToStaticMarkup(
    createElement(AccountDashboard, { entityId: "ent_test", firmName: "Testfirma", board, next: null, writesOpen: true, bookingHref: "", mitwirkende: null }),
  );
  ok(kopf.includes("3 Vorschläge offen"), "Kopf zeigt die Summe");
  const clean = buildDashboard(BASE, { hrefFor: (id) => id });
  const listeClean = renderToStaticMarkup(createElement(AccountModulListe, { teile: clean.teile, filterCounts: clean.filterCounts, writesOpen: true }));
  ok(!listeClean.includes("Vorschlag") && !renderToStaticMarkup(createElement(AccountDashboard, { entityId: "e", firmName: "T", board: clean, next: null, writesOpen: true, bookingHref: "", mitwirkende: null })).includes("Vorschlag"), "ohne Vorschläge kein Zähler");
}

function checkUiSource() {
  const ui = readFileSync("components/intake-questionnaire.tsx", "utf8");
  ok(ui.includes("VORSCHLAG_LABEL") && ui.includes("VORSCHLAG_UEBERNEHMEN") && ui.includes("VORSCHLAG_ALLE_UEBERNEHMEN"), "Fragebogen: Marke, Übernehmen, Alle übernehmen");
  ok(ui.includes("uebernehmeAlleVorschlaege(answers, modulId)"), "Alle übernehmen wirkt auf das Modul der Seite");
  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  ok(form.includes("vorschlagSperre(answers)") && form.includes("Boolean(offeneVorschlaege)"), "Absenden im Formular gesperrt mit Hinweis");
}

// --- Sperre serverseitig (POST /api/intake)
const BUYER = "vorschlag-buyer@example.com";
const SESSION = "cs_test_vorschlag_sperre";

function memoryIo() {
  const rows: SheetRow[] = [];
  let pdfs = 0;
  const io: IntakeIo = {
    findDocumentById: async (id) => rows.find((row) => row.documentId === id) ?? null,
    listDocumentFamily: async () => [],
    findLatestDocumentByStripeSessionId: async () => null,
    listEntitiesByEmail: async () => [],
    getOwnedEntity: async () => null,
    findLatestStripeCustomerIdByEmail: async () => null,
    resolveCheckoutSession: async (sessionId) =>
      sessionId === SESSION
        ? { email: BUYER, company: "Vorschlag Test GmbH", stripeSessionId: SESSION, stripeCustomerId: "cus_test_v", stub: false }
        : { error: "invalid" as const },
    prepareDurableIntakeRow: async (row) => row,
    appendRecord: async (row) => {
      const stored = { ...emptySheetRow(), ...row };
      rows.push(stored);
      return { backend: "file" as const, row: stored };
    },
    generatePdf: async (input) => {
      pdfs += 1;
      return { buffer: Buffer.from("%PDF-1.4\n"), documentId: input.documentId || "pdf", plan: { status: "ready", chapters: [], openItems: [], pdf: null } };
    },
    storePdf: async () => ({ url: "", pathname: "memory/v.pdf", backend: "file" as const }),
    sendDeliveryMail: async () => ({ stub: true, sent: false, action: "delivery" }),
    deliverLoginLink: async () => "stub",
  };
  return { io, rows, pdfs: () => pdfs };
}

async function post(answers: IntakeAnswers, io: IntakeIo) {
  const token = createSessionToken(BUYER);
  const request = new Request("http://localhost/api/intake", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${token}` },
    body: JSON.stringify({ sessionId: SESSION, email: BUYER, company: "Vorschlag Test GmbH", changedBy: BUYER, answers }),
  });
  const response = await submitIntake(request, io);
  return { status: response.status, json: (await response.json()) as { error?: string; code?: string; module?: string[] } };
}

async function checkServerLock() {
  const open = memoryIo();
  const denied = await post(withSuggestions(), open.io);
  ok(denied.status === 409 && denied.json.code === "vorschlaege_offen", `Server sperrt bei offenen Vorschlägen (got ${denied.status})`);
  ok(denied.json.error === "Bitte prüfen Sie zuerst die offenen Vorschläge in: Modul 2, Modul 7." && denied.json.module?.join(",") === "Modul 2,Modul 7", "Server nennt die betroffenen Module");
  ok(open.rows.length === 0 && open.pdfs() === 0, "gesperrt: keine Zeile, kein PDF");

  const confirmed = uebernehmeAlleVorschlaege(uebernehmeAlleVorschlaege(withSuggestions(), "m02"), "m07");
  const done = memoryIo();
  const allowed = await post(confirmed, done.io);
  ok(allowed.status === 200 && done.rows.length === 1 && done.pdfs() === 1, `bestätigt: Absenden erzeugt PDF und Zeile (got ${allowed.status} ${allowed.json.error ?? ""})`);

  const edited = memoryIo();
  const viaEdit = await post(
    applyAnswerFieldChange(
      applyAnswerFieldChange(
        applyAnswerFieldChange(withSuggestions(), "VK00", "verantwortlich", "Beispielperson A, geprüft"),
        "BA00",
        "verantwortlich",
        "Beispielperson B, geprüft",
      ),
      "BA00",
      "vertretung",
      "Beispielperson C, geprüft",
    ),
    edited.io,
  );
  ok(viaEdit.status === 200, "geänderte Felder gelten als bestätigt, Absenden möglich");
  const route = readFileSync("app/api/intake/route.ts", "utf8");
  ok(route.indexOf("vorschlagSperre(answers)") > 0 && route.indexOf("vorschlagSperre(answers)") < route.indexOf("io.prepareDurableIntakeRow("), "Sperre liegt vor dem Speichern und vor dem PDF");
}


/**
 * Beide Marker-Arten in einem Stub (wie M03/M24 im gemeldeten Fall):
 * importierte Vorschläge („Vorschlag – bitte bestätigen“, vorschlagQuelle=import) und
 * Karten „Vorschlag aus Ihren Angaben – bitte prüfen“ (berechnet, nicht gespeichert).
 * Gezählt werden überall nur die importierten Vorschläge.
 */
function checkBeideMarker() {
  const base = ensureGesamt(emptyAnswers());
  const status: Record<string, unknown> = {};
  for (let i = 1; i <= 24; i++) {
    const id = "m" + String(i).padStart(2, "0");
    status[id] = id === "m08" ? { status: "extern", ref: "Bestehende Dokumentation (synthetisch)" } : { status: "tool" };
  }
  const start: IntakeAnswers = {
    ...base,
    module: { ...base.module!, status: status as never, stammdaten: { gf: "Geschäftsführung", buchhaltung: "Buchhaltung", archiv: "Server" } as never },
  };
  const a = planPrefillImport(start, [
    { feldId: "C01.kanaele", wert: ["Post/Papier", "E-Mail-PDF"], status: "vorschlag" },
    { feldId: "C02.wer", wert: "Buchhaltung", status: "vorschlag" },
    { feldId: "E03.pruefer", wert: "Buchhaltung", status: "vorschlag" },
    { feldId: "I01.pfleger", wert: "Buchhaltung", status: "vorschlag" },
    { feldId: "I01.ausloeser", wert: "Eine neue Fassung wird bei Änderungen angelegt.", status: "vorschlag" },
    { feldId: "PF01.turnus", wert: "jährlich", status: "vorschlag" },
    { feldId: "PF01.wer", wert: "Geschäftsführung", status: "vorschlag" },
    { feldId: "PF03.ablauf", wert: "Jährlicher Abgleich.", status: "vorschlag" },
  ]).next;
  const angaben = listAngabenVorschlaege(a);
  ok(angaben.some((v) => v.questionId === "I05" && v.fieldKey === "speicherortHistorie"), "Stub: Karte „aus Ihren Angaben“ in Modul 24 (I05) vorhanden");
  ok(angaben.some((v) => v.questionId === "C02" && v.fieldKey === "wer") === false, "Stub: C02.wer ist gefüllt, die Karte erscheint dort nur, wenn die sichtbare Eingabe leer ist");
  ok(computeAngabenVorschlag(a, "C02", "wer", "") !== null, "Stub: Karte „aus Ihren Angaben“ an C02.wer (Modul 3) bei leerer sichtbarer Eingabe");
  const imports = offeneVorschlaege(a);
  const importKeys = imports.flatMap((item) => item.keys.map((k) => item.questionId + "." + k)).sort();
  ok(importKeys.length === 8, "Stub: 8 importierte Vorschläge (" + importKeys.join(", ") + ")");
  ok(offeneVorschlaegeAnzahl(a) === 8, "Gesamtzähler zählt nur die 8 importierten Vorschläge, keine Karte „aus Ihren Angaben“");
  ok(offeneVorschlaegeAnzahl(a, "m03") === 3 && offeneVorschlaegeAnzahl(a, "m24") === 5, "Modulzähler: m03 = 3, m24 = 5 (nur Import)");
  const board = buildDashboard(a, { hrefFor: (id) => id });
  const perModul = Object.fromEntries(board.module.map((m) => [m.modul, m.vorschlaege]));
  ok(perModul.m03 === 3 && perModul.m24 === 5, "Dashboard-Daten: m03 = 3, m24 = 5");
  const summe = board.module.reduce((sum, m) => sum + m.vorschlaege, 0);
  ok(summe === 8, "Summe der Modulzeilen = 8");
  const liste = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: true }));
  const kopf = renderToStaticMarkup(createElement(AccountDashboard, { entityId: "e", firmName: "T", board, next: null, writesOpen: true, bookingHref: "", mitwirkende: null }));
  ok(kopf.includes('data-vorschlaege-offen="8"') || liste.includes('data-vorschlaege-offen="8"'), "Firmenkarte/Dashboard zeigt 8 Vorschläge offen");
  ok(liste.includes('data-vorschlaege-offen="5"') && liste.includes('data-vorschlaege-offen="3"'), "Modulzeilen zeigen 3 und 5");
  const ohneImport = board.module.filter((m) => !["m03", "m24"].includes(m.modul));
  ok(ohneImport.every((m) => m.vorschlaege === 0), "Module nur mit Karten „aus Ihren Angaben“ (z. B. m01, m04, m09) haben Zähler 0");
  // Nur Karten „aus Ihren Angaben“, kein Import: überall 0.
  const nurAngaben = { ...start };
  ok(listAngabenVorschlaege(nurAngaben).length > 0 && offeneVorschlaegeAnzahl(nurAngaben) === 0, "ohne Import, nur Karten „aus Ihren Angaben“: Zähler 0");
  const boardNur = buildDashboard(nurAngaben, { hrefFor: (id) => id });
  const listeNur = renderToStaticMarkup(createElement(AccountModulListe, { teile: boardNur.teile, filterCounts: boardNur.filterCounts, writesOpen: true }));
  ok(!listeNur.includes("Vorschlag offen") && boardNur.module.every((m) => m.vorschlaege === 0), "ohne Import: keine Modulzeile zeigt einen Zähler");
}

async function main() {
  const savedBlob = process.env.BLOB_READ_WRITE_TOKEN;
  const savedSecret = process.env.MAGIC_LINK_SECRET;
  const sheets = ["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY", "GOOGLE_SHEETS_SPREADSHEET_ID"] as const;
  const savedSheets = Object.fromEntries(sheets.map((key) => [key, process.env[key]]));
  delete process.env.BLOB_READ_WRITE_TOKEN;
  for (const key of sheets) delete process.env[key];
  if (!process.env.MAGIC_LINK_SECRET?.trim()) process.env.MAGIC_LINK_SECRET = "check-vorschlag-status-offline-secret";
  try {
    checkVorlage();
    checkBeideMarker();
    checkStatus();
    checkTexts();
    checkAccount();
    checkUiSource();
    await checkVorlageServer();
    await checkServerLock();
    console.log("check-vorschlag-status: green");
  } finally {
    await forgetCheckoutSessionGrant(SESSION).catch(() => undefined);
    if (savedBlob === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = savedBlob;
    if (savedSecret === undefined) delete process.env.MAGIC_LINK_SECRET;
    else process.env.MAGIC_LINK_SECRET = savedSecret;
    for (const key of sheets) {
      const value = savedSheets[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

void main();
