/**
 * Paket D (P1 — Einstieg, Modulvorschau & Checkout-Übergang):
 * 1) /fragebogen Reihenfolge: Branche, Betriebsgröße & optionale Hinweise vor <BasisModulVorschau />,
 *    Firmendaten, Anschrift & E-Mail erst danach (kein E-Mail-Gate).
 * 2) Leerzustand: Ohne Branche/Betriebsgröße keine pauschale „18 Module“-Anzeige.
 * 3) Fachliche Korrektur: Belegweg „überwiegend digital“ schließt Papierbelege (m06) NICHT aus.
 * 4) Optionale Hinweise (Kasse, Buchhaltungssoftware, Belegweg) werden gespeichert und als
 *    unbestätigte Vorschläge in den Betriebs-Check übernommen.
 * 5) Post-Checkout-Übergang führt direkt in den offenen Betriebs-Check (step-BC) bzw. nach
 *    dessen Abschluss weiter zu den Modulen, bei vollständigem Erhalt aller Grunddaten.
 * 6) Wortregel, Sie-Form und Zeichenregel.
 *
 *   npm run check:paket-d-einstieg
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  BASIS_LEER,
  antwortenMitBasis,
  basisAusAntworten,
} from "../lib/basis-angaben";
import {
  berechneBasisModulVorschau,
  einstiegVorschlaegeFuerBetriebsCheck,
  hatBasisModulAuswahl,
} from "../lib/basis-modul-vorschau";
import { guestAdoptPutBody } from "../lib/guest-start";
import { nextPostCheckoutStepId } from "../lib/intake-draft-step";
import {
  betriebsCheckVollstaendig,
  ensureGesamt,
  setCheckAntwort,
  uebernehmeEinstiegVorschlaege,
} from "../lib/module/status";
import { CHECK_KEYS } from "../lib/module/typen";
import { adoptPaidDraft } from "../lib/prepay-draft";
import { emptyAnswers, type CheckoutIdentity } from "../lib/types";
import type { IntakeDraft } from "../lib/intake-draft-shared";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

async function main() {
// 1) Formular-Reihenfolge auf /fragebogen: Wert zuerst, Firmendaten & E-Mail erst nach der Modulvorschau.
const basisFormSrc = read("app/fragebogen/basis-angaben-form.tsx");
const idxBranche = basisFormSrc.indexOf("Branche (Tätigkeiten)");
const idxGroesse = basisFormSrc.indexOf('id="basis-mitarbeitende"');
const idxSoftware = basisFormSrc.indexOf('id="basis-software"');
const idxKasse = basisFormSrc.indexOf("Kasse / Bargeld (optional)");
const idxBelegweg = basisFormSrc.indexOf("Belegweg (optional)");
const idxVorschau = basisFormSrc.indexOf("<BasisModulVorschau");
const idxCompany = basisFormSrc.indexOf('id="basis-company"');
const idxRechtsform = basisFormSrc.indexOf('id="basis-rechtsform"');
const idxStreet = basisFormSrc.indexOf('id="basis-street"');
const idxZip = basisFormSrc.indexOf('id="basis-zip"');
const idxCity = basisFormSrc.indexOf('id="basis-city"');
const idxEmail = basisFormSrc.indexOf('id="basis-email"');

ok(
  idxBranche > 0 &&
    idxGroesse > idxBranche &&
    idxSoftware > idxGroesse &&
    idxKasse > idxSoftware &&
    idxBelegweg > idxKasse &&
    idxVorschau > idxBelegweg,
  "/fragebogen: Branche, Betriebsgröße, Software, Kasse & Belegweg stehen vor <BasisModulVorschau />",
);
ok(
  idxCompany > idxVorschau &&
    idxRechtsform > idxCompany &&
    idxStreet > idxRechtsform &&
    idxZip > idxStreet &&
    idxCity > idxZip &&
    idxEmail > idxCity,
  "/fragebogen: Firmendaten, Anschrift und E-Mail stehen erst nach <BasisModulVorschau /> (kein E-Mail-Gate)",
);

// 2) Leerzustand: Keine pauschalen „18 relevanten Module“ ohne Branche/Betriebsgröße.
ok(
  !hatBasisModulAuswahl({ branchen: [], mitarbeitende: "" }),
  "Leerzustand: ohne Branche und Betriebsgröße keine Modulvorschau",
);
ok(
  hatBasisModulAuswahl({ branchen: ["Handwerk"], mitarbeitende: "" }) &&
    hatBasisModulAuswahl({ branchen: [], mitarbeitende: "2–5" }),
  "Sobald mindestens Branche oder Betriebsgröße gewählt ist, wird die Modulvorschau aktiv",
);
const vorschauCompSrc = read("components/basis-modul-vorschau.tsx");
ok(
  vorschauCompSrc.includes('data-basis-modul-vorschau="empty"') &&
    vorschauCompSrc.includes('data-basis-modul-vorschau="ready"') &&
    vorschauCompSrc.includes("hatBasisModulAuswahl({ branchen, mitarbeitende })") &&
    !vorschauCompSrc.includes("18"),
  "BasisModulVorschau unterscheidet sauber zwischen Leerzustand und aktiver Vorschau (kein pauschales „18 Module“)",
);

// 3) Fachliche Korrektur: Belegweg „überwiegend digital“ schließt Papierbelege (m06) NICHT aus.
const digitalVorschau = berechneBasisModulVorschau({
  rechtsform: "Einzelunternehmen",
  branchen: ["Dienstleistung/Beratung"],
  mitarbeitende: "nur ich",
  kasse: "nein",
  belegweg: "digital",
});
const m06Digital = digitalVorschau.module.find((m) => m.id === "m06");
ok(
  Boolean(m06Digital) && /Papierbelege/i.test(m06Digital?.begruendung ?? ""),
  "Belegweg „überwiegend digital“: Modul 6 (Papierbelege) bleibt enthalten und fachlich begründet",
);

// 4) Optionale Hinweise werden gespeichert und als Vorschläge in den Betriebs-Check übernommen (nicht vorab bestätigt).
const saved = antwortenMitBasis(emptyAnswers(), {
  ...BASIS_LEER,
  company: "Nordlicht Beratung GmbH",
  rechtsform: "GmbH",
  street: "Hafenweg 12",
  zip: "20457",
  city: "Hamburg",
  branchen: ["Dienstleistung/Beratung"],
  mitarbeitende: "2–5",
  buchhaltungssoftware: "lexoffice",
  kasse: "ja",
  belegweg: "digital",
  email: "test@example.de",
});
const restoredBasis = basisAusAntworten(saved);
ok(
  restoredBasis.company === "Nordlicht Beratung GmbH" &&
    restoredBasis.buchhaltungssoftware === "lexoffice" &&
    restoredBasis.kasse === "ja" &&
    restoredBasis.belegweg === "digital",
  "Optionale Hinweise (Software, Kasse, Belegweg) und Grunddaten überleben antwortenMitBasis -> basisAusAntworten",
);
ok(
  !betriebsCheckVollstaendig(saved) &&
    Object.keys(saved.module?.check ?? {}).length === 0 &&
    (saved.module?.software ?? []).length === 0,
  "Einstiegs-Hinweise werden noch NICHT als bestätigte Betriebs-Check-Antworten gewertet",
);

const vorschlaege = einstiegVorschlaegeFuerBetriebsCheck(saved.module?.einstiegVorschlag);
ok(
  vorschlaege.check.bargeld === "ja" &&
    vorschlaege.check.erechnung === "ja" &&
    vorschlaege.check.papier === "ja" &&
    vorschlaege.softwareId === "lexoffice" &&
    vorschlaege.papierHinweisBeiDigital === true,
  "Betriebs-Check-Vorschläge aus Einstieg: Kasse=ja, E-Rechnung=ja, Papier=ja (trotz überwiegend digital), Software=lexoffice",
);

const uebernommen = uebernehmeEinstiegVorschlaege(saved);
ok(
  uebernommen.module?.check?.bargeld === "ja" &&
    uebernommen.module?.check?.erechnung === "ja" &&
    uebernommen.module?.check?.papier === "ja" &&
    (uebernommen.module?.software ?? []).includes("lexoffice"),
  "Nach Bestätigung übernimmt uebernehmeEinstiegVorschlaege alle Vorschläge in den Betriebs-Check",
);

// Bereits beantwortete Fragen werden bei Übernahme nicht überschrieben.
const mitEigenerAntwort = setCheckAntwort(saved, "papier", "nein");
const nachUebernahme = uebernehmeEinstiegVorschlaege(mitEigenerAntwort);
ok(
  nachUebernahme.module?.check?.papier === "nein" && nachUebernahme.module?.check?.bargeld === "ja",
  "Bereits bestätigte Betriebs-Check-Antworten werden von Vorschlägen nicht überschrieben",
);

const bcCompSrc = read("components/betriebs-check.tsx");
ok(
  bcCompSrc.includes("einstiegVorschlaegeFuerBetriebsCheck") &&
    bcCompSrc.includes("uebernehmeEinstiegVorschlaege") &&
    bcCompSrc.includes("data-einstieg-vorschlag") &&
    bcCompSrc.includes("chip suggested"),
  "BetriebsCheckStep zeigt Einstiegs-Vorschläge sichtbar zur Bestätigung an",
);

// 5) Post-Checkout-Übergang: Offener Betriebs-Check -> step-BC; fertiger Betriebs-Check -> nächstes offenes Modul.
ok(
  nextPostCheckoutStepId(saved) === "step-BC",
  "Nach Grunddaten mit offenem Betriebs-Check führt nextPostCheckoutStepId direkt in step-BC",
);
let checkErledigt = ensureGesamt(saved);
for (const key of CHECK_KEYS) {
  checkErledigt = setCheckAntwort(checkErledigt, key, "ja");
}
const stepNachCheck = nextPostCheckoutStepId(checkErledigt);
ok(
  stepNachCheck.startsWith("step-M01"),
  "Nach abgeschlossenem Betriebs-Check führt nextPostCheckoutStepId weiter zu Modul 1 (" + stepNachCheck + ")",
);

// Guest-Adopt bei bezahlter Session normalisiert auch ältere step-M01-Entwürfe auf step-BC, solange Check offen ist.
const paidGuestBody = guestAdoptPutBody({
  draftKey: "session:cs_live_123:gesamt",
  email: "kunde@example.de",
  entityId: "",
  modus: "gesamt",
  sessionId: "cs_live_123",
  serverRevision: 0,
  snapshot: {
    answers: saved,
    step: 0,
    stepId: "step-M01",
    savedAt: new Date().toISOString(),
    revision: 2,
  },
});
ok(
  paidGuestBody.stepId === "step-BC",
  "Gast-Übernahme nach Checkout (sessionId gesetzt) leitet offenen Betriebs-Check direkt in step-BC",
);

// adoptPaidDraft (angemeldet unbezahlt -> bezahlt) ebenfalls direkt in step-BC und erhält alle Grunddaten.
const store = new Map<string, IntakeDraft>();
const sourceKey = "email:kunde@example.de:gesamt";
store.set(sourceKey, {
  draftKey: sourceKey,
  email: "kunde@example.de",
  entityId: "",
  stripeSessionId: "",
  documentId: "",
  step: 0,
  stepId: "step-M01",
  answers: saved,
  revision: 1,
  updatedAt: new Date().toISOString(),
});
const identity: CheckoutIdentity = {
  stripeSessionId: "cs_live_456",
  stripeCustomerId: "cus_live_456",
  email: "kunde@example.de",
  company: "Nordlicht Beratung GmbH",
  draftKey: sourceKey,
  entityId: "",
  stub: false,
};
const adoptRes = await adoptPaidDraft(
  { sessionEmail: "kunde@example.de", identity },
  {
    load: async (key) => store.get(key) ?? null,
    save: async (draft) => {
      store.set(draft.draftKey, draft);
    },
  },
);
const paidDraft = store.get("session:cs_live_456:gesamt");
ok(
  adoptRes === "copied" &&
    paidDraft?.stepId === "step-BC" &&
    paidDraft?.answers?.katalog?.A01?.values?.company === "Nordlicht Beratung GmbH" &&
    paidDraft?.answers?.module?.einstiegVorschlag?.buchhaltungssoftware === "lexoffice",
  "adoptPaidDraft setzt stepId=step-BC und bewahrt Grunddaten + Einstiegs-Vorschläge vollständig",
);

// 6) Strenge Wortregel, Sie-Form und Zeichenregel auf neuen/aktualisierten Texten.
const FORBIDDEN =
  /(^|[^a-zäöüß])(fertig\w*|reicht\w*|garantiert|garantie\w*|rechtssicher\w*|prüfsicher\w*|prüfungssicher\w*|gobd-konform\w*|intake\w*|zertifiziert\w*|bestseller|minute\w*)/i;
const textsToCheck = [
  ...vorschlaege.hinweise,
  m06Digital?.begruendung ?? "",
  "Wählen Sie oben mindestens Ihre Branche oder Betriebsgröße aus. Anschließend sehen Sie hier direkt Ihre persönliche, vorläufige Modul-Übersicht – komplett ohne E-Mail-Adresse.",
  "Diese Angaben werden direkt in Ihre Dokumentation übernommen und nicht erneut abgefragt.",
  "Ihre optionalen Angaben aus dem ersten Schritt sind hier als Vorschlag hinterlegt. Erst mit Ihrer Bestätigung werden sie in den Betriebs-Check übernommen:",
];
for (const text of textsToCheck) {
  assert.ok(!FORBIDDEN.test(text), "Verbotenes Wort: " + text);
  assert.ok(!/\b(du|dein\w*|dir)\b/i.test(text), "Sie-Form verletzt: " + text);
  assert.ok(!/Readiness/i.test(text), "Kein sichtbares Readiness: " + text);
  assert.ok(!text.includes("≠"), "Kein Ungleich-Zeichen: " + text);
}
ok(true, "Wortregel, Sie-Form und Zeichenregel in allen Paket-D-Texten erfüllt");

console.log("check-paket-d-einstieg ok");
}
main().catch((err) => { console.error(err); process.exit(1); });
