/**
 * Texte A1 (Startseite auf die Anzeige ausrichten), wörtlich aus dem
 * Growth-Brief diagnose.md vom 15.12.2026 (Top 1 und Zusatz Organik).
 * Preise und Laufzeit kommen aus den bestehenden Konstanten.
 * Das Wort-Prüfskript scripts/check-a1-startseite.ts liest diese Datei.
 */
import { PLAN_ENTRY_SUBTITLE } from "@/lib/plan-copy";
import { V3_ENTRY_GROSS_LABEL, V3_ENTRY_LABEL, V3_YEAR_LABEL } from "@/lib/pricing";

export const A1_HERO_EYEBROW = "Verfahrensdokumentation nach GoBD";
export const A1_HERO_HEADLINE = "Verfahrensdokumentation erstellen – geführt statt von Grund auf allein.";
export const A1_HERO_TAGLINE = `Starten Sie mit der kostenlosen GoBD-Ampel: 10 Ja/Nein-Fragen, Ergebnis ohne E-Mail. Die Dokumentation selbst kostet einmalig ${V3_ENTRY_LABEL} € netto (${V3_ENTRY_GROSS_LABEL} € brutto) und wird erst vor der PDF-Erstellung bezahlt.`;
export const A1_HERO_AMPEL_BUTTON = "Kostenlose GoBD-Ampel starten";

/** Drei Schritt-Karten. Schritt 2 gilt nur, wenn der Gaststart an ist (sonst bleibt der bisherige Wortlaut). */
export const A1_STEP_AMPEL = { title: "GoBD-Ampel (kostenlos)", text: "10 Ja/Nein-Fragen, Ergebnis ohne E-Mail." };
export const A1_STEP_FRAGEBOGEN_GUEST = {
  title: "Fragebogen (kostenlos)",
  text: "Starten Sie ohne Anmeldung. Anmelden per Login-Link müssen Sie sich erst vor der Paketwahl.",
};
export const A1_STEP_FRAGEBOGEN_LOGIN = { title: "Fragebogen (kostenlos)", text: "kostenlos, in Etappen" };
/** Ergänzung CoS 15.12.: Laufzeit „30 Tage Zugang“ aus PLAN_ENTRY_SUBTITLE (wie Preiskarte und Paketwahl). */
export const A1_STEP_DOKUMENTATION = {
  title: "Dokumentation",
  text: `Einmalig ${V3_ENTRY_LABEL} € zzgl. USt, ${PLAN_ENTRY_SUBTITLE}. Bezahlt wird erst vor der PDF-Erstellung.`,
};

/** Zeile unter den Buttons (Gaststart an). */
export const A1_HERO_MICRO_GUEST = `Ohne Anmeldung starten. Einmalig ${V3_ENTRY_LABEL} € zzgl. USt, optional ${V3_YEAR_LABEL} €/Jahr. Keine Abo-Pflicht. Keine Steuer- oder Rechtsberatung.`;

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
