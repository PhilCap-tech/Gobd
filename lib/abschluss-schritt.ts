/**
 * Abschluss-Schritt (Angaben prüfen und absenden) per Adresse öffnen:
 * ?schritt=abschluss (Philip 14.12.2026, Knopf im Dashboard).
 * Nur im Gesamt-Fragebogen; sonst gilt der bisherige Stand.
 */
export const ABSCHLUSS_SCHRITT = "abschluss";

export const DASH_ABSENDEN_LABEL = "Angaben prüfen und absenden";
export const DASH_ABSENDEN_VORSCHAU = "In der Vorschau nicht verfügbar.";

/** Bestehender Fragebogen-Link der Firma mit ?schritt=abschluss (andere Parameter bleiben). */
export function abschlussHref(href: string): string {
  if (!href) return "";
  const url = new URL(href, "http://local.invalid");
  url.searchParams.set("schritt", ABSCHLUSS_SCHRITT);
  url.searchParams.delete("modul");
  return url.pathname + "?" + url.searchParams.toString();
}
