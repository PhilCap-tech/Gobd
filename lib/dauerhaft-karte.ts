/**
 * Konto-Karte „Paket ‚Dauerhaft‘ buchen und Profil freischalten“ (Entwurf
 * Variante A, Czichos-Fall). Nur sichtbar, wenn die Firma die Spalte
 * `offer_dauerhaft_card` = "1" trägt und die Inhaber:in angemeldet ist.
 * Reine Logik und Texte, kein Zugriff auf Store oder Stripe.
 */
import { entityOffersDauerhaftCard, type Entity } from "@/lib/entities";
import { FRAGEBOGEN_PAKET_PATH } from "@/lib/fragebogen";
import { isUnpaidLoginDraft, type IntakeDraft } from "@/lib/intake-draft-shared";
import { openDraftContinueEntityId } from "@/lib/open-drafts";
import { emailsEqual } from "@/lib/types";
import { moduleIdList, type Membership } from "@/lib/memberships";

/** Wortlaut 1:1 aus dem freigegebenen Entwurf (konto-zahlung-variante-a.html). */
export const DAUERHAFT_KARTE = {
  kicker: "Ihr Konto ist eingerichtet",
  title: "Paket „Dauerhaft“ buchen und Profil freischalten",
  intro:
    "Ihre Firma ist angelegt, Ihre Angaben sind gespeichert und Ihre beiden Mitwirkenden haben Zugriff. Mit der Buchung des Pakets „Dauerhaft“ schalten Sie Ihr Profil vollständig frei.",
  list: [
    "Ihre Verfahrensdokumentation als PDF mit Liste offener Punkte",
    "Zugang zu Dashboard und PDFs, solange das Jahrespaket läuft",
    "Angaben jederzeit ändern und neue Versionen erstellen, jede Version mit Datum",
    "Mitwirkende für Ihre Firma verwalten",
  ],
  note: "Die Zahlung wird erst jetzt fällig. Bisher wurde Ihnen nichts berechnet. Das Jahrespaket verlängert sich jährlich und ist kündbar laut AGB.",
  packageName: "Paket „Dauerhaft“ · je Firma",
  price: "99 € + 49 €/Jahr",
  priceSub: "zzgl. USt · im ersten Jahr 148 € netto (176,12 € brutto)",
  button: "Jetzt Paket buchen und freischalten",
  secure: "Sichere Zahlung über Stripe. Danach erhalten Sie eine Bestellbestätigung per E-Mail.",
  companyStatus: "Noch nicht bestellt",
} as const;

export const MITWIRKENDE_KARTE = {
  title: "Mitwirkende",
  intro:
    "Diese Personen können die Module Ihrer Firma mitbearbeiten. Die PDF-Fassung und die Bestellung bleiben bei Ihnen.",
  manage: "Mitwirkende verwalten",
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
 * vorbelegt. Liegt für die Firma ein unbezahlter Login-Entwurf vor, geht der
 * Schlüssel mit (wie im Fragebogen), sonst der normale /checkout. Die
 * Bestätigungen (Unternehmer, Hinweis, AGB) gibt die Kundin dort selbst ab;
 * die Karte legt keine Checkout-Session an.
 */
export function dauerhaftCheckoutHref(
  entityId: string,
  drafts: readonly Pick<IntakeDraft, "draftKey" | "stripeSessionId" | "documentId" | "entityId">[],
): string {
  const id = entityId.trim();
  const draft = drafts.find(
    (item) =>
      isUnpaidLoginDraft(item) && !item.documentId?.trim() && openDraftContinueEntityId(item) === id,
  );
  if (draft) {
    const params = new URLSearchParams({ draftKey: draft.draftKey, entity_id: id, paket: "mitglied" });
    return `${FRAGEBOGEN_PAKET_PATH}?${params.toString()}`;
  }
  return `/checkout?${new URLSearchParams({ entity_id: id, paket: "mitglied" }).toString()}`;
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
