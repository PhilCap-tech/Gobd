/**
 * Offline unit & contract check for strictly consent-compliant Stripe Checkout attribution.
 * Usage: npx tsx scripts/check-stripe-attribution.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildPlanCheckoutParams } from "../lib/plan-checkout";
import { schnellversionSessionParams } from "../lib/schnellversion-checkout";
import { buildCheckoutSessionParams } from "../lib/stripe";
import {
  ATTRIBUTION_ALL_KEYS,
  ATTRIBUTION_STORAGE_KEY,
  ATTRIBUTION_VALUE_MAX,
  captureAttributionFromLocation,
  mergeAttributionMetadata,
  readCheckoutAttribution,
  resetAttributionForChecks,
  sanitizeAttribution,
  syncAttributionWithConsent,
} from "../lib/stripe-attribution";
import { hasMarketingConsent, readConsent, resetTrackingForChecks, saveConsent } from "../lib/tracking";

function ok(condition: unknown, label: string): asserts condition {
  assert.ok(condition, label);
  console.log("ok:", label);
}

class TrackingStorage implements Storage {
  private map = new Map<string, string>();
  writes = 0;
  reads = 0;
  removes = 0;
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string) {
    this.reads += 1;
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string) {
    this.writes += 1;
    this.map.set(key, String(value));
  }
  removeItem(key: string) {
    this.removes += 1;
    this.map.delete(key);
  }
  peek(key: string) {
    return this.map.get(key) ?? null;
  }
}

function installDom(urlPathWithSearch: string) {
  const local = new TrackingStorage();
  const session = new TrackingStorage();
  const listeners = new Map<string, Set<() => void>>();
  const parsed = new URL(urlPathWithSearch, "https://www.gobd-doku-erstellen.de");
  let cookieValue = "";
  let cookieWrites = 0;

  const doc = {
    get cookie() {
      return cookieValue;
    },
    set cookie(val: string) {
      cookieWrites += 1;
      cookieValue = val;
    },
  };

  const win = {
    localStorage: local,
    sessionStorage: session,
    location: {
      protocol: "https:",
      origin: parsed.origin,
      href: parsed.href,
      pathname: parsed.pathname,
      search: parsed.search,
    },
    dispatchEvent(event: Event) {
      listeners.get(event.type)?.forEach((fn) => fn());
      return true;
    },
    addEventListener(type: string, fn: () => void) {
      const set = listeners.get(type) ?? new Set<() => void>();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn);
    },
  };

  globalThis.window = win as unknown as Window & typeof globalThis;
  globalThis.document = doc as unknown as Document;

  return {
    local,
    session,
    getCookieWrites: () => cookieWrites,
    navigate(nextUrl: string) {
      const next = new URL(nextUrl, "https://www.gobd-doku-erstellen.de");
      win.location.href = next.href;
      win.location.pathname = next.pathname;
      win.location.search = next.search;
    },
  };
}

const prevWindow = globalThis.window;
const prevDocument = globalThis.document;

try {
  // 1. Without consent: 0 writes to localStorage, sessionStorage, document.cookie; 0 attribution read.
  resetTrackingForChecks();
  resetAttributionForChecks();
  const dom1 = installDom(
    "/?gclid=CjwKCAiA123&gbraid=GB_1&wbraid=WB_1&utm_source=google&utm_medium=cpc&utm_campaign=pilot_1&utm_term=gobd&utm_content=ad_a",
  );
  captureAttributionFromLocation(hasMarketingConsent());
  assert.equal(hasMarketingConsent(), false);
  assert.equal(dom1.local.writes, 0, "0 localStorage writes before consent");
  assert.equal(dom1.session.writes, 0, "0 sessionStorage writes before consent");
  assert.equal(dom1.getCookieWrites(), 0, "0 cookie writes before consent");
  assert.equal(dom1.session.peek(ATTRIBUTION_STORAGE_KEY), null);
  assert.equal(readCheckoutAttribution(hasMarketingConsent()), undefined);
  assert.equal(dom1.session.reads, 0, "0 sessionStorage reads without consent");
  ok(true, "before consent: 0 storage/cookie writes and undefined checkout attribution");

  // 2. Consent granted on landing page: in-memory capture persists immediately into sessionStorage.
  saveConsent(true);
  assert.equal(hasMarketingConsent(), true);
  assert.equal(dom1.session.writes, 1, "persisted once after consent grant");
  const afterGrant = readCheckoutAttribution(hasMarketingConsent());
  assert.deepEqual(afterGrant, {
    gclid: "CjwKCAiA123",
    gbraid: "GB_1",
    wbraid: "WB_1",
    utm_source: "google",
    utm_medium: "cpc",
    utm_campaign: "pilot_1",
    utm_term: "gobd",
    utm_content: "ad_a",
    landing_path: "/",
  });
  ok(true, "consent grant on landing page persists in-memory attribution to sessionStorage");

  // 3. Navigation preservation: moving to /checkout without query params keeps captured attribution.
  dom1.navigate("/checkout");
  captureAttributionFromLocation(hasMarketingConsent());
  const afterNav = readCheckoutAttribution(hasMarketingConsent());
  assert.deepEqual(afterNav, afterGrant);
  ok(true, "navigation without ad params preserves previously captured attribution");

  // 4. Last-touch update when new ad params arrive.
  dom1.navigate("/schnellversion?gclid=NEW_999&utm_source=google&utm_campaign=pilot_2");
  captureAttributionFromLocation(hasMarketingConsent());
  const afterLastTouch = readCheckoutAttribution(hasMarketingConsent());
  assert.deepEqual(afterLastTouch, {
    gclid: "NEW_999",
    utm_source: "google",
    utm_campaign: "pilot_2",
    landing_path: "/schnellversion",
  });
  ok(true, "new ad click updates stored attribution (last-touch)");

  // 5. Consent revocation clears sessionStorage & memory immediately.
  saveConsent(false);
  assert.equal(hasMarketingConsent(), false);
  assert.equal(dom1.session.peek(ATTRIBUTION_STORAGE_KEY), null, "sessionStorage cleared on revoke");
  assert.equal(readCheckoutAttribution(hasMarketingConsent()), undefined);
  // Even if someone manually seeds storage while consent is false, readCheckoutAttribution stays undefined.
  dom1.session.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify({ gclid: "FORGED" }));
  assert.equal(readCheckoutAttribution(hasMarketingConsent()), undefined);
  syncAttributionWithConsent(false);
  assert.equal(dom1.session.peek(ATTRIBUTION_STORAGE_KEY), null);
  ok(true, "consent revocation immediately clears storage & blocks checkout attribution");

  // 5b. Regression: first-visit mount sequence with undecided consent (MarketingPixel).
  resetTrackingForChecks();
  resetAttributionForChecks();
  const domR = installDom("/?gclid=FIRST_1&utm_source=google&utm_campaign=pilot_r");
  assert.equal(readConsent(), null, "consent undecided");
  captureAttributionFromLocation(hasMarketingConsent());
  syncAttributionWithConsent(readConsent()?.marketing ?? null); // mount sync()
  assert.equal(domR.session.writes + domR.local.writes + domR.getCookieWrites(), 0, "0 writes before decision");
  saveConsent(true);
  assert.ok(domR.session.peek(ATTRIBUTION_STORAGE_KEY), "persisted after first-visit grant");
  assert.deepEqual(readCheckoutAttribution(true), { gclid: "FIRST_1", utm_source: "google", utm_campaign: "pilot_r", landing_path: "/" });
  saveConsent(false);
  assert.equal(domR.session.peek(ATTRIBUTION_STORAGE_KEY), null);
  assert.equal(readCheckoutAttribution(false), undefined);
  const pixelSrc = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "components/marketing-pixel.tsx"), "utf8");
  assert.ok(pixelSrc.includes("syncAttributionWithConsent(readConsent()?.marketing ?? null)"), "MarketingPixel passes undecided consent as null");
  assert.ok(!pixelSrc.includes("syncAttributionWithConsent(hasMarketingConsent())"), "MarketingPixel never clears on undecided consent");
  ok(true, "first visit: undecided mount keeps RAM capture, grant persists, revoke clears");

  // 6. Sanitization, allowlist, PII stripping, length limits, no overwrite, <= 50 keys.
  const longVal = "x".repeat(600);
  const dirty = sanitizeAttribution({
    gclid: "G1\r\n\t  ",
    utm_source: "max@musterfirma.de",
    utm_medium: longVal,
    utm_campaign: "clean_camp",
    landing_path: "/ampel-check?token=secret&email=a@b.de#section",
    evil_key: "drop_me",
    company: "overwrite_attempt",
  });
  assert.deepEqual(dirty, {
    gclid: "G1",
    utm_medium: "x".repeat(ATTRIBUTION_VALUE_MAX),
    utm_campaign: "clean_camp",
    landing_path: "/ampel-check",
  });
  assert.equal(sanitizeAttribution({ landing_path: "/checkout" }), undefined, "landing_path alone is dropped");
  assert.equal(sanitizeAttribution({ utm_source: "user@example.com" }), undefined, "email PII alone is dropped");

  const existingBase: Record<string, string> = { company: "Muster GmbH", product: "gobd-verfahrensdoku" };
  const merged = mergeAttributionMetadata(existingBase, {
    gclid: "G1",
    utm_source: "google",
    company: "EVIL",
    product: "EVIL",
  });
  assert.equal(merged.company, "Muster GmbH");
  assert.equal(merged.product, "gobd-verfahrensdoku");
  assert.equal(merged.gclid, "G1");
  assert.equal(merged.utm_source, "google");

  // Enforce <= 50 Stripe metadata keys
  const fortyEight: Record<string, string> = {};
  for (let i = 0; i < 48; i += 1) fortyEight[`k_${i}`] = "v";
  const capped = mergeAttributionMetadata(fortyEight, afterGrant);
  assert.ok(Object.keys(capped).length <= 50, "never exceeds Stripe 50-key limit");
  ok(true, "sanitization, PII rejection, length cap, no-overwrite, and 50-key limit enforced");

  // 7. Stripe Checkout contract tests (Einmalig, Dauerhaft, Legacy, Schnellversion 49 €).
  const sampleAttr = sanitizeAttribution({
    gclid: "GCLID_TEST",
    gbraid: "GBRAID_TEST",
    wbraid: "WBRAID_TEST",
    utm_source: "google",
    utm_medium: "cpc",
    utm_campaign: "sales_pilot_1",
    utm_term: "verfahrensdokumentation",
    utm_content: "rsa_1",
    landing_path: "/schnellversion",
  })!;

  const v3Prices = { entry: "price_entry_test", year: "price_year_test", addonYear: "price_addon_test" };

  // 7a. Main Checkout Einmalig (mode: payment)
  const einmWithout = buildPlanCheckoutParams({
    kind: "entry",
    member: false,
    email: "kunde@example.de",
    company: "Muster GmbH",
    prices: v3Prices,
  });
  for (const key of ATTRIBUTION_ALL_KEYS) {
    assert.equal(einmWithout.metadata?.[key], undefined);
    assert.equal(einmWithout.payment_intent_data?.metadata?.[key], undefined);
  }
  const einmWith = buildPlanCheckoutParams({
    kind: "entry",
    member: false,
    email: "kunde@example.de",
    company: "Muster GmbH",
    prices: v3Prices,
    attribution: sampleAttr,
  });
  assert.equal(einmWith.mode, "payment");
  assert.equal(einmWith.subscription_data, undefined);
  for (const key of ATTRIBUTION_ALL_KEYS) {
    assert.equal(einmWith.metadata?.[key], sampleAttr[key]);
    assert.equal(einmWith.payment_intent_data?.metadata?.[key], undefined, "Variante A: kein Marketing-Key verschachtelt");
    assert.equal(einmWith.invoice_creation?.invoice_data?.metadata?.[key], undefined, "Variante A: kein Marketing-Key verschachtelt");
  }
  ok(true, "Einmalig (payment): attribution in session, session metadata only; nested PI/invoice without marketing keys");

  // 7b. Main Checkout Dauerhaft (mode: subscription)
  const dauerWith = buildPlanCheckoutParams({
    kind: "entry",
    member: true,
    email: "kunde@example.de",
    company: "Muster GmbH",
    prices: v3Prices,
    attribution: sampleAttr,
  });
  assert.equal(dauerWith.mode, "subscription");
  assert.equal(dauerWith.payment_intent_data, undefined);
  for (const key of ATTRIBUTION_ALL_KEYS) {
    assert.equal(dauerWith.metadata?.[key], sampleAttr[key]);
    assert.equal(dauerWith.subscription_data?.metadata?.[key], undefined, "Variante A: kein Marketing-Key verschachtelt");
  }
  assert.equal(dauerWith.metadata?.gobd_kind, "entry");
  for (const key of ATTRIBUTION_ALL_KEYS) assert.equal(dauerWith.subscription_data?.metadata?.[key], undefined, "v3-entry subscription_data ohne " + key);
  assert.equal(dauerWith.subscription_data?.metadata?.gobd_kind, "entry", "Business-Keys im Abo bleiben");
  assert.equal(einmWith.payment_intent_data?.metadata?.gobd_kind, "entry", "Business-Keys in PI bleiben");
  assert.equal(einmWith.invoice_creation?.invoice_data?.metadata?.company, "Muster GmbH", "Business-Keys in Rechnung bleiben");
  ok(true, "Dauerhaft (subscription): attribution in session metadata only; subscription_data without marketing keys");

  // 7c. Legacy Checkout (mode: subscription)
  const legacyWith = buildCheckoutSessionParams({
    email: "kunde@example.de",
    company: "Muster GmbH",
    attribution: sampleAttr,
  });
  assert.equal(legacyWith.mode, "subscription");
  for (const key of ATTRIBUTION_ALL_KEYS) {
    assert.equal(legacyWith.metadata?.[key], sampleAttr[key]);
    assert.equal(legacyWith.subscription_data?.metadata?.[key], undefined, "Variante A: kein Marketing-Key verschachtelt");
  }
  assert.equal(legacyWith.subscription_data?.metadata?.product, "gobd-verfahrensdoku", "Legacy-Abo Business-Keys bleiben");
  ok(true, "Legacy checkout (subscription): attribution in session metadata only; subscription_data without marketing keys");

  // 7d. Schnellversion 49 € (mode: payment)
  const svEnv = {
    SCHNELLVERSION_49_ENABLED: "1",
    STRIPE_PRICE_SCHNELL_49: "price_sv49_test",
    STRIPE_SECRET_KEY: "sk_test_dummy",
    STRIPE_TAX_RATE_ID: "txr_test",
  };
  const svWithout = schnellversionSessionParams(
    {
      pendingId: "pend_1",
      consentAt: "2026-12-23T08:00:00.000Z",
      company: "Muster GmbH",
      downloadToken: "tok_1",
      email: "kunde@example.de",
    },
    svEnv,
  );
  assert.ok(svWithout, "svWithout params created");
  for (const key of ATTRIBUTION_ALL_KEYS) {
    assert.equal(svWithout.metadata?.[key], undefined);
    assert.equal(svWithout.payment_intent_data?.metadata?.[key], undefined);
  }
  const svWith = schnellversionSessionParams(
    {
      pendingId: "pend_1",
      consentAt: "2026-12-23T08:00:00.000Z",
      company: "Muster GmbH",
      downloadToken: "tok_1",
      email: "kunde@example.de",
      attribution: sampleAttr,
    },
    svEnv,
  );
  assert.ok(svWith, "svWith params created");
  assert.equal(svWith.mode, "payment");
  for (const key of ATTRIBUTION_ALL_KEYS) {
    assert.equal(svWith.metadata?.[key], sampleAttr[key]);
    assert.equal(svWith.payment_intent_data?.metadata?.[key], undefined, "Variante A: kein Marketing-Key verschachtelt");
    assert.equal(svWith.invoice_creation?.invoice_data?.metadata?.[key], undefined, "Variante A: kein Marketing-Key verschachtelt");
  }
  assert.equal(svWith.payment_intent_data?.metadata?.sv49, "1");
  assert.equal(svWith.invoice_creation?.invoice_data?.metadata?.product, "schnellversion-49");
  ok(true, "Schnellversion 49 € (payment): attribution in session, session metadata only; nested PI/invoice without marketing keys");

  // 8. Static wiring assertions
  const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
  const readSrc = (rel: string) => readFileSync(path.join(root, rel), "utf8");
  ok(
    readSrc("components/marketing-pixel.tsx").includes("captureAttributionFromLocation(hasMarketingConsent())"),
    "MarketingPixel captures attribution with consent flag",
  );
  ok(
    readSrc("app/checkout/checkout-form.tsx").includes("readCheckoutAttribution(hasMarketingConsent())"),
    "checkout-form gates attribution on hasMarketingConsent()",
  );
  ok(
    readSrc("components/plan-buy-button.tsx").includes("readCheckoutAttribution(hasMarketingConsent())"),
    "plan-buy-button gates attribution on hasMarketingConsent()",
  );
  ok(
    readSrc("components/schnellversion-kauf.tsx").includes("readCheckoutAttribution(hasMarketingConsent())"),
    "schnellversion-kauf gates attribution on hasMarketingConsent()",
  );
  ok(
    readSrc("app/api/checkout/route.ts").includes("sanitizeAttribution(body.attribution)"),
    "POST /api/checkout sanitizes incoming attribution",
  );
  ok(
    readSrc("lib/schnellversion-payment.ts").includes("sanitizeAttribution(input.attribution)"),
    "openSchnellversionCheckout sanitizes incoming attribution",
  );

  console.log("check-stripe-attribution: ok");
} finally {
  resetAttributionForChecks();
  resetTrackingForChecks();
  if (prevWindow === undefined) {
    delete (globalThis as { window?: unknown }).window;
  } else {
    globalThis.window = prevWindow;
  }
  if (prevDocument === undefined) {
    delete (globalThis as { document?: unknown }).document;
  } else {
    globalThis.document = prevDocument;
  }
}
