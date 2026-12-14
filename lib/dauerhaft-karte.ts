/**
 * Konto-Übersicht: Buchungskarte „Jetzt kompletten Zugang buchen“ (Paket
 * „Dauerhaft“, bestehende Paketwahl) und Mitwirkende.
 * Reine Logik und Texte, kein Zugriff auf Store oder Stripe.
 */
import { entityOffersDauerhaftCard, type Entity } from "@/lib/entities";
import { FRAGEBOGEN_PAKET_PATH } from "@/lib/fragebogen";
import { isUnpaidLoginDraft, type IntakeDraft } from "@/lib/intake-draft-shared";
import { openDraftContinueEntityId } from "@/lib/open-drafts";
import { emailsEqual } from "@/lib/types";
import { moduleIdList, type Membership } from "@/lib/memberships";
import {
  V3_ENTRY_GROSS_LABEL,
  V3_ENTRY_LABEL,
  V3_ENTRY_WITH_YEAR_GROSS_LABEL,
  V3_YEAR_GROSS_LABEL,
  V3_YEAR_LABEL,
} from "@/lib/pricing";
import { PLAN_PACKAGE_MEMBER_TITLE } from "@/lib/plan-copy";

/**
 * Buchungskarte der Konto-Übersicht (Design A, Philip 13.12.2026: Knopf und Preiszeile freigegeben).
 * Preise aus lib/pricing.ts (V3_ENTRY_CENTS, V3_YEAR_CENTS), keine eigenen Zahlen.
 */
export const DAUERHAFT_KARTE = {
  kicker: `Paket „${PLAN_PACKAGE_MEMBER_TITLE}“`,
  title: "Ihre komplette Verfahrensdokumentation",
  list: [
    "Ihre Verfahrensdokumentation als PDF, mit Liste offener Punkte",
    "Zugang zu Übersicht und PDFs, solange das Jahrespaket läuft",
    "Angaben jederzeit ändern, jede Version mit Datum",
    "Mitwirkende für Ihre Firma verwalten",
  ],
  details: "Was ist enthalten?",
  /**
   * Neutrale Paketkarte der Übersicht (CoS 14.12.2026, L2-5): Titel, Text und Knopf.
   * Der Link führt ohne paket=… zur Paketwahl, dort bleibt „Einmalig“ vorausgewählt.
   */
  paketeTitle: "Pakete",
  paketeText:
    "Sie haben die Wahl zwischen den Paketen „Einmalig“ und „Dauerhaft“. Die Zahlung wird erst fällig, wenn die Verfahrensdokumentation erstellt werden soll.",
  paketeButton: "Pakete ansehen",
  button: "Jetzt kompletten Zugang buchen",
  price: `${V3_ENTRY_LABEL} € einmalig + ${V3_YEAR_LABEL} €/Jahr netto`,
  /**
   * Bruttozeile aus lib/pricing.ts. Das Jahrespaket läuft zwölf Monate und
   * verlängert sich, wenn nicht spätestens drei Monate vor Ablauf gekündigt
   * wird (AGB v3 § 12 Abs. 2); deshalb „kündbar laut AGB“.
   */
  priceGross: `Brutto ${V3_ENTRY_WITH_YEAR_GROSS_LABEL} € beim Kauf, danach ${V3_YEAR_GROSS_LABEL} €/Jahr · zzgl. USt · kündbar laut AGB`,
} as const;

export const MITWIRKENDE_KARTE = {
  title: "Mitwirkende",
  intro:
    "Diese Personen können die Module Ihrer Firma mitbearbeiten. Die PDF-Fassung und die Bestellung bleiben bei Ihnen.",
  /** Satz unter der Überschrift auf /daten: die Inhaber:in oder der Administrator steht in der eigenen Karte. */
  adminHinweis: "Der Administrator zählt nicht zu den Mitwirkenden.",
  manage: "Mitwirkende verwalten",
  invite: "Weitere Person einladen",
  owner: "Inhaber:in",
  statusActive: "Aktiv",
  /** Wortlaut aus dem bestehenden Mitwirkende-Panel (Zwischenüberschrift „Eingeladen“). */
  statusInvited: "Eingeladen",
  /** Wortlaut aus dem bestehenden Mitwirkende-Panel. */
  unavailable: "Die Liste konnte gerade nicht geladen werden. Bitte laden Sie die Seite neu.",
} as const;

/**
 * Die Firma, für die die Karte gilt: erste Firma der angemeldeten Inhaber:in
 * mit gesetztem Flag. Nichts, wenn schon gekauft wird/wurde (Plan, offene
 * Zahlung) oder ein Comp-/Digistore24-Zugang besteht.
 */
