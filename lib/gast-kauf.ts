import { LOGIN_MAIL_CODE_NOTE } from "@/lib/login-code-copy";
/**
 * Gastkauf ohne Anmeldung (GB-76): Rückkehr aus Stripe mit Code statt Auto-Login.
 * Ein Gastkauf ist an der Rückkehr-Adresse erkennbar (success_url), ohne eigene Metadaten.
 * Reine Funktionen und Texte, im Browser und auf dem Server nutzbar.
 */

/** Rückkehrseite nach einem bezahlten Gastkauf. */
export const GAST_ZAHLUNG_PATH = "/fragebogen/zahlung-eingegangen";

/** Optionaler Hinweis auf der Paketseite für Gäste (CoS 16.12.). */
export const GAST_BEREITS_KUNDE = "Bereits Kunde? Anmelden";

/** GB-80: Gast-Checkout mit einer E-Mail, die schon ein Konto mit Firma hat. */
export const GAST_KONTO_BESTEHT =
  "Für diese E-Mail-Adresse besteht bereits ein Konto. Bitte melden Sie sich an, um zu bestellen.";
export const GAST_KONTO_BESTEHT_CODE = "account_exists";
/** Wie der Link „Bereits Kunde? Anmelden“ auf /fragebogen/paket: nach der Anmeldung zurück zum Fragebogen, der Browser-Entwurf bleibt. */
export const GAST_KONTO_LOGIN = "/login?next=%2Ffragebogen";

/** Erneut anfordern auf der Rückkehrseite (bestehender Versand: neuer Code mit Link). */
export const GAST_CODE_ERNEUT = "Code erneut senden";

/** Rückkehrseite, Einleitung des Codefelds (CoS 17.12. 10:38, wörtlich). */
export const GAST_CODE_HINWEIS =
  "Geben Sie den Code in diesem Browser ein. Dann übernehmen wir Ihre bisherigen Angaben in Ihr Konto.";

/** Gültigkeitssatz in der Bestellmail des Gastkaufs (CoS 17.12. 10:38): ohne „ebenfalls“. */
export function gastMailCodeNote(): string {
  return LOGIN_MAIL_CODE_NOTE.replace("Der Code gilt ebenfalls 24 Stunden", "Der Code gilt 24 Stunden");
}

/** CoS-freigegeben 16.12. 14:24, wörtlich. */
export function gastZahlungText(email: string): string {
  return `Vielen Dank, Ihre Zahlung ist eingegangen. Wir haben Ihnen einen 6-stelligen Code an ${email} geschickt.`;
}

export type GastOrder = {
  company: string;
  plan: "member" | "single";
  netCents: number;
  taxCents: number;
  grossCents: number;
  /** Unix-Sekunden der Checkout-Session. */
  created: number;
  orderNumber: string;
};

/** Kurzform der Stripe-Session-ID: die ersten 10 Zeichen nach dem Präfix, groß geschrieben. */
export function gastOrderNumber(sessionId: string): string {
  return sessionId.trim().replace(/^cs_(test|live)_/, "").slice(0, 10).toUpperCase();
}

export function gastReturnUrl(base: string): string {
  return `${base}${GAST_ZAHLUNG_PATH}?session_id={CHECKOUT_SESSION_ID}`;
}

export function isGastSuccessUrl(url: unknown): boolean {
  return typeof url === "string" && url.includes(`${GAST_ZAHLUNG_PATH}?`);
}

type SessionLike = {
  id: string;
  success_url?: string | null;
  created?: number | null;
  amount_subtotal?: number | null;
  amount_total?: number | null;
  total_details?: { amount_tax?: number | null } | null;
  metadata?: Record<string, string> | null;
};

/** Bestelldaten eines Gastkaufs, sonst null. */
export function gastOrderFromSession(session: SessionLike): GastOrder | null {
  if (!isGastSuccessUrl(session.success_url)) return null;
  const gross = session.amount_total ?? 0;
  const tax = session.total_details?.amount_tax ?? 0;
  return {
    company: session.metadata?.company?.trim() ?? "",
    plan: session.metadata?.gobd_plan === "member" ? "member" : "single",
    netCents: gross - tax,
    taxCents: tax,
    grossCents: gross,
    created: session.created ?? 0,
    orderNumber: gastOrderNumber(session.id),
  };
}

export function formatEuroCents(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}

export function formatOrderDate(created: number): string {
  return new Date(created * 1000).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Neue Sätze der Bestellmail (Vorschläge, CoS/Philip-Freigabe offen). */
export const GAST_MAIL_SUBJECT = "Ihre Bestellung bei GoBD Verfahrensdoku – Ihr Anmeldecode";
export const GAST_MAIL_THANKS = "vielen Dank für Ihre Bestellung bei gobd-doku-erstellen.de.";
export const GAST_MAIL_ORDER_HEADING = "Ihre Bestellung";
export const GAST_MAIL_LABELS = {
  orderNumber: "Bestellnummer",
  date: "Datum",
  company: "Firma",
  plan: "Paket",
  net: "Betrag netto",
  tax: "Umsatzsteuer",
  gross: "Betrag brutto",
} as const;
export const GAST_MAIL_PLAN = { single: "Einmalig", member: "Dauerhaft" } as const;
export const GAST_MAIL_CODE_INTRO = "Ihr Anmeldecode. Geben Sie ihn auf der Seite nach der Zahlung ein:";
export const GAST_MAIL_LINK_INTRO = "Alternativ melden Sie sich über diesen Link an:";
export const GAST_MAIL_LINK_LABEL = "Anmelden";
export const GAST_MAIL_STEPS_HEADING = "So geht es weiter:";
export const GAST_MAIL_STEPS = [
  "Betriebsangaben: Melden Sie sich in dem Browser an, in dem Sie den Fragebogen begonnen haben. Dann übernehmen wir Ihre bisherigen Angaben in Ihr Konto.",
  "Restliche Module: Die übrigen Module füllen Sie in Ihrem Konto aus. Offene Module erscheinen dort als To-dos.",
  "Mitwirkende: Im Konto laden Sie Kolleginnen und Kollegen ein, einzelne Module zu beantworten.",
  "PDF erstellen: Wenn Sie so weit sind, erstellen Sie im Konto Ihre Verfahrensdokumentation als PDF.",
] as const;
