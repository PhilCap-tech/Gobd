/**
 * GB-75 (Philip/CoS 16.12.2026): unbezahlt vor der Zahlung nur Modul 1 (Seiten 1–5), dann Paketwahl und Zahlung.
 * Kein Netz, kein Blob.
 *
 *   npm run check:einstieg-unbezahlt
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EINSTIEG_H1,
  EINSTIEG_LEAD,
  EINSTIEG_LOGIN_SATZ,
  EINSTIEG_WEITER_PAKETAUSWAHL,
  EINSTIEG_WEITER_ZAHLUNG,
  einstiegPaketVorausgewaehlt,
  einstiegUmleitungAufM01,
  istM01Schritt,
} from "../lib/einstieg-unbezahlt-copy";
import { GUEST_LEAD } from "../lib/guest-start";
import { MODUL_FOOTER_SPEICHERN, MODUL_FOOTER_UEBERSICHT } from "../lib/modul-footer";
import { CATALOG_STEPS } from "../lib/intake-catalog";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}
const read = (rel: string) => readFileSync(rel, "utf8");
const form = read("app/intake/intake-form.tsx");
const page = read("app/fragebogen/page.tsx");

// 1) Texte wörtlich, Wortregel.
ok(EINSTIEG_WEITER_PAKETAUSWAHL === "Weiter zur Paketauswahl und Zahlung", "Knopftext „Weiter zur Paketauswahl und Zahlung“");
ok(EINSTIEG_WEITER_ZAHLUNG === "Weiter zur Zahlung", "Knopftext „Weiter zur Zahlung“");
ok(EINSTIEG_H1 === "Angaben zu Ihrem Betrieb", "H1 „Angaben zu Ihrem Betrieb“");
ok(
  EINSTIEG_LEAD ===
    "Sie können ohne Anmeldung beginnen. Ihre Angaben speichern wir zunächst nur in diesem Browser auf Ihrem Gerät. Danach wählen Sie Ihr Paket und bezahlen. Die weiteren Angaben ergänzen Sie anschließend Schritt für Schritt in Ihrem Konto.",
  "Einleitung wörtlich",
);
ok(GUEST_LEAD.includes(EINSTIEG_LOGIN_SATZ), "Satz zur Anmeldung per Anmeldelink wörtlich aus GUEST_LEAD übernommen");
const FORBIDDEN = /(fertig|reicht|garantiert|garantie|rechtssicher|prüfsicher|gobd-konform|intake|zertifiziert|minute)/i;
for (const text of [EINSTIEG_WEITER_PAKETAUSWAHL, EINSTIEG_WEITER_ZAHLUNG, EINSTIEG_H1, EINSTIEG_LEAD, EINSTIEG_LOGIN_SATZ]) {
  ok(!FORBIDDEN.test(text), "ohne verbotene Wörter: " + text.slice(0, 40));
}
ok(page.includes("<h1>{EINSTIEG_H1}</h1>") && page.includes("{EINSTIEG_LEAD}") && page.includes("{EINSTIEG_LOGIN_SATZ}"), "Gastseite zeigt H1, Einleitung und Anmeldesatz");

// 2) Paket von der Kachel.
ok(einstiegPaketVorausgewaehlt("?paket=mitglied"), "paket=mitglied: Kachel-Paket");
for (const s of ["", "?paket=einstieg", "?paket=MITGLIED"]) ok(!einstiegPaketVorausgewaehlt(s), "kein Kachel-Paket bei " + JSON.stringify(s));
ok(form.includes("? EINSTIEG_WEITER_ZAHLUNG\n    : EINSTIEG_WEITER_PAKETAUSWAHL;"), "Knopftext: mit Kachel-Paket „Weiter zur Zahlung“, sonst „Weiter zur Paketauswahl und Zahlung“");

// 3) Unbezahlt = prepayHref nur auf /fragebogen.
ok(form.includes("const unpaidPrepay = Boolean(prepayHref);"), "unbezahlter Weg = prepayHref");
ok(!read("app/intake/page.tsx").includes("prepayHref"), "bezahlter Weg /intake ohne prepayHref");

// 4) Nur Modul 1: Seiten und Umleitung.
const m01 = CATALOG_STEPS.filter((s) => istM01Schritt(s.id)).map((s) => s.id);
ok(m01.length === 5 && m01[0] === "step-M01", "Modul 1 hat 5 Seiten (" + m01.join(", ") + ")");
ok(einstiegUmleitungAufM01("step-MO"), "step-MO wird umgeleitet");
for (const s of CATALOG_STEPS) {
  const modul = /^step-M(\d\d)/.exec(s.id);
  if (!modul) continue;
  if (modul[1] === "01") ok(!einstiegUmleitungAufM01(s.id), s.id + " bleibt (Modul 1)");
  else ok(einstiegUmleitungAufM01(s.id), s.id + " wird auf step-M01 umgeleitet");
}
ok(!einstiegUmleitungAufM01("step-BC") && !einstiegUmleitungAufM01("abschluss") && !einstiegUmleitungAufM01(undefined), "Betriebs-Check und Abschluss werden nicht umgeleitet");
ok(form.includes("const einstiegUmleiten = unpaidPrepay && einstiegUmleitungAufM01(CATALOG_STEPS[step]?.id);"), "Umleitung nur im unbezahlten Weg");
ok(form.includes('goToStep(einstiegErsteM01, "replace");'), "Umleitung ersetzt den Schritt durch die erste Seite von Modul 1 (kein Verlaufseintrag, keine Schleife)");

// 5) Navigation nur innerhalb Modul 1.
const start = form.indexOf("{unpaidPrepay && einstiegAufM01 ? (");
const end = form.indexOf("{onModulStep && !unpaidPrepay ? (", start);
ok(start > 0 && end > start, "Fußzeile des unbezahlten Wegs nur auf den Seiten von Modul 1");
const footer = form.slice(start, end);
ok(footer.includes('data-einstieg-footer="zurueck"') && footer.includes("{step > einstiegErsteM01 ? ("), "„Zurück“ nur innerhalb Modul 1");
ok(footer.includes("goToStep(einstiegM01Seiten[einstiegM01Seiten.indexOf(step) + 1]"), "„Weiter“ nur zur nächsten Seite von Modul 1");
ok(footer.includes("const einstiegLetzterSchritt") === false && form.includes("const einstiegLetzterSchritt = unpaidPrepay && einstiegAufM01 && step === einstiegLetzteM01;"), "Hauptknopf nur auf der letzten Seite von Modul 1");
ok(footer.includes('data-einstieg-footer="paketwahl"') && footer.includes("onClick={submit}"), "Hauptknopf ruft submit (speichert wie bisher, führt zur Paketwahl)");
ok(!footer.includes("MODUL_FOOTER_UEBERSICHT") && !footer.includes("/account") && !/step-MO/.test(footer), "keine Übersicht, kein step-MO");
ok(form.includes("{showModuleLink && !unpaidPrepay ? (") && form.includes("{grundModulLink && !unpaidPrepay ? ("), "Links zur Übersicht fehlen im unbezahlten Weg");
ok(form.includes("{step < INTAKE_STEPS.length + 1 && !unpaidPrepay && <IntakeProgress"), "Fortschritt mit Etappen im unbezahlten Weg ausgeblendet");

// 6) Gast-Login nach dem Hauptknopf: next zeigt auf die letzte Seite von Modul 1, paket bleibt über die Adresse erhalten.
ok(form.includes("next={guestQuestionnaireLoginNext(unpaidPrepay && einstiegLetzteM01 !== undefined ? einstiegLetzteM01 : step)}"), "Login-Formular nach dem Hauptknopf: next auf die letzte Seite von Modul 1");

// 7) Abschlussseite.
ok(form.includes(': prepayHref\n                    ? einstiegWeiterLabel'), "Abschlussseite: gleiche Knopftexte im unbezahlten Weg");

// 8) Bezahlt unverändert.
const paid = form.slice(end, form.indexOf("{!onOverview && !onModulStep && step > firstStep && (", end));
ok(paid.includes("{MODUL_FOOTER_UEBERSICHT}") && paid.includes("{MODUL_FOOTER_SPEICHERN}"), "bezahlt: „Zurück zur Übersicht“ und „Speichern“ bleiben");
ok(MODUL_FOOTER_UEBERSICHT === "Zurück zur Übersicht" && MODUL_FOOTER_SPEICHERN === "Speichern", "Texte der bezahlten Fußzeile unverändert");

console.log("check-einstieg-unbezahlt ok");
