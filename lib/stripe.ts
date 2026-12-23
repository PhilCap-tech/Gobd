import Stripe from "stripe";
import { V3_ENTRY_CENTS, V3_ENTRY_WITH_YEAR_CENTS, V3_YEAR_CENTS } from "@/lib/pricing";
import { gastOrderFromSession } from "@/lib/gast-kauf";
import {
  devCheckoutStubAllowed,
  isStubCheckoutSessionId,
} from "@/lib/checkout-stub";
import {
  checkoutReturnBaseUrl,
  getStripeTaxRateId,
  isStripeConfigured,
  isStripeSecretConfigured,
} from "@/lib/env";
import type { CheckoutBillingAddress, CheckoutIdentity, CheckoutOrderAmounts } from "@/lib/types";
import { assertDataEnvironment } from "@/lib/data-env-guard";
import {
  buildPlanCheckoutParams,
  missingPlanPriceIds,
  type PlanCheckoutKind,
  type V3Prices,
} from "@/lib/plan-checkout";
import {
  isPricingV2,
  PLAN_LOOKUP_KEY_ADDON_YEAR,
  PLAN_LOOKUP_KEY_ENTRY,
  PLAN_LOOKUP_KEY_YEAR,
  v3PriceIds,
} from "@/lib/pricing-model";
import { logError } from "@/lib/log-error";
import { withStammdatenCustomer } from "@/lib/checkout-stammdaten";
import { mergeAttributionMetadata, type StripeAttribution } from "@/lib/stripe-attribution";

const CUSTOMER_LIST_TTL_MS = 60_000;
const CUSTOMER_LIST_EMPTY_TTL_MS = 5_000;
const CUSTOMER_VERIFY_TTL_MS = 60_000;

export type PortalStatus =
  | "returned"
  | "missing"
  | "unavailable"
  | "error"
  | "config";

export type PortalErrorKind = "missing_customer" | "portal_config" | "api";
export type StripeCustomerVerifyResult = "valid" | "invalid" | "error";

type CustomerListLookup = {
  id: string | null;
  lookupFailed: boolean;
};

const customerListCache = new Map<
  string,
  { result: CustomerListLookup; at: number; ttl: number }
>();
const customerListInflight = new Map<string, Promise<CustomerListLookup>>();
const customerVerifyCache = new Map<
  string,
  { result: StripeCustomerVerifyResult; at: number }
>();

let stripeClient: Stripe | null = null;

/** Drop short-lived customer lookup caches after an admin wipe. */
export function clearStripeLookupCache(): void {
  customerListCache.clear();
  customerListInflight.clear();
  customerVerifyCache.clear();
}

export type CheckoutResolveError = "missing" | "not_paid" | "lookup_failed" | "invalid";

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY fehlt");
  }
  if (!stripeClient) {
    // Zweite Sicherung neben instrumentation.ts: kein Testkey gegen echte Daten.
    assertDataEnvironment();
    stripeClient = new Stripe(key);
  }
  return stripeClient;
}

/**
 * Checks substitute the Stripe client so no request leaves the process.
 * Production leaves this unset. `null` returns to the lazily built client.
 */
export function installStripeClientForChecks(next: Stripe | null): void {
  stripeClient = next;
}

export type StripeKeyMode = "live" | "test" | "unknown";

/**
 * Mode of STRIPE_SECRET_KEY, read from its prefix only. The key itself is
 * never returned or logged.
 */
export function stripeKeyMode(): StripeKeyMode {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return "live";
  if (key.startsWith("sk_test_") || key.startsWith("rk_test_")) return "test";
  return "unknown";
}

/** Real Checkout Session ids are `cs_live_` / `cs_test_` plus 58 alphanumerics. */
const CHECKOUT_SESSION_ID_PATTERN = /^cs_(live|test)_[A-Za-z0-9]{50,}$/;

export type CheckoutSessionIdVerdict = "ok" | "format" | "mode";

/**
 * Whether Stripe could know this Checkout Session under the current key.
 * Short or made-up ids fail on format. A `cs_test_` id under a live key (or
 * the reverse) fails on mode: Stripe would only answer resource_missing.
 */
export function checkoutSessionIdVerdict(
  sessionId: string,
  mode: StripeKeyMode = stripeKeyMode(),
): CheckoutSessionIdVerdict {
  const match = CHECKOUT_SESSION_ID_PATTERN.exec(sessionId);
  if (!match) return "format";
  return match[1] === mode ? "ok" : "mode";
}

export function isCheckoutSessionIdForKey(
  sessionId: string,
  mode: StripeKeyMode = stripeKeyMode(),
): boolean {
  return checkoutSessionIdVerdict(sessionId, mode) === "ok";
}

/** Error fields safe for logs: no message, so no ids, e-mails, or keys. */
export function stripeErrorLogFields(error: unknown): {
  code: string;
  statusCode: number | null;
  type: string;
} {
  const e = stripeErrorFields(error);
  return {
    code: typeof e.code === "string" ? e.code : "",
    statusCode: typeof e.statusCode === "number" ? e.statusCode : null,
    type: typeof e.type === "string" ? e.type : "",
  };
}

export function isCheckoutSessionFulfilled(
  session: Pick<Stripe.Checkout.Session, "status" | "payment_status">,
): boolean {
  if (session.status === "complete") {
    return true;
  }
  return (
    session.payment_status === "paid" ||
    session.payment_status === "no_payment_required"
  );
}

