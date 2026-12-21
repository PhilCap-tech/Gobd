import {
  SV_ENTRY_LABEL,
  V2_ENTRY_LABEL,
  V2_MEMBER_YEAR_LABEL,
} from "@/lib/pricing";

export const MUSTER_GLIEDERUNG_PATH = "/muster-gliederung";
export const MUSTER_GLIEDERUNG_DOCX_PATH = "/api/muster-gliederung/docx";
export const MUSTER_GLIEDERUNG_FILENAME = "GoBD-Verfahrensdokumentation-Gliederung.docx";

export const MUSTER_GLIEDERUNG_TITLE =
  "Kostenlose GoBD-Muster-Gliederung (Word .docx) | GoBD Verfahrensdoku";
export const MUSTER_GLIEDERUNG_DESCRIPTION =
  "Kostenlose Struktur-Vorlage der GoBD-Verfahrensdokumentation nach GoBD Rz. 153 als Word-Datei (.docx) ohne E-Mail-Eingabe herunterladen — alle 4 Teile und 24 Module im Überblick.";

/** Dezenter Link-Text im #muster-Abschnitt der Startseite (ohne das englische Wort „Download“). */
export const MUSTER_GLIEDERUNG_HOME_LEAD = "Oder direkt als Struktur-Vorlage:";
export const MUSTER_GLIEDERUNG_HOME_LINK_LABEL =
  "Kostenlose Gliederung als Word-Vorlage (.docx) herunterladen";

export const MG_EYEBROW = "Kostenlose Struktur-Vorlage · Ohne E-Mail-Eingabe";
export const MG_HEADING =
  "GoBD-Verfahrensdokumentation: Kostenlose Muster-Gliederung (.docx)";
export const MG_LEAD =
  "Laden Sie die vollständige Kapitel-Gliederung nach GoBD Rz. 153 direkt mit einem Klick als bearbeitbare Word-Datei (.docx) herunter — ohne E-Mail-Adresse, ohne Anmeldung und ohne Verpflichtung.";

export const MG_DOCX_CTA = "Muster-Gliederung als .docx herunterladen";
export const MG_FRAGEBOGEN_CTA = "Dokumentation kostenlos beginnen";
export const MG_NO_GATE_NOTE =
  "Sofortiger Direktabruf als .docx-Datei für Word, LibreOffice und Google Docs. Keine E-Mail-Eingabe erforderlich.";

export const MG_OVERVIEW_HEADING = "Aufbau der Gliederung: 4 Teile und 24 Module";
export const MG_OVERVIEW_INTRO =
  "Die Vorlage bildet den Aufbau nach GoBD Rz. 153 ab. Sie enthält alle vier Teile und sämtliche 24 Module mit kurzen Stichpunkten und ausfüllbaren Platzhaltern für Ihren Betrieb. Module, die in Ihrem Betrieb nicht vorkommen (zum Beispiel Bargeldkasse oder Onlineshop), lassen Sie einfach aus.";

export const MG_TRANSITION_HEADING =
  "Sie möchten die Gliederung nicht von Hand ausfüllen?";
export const MG_TRANSITION_INTRO =
  "Im geführten Fragebogen wählen Sie nur die Module aus, die zu Ihrem Betrieb passen. Sie erhalten daraus einen strukturierten PDF-Entwurf Ihrer Verfahrensdokumentation plus eine Liste offener Punkte — ab " +
  SV_ENTRY_LABEL +
  " € netto.";

export const MG_PACKAGES = [
  {
    name: "Standardfassung",
    price: SV_ENTRY_LABEL + " € netto einmalig",
    summary:
      "Sofort nutzbare Standard-Gliederung passend zu Ihrer Größe und Branche aus wenigen Basisangaben. Stellen zum Prüfen sind markiert.",
  },
  {
    name: "Einmalig",
    price: V2_ENTRY_LABEL + " € netto einmalig",
    summary:
      "Vollständig individuelle Dokumentation über den geführten Fragebogen mit allen für Ihren Betrieb relevanten Modulen und 30 Tagen Zugang zum Dashboard.",
  },
  {
    name: "Dauerhaft",
    price: V2_ENTRY_LABEL + " € einmalig + " + V2_MEMBER_YEAR_LABEL + " €/Jahr netto",
    summary:
      "Wie Einmalig, zusätzlich fortlaufender Zugang für Änderungen, neue PDF-Stände und eine nachvollziehbare Änderungshistorie.",
  },
] as const;

export const MG_TRANSITION_HINT =
  "Start im Fragebogen ohne Anmeldung und ohne Zahlungsdaten. Sie sehen zuerst, welche Module für Ihren Betrieb relevant sind.";

export const MG_MUSTER_CROSSLINK_PREFIX =
  "Möchten Sie vorab sehen, wie eine ausgefüllte Verfahrensdokumentation aussieht?";
export const MG_MUSTER_CROSSLINK_LABEL = "Fiktives Gesamtmuster im Browser ansehen";

export const MG_DISCLAIMER =
  "Unentgeltliche Struktur-Vorlage der IKAT GmbH, gobd-doku-erstellen.de. Sie dient als redaktionelle Arbeitshilfe und ersetzt keine individuelle Steuer-, Rechts- oder Prüfungsberatung.";
