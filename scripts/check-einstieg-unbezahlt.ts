/**
 * GB-75 (Philip 16.12.2026): unbezahlter Weg vor der Zahlung ohne Übersicht und ohne Link auf step-MO,
 * „Zurück“ zum vorigen Abschnitt, am Ende „Weiter zur Paketauswahl und Zahlung“ bzw. „Weiter zur Zahlung“.
 * Bezahlte Wege behalten „Zurück zur Übersicht“ und „Speichern“. Kein Netz, kein Blob.
 *
 *   npm run check:einstieg-unbezahlt
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EINSTIEG_WEITER_PAKETAUSWAHL,
  EINSTIEG_WEITER_ZAHLUNG,
  einstiegPaketVorausgewaehlt,
} from "../lib/einstieg-unbezahlt-copy";
import { MODUL_FOOTER_SPEICHERN, MODUL_FOOTER_UEBERSICHT } from "../lib/modul-footer";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}
const read = (rel: string) => readFileSync(rel, "utf8");
const form = read("app/intake/intake-form.tsx");

// 1) Knopftexte wörtlich, Wortregel.
ok(EINSTIEG_WEITER_PAKETAUSWAHL === "Weiter zur Paketauswahl und Zahlung", "Knopftext „Weiter zur Paketauswahl und Zahlung“");
ok(EINSTIEG_WEITER_ZAHLUNG === "Weiter zur Zahlung", "Knopftext „Weiter zur Zahlung“");
const FORBIDDEN = /(fertig|reicht|garantiert|garantie|rechtssicher|prüfsicher|gobd-konform|intake|zertifiziert|minute)/i;
ok(!FORBIDDEN.test(EINSTIEG_WEITER_PAKETAUSWAHL + EINSTIEG_WEITER_ZAHLUNG), "Knopftexte ohne verbotene Wörter");

// 2) Paket von der Kachel: nur genau paket=mitglied.
ok(einstiegPaketVorausgewaehlt("?paket=mitglied"), "paket=mitglied: Paket kam von der Kachel");
for (const s of ["", "?paket=einstieg", "?paket=MITGLIED", "?draftKey=x"]) {
  ok(!einstiegPaketVorausgewaehlt(s), "ohne paket=mitglied (" + JSON.stringify(s) + "): kein Kachel-Paket");
}

// 3) Unbezahlt = /fragebogen (prepayHref). Nur dort gilt der neue Weg.
ok(form.includes("const unpaidPrepay = Boolean(prepayHref);"), "unbezahlter Weg = Fragebogen vor der Zahlung (prepayHref)");
const fragebogen = read("app/fragebogen/page.tsx");
ok((fragebogen.match(/prepayHref=\{prepayHref\}/g) ?? []).length === 2, "/fragebogen setzt prepayHref für Gast und Konto");
ok(!read("app/intake/page.tsx").includes("prepayHref"), "bezahlter Weg /intake ohne prepayHref");

// 4) Kein Link zur Übersicht und keiner auf step-MO im unbezahlten Weg.
ok(form.includes("{showModuleLink && !unpaidPrepay ? ("), "Link „Zur Modulübersicht“ / „Zurück zur Übersicht“ oben fehlt im unbezahlten Weg");
ok(form.includes("{grundModulLink && !unpaidPrepay ? ("), "Hinweis-Link „Zur Modulübersicht“ fehlt im unbezahlten Weg");
ok(form.includes("{onModulStep && unpaidPrepay ? ("), "Modul-Fußzeile im unbezahlten Weg ist die neue");
const start = form.indexOf("{onModulStep && unpaidPrepay ? (");
const end = form.indexOf("{onModulStep && !unpaidPrepay ? (", start);
const unpaidFooter = form.slice(start, end);
ok(start > 0 && end > start, "neue Fußzeile gefunden");
ok(!unpaidFooter.includes("MODUL_FOOTER_UEBERSICHT") && !unpaidFooter.includes("modulZurUebersicht") && !unpaidFooter.includes("openModules") && !unpaidFooter.includes("/account"), "neue Fußzeile ohne Übersicht und ohne /account");
ok(!/step-MO|MODUL_UEBERSICHT/.test(unpaidFooter), "neue Fußzeile ohne step-MO");
ok(unpaidFooter.includes("data-einstieg-footer=\"zurueck\"") && unpaidFooter.includes("goBackStep()") && unpaidFooter.includes(">\n                  Zurück\n"), "neue Fußzeile: „Zurück“ zum vorigen Abschnitt");
ok(unpaidFooter.includes("data-einstieg-footer=\"weiter\"") && unpaidFooter.includes("goToStep(nextApplicableStep(step, answers))") && unpaidFooter.includes(">\n                  Weiter\n"), "neue Fußzeile: „Weiter“ zum nächsten Abschnitt");
ok(unpaidFooter.includes('data-einstieg-footer="paketwahl"') && unpaidFooter.includes("onClick={submit}") && unpaidFooter.includes("{pending ? SAVE_PENDING_LABEL : einstiegWeiterLabel}"), "letzter Schritt vor der Zahlung: Hauptknopf speichert wie bisher (submit) und führt zur Paketwahl");
ok(unpaidFooter.includes("{einstiegLetzterSchritt ? ("), "Hauptknopf zur Paketwahl nur am letzten Schritt vor der Zahlung");
ok(form.includes("const einstiegLetzterSchritt = unpaidPrepay && onModulStep && nextApplicableStep(step, answers) >= CATALOG_STEPS.length;"), "letzter Schritt = danach käme die Abschlussseite");
ok(form.includes("einstiegPaketVorausgewaehlt(prepayHref"), "Knopftext hängt an der Paketwahl aus prepayHref");
ok(form.includes("? EINSTIEG_WEITER_ZAHLUNG\n    : EINSTIEG_WEITER_PAKETAUSWAHL;"), "mit Kachel-Paket „Weiter zur Zahlung“, sonst „Weiter zur Paketauswahl und Zahlung“");

// 5) Bezahlt / Bestand: Übersicht und „Speichern“ unverändert.
const paidFooter = form.slice(end, form.indexOf("{!onOverview && !onModulStep && step > firstStep && (", end));
ok(paidFooter.includes("{MODUL_FOOTER_UEBERSICHT}") && paidFooter.includes("{MODUL_FOOTER_SPEICHERN}") && paidFooter.includes("void modulSpeichern()"), "bezahlter Weg: Modul-Fußzeile weiter „Zurück zur Übersicht“ und „Speichern“");
ok(MODUL_FOOTER_UEBERSICHT === "Zurück zur Übersicht" && MODUL_FOOTER_SPEICHERN === "Speichern", "Texte der bezahlten Fußzeile unverändert");
ok(form.includes('<a className="btn linkish" href="/account" data-zurueck-uebersicht>'), "bezahlter Weg: Link „Zurück zur Übersicht“ oben bleibt");
ok(!form.includes("localStorage.setItem(\"gb75") && !/document\.cookie/.test(read("lib/einstieg-unbezahlt-copy.ts")), "keine neue Speicherung");

console.log("check-einstieg-unbezahlt ok");
