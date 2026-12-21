/**
 * Rechnungsdaten aus den Stammdaten der Firma für den Stripe-Checkout
 * (Philip 14.12. 09:16).
 *
 * - Stammdaten vorhanden (Firmenname oder Anschrift): einen Stripe-Customer
 *   anlegen oder wiederverwenden (bekannte ID aus Entitlement/Sheet, sonst
 *   Customer dieser Firma per metadata.entityId), name/email/address aus den Stammdaten
 *   setzen, Land fest DE. Die Session bekommt `customer` statt
 *   `customer_email`/`customer_creation` und
 *   `customer_update: { name: "auto", address: "auto" }`.
 * - USt-IdNr. aus den Stammdaten (`ustId`) als Tax-ID `eu_vat` am Customer,
 *   nicht doppelt; ungültige Werte werden übersprungen.
 * - `tax_id_collection` ist immer aus (Kästchen „Ich kaufe als Unternehmen ein“).
 * - Keine Stammdaten oder ein Fehler beim Customer: bisheriges Verhalten
 *   (bis auf `tax_id_collection`), der Checkout bricht nicht.
 *
 * Preise, Price-IDs und Paketlogik bleiben unberührt.
 */
import type Stripe from "stripe";
import { DEFAULT_ENTITY_NAME, entityOwnedByEmail, type Entity } from "@/lib/entities";

export type StammdatenFirm = Pick<Entity, "entityId" | "name" | "street" | "zip" | "city" | "ustId" | "userEmail">;

export type BillingStammdaten = {
  name: string;
  street: string;
  zip: string;
  city: string;
  ustId: string;
};

export type StammdatenStore = {
  getEntity: (entityId: string) => Promise<Entity | null>;
  listEntitiesByEmail: (email: string) => Promise<Entity[]>;
};

export type StammdatenStripe = Pick<Stripe, "customers" | "subscriptions">;

const EU_VAT_RE =
  /^(ATU\d{8}|BE[01]\d{9}|BG\d{9,10}|CY\d{8}[A-Z]|CZ\d{8,10}|DE\d{9}|DK\d{8}|EE\d{9}|EL\d{9}|GR\d{9}|ES[A-Z0-9]\d{7}[A-Z0-9]|FI\d{8}|FR[A-Z0-9]{2}\d{9}|HR\d{11}|HU\d{8}|IE(\d{7}[A-W]|\d[A-Z*+]\d{5}[A-W]|\d{7}[A-W][AH])|IT\d{11}|LT(\d{9}|\d{12})|LU\d{8}|LV\d{11}|MT\d{8}|NL\d{9}B\d{2}|PL\d{10}|PT\d{9}|RO\d{2,10}|SE\d{12}|SI\d{8}|SK\d{10}|XI(\d{9}|\d{12}|GD\d{3}|HA\d{3}))$/;

/** Normalisierte EU-USt-IdNr. oder leer, wenn das Format nicht passt. */
export function normalizeEuVatId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const value = raw.toUpperCase().replace(/[\s.\-/]/g, "");
  return EU_VAT_RE.test(value) ? value : "";
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Firma für die Rechnungsdaten: die gebundene Firma, wenn sie der Checkout-Mail
 * gehört. Ohne Bindung genau eine Firma des Kontos; bei mehreren nur die mit
 * gleichem Namen. Sonst keine.
 */
export async function loadBillingFirm(
  input: { email: string; entityId?: string; company?: string },
  store: StammdatenStore,
): Promise<StammdatenFirm | null> {
  const email = text(input.email);
  if (!email) return null;
  const entityId = text(input.entityId);
  if (entityId) {
    const entity = await store.getEntity(entityId);
    return entity && entityOwnedByEmail(entity, email) ? entity : null;
  }
  const firms = (await store.listEntitiesByEmail(email)).filter((firm) => entityOwnedByEmail(firm, email));
  if (firms.length === 1) return firms[0] ?? null;
  const company = text(input.company).toLocaleLowerCase("de-DE");
  if (firms.length > 1 && company) {
    const same = firms.filter((firm) => text(firm.name).toLocaleLowerCase("de-DE") === company);
    if (same.length === 1) return same[0] ?? null;
  }
  return null;
}

/** Stammdaten für den Customer, oder null, wenn nichts Brauchbares da ist. */
export function billingStammdaten(firm: StammdatenFirm | null, company: string): BillingStammdaten | null {
  if (!firm) return null;
  const firmName = text(firm.name);
  const name = firmName && firmName !== DEFAULT_ENTITY_NAME ? firmName : text(company) || firmName;
  const street = text(firm.street);
  const zip = text(firm.zip);
  const city = text(firm.city);
  if (!name && !street && !zip && !city) return null;
  return { name, street, zip, city, ustId: text(firm.ustId) };
}

