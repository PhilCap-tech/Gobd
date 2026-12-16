/**
 * GB-75 (Philip 16.12.2026): unbezahlter Weg vor der Zahlung. Nur diese zwei Knopftexte sind neu.
 */
export const EINSTIEG_WEITER_PAKETAUSWAHL = "Weiter zur Paketauswahl und Zahlung";
export const EINSTIEG_WEITER_ZAHLUNG = "Weiter zur Zahlung";

/** Paket kam von der Kachel der Startseite (Parameter paket mit dem Wert mitglied): direkt „Weiter zur Zahlung“. */
export function einstiegPaketVorausgewaehlt(search: string): boolean {
  return new URLSearchParams(search).get("paket") === "mitglied";
}

/** Einleitung für unbezahlte Gäste (CoS 16.12.2026, wörtlich). */
export const EINSTIEG_H1 = "Angaben zu Ihrem Betrieb";
export const EINSTIEG_LEAD =
  "Sie können ohne Anmeldung beginnen. Ihre Angaben speichern wir zunächst nur in diesem Browser auf Ihrem Gerät. Danach wählen Sie Ihr Paket und bezahlen. Die weiteren Angaben ergänzen Sie anschließend Schritt für Schritt in Ihrem Konto.";
/** Bestehender Satz aus GUEST_LEAD (unverändert übernommen): Anmeldung per Anmeldelink vor der Paketwahl. */
export const EINSTIEG_LOGIN_SATZ =
  "Erst wenn Sie sich mit Ihrer E-Mail-Adresse über einen Anmeldelink angemeldet haben, übernehmen wir sie in Ihr Konto; vor der Paketwahl ist die Anmeldung erforderlich.";

/** Seiten von Modul 1 (Betriebs-/Basisangaben). */
export function istM01Schritt(stepId: string | undefined): boolean {
  return typeof stepId === "string" && /^step-M01[a-z]?$/.test(stepId);
}

/**
 * Unbezahlt vor der Zahlung: step-MO und step-M02 bis step-M24 führen zurück auf step-M01.
 * Andere Schritte (Betriebs-Check, Seiten von Modul 1, Abschluss) bleiben.
 */
export function einstiegUmleitungAufM01(stepId: string | undefined): boolean {
  if (typeof stepId !== "string") return false;
  if (stepId === "step-MO") return true;
  return /^step-M\d\d[a-z]?$/.test(stepId) && !istM01Schritt(stepId);
}
