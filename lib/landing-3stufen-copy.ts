/**
 * Texte der Startseite nach dem Mockup v1 (/workspace/gobd-ops/design/landing-3stufen/v1.html),
 * wörtlich. Preise kommen aus lib/pricing.ts. Das Wort-Prüfskript scripts/check-landing-3stufen.ts
 * liest diese Datei.
 * Textlücken (heutige Formulierung, nicht im Mockup): siehe L3_GAPS.
 */
import { PLAN_PACKAGE_ENTRY_TITLE, PLAN_PACKAGE_MEMBER_TITLE } from "@/lib/plan-copy";
import {
  SV_ENTRY_GROSS_LABEL,
  SV_ENTRY_LABEL,
  V3_ENTRY_GROSS_LABEL,
  V3_ENTRY_LABEL,
  V3_ENTRY_WITH_YEAR_GROSS_LABEL,
  V3_YEAR_GROSS_LABEL,
  V3_YEAR_LABEL,
} from "@/lib/pricing";

/** Hero */
export const L3_HERO_EYEBROW = "Ihr Experte für Ihre Verfahrensdokumentation";
export const L3_HERO_HEADLINE = "Verfahrensdokumentation erstellen – geführt statt von Grund auf allein.";
export const L3_HERO_LEAD = `Starten Sie kostenlos mit der GoBD-Ampel: 10 Ja/Nein-Fragen, Ergebnis ohne E-Mail. Die Dokumentation gibt es ab ${SV_ENTRY_LABEL} € netto – Sie starten mit den Grunddaten und bezahlen nach der Paketwahl.`;
export const L3_HERO_START_BUTTON = "Dokumentation kostenlos beginnen";
export const L3_HERO_AMPEL_BUTTON = "Erst GoBD-Status prüfen";
export const L3_HERO_MUSTER_LINK = "Muster ansehen";
export const L3_HERO_TRUST_SUFFIX = `ab ${SV_ENTRY_LABEL} € netto · keine Anmeldung zum Start`;
export const L3_HERO_HINT = "Nur für Unternehmen · Preise zzgl. USt · Keine Steuer- oder Rechtsberatung";
export const L3_SEAL_CAPTION_TITLE = "Ihr Experte für Ihre Verfahrensdokumentation";
export const L3_SEAL_CAPTION_TEXT = "Fragebogen auf Basis des Praxisleitfadens „Verfahrensdokumentation nach GoBD“.";
export const L3_SEAL_ARIA = "Siegel: Ihr Experte für Ihre Verfahrensdokumentation";

/** Ampel-Karte rechts im Hero */
export const L3_AMPEL_CARD = {
  count: "Frage 3 von 10",
  question: "Werden eingehende Rechnungen digital abgelegt?",
  yes: "Ja",
  no: "Nein",
  note: "Ergebnis sofort, ohne E-Mail-Adresse.",
};

/** Drei Pakete */
export const L3_PAKETE_EYEBROW = "Ihre Dokumentation";
export const L3_PAKETE_HEADING = "Drei Wege zur Verfahrensdokumentation";
export const L3_PAKETE_LEAD = "Alle Preise netto zzgl. 19 % USt. Sie starten ohne Anmeldung mit Ihren ersten Angaben; bezahlt wird nach der Paketwahl.";
export const L3_BADGE_SELECTED = "Vorausgewählt";

export type L3Tier = {
  id: "schnell" | "einmalig" | "dauerhaft";
  name: string;
  sub: string;
  price: string;
  priceSmall: string;
  price2?: { price: string; small: string };
  brutto: string;
  bullets: string[];
  button: string;
};

