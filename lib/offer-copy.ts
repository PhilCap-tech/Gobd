import {
  MONTHLY_EUR,
  SETUP_EUR,
  SV_ENTRY_GROSS_LABEL,
  SV_ENTRY_LABEL,
  TODAY_EUR,
  TODAY_GROSS_LABEL,
  V2_ENTRY_GROSS_LABEL,
  V2_ENTRY_LABEL,
  V2_MEMBER_YEAR_LABEL,
  V3_ENTRY_GROSS_LABEL,
  V3_ENTRY_LABEL,
} from "@/lib/pricing";
import { intakeLoginFirstEnabled, isPricingV2 } from "@/lib/pricing-model";
import { PLAN_FACT_LINE, PLAN_PACKAGE_ENTRY_TITLE } from "@/lib/plan-copy";

/**
 * Preismodell v2 (PRICING_MODEL=v2): Preissätze tauschen beim Laden des
 * Moduls (Server, Build). Ohne Variable bleibt jeder Satz wörtlich wie
 * bisher (LEGACY_*).
 * v2-Formulierungen sind vorläufig und sachlich, bis Growth/Legal liefern
 * (Marker aus lib/plan-copy.ts, Merge-Sperre über PLAN_COPY_DRAFT).
 */
const V2 = isPricingV2();

/** Owner Spec 29.09 — same sentence on hero, pricing, and checkout summary. */
export const RESULT_PROMISE =
  "Sie erhalten eine individuell aus Ihren Angaben erstellte Verfahrensdokumentation als PDF und eine Liste offener Punkte. Sie prüfen und ergänzen die Angaben vor der Verwendung.";

/** Basistext 15.10.2026. Beträge bleiben in pricing.ts. */
export const LEGACY_START_PRICE_LINE = `${TODAY_EUR} € zum Start (Einrichtung + 1. Monat), danach ${MONTHLY_EUR} €/Monat, zzgl. USt.`;
/** v2: Wortlaut Legal (BUILDER-UEBERGABE 26.10., Abschnitt 4, Z. 13). */
export const START_PRICE_LINE = V2
  ? "Einmalig: 99 € einmalig je Firma · Dauerhaft: 99 € einmalig + 49 €/Jahr je Firma (verlängert sich jährlich, kündbar laut AGB) · alle Preise zzgl. 19 % USt."
  : LEGACY_START_PRICE_LINE;

/** Checkout lead, branch-page close, and the fine print under paid CTAs. */
export const PRICE_MICRO = START_PRICE_LINE;

/** Kurzform des Kundenpreises (z. B. Steuerberater-Seite: „Mandanten: …“). */
export const CUSTOMER_PRICE_SHORT = V2
  ? `${V2_ENTRY_LABEL} € einmalig, optional Jahrespaket ${V2_MEMBER_YEAR_LABEL} €/Jahr`
  : `${SETUP_EUR} € Einrichtung + ${MONTHLY_EUR} €/Monat`;

/** Homepage only: one line under the price table. Amounts follow pricing.ts. */
export const LEGACY_PRICE_FRAME_LINE = `${TODAY_EUR} € zum Start (Einrichtung + 1. Monat) = individuelles PDF + Liste offener Punkte · danach ${MONTHLY_EUR} €/Monat für Versionen und Pflege, zzgl. USt.`;
export const PRICE_FRAME_LINE = V2
  ? ""
  : LEGACY_PRICE_FRAME_LINE;

/** Homepage hero, directly under the H1. No social-proof counts. */
export const HERO_OUTCOME_LINE =
  "PDF + Offene-Punkte aus Ihren Angaben · Entwurf für Sie und Ihren Steuerberater.";

/** Homepage hero, the sentence directly under the H1. Variante 1, 15.10.2026. */
export const HERO_SCOPE_LINE =
  "Sie beantworten geführte Fragen – wir erstellen daraus Ihre Verfahrensdokumentation als PDF-Entwurf mit Liste offener Punkte.";

