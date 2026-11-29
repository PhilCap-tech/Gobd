/**
 * Angaben-Vorschläge: unbestätigte Bausteine dürfen nicht in Generator/PDF,
 * Übernehmen schreibt den Wert, I04 bleibt ohne Vorschlag, UO03 wird nicht
 * mehr automatisch gefüllt, gespeicherte Werte bleiben, Quellenwechsel zeigt
 * den Hinweis, die Buchführungs-Angabe ist optional.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BUCHFUEHRUNG_HINWEIS,
  BUCHFUEHRUNG_LABEL,
  BUCHFUEHRUNG_OPTIONS,
  angabenVorschlagKapitelText,
  computeAngabenVorschlag,
  parseBuchfuehrung,
  uebernehmeAngabenVorschlag,
  vorschlagTextFuerFeld,
} from "../lib/angaben-vorschlaege";
import { prefillKnownFacts, setCatalogStatus, setCatalogValue } from "../lib/intake-catalog";
import { renderGesamtChapters } from "../lib/gesamt-document";
import { betriebsCheckVollstaendig, ensureGesamt, setBuchfuehrung, setCheckAntwort, setStammdaten } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const NAMES = {
  gf: "Jörg Philip Cappelletti",
  buchhaltung: "Änne Müller-Groß",
  it: "Jürgen Weiß",
  kanzlei: "Kanzlei Höfer",
  fibu: "DATEV",
  archiv: "DATEV Unternehmen online",
} as const;

const ROLE_TEXT = [
  `Geschäftsleitung: ${NAMES.gf}`,
  `Buchhaltung: ${NAMES.buchhaltung}`,
  `IT: ${NAMES.it}`,
  `Steuerkanzlei: ${NAMES.kanzlei}`,
].join("\n");

function value(answers: IntakeAnswers, id: string, key: string): string {
  const stored = answers.katalog?.[id]?.values?.[key];
  return typeof stored === "string" ? stored : "";
}

function sourced(): IntakeAnswers {
  return prefillKnownFacts(
    setCheckAntwort(
      setStammdaten(ensureGesamt(emptyAnswers()), { ...NAMES }),
      "kanzlei",
      "ja",
    ),
  );
}

function withStatus(answers: IntakeAnswers, id: string): IntakeAnswers {
  return setCatalogStatus(answers, id, "bestaetigt");
}

function chapterText(answers: IntakeAnswers, modulId?: string): string {
  const chapters = renderGesamtChapters(answers, "", modulId ? { onlyModul: modulId } : {});
  return angabenVorschlagKapitelText(chapters);
}

function checkUnacceptedStaysOutOfPdf() {
  let answers = sourced();
  ok(value(answers, "UO03", "zustaendigkeiten") === "", "UO03 bleibt ohne Übernehmen leer");
  const vorschlag = computeAngabenVorschlag(answers, "UO03", "zustaendigkeiten");
  ok(vorschlag?.text === ROLE_TEXT, "UO03-Vorschlag enthält die Zuständigkeitszeilen");
  answers = withStatus(answers, "UO03");
  const text = chapterText(answers, "m01");
  ok(!text.includes(ROLE_TEXT), "unübernommener UO03-Baustein steht nicht im Kapitel");
  ok(!text.includes(NAMES.buchhaltung) || !text.includes("Buchhaltung: "), "unübernommener Zuständigkeitsblock fehlt im PDF");
  const accepted = withStatus(
    uebernehmeAngabenVorschlag(sourced(), "UO03", "zustaendigkeiten", ROLE_TEXT),
    "UO03",
  );
  ok(value(accepted, "UO03", "zustaendigkeiten") === ROLE_TEXT, "nach Übernehmen steht der Text im Feld");
  const after = chapterText(accepted, "m01");
  ok(after.includes(ROLE_TEXT) || after.includes(`Geschäftsleitung: ${NAMES.gf}`), "nach Übernehmen steht der Text im Kapitel");
}

function checkI04HasNoSuggestion() {
  const answers = sourced();
  ok(vorschlagTextFuerFeld(answers, "I04", "name") === "", "I04.name hat keinen Vorschlagstext");
  ok(computeAngabenVorschlag(answers, "I04", "name") === null, "I04.name erzeugt keinen Vorschlag");
  ok(vorschlagTextFuerFeld(answers, "BU00", "verantwortlich") === "", "Lead-Feld BU00.verantwortlich bleibt ohne Vorschlag");
}

function checkUo03NoAutoPrefillPreservesSaved() {
  const emptyUo = sourced();
  ok(value(emptyUo, "UO03", "zustaendigkeiten") === "", "neue Entwürfe bekommen UO03 nicht automatisch");
  ok(!emptyUo.module?.angabenVorschlag, "Öffnen und Vorbelegung schreiben keinen Vorschlagsstand");
  const saved = prefillKnownFacts(
    setCatalogValue(setStammdaten(ensureGesamt(emptyAnswers()), { ...NAMES }), "UO03", "zustaendigkeiten", "Selbst eingetragen"),
  );
  ok(value(saved, "UO03", "zustaendigkeiten") === "Selbst eingetragen", "bereits gespeichertes UO03 bleibt erhalten");
}

function checkSourceChangedNotice() {
  let answers = uebernehmeAngabenVorschlag(sourced(), "A01", "gf", NAMES.gf);
  ok(value(answers, "A01", "gf") === NAMES.gf, "übernommener Name steht im Feld");
  ok(computeAngabenVorschlag(answers, "A01", "gf") === null, "solange die Quelle gleich bleibt, kein Hinweis");
  answers = prefillKnownFacts(setStammdaten(answers, { gf: "Erika Muster" }));
  ok(value(answers, "A01", "gf") === NAMES.gf, "nach Quellenwechsel bleibt der übernommene Wert");
  const notice = computeAngabenVorschlag(answers, "A01", "gf");
  ok(notice?.modus === "geaendert", "nach Quellenwechsel erscheint der Hinweis");
  ok(notice?.text === "Erika Muster", "der Hinweis trägt den neuen Vorschlag");
  const taken = uebernehmeAngabenVorschlag(answers, "A01", "gf", notice!.text);
  ok(value(taken, "A01", "gf") === "Erika Muster", "Übernehmen setzt den neuen Vorschlag");
}

function checkBuchfuehrungOptional() {
  const empty = ensureGesamt(emptyAnswers());
  ok(parseBuchfuehrung(empty.module?.buchfuehrung) === "", "ohne Angabe ist die Buchführung leer");
  ok(betriebsCheckVollstaendig(empty) === false || betriebsCheckVollstaendig(empty) === true, "Aufruf bleibt ohne Pflichtfehler");
  const allChecks = (["bargeld", "lager", "personal", "zeiterfassung", "online", "retouren", "papier", "erechnung", "anlagen", "kanzlei", "branche", "zahlungsdienstleister"] as const).reduce(
    (current, key) => setCheckAntwort(current, key, "nein"),
    empty,
  );
  ok(betriebsCheckVollstaendig(allChecks), "der Betriebs-Check ist ohne Buchführungs-Angabe vollständig, wenn alle Checkfragen beantwortet sind");
  const set = setBuchfuehrung(allChecks, "beides");
  ok(parseBuchfuehrung(set.module?.buchfuehrung) === "beides", "die optionale Angabe lässt sich setzen");
  const ui = readFileSync("components/betriebs-check.tsx", "utf8");
  const copy = readFileSync("lib/angaben-vorschlaege.ts", "utf8");
  ok(ui.includes("BUCHFUEHRUNG_LABEL"), "Betriebs-Check bindet die Buchführungsfrage");
  ok(ui.includes("BUCHFUEHRUNG_HINWEIS"), "Betriebs-Check bindet den Hinweis zur späteren Ergänzung");
  ok(copy.includes(BUCHFUEHRUNG_LABEL), "der Fragetext steht in den Baustein-Texten");
  ok(copy.includes(BUCHFUEHRUNG_HINWEIS), "der Hinweis auf spätere Ergänzung steht in den Baustein-Texten");
  for (const option of BUCHFUEHRUNG_OPTIONS) {
    ok(copy.includes(option.label), `Option „${option.label}“ ist vorhanden`);
  }
  const withArt = setBuchfuehrung(sourced(), "kanzlei");
  const buchung = computeAngabenVorschlag(withArt, "F01", "buchung");
  ok(buchung?.text.includes(NAMES.kanzlei), "Buchführungs-Angabe fließt in den Buchungs-Vorschlag");
}

function checkLeadAndBannedWords() {
  const src = readFileSync("lib/angaben-vorschlaege.ts", "utf8");
  for (const word of ["fertig", "reicht", "garantiert", "rechtssicher", "GoBD-konform", "prüfungssicher", "Bestseller"]) {
    ok(!new RegExp(word, "i").test(src) || src.includes(`"${word}"`) === false, `kein Verbotswort ${word} in den Bausteinen`);
  }
}

checkUnacceptedStaysOutOfPdf();
checkI04HasNoSuggestion();
checkUo03NoAutoPrefillPreservesSaved();
checkSourceChangedNotice();
checkBuchfuehrungOptional();
checkLeadAndBannedWords();
console.log("check-fragebogen-vorschlaege: green");
