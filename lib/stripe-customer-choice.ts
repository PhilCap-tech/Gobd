/**
 * Customer-Auswahl für Portal, Billing, Kündigung und Abo-Prüfung, wenn eine
 * E-Mail mehrere Stripe-Customer hat (Option A zu #455, 14.12.).
 *
 * 1) Customer, dessen metadata.entityId zur Firma passt (angefragt oder die
 *    einzige Firma des Kontos).
 * 2) sonst Customer mit laufendem Abo (active, trialing, past_due).
 * 3) sonst wie bisher: neueste gültige Sheet-ID, dann neuester Customer zur E-Mail.
 *
 * Die Sheet-ID (neueste bezahlte Zeile) wird in Schritt 1 bzw. 2 bevorzugt,
 * wenn sie zu diesem Schritt passt: sie ist der bezahlte Nachweis des Kontos.
 * Passt sie nicht, darf sie einen Customer mit passender Firma oder laufendem
 * Abo nicht verdrängen (z. B. neuer Customer aus einem abgebrochenen Checkout).
 *
 * Bei höchstens einem Customer bleibt das bisherige Verhalten unverändert.
 */
import type Stripe from "stripe";

export const ACTIVE_SUBSCRIPTION_STATUSES = ["active", "trialing", "past_due"] as const;

export type CustomerCandidate = {
  id: string;
  created: number;
  entityId: string;
};

export type CustomerChoiceIo = {
  /** Alle nicht gelöschten Customer zur E-Mail. */
  listByEmail: (email: string) => Promise<CustomerCandidate[]>;
  /** Customer zu einer Sheet-ID, null wenn fehlend, gelöscht oder anderer Modus. */
  retrieve: (id: string) => Promise<CustomerCandidate | null>;
  /** true/false, oder null wenn nicht lesbar. */
  hasActiveSubscription: (customerId: string) => Promise<boolean | null>;
};

export function chooseStripeCustomerPure(input: {
  candidates: CustomerCandidate[];
  sheetIds: string[];
  entityId: string;
  active: Set<string>;
  newestByEmail: string;
}): string | null {
  const { candidates, sheetIds, entityId, active } = input;
  const newestFirst = [...candidates].sort((a, b) => b.created - a.created);
  if (entityId) {
    const matching = newestFirst.filter((c) => c.entityId === entityId);
    if (matching.length > 0) {
      const fromSheet = sheetIds.find((id) => matching.some((c) => c.id === id));
      return fromSheet ?? matching[0]!.id;
    }
  }
  const withSub = newestFirst.filter((c) => active.has(c.id));
  if (withSub.length > 0) {
    const fromSheet = sheetIds.find((id) => withSub.some((c) => c.id === id));
    return fromSheet ?? withSub[0]!.id;
  }
  return sheetIds[0] ?? (input.newestByEmail || newestFirst[0]?.id || null);
}

export async function chooseStripeCustomerForEmail(
  input: { email: string; sheetIds: string[]; entityId: string; newestByEmail: string },
  io: CustomerChoiceIo,
): Promise<{ customerId: string | null; lookupFailed: boolean }> {
  const legacy = () => ({ customerId: input.sheetIds[0] ?? (input.newestByEmail || null), lookupFailed: false });
  let listed: CustomerCandidate[];
  try {
    listed = await io.listByEmail(input.email);
  } catch {
    return legacy();
  }
  const byId = new Map(listed.map((c) => [c.id, c]));
  const sheetIds: string[] = [];
  for (const id of input.sheetIds) {
    if (byId.has(id)) {
      sheetIds.push(id);
      continue;
    }
    try {
      const got = await io.retrieve(id);
      if (got) {
        byId.set(got.id, got);
        sheetIds.push(got.id);
      }
    } catch {
      // nicht lesbar: wie bisher überspringen
    }
  }
  const candidates = [...byId.values()];
  if (candidates.length <= 1) {
    return { customerId: sheetIds[0] ?? (input.newestByEmail || candidates[0]?.id || null), lookupFailed: false };
  }

  const entityMatch =
    Boolean(input.entityId) && candidates.some((c) => c.entityId === input.entityId);
  const active = new Set<string>();
  if (!entityMatch) {
    for (const c of candidates) {
      const has = await io.hasActiveSubscription(c.id);
      if (has === null) return legacy();
      if (has) active.add(c.id);
    }
  }
  return {
    customerId: chooseStripeCustomerPure({
      candidates,
      sheetIds,
      entityId: input.entityId,
      active,
      newestByEmail: input.newestByEmail,
    }),
    lookupFailed: false,
  };
}

function candidateOf(customer: Stripe.Customer): CustomerCandidate {
  return {
    id: customer.id,
    created: customer.created ?? 0,
    entityId: (customer.metadata?.entityId ?? "").trim(),
  };
}

/** Stripe-Zugriff für die Auswahl. */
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