function stripeErrorFields(error: unknown): {
  type?: string;
  code?: string;
  message?: string;
  param?: string;
  statusCode?: number;
} {
  if (!error || typeof error !== "object") return {};
  return error as {
    type?: string;
    code?: string;
    message?: string;
    param?: string;
    statusCode?: number;
  };
}

function isRetryableStripeError(error: unknown): boolean {
  const e = stripeErrorFields(error);
  if (
    e.type === "StripeConnectionError" ||
    e.type === "StripeAPIError" ||
    e.type === "StripeRateLimitError"
  ) {
    return true;
  }
  if (e.statusCode === 429) {
    return true;
  }
  return typeof e.statusCode === "number" && e.statusCode >= 500;
}

function isInvalidCheckoutSessionError(error: unknown): boolean {
  const e = stripeErrorFields(error);
  if (e.code === "resource_missing") return true;
  const message = (e.message || "").toLowerCase();
  if (message.includes("no such")) return true;
  const status = e.statusCode;
  return (
    (status === 400 || status === 404) &&
    message.includes("invalid") &&
    (message.includes("checkout.session") || message.includes("session"))
  );
}

/** Ungültige Session-ID ist kein vorübergehender Ausfall. */
export function checkoutLookupError(error: unknown): "invalid" | "lookup_failed" {
  return isInvalidCheckoutSessionError(error) ? "invalid" : "lookup_failed";
}

/** Intake: nur ein echter Lookup-Ausfall bleibt 503, alles andere 401. */
export function intakeCheckoutStatus(error: CheckoutResolveError): number {
  return error === "lookup_failed" ? 503 : 401;
}

export function isStripeResourceMissingError(error: unknown): boolean {
  const e = stripeErrorFields(error);
  if (e.code === "resource_missing") return true;
  const message = (e.message || "").toLowerCase();
  return message.includes("no such customer") || message.includes("no such");
}

export function isStripeCustomerMissingError(error: unknown): boolean {
  if (
    error instanceof Error &&
    /stripe_customer_id fehlt/i.test(error.message)
  ) {
    return true;
  }
  if (!isStripeResourceMissingError(error)) return false;
  const e = stripeErrorFields(error);
  const param = (e.param || "").toLowerCase();
  const message = (e.message || "").toLowerCase();
  if (param === "customer" || param === "customer_id") return true;
  return message.includes("no such customer") || message.includes("customer");
}

export function isStripePortalConfigurationError(error: unknown): boolean {
  const e = stripeErrorFields(error);
  const param = (e.param || "").toLowerCase();
  const message = (e.message || "").toLowerCase();
  if (
    param === "configuration" ||
    param === "configuration_id" ||
    param === "billing_portal_configuration"
  ) {
    return true;
  }
  return (
    (message.includes("portal") && message.includes("config")) ||
    (message.includes("configure") && message.includes("portal")) ||
    message.includes("default configuration") ||
    message.includes("portal configuration")
  );
}

export function classifyBillingPortalError(error: unknown): PortalErrorKind {
  if (isStripePortalConfigurationError(error)) return "portal_config";
  if (isStripeCustomerMissingError(error)) return "missing_customer";
  return "api";
}

/** Address fields already on a retrieved Checkout Session. No extra Stripe call. */
export function billingAddressFromCustomerDetails(
  details:
    | {
        address?: {
          line1?: string | null;
          postal_code?: string | null;
          city?: string | null;
        } | null;
      }
    | null
    | undefined,
): CheckoutBillingAddress | undefined {
  const address = details?.address;
  if (!address) return undefined;
  const line1 = address.line1?.trim() ?? "";
  const postalCode = address.postal_code?.trim() ?? "";
  const city = address.city?.trim() ?? "";
  if (!line1 && !postalCode && !city) return undefined;
  return {
    ...(line1 ? { line1 } : {}),
    ...(postalCode ? { postalCode } : {}),
    ...(city ? { city } : {}),
  };
}

/** Person name already on a retrieved Checkout Session. No extra Stripe call. */
export function customerNameFromCustomerDetails(
  details: { name?: string | null } | null | undefined,
): string {
  return details?.name?.trim() ?? "";
}

/**
 * Business name when Stripe includes it on `customer_details`.
 * Older API versions omit the field; metadata.company stays the primary name.
 */
export function businessNameFromCustomerDetails(details: unknown): string {
  if (!details || typeof details !== "object") return "";
  const name = (details as { business_name?: unknown }).business_name;
  return typeof name === "string" ? name.trim() : "";
}

const UST_ID_TAX_TYPES = ["eu_vat", "eu_oss_vat"] as const;

/** USt-IdNr. from Checkout tax IDs. Steuernummer (`de_stn`) is not a USt-IdNr. */
export function ustIdFromCustomerDetails(
  details:
    | {
        tax_ids?: Array<{ type?: string | null; value?: string | null }> | null;
      }
    | null
    | undefined,
): string {
  const ids = details?.tax_ids ?? [];
  for (const type of UST_ID_TAX_TYPES) {
    const match = ids.find((id) => id.type === type && id.value?.trim());
    const value = match?.value?.trim() ?? "";
    if (value) return value;
  }
  return "";
}

async function retrieveCheckoutSession(sessionId: string) {
  const stripe = getStripe();
  try {
    return await stripe.checkout.sessions.retrieve(sessionId);
  } catch (error) {
    if (!isRetryableStripeError(error)) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
    return stripe.checkout.sessions.retrieve(sessionId);
  }
}

/**
 * Einziger Checkout. Landing, /checkout, Konto und „Abonnement wiederherstellen“
 * posten alle auf diese Route.
 */