export const L3_TIERS: L3Tier[] = [
  {
    id: "schnell",
    name: "Schnellversion",
    sub: "Standardfassung – sofort nutzbare Standard-Gliederung",
    price: `${SV_ENTRY_LABEL} €`,
    priceSmall: "netto einmalig",
    brutto: `${SV_ENTRY_GROSS_LABEL} € brutto (inkl. 19 % USt)`,
    bullets: [
      "Nur ca. 6 Angaben",
      "Sofort nutzbare Standard-Gliederung für Ihre Größe und Branche, Stellen zum Prüfen markiert",
      "PDF-Download, 30 Tage",
    ],
    button: `Schnellversion für ${SV_ENTRY_LABEL} € starten`,
  },
  {
    id: "einmalig",
    name: PLAN_PACKAGE_ENTRY_TITLE,
    sub: "Standardauswahl – vollständig individuell",
    price: `${V3_ENTRY_LABEL} €`,
    priceSmall: "netto einmalig",
    brutto: `${V3_ENTRY_GROSS_LABEL} € brutto (inkl. 19 % USt)`,
    bullets: [
      "Geführter Fragebogen zu Ihren Abläufen",
      "Vollständig individuell auf Ihren Betrieb angepasst",
      "30 Tage Zugang zum Anpassen und Herunterladen",
    ],
    button: "Jetzt kompletten Zugang buchen",
  },
  {
    id: "dauerhaft",
    name: PLAN_PACKAGE_MEMBER_TITLE,
    sub: "Fortlaufende Updates & Änderungshistorie",
    price: `${V3_ENTRY_LABEL} €`,
    priceSmall: "netto einmalig",
    price2: { price: `+ ${V3_YEAR_LABEL} €`, small: "netto pro Jahr" },
    brutto: `${V3_ENTRY_GROSS_LABEL} € + ${V3_YEAR_GROSS_LABEL} € pro Jahr brutto (${V3_ENTRY_WITH_YEAR_GROSS_LABEL} € im 1. Jahr, inkl. 19 % USt)`,
    bullets: [
      "Alles aus „Einmalig“",
      "Fortlaufende Updates, solange das Jahrespaket läuft",
      "Jederzeit ändern und neue Version erstellen",
      "Nachvollziehbare Änderungshistorie mit Datum",
    ],
    button: "Dauerhaften Zugang buchen",
  },
];

/** So funktioniert’s */
export const L3_STEPS_EYEBROW = "So funktioniert’s";
export const L3_STEPS_HEADING = "In drei Schritten zur Verfahrensdokumentation";
export const L3_STEPS = [
  {
    title: "Kostenlos prüfen und ansehen",
    text: "Machen Sie die GoBD-Ampel und blättern Sie im Muster. Beides ohne Anmeldung und ohne Download.",
  },
  {
    title: "Grunddaten eingeben und Paket wählen",
    text: "Sie starten ohne Anmeldung mit den ersten Angaben zu Ihrem Betrieb und wählen dann Ihr Paket – Schnellversion, Einmalig oder Dauerhaft.",
  },
  {
    title: "Bezahlen und Dokumentation erstellen",
    text: "Nach der Zahlung erhalten Sie Zugang: In der Schnellversion laden Sie direkt Ihr PDF herunter, im Komplettpaket ergänzen Sie die weiteren Angaben Schritt für Schritt im Konto.",
  },
];

/** Trust-Leiste */
export const L3_TRUST = [
  "Nur für Unternehmen",
  "Preise zzgl. 19 % USt",
  "Start ohne Anmeldung",
  "Keine Abo-Pflicht",
  "Keine Steuer- oder Rechtsberatung",
];

/**
 * Lücken: Stellen, an denen der Mockup keinen Text hat und die heutige Formulierung bleibt.
 * - Zusatz „Was ist der Unterschied?“ unter den Paketen (heutiger Text der Preisseite).
 * - Nav, Modulübersicht, FAQ, Abschlussblock, Fußzeile: heutige Texte.
 */
export const L3_GAPS = ["Was ist der Unterschied? (Preisbereich)", "Nav, Module, FAQ, Abschlussblock, Footer"] as const;
