/**
 * PR 5 (Wertvoller Erstkontakt & 3-Paket-Klarheit):
 * 1) Personalisierte Modul-Übersicht auf /fragebogen direkt aus dem 24-Module-Katalog,
 *    dynamisch nach Basisangaben (Rechtsform, Branche, Größe, Kasse, Belegweg), ohne E-Mail-Hürde.
 * 2) Klare 3-Paket-Differenzierung auf Startseite (/) und Kaufpfad (/fragebogen/paket):
 *    49 € Standardfassung, 99 € Einmalig (Standardauswahl), 99 € + 49 €/Jahr Dauerhaft
 *    (nie vorausgewählt, kein „Empfohlen“-Badge).
 * Kein Netz, kein Blob.
 *
 *   npm run check:erstkontakt-pakete
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { berechneBasisModulVorschau } from "../lib/basis-modul-vorschau";
import { MODULE } from "../lib/module/katalog";
import { L3_BADGE_SELECTED, L3_TIERS } from "../lib/landing-3stufen-copy";
import { memberFromPackage } from "../lib/plan-checkout";
import { memberPreselected } from "../lib/pricing-model";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

// 1) Personalisierte Modul-Übersicht aus dem realen 24-Module-Katalog.
const soloDigital = berechneBasisModulVorschau({
  rechtsform: "Freiberufler/sonstige",
  branchen: ["Dienstleistung/Beratung"],
  mitarbeitende: "nur ich",
  kasse: "nein",
  belegweg: "digital",
});
const gastro = berechneBasisModulVorschau({
  rechtsform: "GmbH",
  branchen: ["Gastronomie"],
  mitarbeitende: "6–10",
  kasse: "auto",
  belegweg: "gemischt",
});
const onlinePapier = berechneBasisModulVorschau({
  rechtsform: "UG",
  branchen: ["Onlinehandel"],
  mitarbeitende: "2–5",
  kasse: "nein",
  belegweg: "papier",
});
const kasseManuell = berechneBasisModulVorschau({
  rechtsform: "Einzelunternehmen",
  branchen: ["Dienstleistung/Beratung"],
  mitarbeitende: "nur ich",
  kasse: "ja",
  belegweg: "gemischt",
});
const gastroOhneKasse = berechneBasisModulVorschau({
  rechtsform: "GmbH",
  branchen: ["Gastronomie"],
  mitarbeitende: "6–10",
  kasse: "nein",
  belegweg: "gemischt",
});

ok(MODULE.length === 24 && soloDigital.gesamt === 24, "24-Module-Katalog als Grundlage");
ok(
  soloDigital.ueberschrift === `Diese ${soloDigital.anzahl} Module sind für Ihren Betrieb relevant`,
  "Überschrift nennt dynamische Modulanzahl (Solo digital: " + soloDigital.anzahl + ")",
);
ok(
  gastro.ueberschrift === `Diese ${gastro.anzahl} Module sind für Ihren Betrieb relevant` &&
    gastro.anzahl > soloDigital.anzahl,
  "Gastronomie mit Kasse & Personal hat mehr relevante Module als Solo digital (" +
    gastro.anzahl +
    " > " +
    soloDigital.anzahl +
    ")",
);
ok(
  !soloDigital.module.some((m) => m.id === "m08") &&
    soloDigital.module.some((m) => m.id === "m06") &&
    !soloDigital.module.some((m) => m.id === "m12") &&
    soloDigital.module.some((m) => m.id === "m05"),
  "Solo überwiegend digital: m05 (E-Rechnung) und m06 (Papierbelege) enthalten; m08 (Kasse), m12 (Personal) nicht enthalten",
);
ok(
  gastro.kasseAktiv &&
    gastro.module.some((m) => m.id === "m08" && /TSE|Kasse/i.test(m.begruendung)) &&
    gastro.module.some((m) => m.id === "m12") &&
    gastro.module.some((m) => m.id === "m10") &&
    gastro.module.some((m) => m.id === "m14"),
  "Gastronomie (auto): Kasse/TSE (m08), Lager (m10), Personal (m12), Branche (m14) mit Begründung aktiv",
);
ok(
  kasseManuell.kasseAktiv &&
    kasseManuell.module.some((m) => m.id === "m08") &&
    !gastroOhneKasse.kasseAktiv &&
    !gastroOhneKasse.module.some((m) => m.id === "m08"),
  "Kasse-Schalter Ja/Nein übersteuert die Branchen-Vorbelegung",
);
ok(
  onlinePapier.module.some((m) => m.id === "m13") &&
    onlinePapier.module.some((m) => m.id === "m10") &&
    onlinePapier.module.some((m) => m.id === "m06" && /Papierbelege/i.test(m.begruendung)),
  "Onlinehandel + Papierbelege: m13 (Onlineshop), m10 (Lager) und m06 (Papierbelege) aktiv",
);
ok(
  soloDigital.schwerpunkte.length >= 3 &&
    gastro.schwerpunkte.some((m) => m.id === "m08") &&
    gastro.module.every((m) => m.begruendung.trim().length >= 15),
  "Jedes relevante Modul hat eine konkrete Begründung; Schwerpunkte enthalten Kern- und Betriebsmodule",
);

// 2) Einbindung auf /fragebogen ohne E-Mail-Hürde.
const basisFormSrc = read("app/fragebogen/basis-angaben-form.tsx");
const vorschauCompSrc = read("components/basis-modul-vorschau.tsx");
const idxVorschau = basisFormSrc.indexOf("<BasisModulVorschau");
const idxEmail = basisFormSrc.indexOf('id="basis-email"');
ok(idxVorschau > 0 && idxEmail > idxVorschau, "/fragebogen: Modul-Übersicht steht vor dem E-Mail-Feld (ohne E-Mail-Hürde)");
ok(!basisFormSrc.slice(idxVorschau, idxEmail).includes("felder.email"), "Modul-Übersicht hängt nicht von einer E-Mail-Eingabe ab");
ok(vorschauCompSrc.includes("vorschau.ueberschrift") && vorschauCompSrc.includes("ohne E-Mail-Adresse"), "Vorschau-Komponente rendert die dynamische Überschrift ohne E-Mail-Gate");

// 3) 3-Paket-Differenzierung auf Startseite (/) und im Kaufpfad (/fragebogen/paket).
const [schnell, einmalig, dauerhaft] = L3_TIERS;
ok(
  schnell.price === "49 €" &&
    /Standardfassung/i.test(schnell.sub) &&
    /sofort nutzbare Standard-Gliederung/i.test(schnell.sub + " " + schnell.bullets.join(" ")),
  "Startseite: 49 € Standardfassung mit sofort nutzbarer Standard-Gliederung",
);
ok(
  einmalig.price === "99 €" &&
    /vollständig individuell/i.test(einmalig.sub + " " + einmalig.bullets.join(" ")) &&
    L3_BADGE_SELECTED === "Vorausgewählt",
  "Startseite: 99 € Einmalig als Standardauswahl, vollständig individuell, kein Empfohlen-Badge",
);
ok(
  dauerhaft.price === "99 €" &&
    dauerhaft.price2?.price === "+ 49 €" &&
    /Fortlaufende Updates/i.test(dauerhaft.sub + " " + dauerhaft.bullets.join(" ")) &&
    /Änderungshistorie/i.test(dauerhaft.sub + " " + dauerhaft.bullets.join(" ")),
  "Startseite: 99 € + 49 €/Jahr Dauerhaft mit fortlaufenden Updates & Änderungshistorie",
);

const paketeComp = read("components/landing-3stufen-pakete.tsx");
const planCheckoutComp = read("components/plan-checkout.tsx");
const paketPageSrc = read("app/fragebogen/paket/page.tsx");
const svBtnSrc = read("components/schnellversion-hero.tsx");

ok(
  !/Empfohlen/i.test(paketeComp + planCheckoutComp + paketPageSrc + read("lib/landing-3stufen-copy.ts")),
  "Kein „Empfohlen“-Badge auf Startseite oder Paketauswahl",
);
ok(
  paketeComp.includes('einmalig: "/fragebogen",') &&
    paketeComp.includes('dauerhaft: "/fragebogen?paket=mitglied",') &&
    svBtnSrc.includes('href="/schnellversion"'),
  "Startseite: alle 3 Paket-Links (/schnellversion, /fragebogen, /fragebogen?paket=mitglied) sauber gesetzt",
);
ok(
  /Vollständig individuelle/i.test(planCheckoutComp) &&
    /Fortlaufende Updates & Änderungshistorie/i.test(planCheckoutComp),
  "Kaufpfad (/fragebogen/paket): klare Abgrenzung Einmalig vs. Dauerhaft",
);
ok(
  paketPageSrc.includes('href="/schnellversion"') &&
    /Standardfassung/i.test(paketPageSrc) &&
    /sofort nutzbare Standard-Gliederung/i.test(paketPageSrc),
  "Kaufpfad (/fragebogen/paket): Verweis auf die 49 € Standardfassung (/schnellversion)",
);

const savedPre = process.env.PLAN_MEMBER_PRESELECTED;
delete process.env.PLAN_MEMBER_PRESELECTED;
try {
  ok(memberPreselected() === false, "Dauerhaft ist standardmäßig nie vorausgewählt");
  ok(memberFromPackage(undefined, memberPreselected()) === false, "Ohne ?paket=mitglied ist 99 € Einmalig Standardauswahl");
  ok(memberFromPackage("mitglied", memberPreselected()) === true, "Explizites ?paket=mitglied wählt Dauerhaft");
} finally {
  if (savedPre !== undefined) process.env.PLAN_MEMBER_PRESELECTED = savedPre;
}

// 4) Strenge Wortregel und Sie-Form für alle neuen/aktualisierten Texte.
const FORBIDDEN =
  /(^|[^a-zäöüß])(fertig\w*|reicht\w*|garantiert|garantie\w*|rechtssicher\w*|prüfsicher\w*|prüfungssicher\w*|gobd-konform\w*|intake\w*|zertifiziert\w*|bestseller|minute\w*)/i;
const textsToCheck: string[] = [
  soloDigital.ueberschrift,
  gastro.ueberschrift,
  onlinePapier.ueberschrift,
  ...gastro.module.map((m) => m.begruendung),
  ...onlinePapier.module.map((m) => m.begruendung),
  ...L3_TIERS.flatMap((t) => [t.name, t.sub, t.price, t.brutto, t.button, ...t.bullets]),
];
for (const text of textsToCheck) {
  assert.ok(!FORBIDDEN.test(text), "Verbotenes Wort: " + text);
  assert.ok(!/\b(du|dein\w*|dir)\b/i.test(text), "Sie-Form verletzt: " + text);
  assert.ok(!/Readiness/i.test(text), "Kein sichtbares Readiness: " + text);
  assert.ok(!text.includes("≠"), "Kein ≠-Zeichen: " + text);
}
ok(true, "Wortregel, Sie-Form und Zeichenregel in allen Texten erfüllt");

console.log("check-erstkontakt-pakete ok");
