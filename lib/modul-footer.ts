/**
 * Fußzeile im Fragebogen-Modul (Philip 14.12.2026): nur noch zwei Knöpfe.
 * Ersetzt „Zurück“, „Dieses Modul später ausfüllen“ (mit dem Satz „Das Modul
 * bleibt als offene Aufgabe in Ihrem Konto.“) und „Weiter“. Ein gespeicherter
 * Status „offen“ („Später ausfüllen“) bleibt gültig und wird weiter angezeigt.
 */
export const MODUL_FOOTER_UEBERSICHT = "Zurück zur Übersicht";
export const MODUL_FOOTER_SPEICHERN = "Speichern";
export const MODUL_FOOTER_GESPEICHERT = "Gespeichert";
export const MODUL_FOOTER_VORSCHAU = "In der Vorschau nicht verfügbar.";

/** Texte, die die Modul-Fußzeile nicht mehr zeigt. */
export const MODUL_FOOTER_ENTFERNT = [
  "Dieses Modul später ausfüllen",
  "Das Modul bleibt als offene Aufgabe in Ihrem Konto.",
] as const;
