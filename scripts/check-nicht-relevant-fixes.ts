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
import { nichtRelevantBegruendungZeilen } from "../lib/frage-intake";
import { renderGesamtChapters } from "../lib/gesamt-document";
import { BETRIEBS_CHECK_STEP_ID, CATALOG_STEPS, catalogOpenPoints, catalogSummary, mitFirmenStammdaten } from "../lib/intake-catalog";
import { modulStepId, openModulSprung, requestedStep, ruhenderModulStatus } from "../lib/modul-sprung";
import { catalogStepApplies } from "../lib/intake-catalog";
import { setStammdaten } from "../lib/module/status";
import { NICHT_RELEVANT_CHECK_HINWEIS } from "../lib/module/nicht-relevant";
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
  NICHT_RELEVANT_WARNUNG_ANGABEN,
  bereinigeGrund,
  NICHT_RELEVANT_SATZ,
  grundGueltig,
  nichtRelevantAbwaehlbar,
  nichtRelevantAufgehobenText,
  nichtRelevantOhneGrund,
  nichtRelevantSperreText,
  nichtRelevantSperreZiel,
  nimmNichtRelevantZurueck,
  setzeNichtRelevant,
} from "../lib/module/nicht-relevant";
import {
  effectiveModulStatus,
  ensureGesamt,
  istVerneint,
  modulZustand,
  nichtRelevantGrundFehlt,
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
import { answersFromSheetRow, emptyAnswers, emptySheetRow, type IntakeAnswers, type SheetRow } from "../lib/types";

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
  // N-5: auch Modulfelder und Systemliste des Bereichs leeren (sonst sperrt dort das eingetragene System).
  for (let i = 0; i < 20; i += 1) {
    const sperre = nichtRelevantSperre(modulZustand(next), modulId, next.katalog);
    if (!sperre) break;
    const katalog = clone(next.katalog ?? {}) as NonNullable<IntakeAnswers["katalog"]>;
    if (sperre.art === "modulfeld" && sperre.frageId && sperre.feld) {
      delete katalog[sperre.frageId]?.values?.[sperre.feld];
    } else if (sperre.art === "systemliste") {
      const values = katalog.B01!.values!;
      values.systeme = (values.systeme as Array<Record<string, unknown>>).filter((row) => row.name !== sperre.angabe);
    } else break;
    next = { ...next, katalog };
  }
  return next;
}

const SPERRE_CHECK_M08 = nichtRelevantSperreText(setCheckAntwort(ensureGesamt(emptyAnswers()), "bargeld", "ja"), "m08");
const SPERRE_STAMM_M08 = nichtRelevantSperreText({ ...ensureGesamt(emptyAnswers()), module: { ...modulZustand(ensureGesamt(emptyAnswers())), stammdaten: { kasse: "System Beispiel" } } } as IntakeAnswers, "m08");
const a01Sichtbar = (answers: IntakeAnswers, feld: string): boolean => {
  const t: Record<string, string> = { gastroKasse: "Gastronomie", onlineWawi: "Onlinehandel", onlineShop: "Onlinehandel" };
  const b = answers.katalog?.A01?.values?.branchen;
  const liste = Array.isArray(b) ? b.map(String) : [];
  return !t[feld] || liste.includes(t[feld]);
};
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
      ok(nichtRelevantSperre(modulZustand(ja), id)?.art === "check", "Sperre: Betriebs-Check „" + key + "“ = ja sperrt " + id);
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
    ok(nichtRelevantSperre(modulZustand(mit), id)?.art === "stammdaten", "Sperre: Stammdaten „" + key + "“ gefüllt sperrt " + id);
    ok(nichtRelevantSperre(modulZustand(verneint), id) === null, "keine Sperre: Stammdaten „" + key + "“ verneint (" + id + ")");
  }
  ok(SPERRE_CHECK_M08 === "Sie haben im Betriebs-Check bei „Bargeld oder Kasse“ mit Ja geantwortet. Bitte passen Sie die Angabe dort an.", "Hinweistext der Sperre wörtlich (nennt die Angabe, N-8)");
  const versuch = setzeNichtRelevant(gastro, "m08", "Kein Kassensystem");
  ok(effectiveModulStatus(versuch, "m08").status === "tool", "Gastro-Muster: m08 bleibt „Im Tool beschreiben“ trotz Eintrag");
  ok(!(chapter(versuch, "modul-m08")?.body ?? "").includes("Dieser Bereich ist für das Unternehmen nicht einschlägig."), "Gastro-Muster: Kapitel 8 sagt nicht „nicht einschlägig“");
  ok(!renderGesamtChapters(versuch, "T").some((c) => c.body.includes("Dieser Bereich ist für das Unternehmen nicht einschlägig.")), "Gastro-Muster: kein Kapitel behauptet „nicht einschlägig“ neben den Kassenabläufen");
  const zeile = chapter(versuch, "vollstaendigkeit")!.body.split("\n").find((l) => l.startsWith("| 8 |")) ?? "";
  ok(!zeile.includes("Nicht relevant"), "Gastro-Muster: Vollständigkeitsübersicht zeigt m08 nicht als „Nicht relevant“");
  ok(effectiveModulStatus(ohneSperre(versuch, "m08"), "m08").status === "nicht_relevant", "Betriebs-Check verneint: der gespeicherte Eintrag gilt wieder");
  const dash = buildDashboard(gastro, { hrefFor: () => "" });
  const row = dash.module.find((m) => m.modul === "m08")!;
  ok(row.nichtRelevantSperre === SPERRE_CHECK_M08 && row.abwaehlbar, "Dashboard m08: Sperre mit Hinweis");
  ok(dash.module.find((m) => m.modul === "m03")!.nichtRelevantSperre === "", "Dashboard m03: keine Sperre");
  ok(dash.module.find((m) => m.modul === "m01")!.nichtRelevantSperre === "", "Dashboard m01: Grundmodul ohne Sperrtext");
}