function customerParams(
  data: BillingStammdaten,
  email: string,
): { name?: string; email?: string; address: Stripe.AddressParam } {
  return {
    ...(data.name ? { name: data.name } : {}),
    ...(email ? { email } : {}),
    address: {
      line1: data.street,
      postal_code: data.zip,
      city: data.city,
      country: "DE",
    },
  };
}

export const CUSTOMER_ENTITY_METADATA_KEY = "entityId";

type LiveCustomer = Stripe.Customer;

function customerEntityId(customer: LiveCustomer): string {
  return text(customer.metadata?.[CUSTOMER_ENTITY_METADATA_KEY]);
}

/**
 * Customer genau dieser Firma: bekannte ID nur, wenn ihre metadata.entityId
 * passt (die ID aus Entitlement/Sheet ist nur kontobezogen). Sonst Liste per
 * E-Mail, gefiltert auf metadata.entityId. Customer anderer Firmen werden nie
 * verwendet. Altbestand ohne entityId nur bei genau einer Firma im Konto
 * (Übernahme, siehe legacyCustomerForSoleFirm).
 */
async function firmCustomer(
  stripe: StammdatenStripe,
  knownId: string,
  email: string,
  entityId: string,
): Promise<string> {
  if (!entityId) return "";
  if (knownId) {
    try {
      const customer = await stripe.customers.retrieve(knownId);
      if (!("deleted" in customer && customer.deleted) && customerEntityId(customer as LiveCustomer) === entityId) {
        return knownId;
      }
    } catch {
      // fehlt oder anderer Modus: per E-Mail suchen
    }
  }
  if (!email) return "";
  const listed = await customersByEmail(stripe, email);
  const found: LiveCustomer[] = listed.filter((customer) => customerEntityId(customer) === entityId);
  found.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  return found[0]?.id ?? "";
}

async function customersByEmail(stripe: StammdatenStripe, email: string): Promise<LiveCustomer[]> {
  const out: LiveCustomer[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const list = await stripe.customers.list({
      email: email.toLowerCase(),
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    out.push(...list.data);
    const last = list.data.at(-1);
    if (!list.has_more || !last) break;
    startingAfter = last.id;
  }
  return out;
}

/**
 * Übernahme eines Alt-Customers ohne metadata.entityId, nur im eigenen Checkout
 * und nur, wenn das Konto genau eine Firma hat (CoS 14.12.). Bevorzugt der
 * Alt-Customer mit laufendem Abo, sonst der einzige Alt-Customer. Mehrere
 * Alt-Customer ohne laufendes Abo: keine Übernahme. Customer mit entityId
 * einer anderen Firma werden nie übernommen.
 */
async function legacyCustomerForSoleFirm(
  stripe: StammdatenStripe,
  knownId: string,
  listed: LiveCustomer[],
): Promise<string> {
  const legacy = listed.filter((customer) => !customerEntityId(customer));
  if (knownId && !legacy.some((customer) => customer.id === knownId)) {
    try {
      const known = await stripe.customers.retrieve(knownId);
      if (!("deleted" in known && known.deleted) && !customerEntityId(known as LiveCustomer)) {
        legacy.push(known as LiveCustomer);
      }
    } catch {
      // fehlt
    }
  }
  if (legacy.length === 0) return "";
  const withSub: LiveCustomer[] = [];
  for (const customer of legacy) {
    try {
      const subs = await stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 20 });
      if (subs.data.some((sub) => ["active", "trialing", "past_due"].includes(sub.status))) withSub.push(customer);
    } catch {
      // Abo nicht lesbar: nicht als laufend werten
    }
  }
  if (withSub.length > 0) {
    withSub.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
    return withSub[0]?.id ?? "";
  }
  return legacy.length === 1 ? (legacy[0]?.id ?? "") : "";
}

/**
 * USt-IdNr. der Firma als eu_vat am Firmen-Customer. Gleiche vorhanden: nichts.
 * Abweichende eu_vat werden erst nach dem Anlegen der neuen entfernt, damit
 * der Customer nie ohne USt-IdNr. dasteht. Andere Tax-ID-Typen bleiben.
 */