export const CHECKOUT_SESSION_ROUTE = "/api/checkout";

export type CheckoutSessionInput = {
  email: string;
  company: string;
  entityId?: string;
  audience?: "kunde" | "steuerberater";
  /** Vorhandener Stripe-Kunde, damit eine Wiederherstellung kein zweites `cus_` anlegt. */
  customerId?: string;
  /** Für die Warnung, wenn STRIPE_TAX_RATE_ID fehlt. Default: CHECKOUT_SESSION_ROUTE. */
  route?: string;
  /** Preismodell v2 (nur bei PRICING_MODEL=v2 gesetzt). Ohne: bisheriger Checkout. */
  plan?: PlanInput;
  /** Consent-konforme Kampagnen-Attribution (nur nach Marketing-Consent). */
  attribution?: StripeAttribution;
};

type PlanInput = {
  kind: PlanCheckoutKind;
  member: boolean;
  memberFirm?: boolean;
  agbAcceptedAt?: string;
  /** Nur `addon`: erster Kauf (ISO). */
  firstPurchasedAt?: string;
  offerOptOut?: boolean;
  draftKey?: string;
  svCoupon?: string;
  svPurchaseId?: string;
  /** Gastkauf (GB-76): Rückkehr auf die Code-Seite statt /intake. */
  guestReturn?: boolean;
};

/** Dieselben Felder, die preparePlanCheckout an buildPlanCheckoutParams übergibt. */
export function planParamsFromCheckoutInput(
  input: CheckoutSessionInput,
  plan: PlanInput,
  prices?: V3Prices,
): Stripe.Checkout.SessionCreateParams {
  return buildPlanCheckoutParams({
    kind: plan.kind,
    member: plan.member,
    email: input.email,
    company: input.company,
    entityId: input.entityId,
    audience: input.audience,
    customerId: input.customerId,
    memberFirm: plan.memberFirm,
    agbAcceptedAt: plan.agbAcceptedAt,
    ...(prices
      ? { prices, firstPurchasedAt: plan.firstPurchasedAt, offerOptOut: plan.offerOptOut, draftKey: plan.draftKey }
      : {}),
    ...(plan.guestReturn ? { guestReturn: true } : {}),
    ...(plan.svCoupon ? { svCoupon: plan.svCoupon, svPurchaseId: plan.svPurchaseId } : {}),
    ...(input.attribution ? { attribution: input.attribution } : {}),
  });
}

/**
 * Neues Preismodell: Preis-IDs aus der Umgebung (STRIPE_PRICE_ENTRY_ID,
 * STRIPE_PRICE_YEAR_ID, STRIPE_PRICE_ADDON_YEAR_ID). Fehlt eine, wird sie zur
 * Laufzeit über den Lookup Key gelesen (entry_v3, year_v3, addon_year_v3;
 * nur Lesen, legt nichts an). `addonYear` darf fehlen (Fallback price_data 49 €).
 */
export async function resolveV3Prices(): Promise<{ prices: V3Prices; missing: string[] }> {
  const env = v3PriceIds();
  const prices: V3Prices = {
    entry: env.entry,
    year: env.year,
    addonYear: process.env.STRIPE_PRICE_ADDON_YEAR_ID?.trim() ?? "",
  };
  const wanted: Array<[keyof V3Prices, string]> = [
    ["entry", PLAN_LOOKUP_KEY_ENTRY],
    ["year", PLAN_LOOKUP_KEY_YEAR],
    ["addonYear", PLAN_LOOKUP_KEY_ADDON_YEAR],
  ];
  const open = wanted.filter(([field]) => !prices[field]);
  if (open.length > 0 && isStripeSecretConfigured()) {
    try {
      const list = await getStripe().prices.list({ lookup_keys: open.map(([, key]) => key), active: true, limit: 10 });
      for (const [field, key] of open) {
        const hit = list.data.find((price) => price.lookup_key === key);
        if (hit) prices[field] = hit.id;
      }
    } catch (error) {
      logError("[stripe] Lookup Keys nicht lesbar", error);
    }
  }
  const missing: string[] = [];
  if (!prices.entry) missing.push(`STRIPE_PRICE_ENTRY_ID/${PLAN_LOOKUP_KEY_ENTRY}`);
  if (!prices.year) missing.push(`STRIPE_PRICE_YEAR_ID/${PLAN_LOOKUP_KEY_YEAR}`);
  return { prices, missing };
}

/**
 * Inland (DE) only. The Tax Rate is exclusive 19 % and is applied even when
 * the customer enters a VAT ID. No EU reverse charge.
 *
 * Subscription mode already creates invoices. `invoice_creation` is only for
 * one-time payments, so it stays unset. The seller VAT ID is the Stripe
 * account default and is printed on those invoices without an override here.
 * `tax_id_collection` ist aus (Philip 14.12.): die USt-IdNr. kommt aus den
 * Stammdaten der Firma und wird als Tax-ID am Customer hinterlegt.
 */
