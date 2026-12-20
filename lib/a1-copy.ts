/**
 * Texte A1 (Startseite auf die Anzeige ausrichten), wörtlich aus dem
 * Growth-Brief diagnose.md vom 15.12.2026: nur der Blog-Baustein.
 * Die Hero-Texte stehen seit Mockup v1 in lib/landing-3stufen-copy.ts.
 * Das Wort-Prüfskript scripts/check-a1-startseite.ts liest diese Datei.
 */

/** Blog: Baustein oben auf Checklisten-Seiten und auf Muster-/Vorlagen-Seiten. */
export const A1_BLOG_CHECKLISTE = {
  text: "Lieber interaktiv prüfen? Die kostenlose GoBD-Ampel stellt 10 Ja/Nein-Fragen und zeigt Ihnen, bei welchen Themen Klärungsbedarf besteht. Ergebnis ohne E-Mail. Keine Steuer- oder Rechtsberatung.",
  button: "Kostenlose GoBD-Ampel starten",
};
export const A1_BLOG_MUSTER = {
  text: "Ein Muster zeigt die Struktur. Ihre Verfahrensdokumentation beschreibt Ihre Abläufe. Starten Sie mit der kostenlosen GoBD-Ampel oder sehen Sie sich die Muster nach Branche an.",
  button: "GoBD-Ampel starten",
  buttonMuster: "Muster nach Branche",
};

export type AmpelBrueckeArt = "checkliste" | "muster";

/** Checklisten-Artikel: Slug mit „checkliste“. Muster und Vorlagen: Slug mit „muster“ oder „vorlage“. */
export function ampelBrueckeArt(slug: string): AmpelBrueckeArt | null {
  if (slug.includes("checkliste")) return "checkliste";
  if (slug.includes("muster") || slug.includes("vorlage")) return "muster";
  return null;
}