async function ensureTaxId(stripe: StammdatenStripe, customerId: string, ustId: string): Promise<void> {
  const vat = normalizeEuVatId(ustId);
  if (!vat) return;
  try {
    const existing = await stripe.customers.listTaxIds(customerId, { limit: 100 });
    const euVat = existing.data.filter((taxId) => taxId.type === "eu_vat");
    const same = euVat.some((taxId) => normalizeEuVatId(taxId.value) === vat);
    if (!same) await stripe.customers.createTaxId(customerId, { type: "eu_vat", value: vat });
    for (const taxId of euVat) {
      if (normalizeEuVatId(taxId.value) === vat) continue;
      try {
        await stripe.customers.deleteTaxId(customerId, taxId.id);
      } catch {
        // alte Tax-ID bleibt; der Checkout läuft weiter
      }
    }
  } catch {
    // Tax-ID ist optional; der Checkout läuft ohne sie weiter.
  }
}

/**
 * Customer aus den Stammdaten anlegen oder aktualisieren. Leer = kein
 * Customer, dann bleibt es beim bisherigen Session-Verhalten.
 */
export async function prepareStammdatenCustomer(
  input: {
    email: string;
    entityId: string;
    knownCustomerId?: string;
    stammdaten: BillingStammdaten;
    /** Konto hat genau eine Firma: Alt-Customer ohne entityId darf übernommen werden. */
    soleFirm?: boolean;
  },
  stripe: StammdatenStripe,
): Promise<string> {
  const email = text(input.email);
  try {
    const entityId = text(input.entityId);
    if (!entityId) return "";
    let existing = await firmCustomer(stripe, text(input.knownCustomerId), email, entityId);
    let adopted = false;
    if (!existing && input.soleFirm === true) {
      const listed = email ? await customersByEmail(stripe, email) : [];
      existing = await legacyCustomerForSoleFirm(stripe, text(input.knownCustomerId), listed);
      adopted = Boolean(existing);
    }
    let customerId = existing;
    if (existing) {
      await stripe.customers.update(existing, {
        ...customerParams(input.stammdaten, email),
        // Übernahme: nur metadata.entityId, Stripe merged Metadata-Schlüssel.
        ...(adopted ? { metadata: { [CUSTOMER_ENTITY_METADATA_KEY]: entityId } } : {}),
      });
    } else {
      const created = await stripe.customers.create({
        ...customerParams(input.stammdaten, email),
        metadata: {
          product: "gobd-verfahrensdoku",
          source: "checkout-stammdaten",
          [CUSTOMER_ENTITY_METADATA_KEY]: entityId,
        },
      });
      customerId = created.id;
    }
    if (!customerId) return "";
    await ensureTaxId(stripe, customerId, input.stammdaten.ustId);
    return customerId;
  } catch {
    return "";
  }
}

/** Session-Parameter: `tax_id_collection` aus, mit Customer aus Stammdaten ggf. `customer` setzen. */
export function applyStammdatenToSession(
  params: Stripe.Checkout.SessionCreateParams,
  customerId: string,
): Stripe.Checkout.SessionCreateParams {
  const next: Stripe.Checkout.SessionCreateParams = { ...params };
  delete next.tax_id_collection;
  if (!customerId) return next;
  delete next.customer_email;
  delete next.customer_creation;
  next.customer = customerId;
  next.customer_update = { name: "auto", address: "auto" };
  next.billing_address_collection = "required";
  return next;
}

/** true, wenn das Konto genau eine Firma hat und das diese Firma ist. */
async function soleFirmAccount(email: string, entityId: string, store: StammdatenStore): Promise<boolean> {
  if (!entityId) return false;
  try {
    const firms = await store.listEntitiesByEmail(text(email));
    return firms.length === 1 && firms[0]?.entityId === entityId;
  } catch {
    return false;
  }
}

/** Gesamter Schritt für createCheckoutSession. Wirft nie. */
export async function withStammdatenCustomer(
  params: Stripe.Checkout.SessionCreateParams,
  input: { email: string; company: string; entityId?: string; customerId?: string },
  io: { store: StammdatenStore; stripe: () => StammdatenStripe },
): Promise<Stripe.Checkout.SessionCreateParams> {
  let customerId = "";
  try {
    const firm = await loadBillingFirm(input, io.store);
    const stammdaten = billingStammdaten(firm, input.company);
    if (stammdaten) {
      customerId = await prepareStammdatenCustomer(
        {
          email: input.email,
          entityId: firm?.entityId ?? "",
          knownCustomerId: input.customerId,
          stammdaten,
          soleFirm: await soleFirmAccount(input.email, firm?.entityId ?? "", io.store),
        },
        io.stripe(),
      );
    }
  } catch {
    customerId = "";
  }
  return applyStammdatenToSession(params, customerId);
}
