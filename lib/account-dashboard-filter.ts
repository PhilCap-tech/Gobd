/**
 * Kategorien und Filter der Konto-Übersicht. Ohne Imports, damit die
 * Client-Komponente der Modulliste nichts Serverseitiges mitlädt.
 */
export type DashKategorie = "abgeschlossen" | "angaben" | "extern" | "offen";

export const DASH_BADGE: Record<DashKategorie, string> = {
  abgeschlossen: "Abgeschlossen",
  angaben: "Mit Angaben",
  extern: "Extern geliefert",
  offen: "Offen",
};

export type DashFilter = "alle" | DashKategorie;

export const DASH_FILTER_LABEL: Record<DashFilter, string> = {
  alle: "Alle",
  angaben: "Mit Angaben",
  offen: "Offen",
  extern: "Extern geliefert",
  abgeschlossen: "Abgeschlossen",
};

export const DASH_FILTERS: readonly DashFilter[] = ["alle", "angaben", "offen", "extern", "abgeschlossen"];

/** Filter: „alle“ zeigt alles, sonst nur die Kategorie. */
export function dashFilterMatches(filter: DashFilter, item: { kategorie: DashKategorie }): boolean {
  return filter === "alle" || item.kategorie === filter;
}
