/**
 * Customer-Auswahl für Portal, Billing, Kündigung und Abo-Prüfung
 * (Option A zu #455, Präzisierung CoS 14.12.).
 *
 * 1) Customer, dessen metadata.entityId zur Firma passt; bei mehreren der mit
 *    laufendem Abo, sonst der neueste: die angefragte Firma,
 *    sonst die einzige Firma des Kontos. Bei mehreren Firmen ohne angefragte
 *    Firma gibt es keine eindeutige Firma.
 * 2) Nur wenn das Konto genau eine Firma hat und kein Customer zu ihr passt:
 *    ein Alt-Customer ohne metadata.entityId mit laufendem Abo
 *    (active, trialing, past_due).
 * 3) Sonst kein Customer (bestehendes Verhalten für „kein Customer“).
 *
 * Kein Fallback „neuester zur E-Mail“: er könnte einen Customer aus einem
 * abgebrochenen Checkout oder einer anderen Firma liefern. Die Sheet-ID
 * (neueste bezahlte Zeile) wird nur bevorzugt, wenn sie selbst zu Schritt 1
 * oder 2 passt. Es wird nur gelesen.
 */
import type Stripe from "stripe";

export const ACTIVE_SUBSCRIPTION_STATUSES = ["active", "trialing", "past_due"] as const;

export type CustomerCandidate = {
  id: string;
  created: number;
  entityId: string;
};

/** Firmen des Kontos, soweit für die Auswahl nötig. */
export type AccountFirms = {
  /** entityId der Firma, für die gewählt wird. Leer = keine eindeutige Firma. */
  entityId: string;
  /** Anzahl Firmen des Kontos. */
  count: number;
};

export type CustomerChoiceIo = {
  listByEmail: (email: string) => Promise<CustomerCandidate[]>;
  retrieve: (id: string) => Promise<CustomerCandidate | null>;
  /** true/false, oder null wenn nicht lesbar. */
  hasActiveSubscription: (customerId: string) => Promise<boolean | null>;
};

export type CustomerChoice = { customerId: string | null; lookupFailed: boolean };

function newestFirst(list: CustomerCandidate[]): CustomerCandidate[] {
  return [...list].sort((a, b) => b.created - a.created);
}

function preferSheet(matches: CustomerCandidate[], sheetIds: string[]): string {
  const fromSheet = sheetIds.find((id) => matches.some((c) => c.id === id));
  return fromSheet ?? newestFirst(matches)[0]?.id ?? "";
}

export async function chooseStripeCustomerForEmail(
  input: { email: string; sheetIds: string[]; firms: AccountFirms; legacyCustomerId: string | null },
  io: CustomerChoiceIo,
): Promise<CustomerChoice> {
  const entityId = input.firms.entityId.trim();
  const singleFirm = input.firms.count === 1 && Boolean(entityId);
  if (!entityId && !singleFirm && input.firms.count !== 1) {
    // Mehrere Firmen ohne angefragte Firma, oder keine Firma: kein Fallback per E-Mail.
    if (input.firms.count !== 1) return { customerId: null, lookupFailed: false };
  }

  let listed: CustomerCandidate[];
  try {
    listed = await io.listByEmail(input.email);
  } catch {
    return { customerId: null, lookupFailed: true };
  }
  const byId = new Map(listed.map((c) => [c.id, c]));
  const sheetIds: string[] = [];
  for (const id of [...input.sheetIds, input.legacyCustomerId ?? ""]) {
    if (!id || sheetIds.includes(id)) continue;
    if (!byId.has(id)) {
      try {
        const got = await io.retrieve(id);
        if (got) byId.set(got.id, got);
      } catch {
        // nicht lesbar
      }
    }
    if (byId.has(id)) sheetIds.push(id);
  }
  const candidates = [...byId.values()];

  if (entityId) {
    const matching = candidates.filter((c) => c.entityId === entityId);
    if (matching.length === 1) return { customerId: matching[0]!.id, lookupFailed: false };
    if (matching.length > 1) {
      // Mehrere Customer der Firma (z. B. Abbruch-Customer): laufendes Abo vor neuerem ohne Abo.
      const withSub: CustomerCandidate[] = [];
      for (const c of matching) {
        const has = await io.hasActiveSubscription(c.id);
        if (has === null) return { customerId: preferSheet(matching, sheetIds), lookupFailed: false };
        if (has) withSub.push(c);
      }
      return { customerId: preferSheet(withSub.length > 0 ? withSub : matching, sheetIds), lookupFailed: false };
    }
  }

  if (singleFirm) {
    const legacy = candidates.filter((c) => !c.entityId);
    const withSub: CustomerCandidate[] = [];
    for (const c of legacy) {
      const has = await io.hasActiveSubscription(c.id);
      if (has === null) return { customerId: null, lookupFailed: true };
      if (has) withSub.push(c);
    }
    if (withSub.length > 0) return { customerId: preferSheet(withSub, sheetIds), lookupFailed: false };
  }

  return { customerId: null, lookupFailed: false };
}

function candidateOf(customer: Stripe.Customer): CustomerCandidate {
  return {
    id: customer.id,
    created: customer.created ?? 0,
    entityId: (customer.metadata?.entityId ?? "").trim(),
  };
}

/** Stripe-Zugriff für die Auswahl, nur lesend. */
export function stripeCustomerChoiceIo(stripe: Stripe): CustomerChoiceIo {
  return {
    listByEmail: async (email) => {
      const out: CustomerCandidate[] = [];
      let startingAfter: string | undefined;
      for (let page = 0; page < 10; page += 1) {
        const list = await stripe.customers.list({
          email: email.trim().toLowerCase(),
          limit: 100,
          ...(startingAfter ? { starting_after: startingAfter } : {}),
        });
        out.push(...list.data.map(candidateOf));
        const last = list.data.at(-1);
        if (!list.has_more || !last) break;
        startingAfter = last.id;
      }
      return out;
    },
    retrieve: async (id) => {
      try {
        const customer = await stripe.customers.retrieve(id);
        if ("deleted" in customer && customer.deleted) return null;
        return candidateOf(customer as Stripe.Customer);
      } catch {
        return null;
      }
    },
    hasActiveSubscription: async (customerId) => {
      try {
        const list = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
        return list.data.some((sub) => (ACTIVE_SUBSCRIPTION_STATUSES as readonly string[]).includes(sub.status));
      } catch {
        return null;
      }
    },
  };
}
