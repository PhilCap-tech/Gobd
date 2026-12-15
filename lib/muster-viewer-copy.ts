/**
 * Texte des Muster-Viewers nach Mockup v1 (/workspace/gobd-ops/design/landing-3stufen/v1.html), wörtlich.
 * Die Seitenzahl-Zeile ergänzt die Nummer („Seite 7 · Durchblättern“).
 * Das Wasserzeichen steht als CSS-Overlay in app/home.module.css (Kopie des Textes: MUSTER_WATERMARK).
 */
export const MUSTER_WATERMARK = "MUSTER · gobd-doku-erstellen.de";

export const MV_EYEBROW = "Kostenlos ansehen";
export const MV_HEADING = "Blättern Sie im Muster, bevor Sie sich entscheiden.";
export const MV_LEAD = `Die Muster-Verfahrensdokumentation sehen Sie nur im Browser, Seite für Seite. Es gibt dafür keinen Download und kein PDF; jede Seite trägt das Wasserzeichen „${MUSTER_WATERMARK}“.`;
export const MV_BUTTON = "Muster im Browser ansehen";
export const MV_URLBAR = "gobd-doku-erstellen.de/muster · Nur Ansicht im Browser";
export const MV_SIDE_TITLE = "Kapitel";
export const MV_PREV = "‹ Zurück";
export const MV_NEXT = "Weiter ›";
export const MV_LOCK = "Kein Download, kein PDF";
export function mvPageLine(page: number): string {
  return `Seite ${page} · Durchblättern`;
}

/** Statische Vorschau auf der Startseite (Mockup-Inhalt, fiktiv). */
export const MV_TEASER = {
  chapters: [
    "1 Allgemeine Angaben",
    "2 Organisation",
    "3 Belegwesen",
    "4 Buchführung",
    "5 Kasse",
    "6 Archivierung",
    "7 Datensicherung",
    "8 Internes Kontrollsystem",
  ],
  activeIndex: 2,
  title: "3 Belegwesen",
  meta: "Muster GmbH · Beispielbetrieb · Beispieltext",
  paragraphs: [
    "Eingehende Rechnungen werden im Posteingang erfasst, digitalisiert und in der Dokumentenablage unveränderbar gespeichert. Zuständig ist die Buchhaltung; die Vertretung ist geregelt.",
    "Jeder Beleg erhält eine fortlaufende Nummer und wird mit dem Buchungssatz verknüpft.",
  ],
  page: 7,
};