export function dauerhaftKarteEntity(input: {
  sessionEmail: string;
  entities: readonly Entity[];
  compAccess: boolean;
  alreadyPurchased: boolean;
}): Entity | null {
  if (input.compAccess || input.alreadyPurchased) return null;
  return (
    input.entities.find(
      (entity) =>
        entityOffersDauerhaftCard(entity) && emailsEqual(entity.userEmail, input.sessionEmail),
    ) ?? null
  );
}

/**
 * Ziel des Knopfs: die bestehende Paketwahl mit Firma und Paket „Dauerhaft“
 * vorbelegt (Weg zur Buchung beim gesperrten Einladen, „Jetzt kompletten Zugang buchen“).
 * Mit `{ vorauswahl: "keine" }` ohne paket=…: nur die neutrale Paketkarte „Pakete“
 * auf der Übersicht (Vorauswahl bleibt „Einmalig“). Liegt für die Firma ein unbezahlter Login-Entwurf vor, geht der
 * Schlüssel mit (wie im Fragebogen), sonst der normale /checkout. Die
 * Bestätigungen (Unternehmer, Hinweis, AGB) gibt die Kundin dort selbst ab;
 * die Karte legt keine Checkout-Session an.
 */
export function dauerhaftCheckoutHref(
  entityId: string,
  drafts: readonly Pick<IntakeDraft, "draftKey" | "stripeSessionId" | "documentId" | "entityId">[],
  options: { vorauswahl?: "mitglied" | "keine" } = {},
): string {
  const id = entityId.trim();
  const draft = drafts.find(
    (item) =>
      isUnpaidLoginDraft(item) && !item.documentId?.trim() && openDraftContinueEntityId(item) === id,
  );
  if (draft) {
    const params = new URLSearchParams({ draftKey: draft.draftKey, entity_id: id });
    if (options.vorauswahl !== "keine") params.set("paket", "mitglied");
    return `${FRAGEBOGEN_PAKET_PATH}?${params.toString()}`;
  }
  const params = new URLSearchParams({ entity_id: id });
  if (options.vorauswahl !== "keine") params.set("paket", "mitglied");
  return `/checkout?${params.toString()}`;
}

export type MitwirkendeKarteItem = {
  membershipId: string;
  memberEmail: string;
  status: "pending" | "active";
  moduleIds: string[];
};

export function mitwirkendeKarteItems(
  rows: readonly Membership[],
): MitwirkendeKarteItem[] {
  return rows
    .filter((row) => row.status === "pending" || row.status === "active")
    .map((row) => ({
      membershipId: row.membershipId,
      memberEmail: row.memberEmail,
      status: row.status === "active" ? ("active" as const) : ("pending" as const),
      moduleIds: moduleIdList(row.moduleIds),
    }));
}

export function aktivVonGesamt(items: readonly MitwirkendeKarteItem[]): string {
  const active = items.filter((item) => item.status === "active").length;
  return `${active} von ${items.length} aktiv`;
}

/**
 * Buchungskarte zeigen? Nur für die Inhaber:in, nie nach einem Kauf, nie für
 * Comp/Digistore24. Mit Flag `offer_dauerhaft_card` immer (Czichos-Fall). Sonst
 * nur im Preismodell v2 (dort gibt es die Paketwahl mit „Dauerhaft“), für eine
 * Firma ohne Dokument und ohne Abdeckung, mit offenem, unbezahltem Entwurf.
 */
export function buchungKarteZeigen(input: {
  owner: boolean;
  writesOpen: boolean;
  compAccess: boolean;
  alreadyPurchased: boolean;
  flagged: boolean;
  pricingV2: boolean;
  stripeBound: boolean;
  covered: boolean;
  denied: boolean;
  hasDocument: boolean;
  hasUnpaidDraft: boolean;
}): boolean {
  if (!input.owner || !input.writesOpen || input.compAccess || input.alreadyPurchased) return false;
  if (input.flagged) return true;
  return (
    input.pricingV2 &&
    !input.stripeBound &&
    !input.covered &&
    !input.denied &&
    !input.hasDocument &&
    input.hasUnpaidDraft
  );
}

/** Mitwirkende sieht auf der Übersicht nur die Inhaber:in der Firma (wie unter /account/firma/<id>). */
export function mitwirkendeSichtbar(entity: Pick<Entity, "userEmail"> | null | undefined, sessionEmail: string): boolean {
  return Boolean(entity && sessionEmail.trim() && emailsEqual(entity.userEmail, sessionEmail));
}