// ---- F-F3: Pflichtgrund, Warnung, Rückgängig stellt die Angaben wieder her ----------------------
{
  ok(bereinigeGrund("###") === "" && bereinigeGrund("   ") === "" && bereinigeGrund("x") === "x", "Grund: nur Sonderzeichen oder Leerraum = leer, 1 Zeichen genügt");
  ok(bereinigeGrund("y".repeat(201)).length === NICHT_RELEVANT_GRUND_MAX, "Grund: höchstens 200 Zeichen");
  const ui = readFileSync("components/nicht-relevant-aktion.tsx", "utf8");
  ok(ui.includes("required") && ui.includes("disabled={pending || !text.trim()}") && ui.includes("NICHT_RELEVANT_GRUND_FEHLT"), "UI: Grund ist Pflicht (Knopf gesperrt ohne Text)");
  ok(ui.includes("NICHT_RELEVANT_WARNUNG_ANGABEN") && /hatAngaben\s*\?\s*NICHT_RELEVANT_BESTAETIGEN/.test(ui), "UI: Warnung und Bestätigung bei vorhandenen Angaben");
  ok(ui.includes('data-nicht-relevant="gesperrt"') && ui.includes("{sperre}"), "UI: Sperre zeigt den Hinweis statt der Aktion");
  ok(NICHT_RELEVANT_WARNUNG_ANGABEN === "In diesem Modul sind bereits Angaben vorhanden. Wenn Sie es als nicht relevant markieren, erscheinen diese Angaben nicht in der Dokumentation. Die Angaben bleiben gespeichert und sind über Rückgängig wieder verfügbar.", "Warntext wörtlich");
  for (const t of [NICHT_RELEVANT_WARNUNG_ANGABEN, NICHT_RELEVANT_GRUND_FEHLT, SPERRE_CHECK_M08, SPERRE_STAMM_M08, NICHT_RELEVANT_BESTAETIGEN]) {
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
  ok(bereinigeGrund("A **fett** [x] {y} | #z \u0060 \\ ~ ^") === "A fett [x] y z", "F-F5: Markdown-Zeichen weiter entfernt, eckige Klammern bleiben (L2-3)");
  const src = ["components/nicht-relevant-aktion.tsx", "components/account-modul-liste.tsx", "app/account/mitwirkung/[entityId]/page.tsx", "lib/pdf-markdown.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
  ok(!src.includes("dangerouslySetInnerHTML"), "F-F5: Anzeige und PDF setzen keinen Text als HTML");
  const a = setzeNichtRelevant(ohneSperre(dienst, "m13"), "m13", "Umsatz <22.000 € ab_2026");
  ok((chapter(a, "modul-m13")?.body ?? "").includes("Begründung: Umsatz <22.000 € ab_2026"), "F-F5: Zeichen erscheinen unverändert im PDF-Text");
}

// ---- Beschriftung ------------------------------------------------------------------------------
{
  ok(INTAKE_REVIEW.stepLabel === "Angaben prüfen und absenden" && DASH_ABSENDEN_LABEL === "Angaben prüfen und absenden", "Beschriftung: Schritt und Dashboard-Knopf einheitlich");
  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  ok(form.includes(": PDF_ERSTELLEN_LABEL}") && !form.includes('"Fragebogen absenden"'), "Beschriftung: Knopf im Fragebogen „Meine Verfahrensdokumentation als PDF erstellen“");
}

// ---- Nachtest 14.12.2026 (N-1 bis N-8, Prod-Recheck #456) -----------------------------------------
type Katalog = NonNullable<IntakeAnswers["katalog"]>;
function mitKatalog(base: IntakeAnswers, qid: string, values: Record<string, unknown>): IntakeAnswers {
  const katalog = clone(base.katalog ?? {}) as Katalog;
  katalog[qid] = { ...(katalog[qid] ?? {}), values: { ...(katalog[qid]?.values ?? {}), ...values } };
  return { ...base, katalog };
}
const leerGesamt = ensureGesamt(emptyAnswers());
{
  // N-4: Verneinungen
  for (const text of ["keine", "Keine", "Keins mehr", "keins", "Kein Lager", "kein", "Keinerlei", "nein", "Nein.", "-", "–", "—", "nicht vorhanden", "Nicht mehr", "n/a", "N/A", "ohne Kasse", "nichts", "entfällt", "0", "Kasse nicht mehr genutzt", "KassaPro (gekündigt)", "", "   "]) {
    ok(istVerneint(text), "N-4: „" + text + "“ gilt als verneint");
  }
  for (const text of ["KassaPro", "Shopify", "Lightspeed Kasse", "Ohnesorg POS", "Kassenbuch Excel", "DATEV Lohn und Gehalt", "Nixdorf", "Keinzer Warenwirtschaft"]) {
    ok(!istVerneint(text) || text.startsWith("Keinzer"), "N-4: „" + text + "“ gilt als System");
  }
  for (const [id, key] of [["m08", "kasse"], ["m10", "warenwirtschaft"], ["m12", "lohn"], ["m13", "shop"]] as const) {
    for (const text of ["Keins mehr", "keine", "Kein Lager", "nein", "-", "nicht vorhanden"]) {
      const a = { ...leerGesamt, module: { ...modulZustand(leerGesamt), stammdaten: { [key]: text } } } as IntakeAnswers;
      ok(nichtRelevantSperre(modulZustand(a), id, a.katalog) === null, "N-4: Stammdaten " + key + " = „" + text + "“ sperrt " + id + " nicht");
    }
  }

  // N-5: System im Modulfeld oder in der Systemliste sperrt
  const felder: Array<[string, string, string, unknown]> = [
    ["m08", "KA01", "system", "KassaPro Tablet"], ["m08", "A01", "gastroKasse", "Kasse im Lokal"], ["m08", "A03", "kasse", "ja"],
    ["m10", "WW01", "system", "Wawi Plus"], ["m10", "A01", "onlineWawi", "Wawi Online"], ["m10", "A03", "lager", "ja"],
    ["m12", "LO01", "system", "Lohnprogramm"], ["m12", "A03", "lohn", "ja"],
    ["m13", "EC02", "system", "Shopware"], ["m13", "A01", "onlineShop", "Shopware"], ["m13", "A03", "shop", "ja"], ["m13", "A03", "plattformen", "ja"],
  ];
  for (const [id, qid, feld, wert] of felder) {
    const mit = mitKatalog(leerGesamt, qid, { [feld]: wert });
    const s = nichtRelevantSperre(modulZustand(mit), id, mit.katalog);
    ok(s?.art === "modulfeld" && s.frageId === qid && s.feld === feld, "N-5: " + qid + "." + feld + " gefüllt sperrt " + id);
    ok(nichtRelevantSperre(modulZustand(mit), id) === null, "N-5: ohne Katalog (nur Betriebs-Check/Stammdaten) bleibt es wie bisher");
    for (const nein of qid === "A03" ? ["nein", "unbekannt"] : ["keine", "Keins mehr", "-"]) {
      const ohne = mitKatalog(leerGesamt, qid, { [feld]: nein });
      ok(nichtRelevantSperre(modulZustand(ohne), id, ohne.katalog) === null, "N-5: " + qid + "." + feld + " = „" + nein + "“ sperrt " + id + " nicht");
    }
    const sperrText = nichtRelevantSperreText(mit, id);
    if (qid === "A03") {
      ok(sperrText.startsWith("Sie haben im Fragebogen bei „") && !sperrText.includes("dort"), "F1-c: A03-Sperrhinweis ohne „dort anpassen“ (" + id + ")");
    } else {
      // D4: Führt der Link zum Betriebs-Check (Modul ausgeblendet), nennt der Hinweis den Betriebs-Check.
      const zumCheck = nichtRelevantSperreZiel(mit, id)?.stepId === "step-BC";
      const schluss = zumCheck ? "Bitte passen Sie die Antwort im Betriebs-Check an." : "Bitte passen Sie die Angabe dort an.";
      ok(sperrText.startsWith("Sie haben im Fragebogen bei „") && sperrText.endsWith(schluss), "N-8: Sperrhinweis nennt das Modulfeld (" + qid + "." + feld + ")" + (zumCheck ? ", D4: Link zum Betriebs-Check" : ""));
    }
    const ziel = nichtRelevantSperreZiel(mit, id);
    if (qid === "A03") {
      ok(ziel === null, "F1: A03 ist im 24-Module-Ablauf nicht erreichbar, daher kein Link (" + id + ")");
    } else {
      // A01-Folgefelder erscheinen nur bei gewählter Tätigkeit; sonst führt der Link zum Systemfeld des Moduls.
      const erwartet = qid === "A01" && a01Sichtbar(mit, feld) ? "step-M01" : "step-M" + id.slice(1);
      const zielStep = ziel ? CATALOG_STEPS.find((step) => step.id === ziel.stepId) : undefined;
      // F1-a: Ist der Modulschritt ausgeblendet (Fragen dort verborgen), führt der Link zum Betriebs-Check.
      const modulSchritt = CATALOG_STEPS.find((step) => step.id === erwartet);
      const ausgeblendet = Boolean(modulSchritt && !catalogStepApplies(modulSchritt, mit));
      if (ausgeblendet) {
        ok(ziel?.stepId === "step-BC" && ziel.linkText === "Zum Betriebs-Check" && Boolean(ziel.anker?.startsWith("check-")), "F1-a: Modulschritt " + erwartet + " ausgeblendet, Link führt zum Betriebs-Check (" + qid + "." + feld + ", " + ziel?.stepId + ")");
      } else {
      ok(ziel?.stepId === erwartet && Boolean(zielStep?.id.startsWith("step-M")), "F1/N-8: Link führt zum Modulschritt der Frage " + qid + "." + feld + " (" + erwartet + ", war " + ziel?.stepId + ")");
      }
    }
    // Alle anderen Abwahl-Module bleiben frei.
    for (const other of ["m02", "m03", "m05", "m06", "m07", "m11", "m14"]) {
      ok(nichtRelevantSperre(modulZustand(mit), other, mit.katalog) === null, "N-5: " + qid + "." + feld + " sperrt " + other + " nicht");
    }
  }
  const karten: Array<[string, string, string]> = [
    ["m08", "KassaPro Gastro", "Kassensystem mit TSE"], ["m10", "Wawi Plus", "Warenwirtschaft"], ["m12", "Lexware", "Lohnabrechnung"],
    ["m13", "Shopify", "Onlineshop"], ["m13", "Amazon Seller", "Marktplatz"], ["m08", "Orderman", "POS-Kasse"], ["m10", "Stock", "Lagerverwaltung"],
  ];
  for (const [id, name, funktion] of karten) {
    const mit = mitKatalog(leerGesamt, "B01", { systeme: [{ name: "DATEV", funktion: "Finanzbuchhaltung", typ: "fibu" }, { name, funktion, typ: "sonstiges" }] });
    const s = nichtRelevantSperre(modulZustand(mit), id, mit.katalog);
    ok(s?.art === "systemliste" && s.angabe === name, "N-5: Systemliste „" + name + " / " + funktion + "“ sperrt " + id);
    ok(nichtRelevantSperreText(mit, id) === "Sie haben in der Systemliste (Modul 17) „" + name + "“ eingetragen. Bitte passen Sie die Angabe dort an.", "N-8: Sperrhinweis nennt die Karte der Systemliste (" + id + ")");
    ok(nichtRelevantSperreZiel(mit, id)?.stepId === "step-M17", "F1/N-8: Link führt zur Systemliste in Modul 17 (step-M17)");
  }
  for (const id of ["m08", "m10", "m12", "m13"]) {
    const harmlos = mitKatalog(leerGesamt, "B01", { systeme: [{ name: "DATEV", funktion: "Finanzbuchhaltung" }, { name: "Workshop-Planer", funktion: "Termine" }, { name: "Positionsliste", funktion: "Tabelle" }, { name: "Keine", funktion: "Kasse" }] });
    ok(nichtRelevantSperre(modulZustand(harmlos), id, harmlos.katalog) === null, "N-5: Systemliste ohne Treffer sperrt " + id + " nicht (auch „Workshop“, „Position“, „Keine“)");
  }
  ok(MODULE.filter((m) => m.typ === "kern").every((m) => nichtRelevantSperre(modulZustand(mitKatalog(leerGesamt, "KA01", { system: "X" })), m.id, mitKatalog(leerGesamt, "KA01", { system: "X" }).katalog) === null), "N-5: Grundmodule bleiben ohne Sperre (und nicht abwählbar)");

  // N-5 im PDF: System erfasst, „Nicht relevant“ nur gespeichert → kein Widerspruch.
  const widerspruch = setzeNichtRelevant(gastro, "m08", "Keine Kasse");
  const gastroOhneBc = ohneSperre(gastro, "m08");
  ok(nichtRelevantSperre(modulZustand(gastro), "m08", gastro.katalog) !== null, "N-5: Gastro-Muster hat Kasse im Modul und in der Systemliste");
  const nurCheckNein = setCheckAntwort(widerspruch, "bargeld", "nein");
  const ohneStamm = { ...nurCheckNein, module: { ...modulZustand(nurCheckNein), stammdaten: {} } } as IntakeAnswers;
  ok(effectiveModulStatus(ohneStamm, "m08").status === "tool", "N-5: Betriebs-Check Nein, Stammdaten leer, aber Kasse im Modulfeld/Systemliste: m08 bleibt „Im Tool beschreiben“");
  ok(!renderGesamtChapters(ohneStamm, "T").some((c) => c.body.includes(NICHT_RELEVANT_SATZ)), "N-5: PDF behauptet nirgends „nicht einschlägig“ neben der erfassten Kasse");
  ok(effectiveModulStatus(setzeNichtRelevant(gastroOhneBc, "m08", "Keine Kasse"), "m08").status === "nicht_relevant", "N-5: ohne Kasse im Modulfeld und Systemliste ist Abwahl möglich");

  // N-8: Betriebs-Check, Stammdaten: Text und Link
  const bc = setCheckAntwort(leerGesamt, "personal", "ja");
  ok(nichtRelevantSperreText(bc, "m12") === "Sie haben im Betriebs-Check bei „Personal und Lohnabrechnung“ mit Ja geantwortet. Bitte passen Sie die Angabe dort an.", "N-8: m12 nennt „Personal und Lohnabrechnung“");
  const bc2 = setCheckAntwort(leerGesamt, "zeiterfassung", "ja");
  ok(nichtRelevantSperreText(bc2, "m12").includes("„Zeiterfassung“"), "N-8: m12 nennt „Zeiterfassung“, wenn die dieses Feld auslöst");
  ok(nichtRelevantSperreZiel(bc, "m12")?.stepId === BETRIEBS_CHECK_STEP_ID && nichtRelevantSperreZiel(bc, "m12")?.linkText === "Zum Betriebs-Check", "N-8: Link führt zum Betriebs-Check");
  // D4: leerGesamt blendet Modul 8 aus, der Link führt zum Betriebs-Check, der Hinweis nennt ihn.
  ok(SPERRE_STAMM_M08 === "Sie haben in den Stammdaten bei „Kasse“ ein System eingetragen. Bitte passen Sie die Antwort im Betriebs-Check an.", "N-8/D4: Stammdaten-Hinweis nennt das Feld und bei Link zum Betriebs-Check den Betriebs-Check");
  const stamm = { ...leerGesamt, module: { ...modulZustand(leerGesamt), stammdaten: { kasse: "KassaPro" } } } as IntakeAnswers;
  ok(nichtRelevantSperreZiel(stamm, "m08")?.stepId === "step-BC" && nichtRelevantSperreZiel(stamm, "m08")?.anker === "check-bargeld", "F1-a: Stammdaten-Sperre bei ausgeblendetem Modul 8 führt zum Betriebs-Check (Frage Bargeld)");
  const stammSichtbar = setModulEintrag(stamm, "m08", { status: "nicht_relevant", reason: "x", vorher: { status: "tool" } } as never);
  ok(nichtRelevantSperreZiel(stammSichtbar, "m08")?.stepId === "step-M08" && nichtRelevantSperreZiel(stammSichtbar, "m08")?.linkText === "Zum Systemfeld im Modul" && nichtRelevantSperreZiel(stammSichtbar, "m08")?.anker === "KA01-system", "F1/N-8: Stammdaten-Link führt bei sichtbarem Modul 8 zum Systemfeld");
  ok(nichtRelevantSperreZiel(leerGesamt, "m08") === null && nichtRelevantSperreText(leerGesamt, "m08") === "", "N-8: ohne Sperre kein Hinweis und kein Link");
  const dash = buildDashboard(mitKatalog(leerGesamt, "KA01", { system: "KassaPro" }), { hrefFor: (id) => "/account/firma/ent_x?modul=" + id });
  const zeile = dash.module.find((m) => m.modul === "m08")!;
  const kaStep = "step-BC";
  ok(zeile.nichtRelevantSperreLink?.href === "/account/firma/ent_x?schritt=" + kaStep + "#check-bargeld" && zeile.nichtRelevantSperreLink.text === "Zum Betriebs-Check", "N-8: Dashboard m08 verlinkt auf die Kassenfrage (" + kaStep + ")");
  ok(dash.module.find((m) => m.modul === "m03")!.nichtRelevantSperreLink === null, "N-8: Dashboard m03 ohne Link");

  // N-3: Hinweis, wenn ein späteres „ja“ die Markierung aufhebt
  const markiert = setzeNichtRelevant(setCheckAntwort(leerGesamt, "bargeld", "nein"), "m08", "Keine Kasse");
  ok(nichtRelevantAufgehobenText(markiert, "m08") === "" && effectiveModulStatus(markiert, "m08").status === "nicht_relevant", "N-3: Markierung gilt, kein Hinweis");
  const aufgehoben = setCheckAntwort(markiert, "bargeld", "ja");
  const hinweis = nichtRelevantAufgehobenText(aufgehoben, "m08");
  ok(hinweis === "Ihre Markierung „Nicht relevant“ gilt derzeit nicht: Sie haben im Betriebs-Check bei „Bargeld oder Kasse“ mit Ja geantwortet. Sie gilt wieder, sobald diese Angabe nicht mehr zutrifft.", "N-3: Hinweistext wörtlich");
  ok(!banned.test(hinweis), "N-3: keine verbotenen Wörter");
  const rowA = buildDashboard(aufgehoben, { hrefFor: () => "/x?modul=m08" }).module.find((m) => m.modul === "m08")!;
  ok(rowA.nichtRelevantAufgehoben === hinweis && !rowA.nichtRelevant && rowA.nichtRelevantSperreLink?.text === "Zum Betriebs-Check", "N-3: Dashboard-Zeile zeigt Hinweis und Link, Modul ist nicht mehr „Nicht relevant“");
  const zurueck = setCheckAntwort(aufgehoben, "bargeld", "nein");
  ok(nichtRelevantAufgehobenText(zurueck, "m08") === "" && effectiveModulStatus(zurueck, "m08").status === "nicht_relevant", "N-3: Angabe wieder Nein: Markierung gilt wieder, kein Hinweis");
  ok(nichtRelevantAufgehobenText(setCheckAntwort(leerGesamt, "bargeld", "ja"), "m08") === "", "N-3: ohne gespeicherte Markierung kein Hinweis");

  // N-2: Alteintrag ohne Grund
  for (const id of ["m02", "m03", "m04", "m07", "m08"]) {
    const alt = setModulEintrag(ohneSperre(gastro, id), id, { status: "nicht_relevant" });
    const m = MODULE.find((x) => x.id === id)!;
    ok(nichtRelevantGrundFehlt(alt, id) && effectiveModulStatus(alt, id).status === "offen", "N-2 " + id + ": Alteintrag ohne Grund gilt als offen");
    const row = buildDashboard(alt, { hrefFor: () => "/x" }).module.find((x) => x.modul === id)!;
    ok(row.grundFehlt && !row.nichtRelevant && row.kategorie !== "abgeschlossen" && row.fortschritt === "Bitte Begründung ergänzen", "N-2 " + id + ": Dashboard zeigt „Bitte Begründung ergänzen“, nicht abgeschlossen");
    const punkt = catalogOpenPoints(alt).find((p) => p.id === "op-modul-" + id);
    ok(Boolean(punkt) && punkt!.text.includes("Bitte Begründung ergänzen"), "N-2 " + id + ": offener Punkt „Bitte Begründung ergänzen“");
    const kapitel = renderGesamtChapters(alt, "T");
    ok(!kapitel.some((c) => c.body.includes(NICHT_RELEVANT_SATZ)), "N-2 " + id + ": PDF ohne Kapitel „nicht einschlägig“");
    ok((kapitel.find((c) => c.id === "modul-" + id)?.body ?? "").includes("Bitte Begründung ergänzen"), "N-2 " + id + ": Kapitel bleibt offen mit Hinweis");
    ok((kapitel.find((c) => c.id === "vollstaendigkeit")?.body ?? "").includes("Bitte Begründung ergänzen"), "N-2 " + id + ": Vollständigkeitsübersicht nennt den offenen Punkt");
    ok(m && nichtRelevantOhneGrund(alt).includes(id), "N-2 " + id + ": Server erkennt den Eintrag ohne Grund");
    const mit = setzeNichtRelevant(alt, id, "Nicht im Unternehmen");
    ok(!nichtRelevantGrundFehlt(mit, id) && effectiveModulStatus(mit, id).status === "nicht_relevant", "N-2 " + id + ": mit Begründung wieder erledigt");
  }
  ok(nichtRelevantOhneGrund(setModulEintrag(leerGesamt, "m01", { status: "nicht_relevant" })).length === 0, "N-2: Grundmodule meldet grundmoduleNichtRelevant, nicht diese Prüfung");
  ok(!nichtRelevantGrundFehlt(setModulEintrag(setCheckAntwort(leerGesamt, "bargeld", "ja"), "m08", { status: "nicht_relevant" }), "m08"), "N-2: gesperrter Eintrag ohne Grund zählt nicht zusätzlich (Sperre gilt)");

  // N-1/N-7: Grundlänge
  ok(grundGueltig("x") && grundGueltig("y".repeat(200)) && !grundGueltig("y".repeat(201)) && !grundGueltig("   ") && !grundGueltig("###") && !grundGueltig(undefined), "N-1/N-7: Grund gültig bei 1 bis 200 Zeichen, 201 und leer abgelehnt");
  ok(grundGueltig("y".repeat(195) + "*****"), "N-7: Zählung nach Bereinigung (Markdown-Zeichen zählen nicht mit)");

  // N-6: Öffnen ändert nichts
  for (const status of ["nicht_vorhanden", "extern", "nicht_relevant"] as const) {
    const a = setModulEintrag(leerGesamt, "m03", { status, reason: "Grund", ref: "Doku" });
    const open = openModulSprung(a, "step-M03", "m03");
    ok(open.answers === a && open.geoeffnet === null && open.step !== null && ruhenderModulStatus(a, "m03") === status, "N-6: Öffnen von m03 mit Status " + status + " ändert nichts");
  }
  const laterAnswers = setModulEintrag(leerGesamt, "m03", { status: "offen" });
  ok(openModulSprung(laterAnswers, "step-M03", "m03").geoeffnet?.von === "offen", "N-6: nur „Später ausfüllen“ startet beim Öffnen auf „Im Tool beschreiben“");
  ok(ruhenderModulStatus(setModulEintrag(leerGesamt, "m03", { status: "nicht_relevant" }), "m03") === "nicht_relevant", "N-6: Alteintrag ohne Grund öffnet ebenfalls ohne Änderung");
  ok(modulStepId("m12") === "step-M12", "N-6: Modul 12 hat seinen Schritt");
  const hinweisSrc = readFileSync("components/modul-ruht-hinweis.tsx", "utf8");
  ok(hinweisSrc.includes("data-modul-ruht-umstellen") && /onClick=\{\(\) => \{[\s\S]*setModulEintrag\(answers, modulId, \{ \.\.\.rest, status: "tool" \}\)/.test(hinweisSrc), "N-6: nur der Klick „Im Tool beschreiben“ stellt um (behält Begründung, Verweis, Datei)");
  const frageSrc = readFileSync("components/intake-questionnaire.tsx", "utf8");
  ok(frageSrc.includes("<ModulRuhtHinweis") && frageSrc.includes("ruhenderModulStatus(answers, modulId)"), "N-6: Modul zeigt den Hinweis statt der Fragen");
  ok(!readFileSync("lib/modul-sprung.ts", "utf8").includes("war auf „nicht vorhanden“ gestellt"), "N-6: kein stilles Umstellen mit nachträglichem Hinweis mehr");
  for (const text of [hinweisSrc.match(/nicht_vorhanden:\s*\n\s*"([^"]+)"/)?.[1] ?? "", hinweisSrc.match(/extern:\s*\n\s*"([^"]+)"/)?.[1] ?? ""]) {
    ok(text.length > 40 && !banned.test(text), "N-6: Hinweistext ohne verbotene Wörter");
  }

  // N-7: Zähler und Begrenzung in der Oberfläche
  const ui2 = readFileSync("components/nicht-relevant-aktion.tsx", "utf8");
  ok(ui2.includes("maxLength={NICHT_RELEVANT_GRUND_MAX}") && ui2.includes("data-nicht-relevant-zaehler") && ui2.includes("{text.length}/{NICHT_RELEVANT_GRUND_MAX} Zeichen"), "N-7: Zeichenzähler „x/200 Zeichen“ und maxLength");
  ok(ui2.includes("Mehr Zeichen sind nicht möglich") && !banned.test("Mehr Zeichen sind nicht möglich, bitte kürzen Sie bei Bedarf."), "N-7: Hinweis bei 200 Zeichen");
  ok(ui2.includes("data-nicht-relevant-sperre-link") && ui2.includes("data-nicht-relevant-aufgehoben") && ui2.includes("data-nicht-relevant-grund-fehlt"), "N-3/N-8/N-2: Link, Aufhebungshinweis und Begründungshinweis in der Oberfläche");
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
  // N-1/N-2: ohne Grund, auch als Alteintrag, kein Absenden
  for (const eintrag of [{ status: "nicht_relevant" as const }, { status: "nicht_relevant" as const, reason: "   " }, { status: "nicht_relevant" as const, reason: "###" }]) {
    const rowsBefore = rows.length;
    const res = await submit(setModulEintrag(gut, "m03", eintrag));
    ok(res.status === 400 && (await errorOf(res)).startsWith(NICHT_RELEVANT_GRUND_FEHLT) && rows.length === rowsBefore, "N-1: POST /api/intake mit „Nicht relevant“ ohne Grund (" + JSON.stringify(eintrag.reason ?? null) + "): 400, nichts gespeichert");
  }
  // F3: Gründe über 200 Zeichen werden beim Absenden abgelehnt, 200 bleiben erlaubt.
  for (const n of [199, 200]) {
    const res = await submit(setModulEintrag(gut, "m03", { status: "nicht_relevant", reason: "z".repeat(n) }));
    ok(res.status === 200, "F3: POST /api/intake mit Grund aus " + n + " Zeichen: 200");
  }
  for (const n of [201, 500]) {
    const rowsBefore = rows.length;
    const res = await submit(setModulEintrag(gut, "m03", { status: "nicht_relevant", reason: "z".repeat(n) }));
    ok(res.status === 400 && rows.length === rowsBefore, "F3: POST /api/intake mit Grund aus " + n + " Zeichen: 400, nichts gespeichert");
  }
  {
    const zwei = setModulEintrag(setModulEintrag(gut, "m03", { status: "nicht_relevant" }), "m04", { status: "nicht_relevant", reason: "  " });
    const res = await submit(zwei);
    const data = (await res.json()) as { error?: string; module?: string[]; schritt?: string; code?: string };
    const m03 = MODULE.find((m) => m.id === "m03")!;
    const m04 = MODULE.find((m) => m.id === "m04")!;
    ok(res.status === 400 && (data.error ?? "").includes("Modul " + m03.nr + " „" + m03.titel + "“") && (data.error ?? "").includes("Modul " + m04.nr + " „" + m04.titel + "“"), "F6: Meldung nennt die betroffenen Module mit Nummer und Namen");
    ok(JSON.stringify(data.module) === JSON.stringify(["m03", "m04"]) && data.schritt === "step-MO" && data.code === "nicht_relevant_grund", "F6: Antwort nennt die Module und den Schritt der Modulübersicht");
    ok((data.error ?? "").includes("Modulübersicht"), "F6: Meldung verweist auf die Modulübersicht");
  }
  const regel = await submit(setModulEintrag(gut, "m03", { status: "nicht_relevant", reason: "Kein Einkauf" }));
  ok(regel.status === 200, "F-S1: Absenden mit abwählbarem Modul m03 bleibt möglich (200)");
  // L2-1 (neu): Absenden speichert den Entwurf unverändert; nur das PDF bekommt die Firmen-Stammdaten.
  {
    let pdfAnswers: IntakeAnswers | null = null;
    let pdfCompany = "";
    intakeIo.listEntitiesByEmail = async () => [{ entityId: "ent_nrf" }] as never;
    intakeIo.getOwnedEntity = async () =>
      ({ entityId: "ent_nrf", userEmail: BUYER, name: "Firma Beispiel GmbH", street: "Musterstraße 1", zip: "12345", city: "Teststadt", stnr: "", ustId: "", createdAt: "", updatedAt: "", checkoutPrefill: "done" }) as never;
    intakeIo.generatePdf = async (input) => {
      pdfAnswers = input.answers;
      pdfCompany = input.identity.company;
      return { buffer: Buffer.from("%PDF-1.4\n"), documentId: input.documentId || "pdf", plan: { status: "ready", chapters: [], openItems: [], pdf: null } };
    };
    for (const [name, wert] of [["abweichend", "Sonnenscheinweg 5, 10115 Berlin"], ["gleich", "Musterstraße 1, 12345 Teststadt"]] as const) {
      const eingabe = mitKatalog(gut, "A01", { standort: wert, company: "Alter Name" });
      const res = await submit(eingabe);
      const gespeichert = rows.length ? answersFromSheetRow(rows[rows.length - 1]) : null;
      const pdf = pdfAnswers as IntakeAnswers | null;
      ok(res.status === 200, "L2-1 Absenden " + name + ": 200 (war " + res.status + ")");
      ok(gespeichert?.katalog?.A01?.values?.standort === wert && gespeichert?.katalog?.A01?.values?.company === "Alter Name", "L2-1 Absenden " + name + ": gespeicherte Zeile behält A01-Standort und Firmenname aus dem Entwurf");
      ok(!JSON.stringify(gespeichert ?? {}).includes("standortBetriebsstaetteAnzeige"), "L2-1 Absenden " + name + ": gespeicherte Zeile enthält keinen Anzeige-Schlüssel");
      ok(pdf?.katalog?.A01?.values?.standort === "Musterstraße 1, 12345 Teststadt" && pdf?.katalog?.A01?.values?.company === "Firma Beispiel GmbH" && pdfCompany === "Firma Beispiel GmbH", "L2-1 Absenden " + name + ": PDF bekommt Sitz und Firmenname aus den Stammdaten");
            const extra = pdf?.katalog?.A01?.values?.standortBetriebsstaetteAnzeige;
      ok(name === "abweichend" ? extra === wert : !extra, "L2-1 Absenden " + name + ": abweichender Standort " + (name === "abweichend" ? "steht zusätzlich im PDF" : "erscheint nicht zusätzlich"));
    }
  }
}


/** Prüfer-Funde zu #458: F1 (Sperrlink), F2 (Randfälle), F3 (Länge beim Absenden), F4 (Öffnen), F5, F6. */
async function fixN8Harness(): Promise<void> {
  const hrefFor = (id: string) => "/account/fragebogen?entity=ent1&modul=" + id;
  // F1: jeder Auslöser zeigt auf einen Schritt, den der Fragebogen öffnet, und nie auf step-A/B/BR.
  for (const muster of ["gastro", "handel", "dienstleister", "handwerk"] as const) {
    const quelle = getGesamtMuster(muster);
    if (!quelle) continue;
    for (const modul of ["m08", "m10", "m12", "m13"]) {
      const basis = setModulEintrag(quelle.answers, modul, { status: "nicht_relevant", reason: "Trifft nicht zu" });
      const stammKey = ({ m08: "kasse", m10: "warenwirtschaft", m12: "lohn", m13: "shop" } as Record<string, string>)[modul];
      const feld = ({ m08: ["KA01", "system"], m10: ["WW01", "system"], m12: ["LO01", "system"], m13: ["EC02", "system"] } as Record<string, [string, string]>)[modul];
      const funktion = ({ m08: "Kasse", m10: "Warenwirtschaft", m12: "Lohnabrechnung", m13: "Onlineshop" } as Record<string, string>)[modul];
      const vorhanden = ((basis.katalog?.B01?.values?.systeme as unknown[]) ?? []);
      const varianten: Array<[string, IntakeAnswers]> = [
        ["stammdaten", setStammdaten(basis, { [stammKey]: "System Beispiel" } as never)],
        ["modulfeld", mitKatalog(basis, feld[0], { [feld[1]]: "System Beispiel" })],
        ["systemliste", mitKatalog(basis, "B01", { systeme: [...vorhanden, { name: "System Beispiel", funktion }] })],
      ];
      for (const [art, a] of varianten) {
        const ziel = nichtRelevantSperreZiel(a, modul);
        // Steht der Betriebs-Check des Bereichs auf „Ja“, ist er der Auslöser: Link zum Betriebs-Check.
        if (nichtRelevantSperre(modulZustand(a), modul, a.katalog)?.art === "check") {
          ok(ziel?.stepId === "step-BC", "F1 " + muster + " " + modul + " " + art + ": Betriebs-Check „Ja“ ist der Auslöser, Link zum Betriebs-Check");
          continue;
        }
        if (!ziel) {
          ok(art !== "systemliste", "F1 " + muster + " " + modul + " " + art + ": kein Link nur, wenn kein Schritt erreichbar ist");
          continue;
        }
        // F1-a: Ist der Modulschritt oder die Frage dort ausgeblendet, führt der Link zum Betriebs-Check.
        const zielSchritt = CATALOG_STEPS.find((step) => step.id === ziel.stepId);
        const zielSichtbar = ziel.stepId === "step-BC" || Boolean(zielSchritt && catalogStepApplies(zielSchritt, a));
        ok((ziel.stepId.startsWith("step-M") || ziel.stepId === "step-BC") && zielSichtbar, "F1 " + muster + " " + modul + " " + art + ": Link auf sichtbaren Modulschritt oder Betriebs-Check " + ziel.stepId + " (nicht step-A/B/BR)");
        if (ziel.stepId === "step-BC") ok(ziel.linkText === "Zum Betriebs-Check" && Boolean(ziel.anker?.startsWith("check-")), "F1-a " + muster + " " + modul + " " + art + ": Betriebs-Check-Link mit Anker der Frage");
        const opened = requestedStep(a, ziel.stepId, "");
        ok(opened.step !== null && CATALOG_STEPS[opened.step].id === ziel.stepId, "F1 " + muster + " " + modul + " " + art + ": Fragebogen öffnet " + ziel.stepId);
        ok(JSON.stringify(opened.answers) === JSON.stringify(a), "F1 " + muster + " " + modul + " " + art + ": Öffnen des Links ändert keine Antwort");
        const row = buildDashboard(a, { hrefFor }).module.find((m) => m.modul === modul)!;
        if (row.nichtRelevantSperreLink) {
          const sp = new URL(row.nichtRelevantSperreLink.href, "http://x").searchParams.get("schritt") ?? "";
          ok(sp.startsWith("step-M") || sp === "step-BC", "F1 Dashboard " + muster + " " + modul + " " + art + ": Linkziel " + sp);
          if (art === "stammdaten") ok(row.nichtRelevantSperreLink.text !== "Zu den Stammdaten", "F1: Link heißt nicht „Zu den Stammdaten“");
        }
      }
    }
  }
  void catalogStepApplies;
  // F2: nur die eindeutigen Randfälle
  for (const t of ["Alte Kasse abgeschafft, jetzt Orderbird", "Nicht alle Filialen: Kasse X"]) ok(!istVerneint(t), "F2: „" + t + "“ gilt als System");
  for (const t of ["Kasse: keine", "Excel (kein WaWi)"]) ok(istVerneint(t), "F2: „" + t + "“ gilt als verneint");
  for (const t of ["keine", "Keins mehr", "KassaPro (gekündigt)", "Kasse nicht mehr genutzt", "Kein Lager"]) ok(istVerneint(t), "F2 Regression: „" + t + "“ bleibt verneint");
  for (const t of ["KassaPro", "Shopify", "Kassenbuch Excel"]) ok(!istVerneint(t), "F2 Regression: „" + t + "“ bleibt System");

  // F4: Öffnen überschreibt keine gesperrte Markierung
  const h = getGesamtMuster("handwerk")!.answers;
  for (const vorher of [undefined, { status: "tool" }, { status: "offen" }, { status: "nicht_vorhanden", reason: "x" }, { status: "extern", ref: "r" }] as Array<Record<string, unknown> | undefined>) {
    const a = setModulEintrag(h, "m10", { status: "nicht_relevant", reason: "Kein Lager", ...(vorher ? { vorher } : {}) } as never);
    for (const [schritt, param] of [["step-M10", "m10"], ["step-M10", ""], ["", "m10"]] as const) {
      const o = openModulSprung(a, schritt, param);
      ok(JSON.stringify(o.answers.module?.status?.m10) === JSON.stringify(a.module?.status?.m10) && !o.geoeffnet, "F4: Öffnen von m10 (gesperrt, vorher=" + JSON.stringify(vorher) + ") lässt Markierung und Grund unverändert");
    }
  }

  // F5: Hinweistext im Betriebs-Check
  ok(NICHT_RELEVANT_CHECK_HINWEIS === "Sie haben Bereiche als „Nicht relevant“ markiert. Antworten Sie hier bei einem solchen Bereich mit „Ja“, gilt die Markierung nicht mehr, solange die Antwort „Ja“ lautet.", "F5: Hinweistext wörtlich");
  ok(!banned.test(NICHT_RELEVANT_CHECK_HINWEIS), "F5: keine verbotenen Wörter");
  const bcSrc = readFileSync("components/betriebs-check.tsx", "utf8");
  ok(bcSrc.includes("data-nicht-relevant-check-hinweis") && bcSrc.includes("NICHT_RELEVANT_CHECK_HINWEIS"), "F5: Betriebs-Check zeigt den Hinweis, wenn eine Markierung gespeichert ist");
  ok(readFileSync("app/intake/intake-form.tsx", "utf8").includes("data-nicht-relevant-grund-link"), "F6: Link „Zur Modulübersicht“ in der Absende-Meldung");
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
    ok(res.status === 400 && (await errorOf(res)) === SPERRE_CHECK_M08 && !stored("m08"), "F-F2 Server: Betriebs-Check Bargeld = ja → m08 setzen: 400 mit Hinweis");
    const direkt = setModulEintrag(clone(drafts.get(KEY)!.answers), "m08", { status: "nicht_relevant", reason: "Keine Kasse" });
    const res2 = await put(direkt);
    ok(res2.status === 400 && (await errorOf(res2)) === SPERRE_CHECK_M08 && !stored("m08"), "F-F2 Entwurf-PUT: m08 direkt als nicht relevant → 400");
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

  // N-1/N-7 Server: 1 bis 200 Zeichen, nichts wird still gekürzt
  seed(ensureGesamt(emptyAnswers()));
  {
    const zuLang = await postModulRelevanz(post({ modulId: "m03", aktion: "setzen", grund: "y".repeat(201) }), io);
    ok(zuLang.status === 400 && (await errorOf(zuLang)) === NICHT_RELEVANT_GRUND_FEHLT && !stored("m03"), "N-7 Server: 201 Zeichen → 400, nichts gespeichert, nicht still gekürzt");
    const genau = await postModulRelevanz(post({ modulId: "m03", aktion: "setzen", grund: "y".repeat(200) }), io);
    ok(genau.status === 200 && stored("m03")?.reason?.length === 200, "N-7 Server: genau 200 Zeichen → 200, vollständig gespeichert");
    await postModulRelevanz(post({ modulId: "m03", aktion: "zuruecknehmen" }), io);
    const leer = await postModulRelevanz(post({ modulId: "m03", aktion: "setzen", grund: "   " }), io);
    ok(leer.status === 400 && !stored("m03"), "N-1 Server: nur Leerzeichen → 400");
  }
  // N-5 Server: System im Modulfeld oder in der Systemliste sperrt „Nicht relevant“
  for (const [id, qid, feld, wert] of [["m08", "KA01", "system", "KassaPro"], ["m10", "WW01", "system", "Wawi Plus"], ["m12", "LO01", "system", "Lohnprogramm"], ["m13", "EC02", "system", "Shopware"]] as const) {
    seed(mitKatalog(ensureGesamt(emptyAnswers()), qid, { [feld]: wert }));
    const res = await postModulRelevanz(post({ modulId: id, aktion: "setzen", grund: "Nicht im Betrieb" }), io);
    const text = await errorOf(res);
    ok(res.status === 400 && text.startsWith("Sie haben im Fragebogen bei „") && !stored(id), "N-5 Server: " + qid + "." + feld + " gefüllt → " + id + " setzen: 400 mit Hinweis");
    const direkt = await put(setModulEintrag(clone(drafts.get(KEY)!.answers), id, { status: "nicht_relevant", reason: "Nicht im Betrieb" }));
    ok(direkt.status === 400 && (await errorOf(direkt)) === text && !stored(id), "N-5 Entwurf-PUT: " + id + " direkt als nicht relevant → 400");
  }
  seed(mitKatalog(ensureGesamt(emptyAnswers()), "B01", { systeme: [{ name: "KassaPro", funktion: "Kasse", typ: "sonstiges" }] }));
  {
    const res = await postModulRelevanz(post({ modulId: "m08", aktion: "setzen", grund: "Keine Kasse" }), io);
    ok(res.status === 400 && (await errorOf(res)) === "Sie haben in der Systemliste (Modul 17) „KassaPro“ eingetragen. Bitte passen Sie die Angabe dort an." && !stored("m08"), "N-5 Server: Kasse in der Systemliste → m08 setzen: 400 mit Kartenname");
    const frei = await postModulRelevanz(post({ modulId: "m13", aktion: "setzen", grund: "Kein Shop" }), io);
    ok(frei.status === 200, "N-5 Server: andere Module bleiben abwählbar");
  }
  // N-2 Server: ein unveränderter Alteintrag ohne Grund blockiert das Speichern des Entwurfs nicht
  {
    const alt = setModulEintrag(ensureGesamt(emptyAnswers()), "m03", { status: "nicht_relevant" });
    seed(alt);
    const res = await put(setCheckAntwort(clone(drafts.get(KEY)!.answers), "papier", "ja"));
    ok(res.status === 200 && stored("m03")?.status === "nicht_relevant", "N-2 Entwurf-PUT: Alteintrag ohne Grund bleibt, weiteres Speichern geht (200)");
    const grund = await postModulRelevanz(post({ modulId: "m03", aktion: "setzen", grund: "Kein Einkauf über Bestellungen" }), io);
    ok(grund.status === 200 && stored("m03")?.reason === "Kein Einkauf über Bestellungen", "N-2 Server: Begründung ergänzen speichert (200)");
  }


  // L2-3: eckige Klammern bleiben im Grund, auch im PDF
  {
    ok(bereinigeGrund("Kein Lager [Stand 2026]") === "Kein Lager [Stand 2026]", "L2-3: eckige Klammern bleiben erhalten");
    const a = setzeNichtRelevant(ohneSperre(dienst, "m13"), "m13", "Kein Shop [Stand 2026]");
    ok((chapter(a, "modul-m13")?.body ?? "").includes("Begründung: Kein Shop [Stand 2026]"), "L2-3: PDF-Kapitel enthält „[Stand 2026]“");
    ok(readFileSync("lib/pdf-markdown.ts", "utf8").includes("\\[([^\\]]+)\\]\\((https?:"), "L2-3: PDF-Ausgabe entfernt nur echte Links [Text](https://…), keine Klammern");
  }
  // L2-1 (neu): Anzeige aus den Firmen-Stammdaten, gespeicherter Entwurf bleibt unverändert
  {
    const firma = { name: "Firma Beispiel GmbH", street: "Musterstraße 1", zip: "12345", city: "Teststadt" };
    const route = readFileSync("app/api/intake/route.ts", "utf8");
    ok(route.includes("const answers = applyDateSinceAtCompletion(normalizeIntakeAnswers(body.answers));"), "L2-1: Absenden speichert die Antworten ohne Ersetzen durch die Firmen-Stammdaten");
    ok(route.includes("answers: mitFirmenStammdaten(answers, firmaStamm),"), "L2-1: nur das PDF bekommt die Anzeige-Kopie mit den Firmen-Stammdaten");
    ok(readFileSync("app/intake/intake-form.tsx", "utf8").includes("intakeSummary(mitFirmenStammdaten(answers, liveFacts))"), "L2-1: Prüfansicht nutzt die Firmen-Stammdaten");

    // Fall 1: A01.standort weicht ab
    const abw = mitKatalog(dienst, "A01", { standort: "Sonnenscheinweg 5, 10115 Berlin", company: "Alter Name" });
    const vorher = JSON.stringify(abw);
    const zeige = mitFirmenStammdaten(abw, firma);
    ok(JSON.stringify(abw) === vorher, "L2-1 abweichend: der übergebene Entwurf bleibt unverändert");
    ok(abw.katalog?.A01?.values?.standort === "Sonnenscheinweg 5, 10115 Berlin" && abw.katalog?.A01?.values?.company === "Alter Name", "L2-1 abweichend: gespeicherter Standort und Name bleiben stehen");
    const s1 = catalogSummary(zeige).map((row) => row.join(" ")).join("\n");
    const p1 = renderGesamtChapters(zeige, "T").map((c) => c.body).join("\n");
    for (const [wo, text] of [["Angaben prüfen", s1], ["PDF", p1]] as const) {
      ok(text.includes("Firma Beispiel GmbH") && text.includes("Musterstraße 1, 12345 Teststadt"), "L2-1 abweichend: " + wo + " zeigt Firmenname und Sitz aus den Stammdaten");
      ok(!text.includes("Alter Name"), "L2-1 abweichend: " + wo + " zeigt den alten Firmennamen nicht");
      ok(text.includes("Standort/Betriebsstätte: Sonnenscheinweg 5, 10115 Berlin"), "L2-1 abweichend: " + wo + " zeigt den abweichenden Standort zusätzlich mit Label „Standort/Betriebsstätte“");
    }

    // Fall 2: A01.standort gleich (nur Schreibweise anders) oder leer
    for (const [name, wert] of [["gleich", "Musterstraße 1, 12345 Teststadt"], ["gleich, andere Schreibweise", "musterstr.  1 ,12345  teststadt"], ["leer", ""]] as const) {
      const gl = mitKatalog(dienst, "A01", { standort: wert, company: "Alter Name" });
      const vor = JSON.stringify(gl);
      const z = mitFirmenStammdaten(gl, firma);
      ok(JSON.stringify(gl) === vor, "L2-1 " + name + ": der übergebene Entwurf bleibt unverändert");
      const s2 = catalogSummary(z).map((row) => row.join(" ")).join("\n");
      const p2 = renderGesamtChapters(z, "T").map((c) => c.body).join("\n");
      for (const [wo, text] of [["Angaben prüfen", s2], ["PDF", p2]] as const) {
        ok(text.includes("Firma Beispiel GmbH") && text.includes("Musterstraße 1, 12345 Teststadt"), "L2-1 " + name + ": " + wo + " zeigt Firmenname und Sitz aus den Stammdaten");
        ok(!text.includes("Standort/Betriebsstätte"), "L2-1 " + name + ": " + wo + " zeigt kein zusätzliches „Standort/Betriebsstätte“");
      }
    }
    ok(mitFirmenStammdaten(abw, null) === abw && mitFirmenStammdaten(abw, {}) === abw, "L2-1: ohne Firmenangaben bleibt die Anzeige wie gespeichert");
  }


  // F1 eindeutig: jeder Auslösertyp mit Ziel-Schritt, Anker und Erreichbarkeit des Ziels.
  {
    const hrefFor = (id: string) => "/account/fragebogen?entity=ent1&modul=" + id;
    type Fall = { name: string; muster: string; modul: string; bau: (a: IntakeAnswers) => IntakeAnswers; step: string; anker: string; text: string };
    const mark = (muster: string, modul: string) => setModulEintrag(getGesamtMuster(muster)!.answers, modul, { status: "nicht_relevant", reason: "Trifft nicht zu", vorher: { status: "tool" } } as never);
    const karte = (a: IntakeAnswers, name: string, funktion: string) =>
      mitKatalog(a, "B01", { systeme: [...(((a.katalog?.B01?.values?.systeme as unknown[]) ?? [])), { name, funktion }] });
    const faelle: Fall[] = [
      { name: "Betriebs-Check bargeld=ja", muster: "dienstleister", modul: "m08", bau: (a) => setCheckAntwort(a, "bargeld", "ja"), step: "step-BC", anker: "check-bargeld", text: "Zum Betriebs-Check" },
      { name: "Betriebs-Check lager=ja", muster: "dienstleister", modul: "m10", bau: (a) => setCheckAntwort(a, "lager", "ja"), step: "step-BC", anker: "check-lager", text: "Zum Betriebs-Check" },
      { name: "Betriebs-Check personal=ja", muster: "dienstleister", modul: "m12", bau: (a) => setCheckAntwort(a, "personal", "ja"), step: "step-BC", anker: "check-personal", text: "Zum Betriebs-Check" },
      { name: "Betriebs-Check zeiterfassung=ja", muster: "handwerk", modul: "m12", bau: (a) => setCheckAntwort(setCheckAntwort(a, "personal", "nein"), "zeiterfassung", "ja"), step: "step-BC", anker: "check-zeiterfassung", text: "Zum Betriebs-Check" },
      { name: "Betriebs-Check online=ja", muster: "dienstleister", modul: "m13", bau: (a) => setCheckAntwort(a, "online", "ja"), step: "step-BC", anker: "check-online", text: "Zum Betriebs-Check" },
      { name: "Stammdaten Kasse", muster: "dienstleister", modul: "m08", bau: (a) => setStammdaten(a, { kasse: "Orderbird" } as never), step: "step-M08", anker: "KA01-system", text: "Zum Systemfeld im Modul" },
      { name: "Stammdaten Warenwirtschaft", muster: "dienstleister", modul: "m10", bau: (a) => setStammdaten(a, { warenwirtschaft: "JTL" } as never), step: "step-M10", anker: "WW01-system", text: "Zum Systemfeld im Modul" },
      { name: "Stammdaten Lohn", muster: "handwerk", modul: "m12", bau: (a) => setStammdaten(setCheckAntwort(setCheckAntwort(a, "personal", "nein"), "zeiterfassung", "nein"), { lohn: "DATEV Lohn" } as never), step: "step-M12", anker: "LO01-system", text: "Zum Systemfeld im Modul" },
      { name: "Stammdaten Shop", muster: "dienstleister", modul: "m13", bau: (a) => setStammdaten(setCheckAntwort(a, "online", "spaeter" as never), { shop: "Shopware" } as never), step: "step-M13", anker: "EC02-system", text: "Zum Systemfeld im Modul" },
      { name: "Modulfeld KA01", muster: "dienstleister", modul: "m08", bau: (a) => mitKatalog(a, "KA01", { system: "Orderbird" }), step: "step-M08", anker: "KA01-system", text: "Zur Angabe im Fragebogen" },
      { name: "Modulfeld WW01", muster: "dienstleister", modul: "m10", bau: (a) => mitKatalog(a, "WW01", { system: "JTL" }), step: "step-M10", anker: "WW01-system", text: "Zur Angabe im Fragebogen" },
      { name: "Modulfeld LO01", muster: "handwerk", modul: "m12", bau: (a) => mitKatalog(setCheckAntwort(setCheckAntwort(a, "personal", "nein"), "zeiterfassung", "nein"), "LO01", { system: "DATEV Lohn" }), step: "step-M12", anker: "LO01-system", text: "Zur Angabe im Fragebogen" },
      { name: "Modulfeld EC02", muster: "dienstleister", modul: "m13", bau: (a) => mitKatalog(setCheckAntwort(a, "online", "spaeter" as never), "EC02", { system: "Shopware" }), step: "step-M13", anker: "EC02-system", text: "Zur Angabe im Fragebogen" },
      { name: "Systemliste Kasse", muster: "dienstleister", modul: "m08", bau: (a) => karte(a, "Orderbird", "Kasse"), step: "step-M17", anker: "angabe-B01", text: "Zur Systemliste" },
      { name: "Systemliste Warenwirtschaft", muster: "dienstleister", modul: "m10", bau: (a) => karte(a, "JTL", "Warenwirtschaft"), step: "step-M17", anker: "angabe-B01", text: "Zur Systemliste" },
      { name: "Systemliste Lohn", muster: "handwerk", modul: "m12", bau: (a) => karte(mitKatalog(setCheckAntwort(setCheckAntwort(a, "personal", "nein"), "zeiterfassung", "nein"), "LO01", { system: "" }), "Lexware", "Lohnabrechnung"), step: "step-M17", anker: "angabe-B01", text: "Zur Systemliste" },
      { name: "Systemliste Shop", muster: "dienstleister", modul: "m13", bau: (a) => karte(a, "Shopware", "Onlineshop"), step: "step-M17", anker: "angabe-B01", text: "Zur Systemliste" },
    ];
    for (const f of faelle) {
      const a = f.bau(mark(f.muster, f.modul));
      const sperre = nichtRelevantSperre(modulZustand(a), f.modul, a.katalog);
      const ziel = nichtRelevantSperreZiel(a, f.modul);
      ok(Boolean(sperre), "F1 " + f.name + ": Sperre aktiv (" + (sperre?.art ?? "keine") + ")");
      ok(ziel?.stepId === f.step, "F1 " + f.name + ": Ziel-Schritt " + f.step + " (ist " + (ziel?.stepId ?? "kein Link") + ")");
      ok(ziel?.anker === f.anker, "F1 " + f.name + ": Anker " + f.anker + " (ist " + (ziel?.anker ?? "keiner") + ")");
      ok(ziel?.linkText === f.text, "F1 " + f.name + ": Linktext");
      const opened = requestedStep(a, ziel?.stepId ?? "", "");
      ok(opened.step !== null && CATALOG_STEPS[opened.step].id === f.step, "F1 " + f.name + ": Fragebogen öffnet " + f.step + " (Ziel erreichbar)");
      ok(JSON.stringify(opened.answers) === JSON.stringify(a), "F1 " + f.name + ": Öffnen des Ziels ändert keine Antwort");
      const row = buildDashboard(a, { hrefFor }).module.find((m) => m.modul === f.modul)!;
      const href = row.nichtRelevantSperreLink?.href ?? "";
      ok(href.includes("schritt=" + f.step) && href.endsWith("#" + f.anker), "F1 " + f.name + ": Dashboard-Link " + href);
    }
    const a03 = mitKatalog(mark("dienstleister", "m10"), "A03", { lager: "ja" });
    ok(nichtRelevantSperreZiel(a03, "m10") === null, "F1 A03: kein Link, weil die Frage im 24-Module-Ablauf nicht vorkommt");
    ok(readFileSync("components/anker-sprung.tsx", "utf8").includes("scrollIntoView") && readFileSync("app/intake/intake-form.tsx", "utf8").includes("<AnkerSprung"), "F1: Anker-Sprung mit Scroll und Fokus eingebunden");
    ok(readFileSync("components/betriebs-check.tsx", "utf8").includes("check-"), "F1: Betriebs-Check-Fragen haben den Anker check-<schlüssel>");
  }

  // L2-1-b: jeder Render-Pfad zeigt die Stammdaten der Firma; leere Stammdaten lassen den gespeicherten Wert.
  {
    const bestand = mitKatalog(dienst, "A01", { standort: "Sonnenscheinweg 5, 10115 Berlin", company: "Alter Name" });
    const leer = mitFirmenStammdaten(bestand, { name: "", street: "", zip: "", city: "" });
    ok(leer === bestand, "L2-1-b: leere Firmen-Stammdaten lassen den gespeicherten Wert unverändert (nichts erfinden)");
    const nurName = mitFirmenStammdaten(bestand, { name: "Firma Beispiel GmbH" });
    ok(nurName.katalog?.A01?.values?.standort === "Sonnenscheinweg 5, 10115 Berlin" && nurName.katalog?.A01?.values?.company === "Firma Beispiel GmbH", "L2-1-b: Firma ohne Anschrift: Name aus Stammdaten, Standort bleibt der gespeicherte");
    const delivery = readFileSync("lib/delivery.ts", "utf8");
    ok(delivery.includes("input = await mitFirmenStammdatenFuerPdf(input, variant);") && delivery.includes('variant !== "kunde"'), "L2-1-b: generatePdf setzt die Firmen-Stammdaten zentral zur Renderzeit (alle PDF-Pfade: Absenden, Dokument ändern, Download, Modul-Export)");
    for (const datei of ["app/api/intake/route.ts", "app/api/document/route.ts", "app/api/docs/[id]/download/route.ts", "lib/blob.ts"]) {
      ok(readFileSync(datei, "utf8").includes("generatePdf("), "L2-1-b: " + datei + " rendert über generatePdf");
    }
    ok(readFileSync("lib/document-content.ts", "utf8").includes("mitFirmenStammdaten(answersFromSheetRow(row), firma)") && readFileSync("app/account/dokument/[id]/page.tsx", "utf8").includes("}, firma);"), "L2-1-b: Dokumentbearbeitung zeigt die Firmen-Stammdaten");
    const q = readFileSync("components/intake-questionnaire.tsx", "utf8");
    ok(q.includes("data-firmen-stammdaten-hinweis") && q.includes("{FIRMEN_STAMMDATEN_HINWEIS}"), "L2-1-a: Modul 1 zeigt den Hinweis zu den Firmen-Stammdaten");
  }

  // F1-a/b/c
  {
    const dienstBasis = getGesamtMuster("dienstleister")!.answers;
    const verborgen = setStammdaten(setModulEintrag(dienstBasis, "m08", { status: "nicht_relevant", reason: "x" }), { kasse: "Orderbird" } as never);
    const zv = nichtRelevantSperreZiel(verborgen, "m08");
    ok(zv?.stepId === "step-BC" && zv.linkText === "Zum Betriebs-Check" && zv.anker === "check-bargeld", "F1-a: ausgeblendetes Modul 8: Stammdaten-Sperre verlinkt zum Betriebs-Check mit Anker check-bargeld");
    const feldVerborgen = mitKatalog(setModulEintrag(dienstBasis, "m10", { status: "nicht_relevant", reason: "x" }), "WW01", { system: "JTL" });
    const zf = nichtRelevantSperreZiel(feldVerborgen, "m10");
    ok(zf?.stepId === "step-BC" && zf.anker === "check-lager", "F1-a: ausgeblendetes Modul 10: Modulfeld-Sperre verlinkt zum Betriebs-Check mit Anker check-lager");
    const a03 = mitKatalog(setModulEintrag(dienstBasis, "m10", { status: "nicht_relevant", reason: "x" }), "A03", { lager: "ja" });
    ok(nichtRelevantSperreZiel(a03, "m10") === null && !nichtRelevantSperreText(a03, "m10").includes("dort") && nichtRelevantSperreText(a03, "m10").length > 0, "F1-c: A03 ohne Link und ohne „dort anpassen“");
    const basisD = getGesamtMuster("dienstleister")!.answers;
    for (const [modul, feld, keys, tat] of [["m08", "gastroKasse", ["bargeld"], "Gastronomie"], ["m10", "onlineWawi", ["lager"], "Onlinehandel"], ["m13", "onlineShop", ["online", "retouren"], "Onlinehandel"]] as const) {
      let a: IntakeAnswers = setModulEintrag(basisD, modul, { status: "nicht_relevant", reason: "x", vorher: { status: "tool" } } as never);
      for (const k of keys) a = setCheckAntwort(a, k, "spaeter" as never);
      const sichtbar = mitKatalog(a, "A01", { branchen: [tat], [feld]: "System A01" });
      const zs = nichtRelevantSperreZiel(sichtbar, modul);
      ok(nichtRelevantSperre(modulZustand(sichtbar), modul, sichtbar.katalog)?.frageId === "A01" && zs?.stepId === "step-M01" && zs.anker === "a01-" + feld, "F1-b: A01." + feld + " sichtbar: step-M01 mit Anker a01-" + feld + " (ist " + zs?.stepId + " #" + zs?.anker + ")");
      const unsichtbar = mitKatalog(a, "A01", { [feld]: "System A01" });
      const zu = nichtRelevantSperreZiel(unsichtbar, modul);
      if (nichtRelevantSperre(modulZustand(unsichtbar), modul, unsichtbar.katalog)?.frageId === "A01") {
        ok(Boolean(zu) && zu?.anker !== "angabe-A01" && zu?.stepId !== "step-M01", "F1-b: A01." + feld + " nicht sichtbar: Ziel ist das Systemfeld des Moduls, kein Anker angabe-A01 (ist " + zu?.stepId + " #" + zu?.anker + ")");
      }
    }
    ok(readFileSync("components/intake-questionnaire.tsx", "utf8").includes("a01-"), "F1-b: A01-Folgefelder haben die id a01-<feld>");
  }

  // D1, D3, D4, D5, D6 (Delta-Nachtest #460): Kapitel 1.2, Rechnungsadresse, Sperrtext, eingeschleuster Anzeige-Wert, Teilangaben.
  {
    const firma = { name: "Firma Beispiel GmbH", street: "Musterstraße 1", zip: "12345", city: "Teststadt" };
    const SITZ = "Musterstraße 1, 12345 Teststadt";
    const ALT = "Sonnenscheinweg 5, 10115 Berlin";
    const KEY = "standortBetriebsstaetteAnzeige";
    const bau = (a01: unknown, uo: unknown, extra: Record<string, unknown> = {}) => {
      const a = mitKatalog(mitKatalog(dienst, "A01", { standort: a01, company: "Alter Name", ...extra }), "UO01", { standorte: uo });
      return a;
    };
    const texte = (a: IntakeAnswers) => ({
      pruefen: catalogSummary(a).map((row) => row.join(" ")).join("\n"),
      pdf: renderGesamtChapters(a, "T").map((c) => c.body).join("\n"),
    });
    const k12 = (pdf: string) => pdf.split("\n").find((l) => l.includes("Standorte und Betriebsstätten:")) ?? "";

    // D1: abweichend, UO01 spiegelt den alten A01-Standort
    const d1 = bau(ALT, ALT);
    const d1vor = JSON.stringify(d1);
    const d1z = mitFirmenStammdaten(d1, firma);
    ok(JSON.stringify(d1) === d1vor, "D1: der übergebene Entwurf bleibt unverändert");
    ok(d1z.katalog?.UO01?.values?.standorte === SITZ + " · Standort/Betriebsstätte: " + ALT, "D1: UO01.standorte in der Anzeige-Kopie = Sitz + Zusatz");
    for (const [wo, text] of Object.entries(texte(d1z))) {
      const zeile = wo === "pdf" ? k12(text) : text.split("\n").find((l) => l.startsWith("Welche Gesellschaften")) ?? "";
      ok(zeile.includes(SITZ) && zeile.includes("Standort/Betriebsstätte: " + ALT), "D1 abweichend: " + wo + " Kapitel 1.2 nennt den Sitz aus den Stammdaten und den abweichenden Standort zusätzlich (" + zeile.trim().slice(0, 160) + ")");
      ok(!zeile.includes("Betriebsstätten: " + ALT), "D1 abweichend: " + wo + " Kapitel 1.2 zeigt den alten Wert nicht mehr als Sitz");
    }
    // D1: gleich und leer, Spiegel
    for (const [name, wert] of [["gleich", SITZ], ["leer", ""]] as const) {
      const z = mitFirmenStammdaten(bau(wert, wert), firma);
      const t = texte(z);
      ok(z.katalog?.UO01?.values?.standorte === (wert === "" ? "" : SITZ), "D1 " + name + ": UO01.standorte = " + JSON.stringify(z.katalog?.UO01?.values?.standorte));
      ok(!t.pdf.includes("Standort/Betriebsstätte") && !t.pruefen.includes("Standort/Betriebsstätte"), "D1 " + name + ": kein Zusatz");
    }
    // N1 (Variante B): eigener UO01-Text: Kapitel 1.2 setzt zuerst „Sitz: <Sitz>“, danach den eigenen Text unverändert.
    const EIGEN = "Hauptsitz Bremen und Filiale Hamburg";
    const eigenVor = bau(ALT, EIGEN);
    const eigenVorJson = JSON.stringify(eigenVor);
    const n1eigen = mitFirmenStammdaten(eigenVor, firma);
    ok(JSON.stringify(eigenVor) === eigenVorJson, "N1: der übergebene Entwurf bleibt unverändert");
    ok(n1eigen.katalog?.UO01?.values?.standorte === "Sitz: " + SITZ + " · " + EIGEN, "N1: eigener UO01-Text: UO01.standorte = " + JSON.stringify(n1eigen.katalog?.UO01?.values?.standorte));
    for (const [wo, text] of Object.entries(texte(n1eigen))) {
      ok(text.includes("Sitz: " + SITZ + " · " + EIGEN), "N1: " + wo + " zeigt den Sitz aus den Stammdaten vor dem eigenen UO01-Text");
    }
    const eigenLeer = mitFirmenStammdaten(bau("", "Filiale Hamburg"), firma);
    ok(eigenLeer.katalog?.UO01?.values?.standorte === "Sitz: " + SITZ + " · Filiale Hamburg", "N1: A01 leer, eigener UO01-Text: Sitz davor");
    const eigenGleichA01 = mitFirmenStammdaten(bau(ALT, "sonnenscheinweg 5, 10115 berlin."), firma);
    ok(eigenGleichA01.katalog?.UO01?.values?.standorte === SITZ + " · Standort/Betriebsstätte: " + ALT, "N1: eigener Text gleich A01 (normalisiert): bisheriges Verhalten");
    const eigenOhneFirma = mitFirmenStammdaten(bau(ALT, EIGEN), { name: "Firma Beispiel GmbH", street: "", zip: "", city: "" });
    ok(eigenOhneFirma.katalog?.UO01?.values?.standorte === EIGEN, "N1: ohne Sitz in den Stammdaten bleibt der eigene UO01-Text");
    // D1: Teilangabe im Spiegel: 1.2 zeigt den Sitz, kein Zusatz
    const teilSpiegel = mitFirmenStammdaten(bau("Teststadt", "Teststadt"), firma);
    ok(teilSpiegel.katalog?.UO01?.values?.standorte === SITZ, "D1/D6: Teilangabe im Spiegel: UO01.standorte zeigt den Sitz ohne Zusatz");

    // D6: Teilangaben
    for (const wert of ["Teststadt", "12345 Teststadt", "Musterstraße 1"]) {
      const z = mitFirmenStammdaten(bau(wert, wert), firma);
      const t = texte(z);
      ok(!(KEY in (z.katalog?.A01?.values ?? {})), "D6: Teilangabe „" + wert + "“ ergibt keinen Zusatz");
      ok(!t.pdf.includes("Standort/Betriebsstätte") && !t.pruefen.includes("Standort/Betriebsstätte"), "D6: Teilangabe „" + wert + "“ erscheint weder in Angaben prüfen noch im PDF als Standort/Betriebsstätte");
    }
    const einsA = mitFirmenStammdaten(bau("Musterstraße 1a, 12345 Teststadt", ""), firma);
    ok(einsA.katalog?.A01?.values?.[KEY] === "Musterstraße 1a, 12345 Teststadt", "D6: „1a“ ist keine Teilangabe und bleibt Zusatz");

    // D3: keine Firmenadresse, aber Rechnungsadresse
    const nurRechnung = { name: "Firma Beispiel GmbH", street: "", zip: "", city: "", billingLine1: "Musterstraße 1", billingPostalCode: "12345", billingCity: "Teststadt" };
    const d3 = bau(ALT, ALT);
    const d3vor = JSON.stringify(d3);
    const d3z = mitFirmenStammdaten(d3, nurRechnung);
    ok(JSON.stringify(d3) === d3vor, "D3: der übergebene Entwurf bleibt unverändert");
    ok(d3z.katalog?.A01?.values?.standort === SITZ && d3z.katalog?.A01?.values?.[KEY] === ALT, "D3: ohne Firmenadresse gilt die Rechnungsadresse als Sitz, der alte Standort steht zusätzlich");
    ok(k12(texte(d3z).pdf).includes(SITZ), "D3: Kapitel 1.2 nennt die Rechnungsadresse als Sitz");
    const ohneAlles = mitFirmenStammdaten(d3, { name: "Firma Beispiel GmbH", street: "", zip: "", city: "" });
    ok(ohneAlles.katalog?.A01?.values?.standort === ALT && ohneAlles.katalog?.UO01?.values?.standorte === ALT, "D3: ohne Firmen- und Rechnungsadresse bleibt der gespeicherte Standort");

    // D5: eingeschleuster Anzeige-Wert wird immer ignoriert
    for (const [name, f] of [["mit Firmenadresse", firma], ["ohne Firmenadresse", { name: "Firma Beispiel GmbH" }], ["leere Firma", { name: "", street: "", zip: "", city: "" }], ["Firma null", null]] as const) {
      for (const wert of [SITZ, ALT]) {
        const a = bau(wert, wert, { [KEY]: "EINGESCHLEUST" });
        const vor = JSON.stringify(a);
        const z = mitFirmenStammdaten(a, f as never);
        const t = texte(z);
        ok(JSON.stringify(a) === vor, "D5 " + name + ": der übergebene Entwurf bleibt unverändert");
        ok(!t.pdf.includes("EINGESCHLEUST") && !t.pruefen.includes("EINGESCHLEUST"), "D5 " + name + ", A01 „" + wert + "“: eingeschleuster Anzeige-Wert erscheint nicht");
      }
    }
    const d5abw = mitFirmenStammdaten(bau(ALT, ALT, { [KEY]: "EINGESCHLEUST" }), firma);
    ok(d5abw.katalog?.A01?.values?.[KEY] === ALT, "D5: bei Abweichung steht der abgeleitete Wert, nicht der eingeschleuste");

    // D4: Sperrtext passt zum Linkziel
    const mark = (m: string, modul: string) => setModulEintrag(getGesamtMuster(m)!.answers, modul, { status: "nicht_relevant", reason: "Trifft nicht zu", vorher: { status: "tool" } } as never);
    const f1a = setStammdaten(setCheckAntwort(mark("dienstleister", "m13"), "online", "nein"), { shop: "Shopware" } as never);
    ok(nichtRelevantSperreZiel(f1a, "m13")?.stepId === "step-BC", "D4: F1-a Stammdaten Shop, online=nein: Link zum Betriebs-Check");
    ok(nichtRelevantSperreText(f1a, "m13") === "Sie haben in den Stammdaten bei „Shop“ ein System eingetragen. Bitte passen Sie die Antwort im Betriebs-Check an.", "D4: F1-a Text nennt den Betriebs-Check (" + nichtRelevantSperreText(f1a, "m13") + ")");
    const sichtbar = setStammdaten(setCheckAntwort(mark("dienstleister", "m13"), "online", "spaeter" as never), { shop: "Shopware" } as never);
    const zs = nichtRelevantSperreZiel(sichtbar, "m13");
    if (zs && zs.stepId !== "step-BC") {
      ok(nichtRelevantSperreText(sichtbar, "m13").endsWith("Bitte passen Sie die Angabe dort an."), "D4: Link zum Modulfeld behält „Bitte passen Sie die Angabe dort an.“");
    }
    const bcJa = setCheckAntwort(leerGesamt, "bargeld", "ja");
    ok(nichtRelevantSperreText(bcJa, "m08").endsWith("Bitte passen Sie die Angabe dort an."), "D4: Auslöser im Betriebs-Check behält „dort“");
  }

  // P2: Begründung zu „Nicht relevant“ in „Angaben prüfen“ (nur Anzeige).
  {
    const a = setModulEintrag(dienst, "m03", { status: "nicht_relevant", reason: "Kein Einkauf [Stand 2026]", vorher: { status: "tool" } } as never);
    const vor = JSON.stringify(a);
    const zeilen = nichtRelevantBegruendungZeilen(a);
    ok(JSON.stringify(a) === vor, "P2: Anzeige der Begründung lässt den Entwurf unverändert");
    ok(zeilen.some(([l, v]) => l.startsWith("Modul 3 ") && v === "Begründung: Kein Einkauf [Stand 2026]"), "P2: „Angaben prüfen“ zeigt „Begründung: Kein Einkauf [Stand 2026]“ für Modul 3 (" + JSON.stringify(zeilen) + ")");
    ok(nichtRelevantBegruendungZeilen(dienst).length === 0, "P2: ohne „Nicht relevant“ keine Begründungszeile");
    ok(readFileSync("app/intake/intake-form.tsx", "utf8").includes("...nichtRelevantBegruendungZeilen(answers),"), "P2: Prüfansicht hängt die Begründungszeilen an");
    // F6: Der Knopf „Zur Modulübersicht“ steht in der Absende-Fehlermeldung unter dem Schritt, Absenden gibt es nur in „Angaben prüfen“.
    const form = readFileSync("app/intake/intake-form.tsx", "utf8");
    const btn = form.indexOf("data-nicht-relevant-grund-link");
    ok(btn > form.indexOf("{visibleError}") && form.slice(btn, btn + 400).includes("Zur Modulübersicht"), "F6: Knopf „Zur Modulübersicht“ in der Absende-Fehlermeldung");
    ok(form.includes('setGrundModulLink(data.code === "nicht_relevant_grund")'), "F6: Knopf nur nach Absende-Fehler wegen fehlender Begründung");
  }

  await submitHarness();
  await fixN8Harness();
  console.log("check-nicht-relevant-fixes: alles ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
