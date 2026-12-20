import { GUEST_LEAD } from "./guest-start";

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
/**
 * CoS 16.12. 14:02: Die datenschutzrelevanten Sätze aus GUEST_LEAD stehen auf der Gastseite wörtlich aus GUEST_LEAD.
 * Nur „Bezahlt wird erst …“ entfällt. Der Browsersatz ist derselbe wie in der Einleitung und steht nur einmal.
 */
const GUEST_LEAD_SAETZE = GUEST_LEAD.split(/(?<=\.)\s+/);
export const EINSTIEG_GAST_START_SATZ = GUEST_LEAD_SAETZE[0];
export const EINSTIEG_BROWSER_SATZ = GUEST_LEAD_SAETZE[1];
export const EINSTIEG_LOGIN_SATZ = GUEST_LEAD_SAETZE[2];
export const EINSTIEG_BEZAHLT_SATZ = GUEST_LEAD_SAETZE[3];
/** Absatz der Gäste: die Einleitung, deren Browsersatz derselbe ist wie in GUEST_LEAD (nur einmal gesagt). */
export const EINSTIEG_GAST_LEAD = [
  EINSTIEG_GAST_START_SATZ,
  EINSTIEG_BROWSER_SATZ,
  "Danach wählen Sie Ihr Paket und bezahlen.",
  "Die weiteren Angaben ergänzen Sie anschließend Schritt für Schritt in Ihrem Konto.",
].join(" ");

/** GB-76 (CoS 17.12. 10:38): Satz nach dem neuen GUEST_LEAD auf der Gastseite. */
export const GAST_DANACH_SATZ =
  "Danach wählen Sie Ihr Paket und bezahlen. Die weiteren Angaben ergänzen Sie anschließend Schritt für Schritt in Ihrem Konto.";

/** Einleitung für angemeldete unbezahlte Nutzer auf /fragebogen (CoS 16.12. 14:02, wörtlich). */
export const EINSTIEG_KONTO_LEAD =
  "Zuerst einige Angaben zu Ihrem Betrieb. Danach wählen Sie Ihr Paket und bezahlen. Die weiteren Angaben ergänzen Sie anschließend Schritt für Schritt in Ihrem Konto.";

/** Paketseite /fragebogen/paket (CoS 16.12. 14:02, wörtlich). */
export const PAKET_WEITER_ZAHLUNG = "Weiter zur Zahlung";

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

/**
 * Paketseite (CoS 16.12. 14:38): „Firma“ aus M01 „Unternehmen“ (A01.company) des unbezahlten Entwurfs,
 * sonst der bisherige Wert (Firmenname des Kontos). Das Feld bleibt bearbeitbar.
 */
export function paketFirmaAusM01(answers: unknown, fallback: string): string {
  const katalog = (answers as { katalog?: { A01?: { values?: { company?: unknown } } } } | null | undefined)?.katalog;
  const company = katalog?.A01?.values?.company;
  return typeof company === "string" && company.trim() ? company.trim() : fallback;
}
