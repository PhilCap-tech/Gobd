/**
 * GB-75 (Philip/CoS 16.12.2026): unbezahlt vor der Zahlung nur Modul 1 (Seiten 1–5), dann Paketwahl und Zahlung.
 * Kein Netz, kein Blob.
 *
 *   npm run check:einstieg-unbezahlt
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EINSTIEG_BEZAHLT_SATZ,
  EINSTIEG_BROWSER_SATZ,
  EINSTIEG_GAST_LEAD,
  EINSTIEG_GAST_START_SATZ,
  EINSTIEG_H1,
  EINSTIEG_KONTO_LEAD,
  EINSTIEG_LEAD,
  EINSTIEG_LOGIN_SATZ,
  EINSTIEG_WEITER_PAKETAUSWAHL,
  EINSTIEG_WEITER_ZAHLUNG,
  PAKET_WEITER_ZAHLUNG,
  einstiegPaketVorausgewaehlt,
  einstiegUmleitungAufM01,
  istM01Schritt,
} from "../lib/einstieg-unbezahlt-copy";
import { GUEST_LEAD } from "../lib/guest-start";
import { paketFirmaAusM01 } from "../lib/einstieg-unbezahlt-copy";
import { PAKET_INTRO, serializeQuestionnaireStepParams, stepToQuestionnaireParams } from "../lib/fragebogen";
import { ABSCHLUSS_SCHRITT } from "../lib/abschluss-schritt";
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
// CoS 16.12. 14:02: Gastseite mit den datenschutzrelevanten Sätzen wörtlich aus GUEST_LEAD.
ok(GUEST_LEAD === [EINSTIEG_GAST_START_SATZ, EINSTIEG_BROWSER_SATZ, EINSTIEG_LOGIN_SATZ, EINSTIEG_BEZAHLT_SATZ].join(" "), "GUEST_LEAD unverändert, in seine vier Sätze zerlegt");
ok(EINSTIEG_BROWSER_SATZ === "Ihre Angaben speichern wir zunächst nur in diesem Browser auf Ihrem Gerät.", "Browsersatz wörtlich");
ok(EINSTIEG_GAST_LEAD === EINSTIEG_LEAD && EINSTIEG_GAST_LEAD.includes(EINSTIEG_BROWSER_SATZ), "Gast-Einleitung enthält den Browsersatz aus GUEST_LEAD wörtlich");
ok(EINSTIEG_GAST_LEAD.split(EINSTIEG_BROWSER_SATZ).length === 2, "Browsersatz steht nur einmal");
ok(!EINSTIEG_GAST_LEAD.includes(EINSTIEG_BEZAHLT_SATZ) && !EINSTIEG_LOGIN_SATZ.includes("Bezahlt wird erst"), "nur „Bezahlt wird erst …“ entfällt");
ok(page.includes("<h1>{EINSTIEG_H1}</h1>") && page.includes('<p className="lead">{EINSTIEG_GAST_LEAD}</p>') && page.includes('<p className="lead">{EINSTIEG_LOGIN_SATZ}</p>'), "Gastseite zeigt H1, Einleitung und Anmeldesatz");
ok(!page.slice(page.indexOf("fragebogen-gast"), page.indexOf("if (!email) {")).includes("Bezahlt wird erst"), "Gastseite ohne „Bezahlt wird erst …“");
// Angemeldet unbezahlt.
ok(
  EINSTIEG_KONTO_LEAD ===
    "Zuerst einige Angaben zu Ihrem Betrieb. Danach wählen Sie Ihr Paket und bezahlen. Die weiteren Angaben ergänzen Sie anschließend Schritt für Schritt in Ihrem Konto.",
  "Einleitung angemeldet unbezahlt wörtlich",
);
ok(page.split("<h1>{EINSTIEG_H1}</h1>").length === 3 && page.includes('<p className="lead">{EINSTIEG_KONTO_LEAD}</p>'), "angemeldet unbezahlt: H1 und Einleitung");
ok(!EINSTIEG_KONTO_LEAD.includes("Browser"), "Einleitung angemeldet ohne Browsersatz");
// Paketseite.
ok(PAKET_INTRO === "Nach der Zahlung ergänzen Sie die weiteren Angaben in Ihrem Konto und erstellen dort Ihre Verfahrensdokumentation als PDF.", "Paketseite: Unterzeile wörtlich");
ok(PAKET_WEITER_ZAHLUNG === "Weiter zur Zahlung", "Paketseite: Knopf „Weiter zur Zahlung“");
const paket = read("app/fragebogen/paket/page.tsx");
const checkout = read("app/checkout/checkout-form.tsx");
ok(paket.includes("<p className=\"lead\">{PAKET_INTRO}</p>") && paket.includes("paketSeite"), "Paketseite zeigt Unterzeile und setzt paketSeite");
ok(!read("app/checkout/page.tsx").includes("paketSeite"), "/checkout ohne paketSeite");
ok(checkout.includes(": paketSeite\n                ? PAKET_WEITER_ZAHLUNG"), "Paketseite: Knopf „Weiter zur Zahlung“");
ok(checkout.includes("{paketSeite ? null : (\n        <p className=\"hint\">"), "Paketseite: kein Hinweis unter dem Knopf");
ok(checkout.includes('"Weiter zum Fragebogen"}') && checkout.includes('"Jetzt bestellen"'), "andere Checkout-Wege behalten ihre Knopftexte");
for (const text of [EINSTIEG_KONTO_LEAD, EINSTIEG_GAST_LEAD, PAKET_INTRO, PAKET_WEITER_ZAHLUNG]) {
  ok(!FORBIDDEN.test(text), "ohne verbotene Wörter: " + text.slice(0, 40));
}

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

// 9) Kopfzeile (CoS 16.12. 14:38): überall wie auf der Startseite „Anmelden“ ohne Sitzung, „Mein Konto“ mit Sitzung.
const header = read("components/site-header.tsx");
ok(header.includes("kontoNav = true,"), "gemeinsame Kopfzeile nutzt überall den Konto-Link der Startseite");
ok(header.includes("kontoNav ? <KontoNavLink /> : <Link href=\"/account\">Konto</Link>"), "Kopfzeile: Konto-Link der Startseite statt „Konto“");
const kontoNav = read("components/konto-nav-link.tsx");
ok(kontoNav.includes('KONTO_NAV_LOGGED_OUT = "Anmelden"') && kontoNav.includes('KONTO_NAV_LOGGED_IN = "Mein Konto"'), "Texte „Anmelden“ und „Mein Konto“ unverändert");
for (const rel of ["app/fragebogen/page.tsx", "app/fragebogen/paket/page.tsx"]) {
  const src = read(rel);
  ok(src.includes("<SiteHeader") && !src.includes("kontoNav={false}"), rel + ": Kopfzeile mit „Anmelden“/„Mein Konto“");
}

// 10) Paketseite (CoS 16.12. 14:38): „Firma“ aus M01 „Unternehmen“.
ok(paketFirmaAusM01({ katalog: { A01: { values: { company: "  Muster GmbH " } } } }, "Konto GmbH") === "Muster GmbH", "Firma aus M01 „Unternehmen“ des Entwurfs");
ok(paketFirmaAusM01({ katalog: { A01: { values: { company: "" } } } }, "Konto GmbH") === "Konto GmbH", "ohne M01-Unternehmen bleibt der Firmenname des Kontos");
ok(paketFirmaAusM01(null, "") === "" && paketFirmaAusM01({ katalog: { A01: { values: { company: 5 } } } }, "K") === "K", "ohne Entwurf oder bei falschem Typ bisheriger Wert");
const paketSrc = read("app/fragebogen/paket/page.tsx");
ok(paketSrc.includes("initialCompany={paketFirmaAusM01((await loadIntakeDraft(draftKey).catch(() => null))?.answers, bound?.name ?? \"\")}"), "Paketseite setzt „Firma“ serverseitig aus dem eigenen Entwurf");
ok(paketSrc.includes("if (!email && intakeGuestStartEnabled())") && paketSrc.indexOf("<LoginForm") < paketSrc.indexOf("<CheckoutForm"), "Gast sieht auf der Paketseite das Login-Formular, nicht das CheckoutForm (Gastfall: GB-76)");
ok(/id="company"[\s\S]{0,200}value=\{company\}/.test(read("app/checkout/checkout-form.tsx")) && !/id="company"[\s\S]{0,200}(readOnly|disabled)/.test(read("app/checkout/checkout-form.tsx")), "„Firma“ bleibt bearbeitbar");

// 11) Hotfix Abschluss-Seite (Prod 17.12.): ?schritt=abschluss bleibt nach dem Laden des Server-Entwurfs in der Adresse.
{
  ok(ABSCHLUSS_SCHRITT === "abschluss", "Abschluss-Schritt heißt abschluss");
  ok(stepToQuestionnaireParams(ABSCHLUSS_SCHRITT).schritt === "abschluss", "Abschluss-Seite schreibt ?schritt=abschluss");
  ok(
    serializeQuestionnaireStepParams("schritt=abschluss", stepToQuestionnaireParams(ABSCHLUSS_SCHRITT)) === "/fragebogen?schritt=abschluss",
    "angemeldet unbezahlt: ?schritt=abschluss bleibt nach dem Wiederherstellen des Entwurfs",
  );
  ok(
    serializeQuestionnaireStepParams("entity_id=firm-a&schritt=abschluss", stepToQuestionnaireParams(ABSCHLUSS_SCHRITT)) ===
      "/fragebogen?entity_id=firm-a&schritt=abschluss",
    "Konto-Link mit entity_id: ?schritt=abschluss bleibt",
  );
  ok(
    serializeQuestionnaireStepParams("paket=mitglied&schritt=abschluss", stepToQuestionnaireParams(ABSCHLUSS_SCHRITT)) ===
      "/fragebogen?paket=mitglied&schritt=abschluss",
    "paket=mitglied: ?schritt=abschluss bleibt",
  );
  ok(
    serializeQuestionnaireStepParams("schritt=abschluss", stepToQuestionnaireParams("step-M01")) === "/fragebogen?schritt=step-M01&modul=m01",
    "Wechsel von der Abschluss-Seite zu M01 ersetzt schritt=abschluss",
  );
  ok(stepToQuestionnaireParams("not-a-step").schritt === "", "ungültige Schritt-Ids fallen weiter weg");
  ok(
    form.includes('stepToQuestionnaireParams(target === INTAKE_STEPS.length ? ABSCHLUSS_SCHRITT : CATALOG_STEPS[target]?.id)'),
    "syncStepUrl schreibt für die Abschluss-Seite schritt=abschluss",
  );
  // Server-Entwurf mit gespeichertem Schritt außerhalb M01 und vorhandenem Firmennamen: Abschluss bleibt angefragt,
  // solange die Adresse schritt=abschluss trägt.
  ok(form.includes("const abschlussAngefragt = initialStepId === ABSCHLUSS_SCHRITT && isGesamt(prefilled);"), "Laden des Server-Entwurfs: ausdrücklich angefragtes ?schritt=abschluss gewinnt gegen den gespeicherten Schritt");
  ok(form.includes("? INTAKE_STEPS.length\n          : req.step ??"), "Laden des Server-Entwurfs: bei schritt=abschluss bleibt die Abschluss-Seite");
  ok(!einstiegUmleitungAufM01(CATALOG_STEPS[CATALOG_STEPS.length]?.id), "Abschluss-Seite wird nicht auf M01 umgeleitet");
  for (const sid of ["step-MO", "step-M02", "step-M05", "step-M24"]) ok(einstiegUmleitungAufM01(sid), sid + " würde unbezahlt auf M01 umleiten, wenn er statt Abschluss wiederhergestellt wird");
}

console.log("check-einstieg-unbezahlt ok");