/** Compact price box on the homepage hero. Amounts follow pricing.ts. */
export const HERO_PRICE_BOX = START_PRICE_LINE;

/** Homepage: modules in the tool vs chapters in the delivered PDF. */
export const HERO_FACTS_LINE = "24 Module, im PDF gegliedert in 14 Kapitel";

/**
 * Price block inclusion line. The cancellation timing from the old
 * „Monatlich kündbar …“ hint is appended at the call site so it is not repeated.
 */
export const LEGACY_PRICE_INCLUSION_LINE =
  "Alle 24 Module inklusive · keine Zusatzmodule · keine Jahresvorauszahlung · monatlich kündbar";
export const PRICE_INCLUSION_LINE = V2
  ? "Alle 24 Module inklusive · keine Zusatzmodule"
  : LEGACY_PRICE_INCLUSION_LINE;

/** Equal-weight secondary pair in the homepage hero (above the fold). */
export const CTA_CHECK_HERO = "Kostenlose GoBD-Ampel mit PDF-Bericht";
export const CTA_MUSTER_HERO = "Muster ansehen";

export const PRICE_CTA_SUFFIX = START_PRICE_LINE;

/** Shown under the short paid button. The button itself stays CTA_CREATE_WITH_PRICE. */
export const LEGACY_PRICE_AFTER_MICRO = `danach ${MONTHLY_EUR} €/Monat, zzgl. USt.`;
export const PRICE_AFTER_MICRO = V2
  ? `Einmalig, zzgl. USt. Jahrespaket optional (${V2_MEMBER_YEAR_LABEL} €/Jahr).`
  : LEGACY_PRICE_AFTER_MICRO;

export const CTA_CREATE = "Dokumentation erstellen";
export const LEGACY_CTA_CREATE_WITH_PRICE = `Starten für ${TODAY_EUR} € (Einrichtung + 1. Monat)`;
export const CTA_CREATE_WITH_PRICE = V2
  ? `Starten für ${V2_ENTRY_LABEL} €`
  : LEGACY_CTA_CREATE_WITH_PRICE;

/** Account and the readiness mail use the short start line plus the monthly price. */
export const LEGACY_ACCOUNT_PAID_CTA_LABEL = `Starten für ${TODAY_EUR} € (Einrichtung + 1. Monat), danach ${MONTHLY_EUR} €/Monat, zzgl. USt.`;
export const ACCOUNT_PAID_CTA_LABEL = V2
  ? `Starten für ${V2_ENTRY_LABEL} € einmalig, zzgl. USt. Jahrespaket optional (${V2_MEMBER_YEAR_LABEL} €/Jahr).`
  : LEGACY_ACCOUNT_PAID_CTA_LABEL;
export const CTA_MUSTER = "Muster-Dokument ansehen";
/** Einheitliche CTA-Namen (Philip 02.11.2026) für / und /steuerberater. */
export const CTA_START = "Fragebogen kostenlos starten";
export const CTA_START_MICRO = V2
  ? `Start ohne Anmeldung mit Ihren Grunddaten · Pakete ab ${SV_ENTRY_LABEL} € netto (${SV_ENTRY_GROSS_LABEL} € brutto), Zahlung nach Paketwahl.`
  : `${V2_ENTRY_LABEL} € zzgl. USt, Zahlung nach Paketwahl.`;
export const CTA_SAMPLE = "Muster ansehen";
export const CTA_DEMO = "Fragebogen testen";
export const CTA_CHECK = "Kostenlose GoBD-Ampel mit PDF-Bericht";

/** FAQ section „14 Tage Zufriedenheitsgarantie“. */
export const GELD_ZURUECK_HREF = "/faq#erstattung";

