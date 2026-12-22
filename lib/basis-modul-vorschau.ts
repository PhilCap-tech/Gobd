/**
 * Personalisierte Modul-Übersicht für den Erstkontakt auf /fragebogen.
 * Berechnet direkt aus dem realen 24-Module-Katalog (lib/module/katalog.ts),
 * welche Module auf Basis der ersten Betriebsdaten (Branche, Mitarbeitende,
 * Rechtsform, Kasse/Bargeld, Belegweg) voraussichtlich relevant sind – ohne E-Mail-Hürde.
 */
import { MODULE } from "@/lib/module/katalog";
import type {
  CheckAntwort,
  CheckKey,
  EinstiegBelegweg,
  EinstiegKasse,
  EinstiegSoftware,
  EinstiegVorschlag,
  ModulTeil,
  ModulTyp,
} from "@/lib/module/typen";

export type KasseAuswahl = EinstiegKasse;
export type BelegwegAuswahl = EinstiegBelegweg;
export type SoftwareAuswahl = EinstiegSoftware;

export type BasisModulEingabe = {
  rechtsform?: string;
  branchen?: string[];
  mitarbeitende?: string;
  kasse?: KasseAuswahl;
  belegweg?: BelegwegAuswahl | "";
  buchhaltungssoftware?: SoftwareAuswahl;
};

export type RelevantesModul = {
  id: string;
  nr: number;
  titel: string;
  teil: ModulTeil;
  typ: ModulTyp;
  schwerpunkt: boolean;
  begruendung: string;
};

export type BasisModulVorschauResult = {
  anzahl: number;
  gesamt: number;
  ueberschrift: string;
  kasseAktiv: boolean;
  belegweg: BelegwegAuswahl;
  module: RelevantesModul[];
  schwerpunkte: RelevantesModul[];
};

const KASSE_TYPISCHE_BRANCHEN = new Set(["Gastronomie", "Einzelhandel"]);
const LAGER_BRANCHEN = new Set([
  "Einzelhandel",
  "Großhandel",
  "Produktion",
  "Onlinehandel",
  "Gastronomie",
  "Handwerk",
]);
const ANLAGEN_RECHTSFORMEN = new Set([
  "GmbH",
  "UG",
  "AG",
  "GmbH & Co. KG",
  "OHG",
  "KG",
  "e. K.",
]);
const ANLAGEN_BRANCHEN = new Set([
  "Handwerk",
  "Produktion",
  "Gastronomie",
  "Vermietung",
  "Bau/Projektgeschäft",
  "Gesundheitsberufe",
]);
const ONLINE_BRANCHEN = new Set(["Onlinehandel", "Plattformgeschäft"]);
const SPEZIAL_BRANCHEN = new Set([
  "Bau/Projektgeschäft",
  "Vermietung",
  "Gesundheitsberufe",
  "Produktion",
  "Gastronomie",
  "gemeinnützige Tätigkeit",
  "Sonstiges",
]);

function hatBranche(branchen: string[], set: Set<string>): boolean {
  return branchen.some((b) => set.has(b));
}

function kasseIstAktiv(branchen: string[], kasse: KasseAuswahl): boolean {
  if (kasse === "ja") return true;
  if (kasse === "nein") return false;
  return hatBranche(branchen, KASSE_TYPISCHE_BRANCHEN);
}

function hatPersonal(mitarbeitende: string): boolean {
  const clean = mitarbeitende.trim();
  return clean !== "" && clean !== "nur ich";
}

function branchenBeispiele(branchen: string[]): string {
  const hits = branchen.filter((b) => SPEZIAL_BRANCHEN.has(b) && b !== "Sonstiges");
  if (hits.length === 0) return "Ihre gewählte Branche";
  return hits.slice(0, 3).join(", ");
}

/**
 * Erst wenn mindestens Branche oder Betriebsgröße gewählt wurden,
 * wird eine persönliche, vorläufige Modul-Übersicht angezeigt.
 */
export function hatBasisModulAuswahl(
  eingabe: Pick<BasisModulEingabe, "branchen" | "mitarbeitende">,
): boolean {
  const branchen = Array.isArray(eingabe.branchen)
    ? eingabe.branchen.filter((b): b is string => typeof b === "string" && b.trim() !== "")
    : [];
  const mitarbeitende = (eingabe.mitarbeitende ?? "").trim();
  return branchen.length > 0 || mitarbeitende !== "";
}

