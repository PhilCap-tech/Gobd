import type { FaqEntry } from "@/lib/faq-entries";
import type { Crumb } from "@/lib/jsonld";

/**
 * Visible homepage FAQ. JSON-LD must use this same array so the markup
 * matches the text in the details elements.
 */
export const HOME_FAQ: FaqEntry[] = [
  {
    question: "Brauche ich eine Verfahrensdokumentation?",
    answer:
      "Die GoBD erwarten eine nachvollziehbare Verfahrensdokumentation. Viele Betriebe schieben sie auf, weil Vorlagen leer bleiben. Ein geführter Entwurf schafft einen greifbaren Stand.",
  },
  {
    question: "Ist das für die Prüfung verwendbar?",
    answer:
      "Sie erhalten eine strukturierte Grundlage aus Ihren Angaben als PDF samt Liste offener Punkte, die Sie vor Verwendung prüfen und bei Bedarf mit Ihrem Steuerberater ergänzen. Die fachliche Prüfung und Verantwortung bleiben bei Ihnen bzw. Ihrem Steuerberater.",
  },
  {
    question: "Muss ich ein Abo abschließen?",
    answer:
      "Nein. Ohne laufendes Paket wählen Sie entweder die Schnellversion (Standardfassung) für 49 € netto einmalig oder das Paket „Einmalig“ für 99 € netto je Firma mit 30 Tagen Zugang. Optional gibt es das Paket „Dauerhaft“ für 99 € netto einmalig plus 49 € netto pro Jahr (148 € netto im ersten Jahr).",
  },
  {
    question: "Deckt das auch Kasse, Warenwirtschaft oder Lohn ab?",
    answer: "Ja, als Module in Ihrer Gesamtdokumentation, alle inklusive.",
  },
  {
    question: "Ist das Steuerberatung?",
    answer: "Nein. Wir leisten keine Steuerberatung.",
  },
];

export const HOME_CRUMBS: Crumb[] = [{ name: "Startseite", path: "/" }];