/** Short form for hero, sticky bar, and closing CTA. Details stay in the FAQ. */
export const LEGACY_GELD_ZURUECK_MICRO = `Erstattung der ${TODAY_EUR} € zum Start, solange noch kein PDF erzeugt oder heruntergeladen wurde (14 Tage).`;
/** v2: Wortlaut Legal (Abschnitt 4, Z. 63). */
export const GELD_ZURUECK_MICRO = V2
  ? (intakeLoginFirstEnabled() ? PLAN_FACT_LINE : "ab 99 € je Firma zzgl. USt")
  : LEGACY_GELD_ZURUECK_MICRO;

export const DISCLAIMER_ONCE =
  "Wir leisten keine Steuerberatung. Die fachliche Prüfung bleibt bei Ihnen bzw. bei Ihrem Steuerberater.";

/** Owner-Entscheidung 05.10.2026 / 24-Module 05.10.2026: ein Preis je Firma, alle Module inklusive. */
export const ALL_AREAS_LINE =
  "24 Module, alle inklusive – ein Preis für die komplette GoBD-Verfahrensdokumentation.";

export const LEGACY_ALL_AREAS_DETAIL =
  "Ein Abo umfasst bis zu 5 Firmen. Darin enthalten ist das Gesamtdokument mit allen für den Betrieb relevanten Modulen (Unternehmen, Verkauf, Einkauf, Rechnungen, E-Rechnung, Papier, Zahlungsverkehr, Kasse, Buchführung, Warenwirtschaft, Anlagen, Personal, Onlineshop, Branche, Archiv, Fristen, Systeme, Rechte, Sicherung, Kontrollen, Auslagerung, Prüfungszugriff, Änderungen, Pflege). Module, die es bei Ihnen nicht gibt, werden als „nicht vorhanden“ begründet; vorhandene Bereiche werden nicht stillschweigend ausgelassen.";
export const ALL_AREAS_DETAIL = V2
  ? LEGACY_ALL_AREAS_DETAIL.replace(
      "Ein Abo umfasst bis zu 5 Firmen. Darin enthalten ist",
      "Jedes Paket gilt für 1 Firma; weitere Firmen können Sie dazubuchen. Je Firma enthalten ist",
    )
  : LEGACY_ALL_AREAS_DETAIL;

/** Alias for pages that still say Bereiche. */
export const ALL_MODULES_LINE = ALL_AREAS_LINE;
export const ALL_MODULES_DETAIL = ALL_AREAS_DETAIL;

/**
 * Aufwand der Verfahrensdokumentation.
 * Kurz sind der Readiness-Check (drei Schritte, Schritt 1 zeigt „ca. 1 Minute“)
 * und der Betriebs-Check, der die Module freischaltet.
 * Lang ist die Beschreibung der Module. QA 08.10.2026, neun Testfirmen:
 * vollständiges Intake meist etwa 2–3 Stunden, Spanne etwa 1,5–5 Stunden.
 * Eine Gesamtzeit nur als INTAKE_EFFORT_RANGE. Keine Minuten-Zusage für das Gesamtdokument.
 *
 * Neue Blogartikel übernehmen INTAKE_EFFORT_LINE wörtlich.
 * Enthält ein Artikel noch die alte Minuten-Angabe, ersetzt sie
 * rewriteLegacyEffortClaims beim Rendern. Siehe content/blog/README.md.
 */
export const INTAKE_EFFORT_LINE =
  "Der Einstieg ist der kurze Betriebs-Check; die Module füllen Sie danach in Etappen aus. Der Zwischenstand wird gespeichert, offene Module erscheinen als To-dos in Ihrem Konto, und „Später ausfüllen“ ist möglich.";

/** Nur dort, wo eine Gesamtdauer genannt wird (FAQ). Spanne aus dem QA-Durchlauf vom 08.10.2026. */
export const INTAKE_EFFORT_RANGE =
  "Für das vollständige Ausfüllen der bei Ihnen aktiven Module rechnen Sie orientierend mit etwa 2–3 Stunden, in der Spanne von etwa 1,5 bis 5 Stunden — je nachdem, wie viele Module vorkommen und wie griffbereit die Angaben sind.";