export function buildCheckoutSessionParams(
  input: CheckoutSessionInput,
): Stripe.Checkout.SessionCreateParams {
  const appUrl = checkoutReturnBaseUrl();
  const entityId = input.entityId?.trim() ?? "";
  const audience = input.audience === "steuerberater" ? "steuerberater" : "kunde";
  const successUrl = entityId
    ? `${appUrl}/intake?session_id={CHECKOUT_SESSION_ID}&entity_id=${encodeURIComponent(entityId)}`
    : `${appUrl}/intake?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl =
    audience === "steuerberater" ? `${appUrl}/steuerberater` : `${appUrl}/`;
  const customerId = input.customerId?.trim() ?? "";
  const route = input.route?.trim() || CHECKOUT_SESSION_ROUTE;
  const taxRateId = getStripeTaxRateId();
  if (!taxRateId) {
    console.warn(
      `[stripe] STRIPE_TAX_RATE_ID fehlt — Checkout ohne Umsatzsteuer (Route ${route}).`,
    );
  }
  const taxRates = taxRateId ? [taxRateId] : undefined;

  return {
    mode: "subscription",
    // Prices are EUR. Adaptive Pricing would present another currency
    // (a test charge came back as USD). The SDK (18.5.0, API 2025-08-27.basil)
    // accepts this per session; it overrides the Dashboard default.
    currency: "eur",
    locale: "de",
    adaptive_pricing: { enabled: false },
    ...(customerId
      ? {
          customer: customerId,
          customer_update: { name: "auto" as const, address: "auto" as const },
        }
      : { customer_email: input.email }),
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    allow_promotion_codes: true,
    payment_method_collection: "if_required",
    line_items: [
      {
        price: process.env.STRIPE_PRICE_SETUP_ID,
        quantity: 1,
        ...(taxRates ? { tax_rates: taxRates } : {}),
      },
      {
        price: process.env.STRIPE_PRICE_MONTHLY_ID,
        quantity: 1,
        ...(taxRates ? { tax_rates: taxRates } : {}),
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata: mergeAttributionMetadata(
      {
        company: input.company,
        product: "gobd-verfahrensdoku",
        audience,
        ...(entityId ? { entity_id: entityId } : {}),
      },
      input.attribution,
    ),
    subscription_data: {
      ...(taxRates ? { default_tax_rates: taxRates } : {}),
      metadata: mergeAttributionMetadata(
        {
          company: input.company,
          product: "gobd-verfahrensdoku",
          audience,
          ...(entityId ? { entity_id: entityId } : {}),
        },
        input.attribution,
      ),
    },
  };
}

export async function createCheckoutSession(
  input: CheckoutSessionInput,
): Promise<{ url: string; stub: boolean; id?: string }> {
  const entityId = input.entityId?.trim() ?? "";

  let planParams: Stripe.Checkout.SessionCreateParams | null = null;
  if (input.plan) {
    const prepared = await preparePlanCheckout(input, input.plan);
    if ("stub" in prepared) return prepared.stub;
    planParams = prepared.params;
  }

  if (!planParams && !isStripeConfigured()) {
    if (!devCheckoutStubAllowed()) {
      throw new Error("STRIPE_SECRET_KEY fehlt");
    }
    const sessionId = `mock_${Date.now()}`;
    const params = new URLSearchParams({
      session_id: sessionId,
      email: input.email,
      company: input.company,
    });
    if (entityId) params.set("entity_id", entityId);
    console.warn(
      "[stripe] Keys fehlen — Stub-Checkout. Setze STRIPE_SECRET_KEY, STRIPE_PRICE_SETUP_ID, STRIPE_PRICE_MONTHLY_ID.",
    );
    // Stay on the host that rendered checkout. The fallback app URL is
    // localhost:3000 and can be a different process than this server.
    return { url: `/intake?${params}`, stub: true, id: sessionId };
  }

  const stripe = getStripe();
  // Eine einzige Session-Erzeugung für altes Modell und v2 (Preismodell v2: planParams).
  // Rechnungsdaten aus den Stammdaten der Firma (Philip 14.12.): Customer mit
  // name/address (Land DE), kein tax_id_collection. Ohne Stammdaten wie bisher.
  const sessionParams = await withStammdatenCustomer(
    planParams ?? buildCheckoutSessionParams(input),
    input,
    {
      // Dynamisch: lib/store.ts importiert dieses Modul.
      store: {
        getEntity: async (id) => (await import("@/lib/store")).getEntity(id),
        listEntitiesByEmail: async (email) => (await import("@/lib/store")).listEntitiesByEmail(email),
      },
      stripe: getStripe,
    },
  );
  const session = await stripe.checkout.sessions.create(sessionParams);

  if (!session.url) {
    throw new Error("Stripe Session ohne URL");
  }

  return { url: session.url, stub: false, id: session.id };
}

async function preparePlanCheckout(
  input: CheckoutSessionInput,
  plan: PlanInput,
): Promise<{ stub: { url: string; stub: boolean } } | { params: Stripe.Checkout.SessionCreateParams }> {
  // Neues Modell (PRICING_MODEL=v2 seit 28.10.): nur entry / addon / reactivate.
  const v3 = isPricingV2() && (plan.kind === "entry" || plan.kind === "addon" || plan.kind === "reactivate");
  const resolved = v3 ? await resolveV3Prices() : null;
  const missing = resolved ? resolved.missing : missingPlanPriceIds(plan.kind, plan.member, plan.memberFirm === true);
  if (!isStripeSecretConfigured() || missing.length > 0) {
    if (plan.kind === "entry" && devCheckoutStubAllowed()) {
      const params = new URLSearchParams({
        session_id: `mock_${Date.now()}`,
        email: input.email,
        company: input.company,
      });
      const entityId = input.entityId?.trim() ?? "";
      if (entityId) params.set("entity_id", entityId);
      console.warn("[stripe] v2-Preise fehlen — Stub-Checkout.", { missing });
      return { stub: { url: `/intake?${params}`, stub: true } };
    }
    throw new Error(`Stripe v2 nicht konfiguriert: ${missing.join(", ") || "STRIPE_SECRET_KEY"}`);
  }
  return { params: planParamsFromCheckoutInput(input, plan, resolved?.prices) };
}

/**
 * Netto-Kaufwert in EUR aus einer bezahlten Stripe-Checkout-Session.
 * Nutzt (amount_total - amount_tax) / 100, wenn Stripe beides liefert (nie Brutto),
 * und fällt sonst auf die Paket-Metadaten (99 € Einmalig, 148 € Dauerhaft 1. Jahr,
 * 49 € Jahrespaket-Addon) zurück. amount_total 0 (100-%-Gutschein) ergibt 0.
 */
/**
 * Tatsächliche Bestellbeträge in Cent aus einer Stripe-Checkout-Session.
 * Bewahrt 0 Cent (z. B. 100-%-Gutschein GoBD100) ausdrücklich als echten Betrag.
 * Gibt undefined zurück, wenn Stripe kein amount_total liefert.
 */
export function checkoutOrderAmountsFromSession(session: {
  amount_total?: number | null;
  amount_subtotal?: number | null;
  total_details?: { amount_tax?: number | null; amount_discount?: number | null } | null;
}): CheckoutOrderAmounts | undefined {
  const total = session.amount_total;
  if (typeof total !== "number" || !Number.isFinite(total) || total < 0) return undefined;
  const amountTotalCents = Math.round(total);
  const rawTax = session.total_details?.amount_tax;
  const taxCents =
    typeof rawTax === "number" && Number.isFinite(rawTax) && rawTax >= 0
      ? Math.round(rawTax)
      : undefined;
  const rawDiscount = session.total_details?.amount_discount;
  const discountCents =
    typeof rawDiscount === "number" && Number.isFinite(rawDiscount) && rawDiscount > 0
      ? Math.round(rawDiscount)
      : undefined;
  const rawSubtotal = session.amount_subtotal;
  const subtotalCents =
    typeof rawSubtotal === "number" && Number.isFinite(rawSubtotal) && rawSubtotal >= 0
      ? Math.round(rawSubtotal)
      : undefined;
  const netCents = taxCents !== undefined ? Math.max(0, amountTotalCents - taxCents) : undefined;
  return {
    amountTotalCents,
    ...(taxCents !== undefined ? { taxCents } : {}),
    ...(discountCents !== undefined ? { discountCents } : {}),
    ...(subtotalCents !== undefined ? { subtotalCents } : {}),
    ...(netCents !== undefined ? { netCents } : {}),
  };
}

export function netPurchaseValueEurFromStripeSession(session: {
  amount_total?: number | null;
  total_details?: { amount_tax?: number | null } | null;
  metadata?: Record<string, string | undefined> | null;
}): number | undefined {
  const total = session.amount_total;
  const tax = session.total_details?.amount_tax;
  // 100-%-Gutschein (z. B. GoBD100): echte 0 €, nie der Paket-Fallback.
  if (typeof total === "number" && Number.isFinite(total) && total <= 0) return 0;
  if (typeof total === "number" && Number.isFinite(total) && typeof tax === "number" && Number.isFinite(tax)) {
    const netCents = total - tax;
    if (netCents > 0 && netCents < 1_000_000) {
      return Math.round(netCents) / 100;
    }
  }
  const kind = session.metadata?.gobd_kind?.trim();
  const plan = session.metadata?.gobd_plan?.trim();
  if ((kind === "entry" && plan === "member") || kind === "reactivate") {
    return V3_ENTRY_WITH_YEAR_CENTS / 100;
  }
  if (kind === "entry" && plan === "single") {
    return V3_ENTRY_CENTS / 100;
  }
  if (kind === "addon") {
    return V3_YEAR_CENTS / 100;
  }
  return undefined;
}

/**
 * Resolves a Checkout session from the success redirect (`session_id` query).
 * Does not depend on webhooks — redirect must work without STRIPE_WEBHOOK_SECRET.
 */
export async function resolveCheckoutSession(
  sessionId: string | undefined,
  retrieve: (id: string) => Promise<Stripe.Checkout.Session> = retrieveCheckoutSession,
): Promise<CheckoutIdentity | { error: CheckoutResolveError }> {
  if (!sessionId) {
    return { error: "missing" };
  }

  // `mock_` ist nie eine bezahlte Session, sobald Stripe konfiguriert ist
  // oder der Prozess Produktion ist. Lokal ohne Keys bleibt der Stub.
  if (
    isStubCheckoutSessionId(sessionId) &&
    (!devCheckoutStubAllowed() || isStripeConfigured())
  ) {
    return { error: "not_paid" };
  }

  if (!isStripeConfigured()) {
    if (!devCheckoutStubAllowed()) {
      return { error: "missing" };
    }
    return {
      email: "",
      company: "",
      stripeSessionId: sessionId,
      stripeCustomerId: "",
      stub: true,
    };
  }

  // Only the real Stripe retriever is guarded. Injected retrievers never leave the process.
  if (retrieve === retrieveCheckoutSession) {
    const verdict = checkoutSessionIdVerdict(sessionId);
    if (verdict !== "ok") {
      console.warn("[stripe] Checkout-Session-ID ohne Stripe-Aufruf abgewiesen", {
        reason: verdict,
      });
      return { error: "invalid" };
    }
  }

  try {
    const session = await retrieve(sessionId);
    if (!isCheckoutSessionFulfilled(session)) {
      return { error: "not_paid" };
    }

    const email =
      session.customer_details?.email || session.customer_email || "";
    let customerId = stripeCustomerIdFrom(session.customer);
    if (!customerId && email) {
      customerId = (await listStripeCustomerIdByEmail(email)) || "";
    }

    const billingAddress = billingAddressFromCustomerDetails(session.customer_details);
    const customerName = customerNameFromCustomerDetails(session.customer_details);
    const businessName = businessNameFromCustomerDetails(session.customer_details);
    const ustId = ustIdFromCustomerDetails(session.customer_details);
    const guestOrder = gastOrderFromSession(session);
    const orderAmounts = checkoutOrderAmountsFromSession(session);
    const purchaseValueEur = netPurchaseValueEurFromStripeSession(session);
    const metaKind = session.metadata?.gobd_kind?.trim();
    const metaPlan = session.metadata?.gobd_plan?.trim();
    const plan: "single" | "member" | "schnell" | undefined =
      session.metadata?.sv49 === "1"
        ? "schnell"
        : metaPlan === "member" || metaKind === "reactivate"
          ? "member"
          : metaPlan === "single" || metaKind === "entry"
            ? "single"
            : undefined;
    return {
      email,
      company: session.metadata?.company || "",
      stripeSessionId: session.id,
      stripeCustomerId: customerId,
      stub: false,
      entityId: session.metadata?.entity_id?.trim() || "",
      ...(session.metadata?.gobd_draft_key ? { draftKey: session.metadata.gobd_draft_key.trim() } : {}),
      ...(session.metadata?.sv_purchase_id?.trim()
        ? { svPurchaseId: session.metadata.sv_purchase_id.trim() }
        : {}),
      livemode: session.livemode,
      ...(billingAddress ? { billingAddress } : {}),
      ...(customerName ? { customerName } : {}),
      ...(businessName ? { businessName } : {}),
      ...(ustId ? { ustId } : {}),
      ...(guestOrder ? { guestOrder } : {}),
      ...(orderAmounts ? { orderAmounts } : {}),
      ...(purchaseValueEur !== undefined ? { purchaseValueEur } : {}),
      ...(session.payment_status ? { paymentStatus: session.payment_status } : {}),
      ...(plan ? { plan } : {}),
    };
  } catch (error) {
    const kind = checkoutLookupError(error);
    if (kind === "invalid") {
      logError("[stripe] Checkout-Session ungültig", error, { level: "warn" });
      return { error: "invalid" };
    }
    logError("[stripe] Session-Lookup fehlgeschlagen", error);
    return { error: "lookup_failed" };
  }
}

export function stripeCustomerIdFrom(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null | undefined,
): string {
  if (!customer) return "";
  if (typeof customer === "string") return customer;
  return customer.id || "";
}

/**
 * Lookup a Stripe customer id by e-mail. Successful hits are cached briefly
 * to avoid customers.list on every account refresh (rate-limit). Empty /
 * failed lookups use a short TTL so a later Live customer can recover.
 */
export async function lookupStripeCustomerIdByEmail(
  email: string,
): Promise<CustomerListLookup> {
  const key = email.trim().toLowerCase();
  if (!key) return { id: null, lookupFailed: false };
  if (!isStripeSecretConfigured()) return { id: null, lookupFailed: false };

  const cached = customerListCache.get(key);
  if (cached && Date.now() - cached.at < cached.ttl) {
    return cached.result;
  }

  const inflight = customerListInflight.get(key);
  if (inflight) return inflight;

  const pending = (async (): Promise<CustomerListLookup> => {
    try {
      const result = await getStripe().customers.list({
        email: key,
        limit: 10,
      });
      const live = result.data.filter(
        (customer) => !("deleted" in customer && customer.deleted),
      );
      live.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
      const id = live[0]?.id || null;
      const lookup: CustomerListLookup = { id, lookupFailed: false };
      customerListCache.set(key, {
        result: lookup,
        at: Date.now(),
        ttl: id ? CUSTOMER_LIST_TTL_MS : CUSTOMER_LIST_EMPTY_TTL_MS,
      });
      return lookup;
    } catch (error) {
      logError("[stripe] customers.list fehlgeschlagen", error);
      return { id: null, lookupFailed: true };
    } finally {
      customerListInflight.delete(key);
    }
  })();

  customerListInflight.set(key, pending);
  return pending;
}

export async function listStripeCustomerIdByEmail(
  email: string,
): Promise<string | null> {
  const lookup = await lookupStripeCustomerIdByEmail(email);
  return lookup.id;
}

/** A recent customers.retrieve (or list) found this id missing in the current mode. */
export function isCustomerKnownInvalid(customerId: string): boolean {
  const cached = customerVerifyCache.get(customerId.trim());
  return Boolean(
    cached &&
      cached.result === "invalid" &&
      Date.now() - cached.at < CUSTOMER_VERIFY_TTL_MS,
  );
}

/**
 * Confirm a stored `cus_…` exists in the mode of the current STRIPE_SECRET_KEY.
 * Test-mode ids fail with resource_missing against Live keys (and vice versa).
 */
export async function verifyStripeCustomerId(
  customerId: string,
): Promise<StripeCustomerVerifyResult> {
  const id = customerId.trim();
  if (!id) return "invalid";
  if (!isStripeSecretConfigured()) return "error";

  const cached = customerVerifyCache.get(id);
  if (
    cached &&
    cached.result !== "error" &&
    Date.now() - cached.at < CUSTOMER_VERIFY_TTL_MS
  ) {
    return cached.result;
  }

  try {
    const customer = await getStripe().customers.retrieve(id);
    if ("deleted" in customer && customer.deleted) {
      console.warn("[stripe] Customer gelöscht — ID ungültig");
      customerVerifyCache.set(id, { result: "invalid", at: Date.now() });
      return "invalid";
    }
    customerVerifyCache.set(id, { result: "valid", at: Date.now() });
    return "valid";
  } catch (error) {
    if (isStripeCustomerMissingError(error)) {
      console.warn(
        "[stripe] Customer fehlt oder andere Stripe-Mode — ID ungültig",
      );
      customerVerifyCache.set(id, { result: "invalid", at: Date.now() });
      return "invalid";
    }
    logError("[stripe] Customer-Verify fehlgeschlagen", error);
    return "error";
  }
}

export async function retrieveCustomerEmail(customerId: string): Promise<string> {
  if (!customerId) return "";
  try {
    const customer = await getStripe().customers.retrieve(customerId);
    if ("deleted" in customer && customer.deleted) return "";
    return customer.email || "";
  } catch (error) {
    logError("[stripe] Customer-Lookup fehlgeschlagen", error);
    return "";
  }
}

export async function createBillingPortalSession(
  customerId: string,
): Promise<{ url: string }> {
  const id = customerId.trim();
  if (!id) {
    throw new Error("stripe_customer_id fehlt");
  }

  const session = await getStripe().billingPortal.sessions.create({
    customer: id,
    locale: "de",
    return_url: `${checkoutReturnBaseUrl()}${accountBillingPath("returned")}`,
  });

  if (!session.url) {
    throw new Error("Stripe Customer Portal ohne URL");
  }

  return { url: session.url };
}

export type BillingSubscriptionStatus = "active" | "past_due" | "none";

export type BillingInvoice = {
  id: string;
  number: string;
  created: number;
  total: number;
  currency: string;
  status: string;
  hostedInvoiceUrl: string;
  invoicePdf: string;
};

export type CustomerBilling = {
  subscriptionStatus: BillingSubscriptionStatus;
  invoices: BillingInvoice[];
  lookupFailed: boolean;
  customerMissing: boolean;
  resolvedCustomerId: string;
};

const RECENT_INVOICE_LIMIT = 12;

export function accountBillingPath(status?: PortalStatus): string {
  return status
    ? `/account/billing?portal=${encodeURIComponent(status)}`
    : "/account/billing";
}

function httpsUrl(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  return /^https:\/\//i.test(trimmed) ? trimmed : "";
}

export function billingSubscriptionStatusFrom(
  subscriptions: Array<Pick<Stripe.Subscription, "status">>,
): BillingSubscriptionStatus {
  const statuses = subscriptions.map((item) => item.status);
  if (statuses.some((status) => status === "past_due" || status === "unpaid")) {
    return "past_due";
  }
  if (statuses.some((status) => status === "active" || status === "trialing")) {
    return "active";
  }
  return "none";
}

type SubscriptionStatusLookup = (
  customerId: string,
) => Promise<{ ok: true; statuses: string[] } | { ok: false }>;

let subscriptionStatusHandler: SubscriptionStatusLookup | null = null;

/** Tests substitute the subscription list. Production leaves this unset. */
export function installSubscriptionStatusHandler(
  next: SubscriptionStatusLookup | null,
): void {
  subscriptionStatusHandler = next;
}

/**
 * Statuses of this customer's subscriptions. `ok: false` when Stripe cannot
 * be asked or the list fails — callers must not treat that as „kein Abo“.
 */
export async function listCustomerSubscriptionStatuses(
  customerId: string,
): Promise<{ ok: true; statuses: string[] } | { ok: false }> {
  const id = customerId.trim();
  if (!id) return { ok: false };
  // Stripe already answered „Kunde fehlt“ for this id; a list would only fail again.
  if (isCustomerKnownInvalid(id)) return { ok: false };
  if (subscriptionStatusHandler) return subscriptionStatusHandler(id);
  if (!isStripeSecretConfigured()) return { ok: false };
  try {
    const list = await getStripe().subscriptions.list({
      customer: id,
      status: "all",
      limit: 20,
    });
    return { ok: true, statuses: list.data.map((item) => item.status) };
  } catch (error) {
    if (isStripeCustomerMissingError(error)) {
      customerVerifyCache.set(id, { result: "invalid", at: Date.now() });
    }
    console.error(
      "[stripe] subscriptions.list für weitere Firmen fehlgeschlagen",
      stripeErrorLogFields(error),
    );
    return { ok: false };
  }
}

export function billingInvoiceFrom(invoice: Stripe.Invoice): BillingInvoice {
  const id = invoice.id ?? "";
  return {
    id,
    number: (invoice.number || id).trim(),
    created: invoice.created ?? 0,
    total: invoice.total ?? 0,
    currency: (invoice.currency || "eur").toUpperCase(),
    status: invoice.status || "open",
    hostedInvoiceUrl: httpsUrl(invoice.hosted_invoice_url),
    invoicePdf: httpsUrl(invoice.invoice_pdf),
  };
}

export function formatStripeMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: currency || "EUR",
    }).format(amount / 100);
  } catch {
    return `${(amount / 100).toFixed(2)} ${currency || "EUR"}`;
  }
}

export function formatStripeDate(created: number): string {
  if (!created) return "—";
  return new Date(created * 1000).toLocaleDateString("de-DE");
}

export function invoiceStatusCopy(status: string): string {
  switch (status) {
    case "paid":
      return "Bezahlt";
    case "open":
      return "Offen";
    case "draft":
      return "Entwurf";
    case "void":
      return "Storniert";
    case "uncollectible":
      return "Uneinbringlich";
    default:
      return status || "—";
  }
}

export function subscriptionStatusCopy(status: BillingSubscriptionStatus): {
  label: string;
  text: string;
  tone: "ok" | "warn" | "muted";
} {
  switch (status) {
    case "active":
      return {
        label: "Aktiv",
        text: "Ihr Abo ist aktiv.",
        tone: "ok",
      };
    case "past_due":
      return {
        label: "Zahlungsrückstand",
        text: "Ihr Abo hat einen Zahlungsrückstand. Bitte Zahlungsmittel im Stripe-Portal prüfen.",
        tone: "warn",
      };
    case "none":
      return {
        label: "Kein Abo",
        text: "Kein aktives Abo zu diesem Konto.",
        tone: "muted",
      };
  }
}

function emptyCustomerBilling(
  extras: Partial<CustomerBilling> = {},
): CustomerBilling {
  return {
    subscriptionStatus: "none",
    invoices: [],
    lookupFailed: false,
    customerMissing: false,
    resolvedCustomerId: "",
    ...extras,
  };
}

/**
 * Subscription status + recent Stripe invoices for the account billing hub.
 * No custom invoice store — Stripe Invoice API only.
 * Invalid / wrong-mode customer ids are not treated as "no invoices".
 */
export async function loadCustomerBilling(
  customerId: string,
  options?: { email?: string },
): Promise<CustomerBilling> {
  const id = customerId.trim();
  if (!id || !isStripeSecretConfigured()) {
    return emptyCustomerBilling({ customerMissing: !id });
  }

  const loadForId = async (customer: string): Promise<CustomerBilling> => {
    try {
      const stripe = getStripe();
      const [subsResult, invoicesResult] = await Promise.allSettled([
        stripe.subscriptions.list({ customer, limit: 20 }),
        stripe.invoices.list({ customer, limit: RECENT_INVOICE_LIMIT }),
      ]);

      const customerMissing =
        (subsResult.status === "rejected" &&
          isStripeCustomerMissingError(subsResult.reason)) ||
        (invoicesResult.status === "rejected" &&
          isStripeCustomerMissingError(invoicesResult.reason));

      if (subsResult.status === "rejected") {
        console.error(
          customerMissing
            ? "[stripe] subscriptions.list: Customer fehlt oder andere Mode"
            : "[stripe] subscriptions.list fehlgeschlagen",
          subsResult.reason,
        );
      }
      if (invoicesResult.status === "rejected") {
        console.error(
          customerMissing
            ? "[stripe] invoices.list: Customer fehlt oder andere Mode"
            : "[stripe] invoices.list fehlgeschlagen",
          invoicesResult.reason,
        );
      }

      if (customerMissing) {
        return emptyCustomerBilling({ customerMissing: true });
      }

      return {
        subscriptionStatus:
          subsResult.status === "fulfilled"
            ? billingSubscriptionStatusFrom(subsResult.value.data)
            : "none",
        invoices:
          invoicesResult.status === "fulfilled"
            ? invoicesResult.value.data
                .filter((invoice) => invoice.id && invoice.status !== "draft")
                .map(billingInvoiceFrom)
            : [],
        lookupFailed:
          subsResult.status === "rejected" ||
          invoicesResult.status === "rejected",
        customerMissing: false,
        resolvedCustomerId: customer,
      };
    } catch (error) {
      if (isStripeCustomerMissingError(error)) {
        logError("[stripe] Billing-Lookup: Customer fehlt oder andere Mode", error);
        return emptyCustomerBilling({ customerMissing: true });
      }
      logError("[stripe] Billing-Lookup fehlgeschlagen", error);
      return emptyCustomerBilling({ lookupFailed: true });
    }
  };

  const first = await loadForId(id);
  if (!first.customerMissing) return first;

  const email = options?.email?.trim() ?? "";
  if (!email) return first;

  const recovered = await lookupStripeCustomerIdByEmail(email);
  if (recovered.lookupFailed) {
    return emptyCustomerBilling({ lookupFailed: true });
  }
  if (!recovered.id || recovered.id === id) {
    return first;
  }
  return loadForId(recovered.id);
}

export function portalStatusFromQuery(
  value: string | undefined,
): PortalStatus | null {
  if (
    value === "returned" ||
    value === "missing" ||
    value === "unavailable" ||
    value === "error" ||
    value === "config"
  ) {
    return value;
  }
  return null;
}

export function portalStatusCopy(status: PortalStatus): {
  text: string;
  tone: "ok" | "warn";
} {
  switch (status) {
    case "returned":
      return {
        text: "Zurück aus der Abo-Verwaltung. Änderungen (Zahlungsmittel, Kündigung) können kurz brauchen, bis sie sichtbar sind.",
        tone: "ok",
      };
    case "missing":
      return {
        text: "Noch kein bezahltes Abo. Die Abo-Verwaltung ist verfügbar, sobald ein Abo besteht.",
        tone: "warn",
      };
    case "unavailable":
      return {
        text: "Die Zahlung ist derzeit nicht angebunden. Die Abo-Verwaltung ist hier nicht verfügbar.",
        tone: "warn",
      };
    case "error":
      return {
        text: "Abo-Verwaltung konnte nicht geöffnet werden. Bitte später erneut versuchen.",
        tone: "warn",
      };
    case "config":
      return {
        text: "Das Stripe-Kundenportal ist noch nicht eingerichtet. Bitte später erneut versuchen.",
        tone: "warn",
      };
  }
}
