/**
 * Kurzgrund für „Nicht relevant“ (1–200 Zeichen). Eigene Datei, damit die Statusableitung
 * (status.ts) und die Aktion (nicht-relevant.ts) ihn teilen, ohne sich gegenseitig zu importieren.
 */
export const NICHT_RELEVANT_GRUND_MAX = 200;

/** Steuerzeichen und Markdown-/HTML-Sonderzeichen raus, Leerraum zusammenfassen. Ohne Kürzung. */
function bereinigtOhneKuerzung(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ")
    .replace(/[{}|*#`\\~^]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Bereinigt, höchstens 200 Zeichen (Speicher-Schutz; Eingaben darüber lehnt grundGueltig ab). */
export function bereinigeGrund(raw: unknown): string {
  return Array.from(bereinigtOhneKuerzung(raw)).slice(0, NICHT_RELEVANT_GRUND_MAX).join("").trim();
}

/** Mindestens ein Zeichen nach Bereinigung. */
export function grundVorhanden(raw: unknown): boolean {
  return bereinigtOhneKuerzung(raw).length > 0;
}

/** Grund gültig: 1 bis 200 Zeichen nach Bereinigung. Zu lange Texte werden abgelehnt, nicht gekürzt. */
export function grundGueltig(raw: unknown): boolean {
  const length = Array.from(bereinigtOhneKuerzung(raw)).length;
  return length >= 1 && length <= NICHT_RELEVANT_GRUND_MAX;
}
/** Grund zu lang: mehr als 200 Zeichen nach Bereinigung (F3). */
export function grundZuLang(raw: unknown): boolean {
  return Array.from(bereinigtOhneKuerzung(raw)).length > NICHT_RELEVANT_GRUND_MAX;
}