/** Readiness-Check bleibt der kurze Überblick. Die Dokumentation ist der längere, unterteilbare Teil. */
export const READINESS_EFFORT_NOTE = `Dieser Check ist der kurze Überblick in drei Schritten. ${INTAKE_EFFORT_LINE}`;

/** Steuerberater-Seite: der Mandant füllt aus, nicht die Kanzlei. */
export const PARTNER_EFFORT_LINE =
  "Für den Mandanten ist der Betriebs-Check der kurze Einstieg. Die Module füllt der Mandant in Etappen aus. Der Zwischenstand wird gespeichert, offene Module erscheinen als To-dos im Konto, und „Später ausfüllen“ ist möglich.";

/**
 * Macht alte Blog-Schlüsse ehrlich, auch wenn die tägliche Blog-Routine
 * den früheren Satz noch einsetzt. Garantie-, Preis- und Beratungssätze
 * bleiben stehen, weil sie nicht Teil der Muster sind.
 * Muster stehen als Konstruktor, damit der öffentliche Text die alte Zusage nicht mehr enthält.
 */
/**
 * Upsell auf Musterseiten, am Demo-Ende und als letzte Seite der Muster-PDFs.
 * Wortlaut 15.10.2026. Beträge kommen aus pricing.ts. Der Einstieg ist
 * START_PRICE_LINE; „alle 24 Module inklusive“ bleibt stehen.
 * Uploads bleiben drin: Datei-Upload und öffnen im Intake, Abruf über
 * /api/module-upload/file. Frühere Fassungen bleiben drin: Versionshistorie
 * im Konto verlinkt jede Fassung auf ihren PDF-Download.
 * Die Fußnote ist enthalten; das hochgestellte ¹ bleibt deshalb stehen.
 */
export const UPSELL_HEADLINE =
  "Das Muster zeigt eine fiktive Firma. Ihre Dokumentation zeigt Ihren Betrieb.";

export const UPSELL_SECTION_1_TITLE = "Ihre Abläufe statt Beispiel";

export const UPSELL_SECTION_1_TEXT =
  "Das Muster beschreibt ein erfundenes Unternehmen. Ihr Entwurf entsteht aus Ihren Angaben: Ihre Abläufe, Ihre Systeme, Ihre Verantwortlichen. Dazu erhalten Sie eine Liste offener Punkte, die Sie prüfen und ergänzen.";

export const UPSELL_SECTION_2_TITLE = "Keine einmalige Sache";

export const UPSELL_SECTION_2_TEXT =
  "Eine einmal erstellte Fassung bildet nur den heutigen Stand ab. Ändern sich Software, Abläufe oder Zuständigkeiten, ist die Verfahrensdokumentation nachzuziehen. Frühere Fassungen bleiben aufbewahrungspflichtig, Änderungen müssen nachvollziehbar versioniert sein.¹";

export const LEGACY_UPSELL_SECTION_3_TITLE = "Darum ein Monatsabo";
export const UPSELL_SECTION_3_TITLE = V2
  ? ""
  : LEGACY_UPSELL_SECTION_3_TITLE;

export const UPSELL_BULLETS = [
  "Versionierung: jede Fassung mit Änderungshistorie",
  "Speicherung Ihrer Dokumentation und früherer Fassungen",
  "Änderungen jederzeit nachtragen, wenn sich in Ihrem Betrieb etwas ändert",
  "Konto mit To-dos für offene Punkte und Module, inklusive Uploads",
] as const;

export const UPSELL_EFFORT_NOTE =
  "Sie können in Etappen arbeiten, der Stand wird gespeichert.";

