/**
 * GB-75 (Philip 16.12.2026): unbezahlter Weg vor der Zahlung. Nur diese zwei Knopftexte sind neu.
 */
export const EINSTIEG_WEITER_PAKETAUSWAHL = "Weiter zur Paketauswahl und Zahlung";
export const EINSTIEG_WEITER_ZAHLUNG = "Weiter zur Zahlung";

/** Paket kam von der Kachel der Startseite (Parameter paket mit dem Wert mitglied): direkt „Weiter zur Zahlung“. */
export function einstiegPaketVorausgewaehlt(search: string): boolean {
  return new URLSearchParams(search).get("paket") === "mitglied";
}