function begruendungFuerModul(
  id: string,
  kurz: string,
  ctx: {
    rechtsform: string;
    branchen: string[];
    mitarbeitende: string;
    kasseAktiv: boolean;
    belegweg: BelegwegAuswahl;
  },
): string {
  switch (id) {
    case "m01":
      return ctx.rechtsform
        ? `Grunddaten, Organisation und Verantwortlichkeiten für Ihre Rechtsform (${ctx.rechtsform}).`
        : "Grunddaten, Organisation, Zuständigkeiten und Geltungsbereich Ihres Betriebs.";
    case "m05":
      return ctx.belegweg === "digital"
        ? "Schwerpunkt digitale Belege: Empfang, Prüfung, Verarbeitung und Archivierung von E-Rechnungen und digitalen Dokumenten."
        : "Empfang, Prüfung, Verarbeitung und Aufbewahrung von E-Rechnungen und digitalen Belegen.";
    case "m06":
      if (ctx.belegweg === "papier") {
        return "Schwerpunkt Papierbelege: Annahme, Scannen, Qualitätskontrolle, Originalaufbewahrung und dokumentierte Vernichtung.";
      }
      if (ctx.belegweg === "digital") {
        return "Auch bei überwiegend digitalem Belegweg bleiben gelegentliche Papierbelege relevant: Annahme, Scannen und Ablage.";
      }
      return "Digitalisierung eingehender Papierbelege, Qualitätskontrolle und Übergabe ins Archiv.";
    case "m08":
      return "Kasse und Bargeld: elektronische Kasse mit TSE oder offene Ladenkasse, Einzelaufzeichnungen, Tagesabschluss und Kassensturz.";
    case "m09":
      return "Belegzuordnung, Kontierung, Festschreibung, Abstimmungen und Übergabe an Ihre Steuerkanzlei.";
    case "m10":
      return "Wareneingang, Bestandsführung, Inventur und Übergabe der Bestandsdaten an die Buchhaltung.";
    case "m11":
      return "Erfassung, Zuordnung und Abschreibung von Ausstattung, Maschinen, Fahrzeugen oder Immobilien.";
    case "m12":
      return `Personal- und Lohnabrechnung für Ihre Betriebsgröße (${ctx.mitarbeitende}): Zeiten, Prüfung und Übergabe an Lohnbüro oder Kanzlei.`;
    case "m13":
      return "Bestellungen, Retouren, Marktplatz- und Plattformabrechnungen sowie Abstimmung mit Zahlungsdienstleistern.";
    case "m14":
      return `Branchenspezifische steuerliche Abläufe und Nachweise für ${branchenBeispiele(ctx.branchen)}.`;
    case "m15":
      return "Belegablage und Archivierung: Originaldaten, Suchmerkmale, Lesbarkeit und Schutz vor unbemerkten Änderungen.";
    case "m16":
      return "Gesetzliche Aufbewahrungsfristen (6, 8 und 10 Jahre) sowie geordnete Löschfreigabe.";
    case "m17":
      return "Eingesetzte Software, Cloud-Dienste, Schnittstellen und Datenübertragungen im Betrieb.";
    case "m22":
      return "Bereitstellung von Belegen, Daten und Exporten bei Außenprüfung oder Nachschau.";
    default:
      return kurz;
  }
}

/**
 * Ermittelt die für den Betrieb relevanten Module aus dem 24-Module-Katalog.
 * Rein deterministisch, ohne Netzwerk, ohne E-Mail-Angabe.
 * Fachliche Regel: Auch bei „überwiegend digital“ bleibt Modul 6 (Papierbelege)
 * enthalten, da „überwiegend“ einzelne Papierbelege nicht ausschließt.
 */