export const LEGACY_UPSELL_PRICE = `${TODAY_EUR} € zum Start (Einrichtung + 1. Monat), danach ${MONTHLY_EUR} €/Monat, zzgl. USt. · monatlich kündbar · alle 24 Module inklusive`;
export const UPSELL_PRICE = V2
  ? ""
  : LEGACY_UPSELL_PRICE;

export const LEGACY_UPSELL_PRICE_BREAKDOWN = `${TODAY_EUR} € zum Start = ${SETUP_EUR} € Einrichtung + ${MONTHLY_EUR} € für den 1. Monat, zzgl. USt. (brutto ${TODAY_GROSS_LABEL} €)`;
export const UPSELL_PRICE_BREAKDOWN = V2
  ? `${V2_ENTRY_LABEL} € einmalig zzgl. USt. (brutto ${V2_ENTRY_GROSS_LABEL} €)`
  : LEGACY_UPSELL_PRICE_BREAKDOWN;

export const UPSELL_CTA = "Eigene Dokumentation erstellen";

export const UPSELL_CTA_HREF = "/checkout";

export const UPSELL_DISCLAIMER =
  "Sie erhalten einen Entwurf, den Sie prüfen und ergänzen · keine Steuerberatung";

export const UPSELL_FOOTNOTE =
  "¹ Vgl. GoBD (BMF-Schreiben vom 28.11.2019 in der Fassung vom 14.07.2025), Rz. 150 und 154; § 147 AO.";

export const PDF_UPSELL_HEADLINE = "Dieses Muster zeigt eine fiktive Firma.";

export const LEGACY_PDF_UPSELL_BODY =
  "Ihre Verfahrensdokumentation beschreibt Ihre eigenen Abläufe, Systeme und Verantwortlichen – als Entwurf mit Liste offener Punkte. Ändern sich Software, Abläufe oder Zuständigkeiten, ist sie nachzuziehen; frühere Fassungen sind aufzubewahren.¹ Im Monatsabo werden Ihre Fassungen versioniert und gespeichert, Sie tragen Änderungen jederzeit nach, To-dos und Uploads liegen in Ihrem Konto. Sie können in Etappen arbeiten, der Stand wird gespeichert.";
export const PDF_UPSELL_BODY = V2
  ? LEGACY_PDF_UPSELL_BODY.replace("Im Monatsabo werden", "Mit der Jahresmitgliedschaft werden")
  : LEGACY_PDF_UPSELL_BODY;

export const PDF_UPSELL_PRICE = UPSELL_PRICE;

export const PDF_UPSELL_URL = "gobd-doku-erstellen.de/checkout";

export const PDF_UPSELL_CTA = `Eigene Dokumentation erstellen: ${PDF_UPSELL_URL}`;

export const PDF_UPSELL_DISCLAIMER =
  "Entwurf zum Prüfen und Ergänzen · keine Steuerberatung";

export const PDF_UPSELL_FOOTNOTE = "¹ Vgl. GoBD Rz. 150, 154; § 147 AO.";

export function rewriteLegacyEffortClaims(source: string): string {
  const withEinstieg = new RegExp(
    "(?:Ca\\.\\s*)?5\\s*[–-]\\s*8\\s*Minuten(?:\\s+für\\s+den)?\\s*Einstieg\\.?", // allow-forbidden
    "g",
  );
  const bare = new RegExp(
    "(?:Ca\\.\\s*)?(?<!\\d)5\\s*[–-]\\s*8\\s*Minuten\\.?", // allow-forbidden
    "g",
  );
  return source
    .replace(withEinstieg, INTAKE_EFFORT_LINE)
    .replace(bare, INTAKE_EFFORT_LINE)
    .replace(/kurzes Intake/g, "geführter Fragebogen")
    .replace(
      /Einstieg typischerweise wenige Minuten, Nacharbeit bleibt/g,
      "Betriebs-Check kurz, Module in Etappen; Zwischenstand bleibt gespeichert",
    )
    .replace(/oft schnell, Fragen führen/g, "Fragen führen, Ausfüllen in Etappen");
}
