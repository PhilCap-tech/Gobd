/**
 * CoS 28.10.: im neuen Modell Einladungen erst nach Abschluss der Bestellung.
 * Reiner Text ohne Server-Importe, damit auch der Fragebogen (Client) ihn nutzt.
 */
export const V3_INVITE_PREPAY_MESSAGE =
  "Personen einladen können Sie nach dem Abschluss Ihrer Bestellung. Offene Punkte können Sie bis dahin mit ‚Muss ich klären‘ markieren.";

/**
 * Konto, Einladen vor der Buchung: erklärt, warum die Funktion noch gesperrt ist
 * und wohin der Weg führt. Kein grauer Knopf ohne Begründung.
 */
export const INVITE_BLOCKED = {
  title: "Einladen ist nach der Buchung möglich",
  text:
    "Weitere Personen können Sie einladen, sobald Ihr Zugang gebucht ist. Bis dahin tragen Sie Ihre Angaben allein ein. Fragen, die jemand anderes beantworten soll, markieren Sie mit „Muss ich klären“; sie erscheinen später in der Liste offener Punkte.",
  /** Ohne Buchungsweg (z. B. Zugang nicht über die Paketwahl): nur die Erklärung. */
  noBooking: "Den Zugang buchen Sie in der Paketwahl, sobald Sie so weit sind.",
  /** Mitwirkende-Karte, solange nur die Inhaber:in eingetragen ist. */
  nobodyElse: "Noch niemand sonst eingeladen.",
} as const;