export function berechneBasisModulVorschau(eingabe: BasisModulEingabe): BasisModulVorschauResult {
  const rechtsform = (eingabe.rechtsform ?? "").trim();
  const branchen = Array.isArray(eingabe.branchen)
    ? eingabe.branchen.filter((b): b is string => typeof b === "string" && b.trim() !== "")
    : [];
  const mitarbeitende = (eingabe.mitarbeitende ?? "").trim();
  const kasse: KasseAuswahl = eingabe.kasse ?? "auto";
  const belegweg: BelegwegAuswahl =
    eingabe.belegweg === "digital" || eingabe.belegweg === "papier" || eingabe.belegweg === "gemischt"
      ? eingabe.belegweg
      : "gemischt";
  const kasseAktiv = kasseIstAktiv(branchen, kasse);
  const personalAktiv = hatPersonal(mitarbeitende);
  const lagerAktiv = hatBranche(branchen, LAGER_BRANCHEN);
  const anlagenAktiv =
    ANLAGEN_RECHTSFORMEN.has(rechtsform) ||
    hatBranche(branchen, ANLAGEN_BRANCHEN) ||
    personalAktiv;
  const onlineAktiv = hatBranche(branchen, ONLINE_BRANCHEN);
  const spezialAktiv = hatBranche(branchen, SPEZIAL_BRANCHEN);

  const aktivNachId: Record<string, boolean> = {
    m05: true,
    // Überwiegend digital schließt Papierbelege nicht aus; m06 bleibt relevant.
    m06: true,
    m08: kasseAktiv,
    m10: lagerAktiv,
    m11: anlagenAktiv,
    m12: personalAktiv,
    m13: onlineAktiv,
    m14: spezialAktiv,
  };

  const schwerpunktIds = new Set<string>(["m05", "m09", "m15"]);
  if (belegweg !== "digital") schwerpunktIds.add("m06");
  if (kasseAktiv) schwerpunktIds.add("m08");
  if (lagerAktiv) schwerpunktIds.add("m10");
  if (personalAktiv) schwerpunktIds.add("m12");
  if (onlineAktiv) schwerpunktIds.add("m13");
  if (spezialAktiv) schwerpunktIds.add("m14");
  if (anlagenAktiv) schwerpunktIds.add("m11");

  const ctx = { rechtsform, branchen, mitarbeitende, kasseAktiv, belegweg };
  const relevant: RelevantesModul[] = [];

  for (const mod of MODULE) {
    const enthalten = mod.typ !== "betrieb" || aktivNachId[mod.id] === true;
    if (!enthalten) continue;
    relevant.push({
      id: mod.id,
      nr: mod.nr,
      titel: mod.titel,
      teil: mod.teil,
      typ: mod.typ,
      schwerpunkt: schwerpunktIds.has(mod.id),
      begruendung: begruendungFuerModul(mod.id, mod.kurz, ctx),
    });
  }

  // Schwerpunkte in sinnvoller Reihenfolge (betriebsspezifische zuerst, dann Kern-Säulen)
  const prio = ["m08", "m05", "m06", "m13", "m10", "m12", "m14", "m11", "m15", "m09"];
  const schwerpunkte = prio
    .map((id) => relevant.find((m) => m.id === id))
    .filter((m): m is RelevantesModul => Boolean(m))
    .slice(0, 6);

  return {
    anzahl: relevant.length,
    gesamt: MODULE.length,
    ueberschrift: `Diese ${relevant.length} Module sind für Ihren Betrieb relevant`,
    kasseAktiv,
    belegweg,
    module: relevant,
    schwerpunkte,
  };
}

export type BetriebsCheckEinstiegVorschlaege = {
  check: Partial<Record<CheckKey, CheckAntwort>>;
  softwareId: SoftwareAuswahl;
  hinweise: string[];
  papierHinweisBeiDigital: boolean;
};

const SOFTWARE_LABELS: Record<Exclude<SoftwareAuswahl, "">, string> = {
  datev: "DATEV",
  lexoffice: "lexoffice",
  sevdesk: "sevDesk",
};

/**
 * Leitet aus den optionalen Einstiegs-Hinweisen (/fragebogen) unverbindliche
 * Vorschläge für den Betriebs-Check ab. Erst durch Bestätigung im Betriebs-Check
 * werden sie als verbindliche Antworten übernommen.
 */
export function einstiegVorschlaegeFuerBetriebsCheck(
  vorschlag: EinstiegVorschlag | undefined,
): BetriebsCheckEinstiegVorschlaege {
  const check: Partial<Record<CheckKey, CheckAntwort>> = {};
  const hinweise: string[] = [];
  let softwareId: SoftwareAuswahl = "";
  let papierHinweisBeiDigital = false;

  if (!vorschlag) {
    return { check, softwareId, hinweise, papierHinweisBeiDigital };
  }

  if (vorschlag.kasse === "ja") {
    check.bargeld = "ja";
    hinweise.push("Kasse / Bargeld: Ja");
  } else if (vorschlag.kasse === "nein") {
    check.bargeld = "nein";
    hinweise.push("Kasse / Bargeld: Nein");
  }

  if (vorschlag.belegweg === "digital") {
    check.erechnung = "ja";
    // Überwiegend digital schließt einzelne Papierbelege nicht aus.
    check.papier = "ja";
    papierHinweisBeiDigital = true;
    hinweise.push("Belegweg: Überwiegend digital (elektronische Belege und gelegentliche Papierbelege)");
  } else if (vorschlag.belegweg === "gemischt") {
    check.erechnung = "ja";
    check.papier = "ja";
    hinweise.push("Belegweg: Digital und Papier");
  } else if (vorschlag.belegweg === "papier") {
    check.papier = "ja";
    hinweise.push("Belegweg: Viele Papierbelege");
  }

  if (
    vorschlag.buchhaltungssoftware === "datev" ||
    vorschlag.buchhaltungssoftware === "lexoffice" ||
    vorschlag.buchhaltungssoftware === "sevdesk"
  ) {
    softwareId = vorschlag.buchhaltungssoftware;
    hinweise.push(`Buchhaltungssoftware: ${SOFTWARE_LABELS[softwareId]}`);
  }

  return { check, softwareId, hinweise, papierHinweisBeiDigital };
}
