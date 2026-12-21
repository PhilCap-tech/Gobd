/**
 * Paket A (Live-Test 21.12.2026):
 * 1) Gast-Checkout Kauf-Conversion direkt bei bestätigter Zahlung (unabhängig vom Login-Code),
 *    Consent-Gate, Session-ID-Deduplizierung, Ausschluss von 0 € (GoBD100) & internen Tests.
 * 2) Einheitliche 8-Stufen-Funnel-Events (Produkt/Paket × Gerätetyp), consent-konform, ohne PII.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMP_ACCESS_EMAILS } from "../lib/comp-access";
import { gastReturnStep, type GastReturnIo } from "../lib/gast-kauf-return";
import { TEST_ENTITY_IDS } from "../lib/test-entities";
import {
  detectFunnelDevice,
  FUNNEL_EVENT_NAMES,
  FUNNEL_STEPS,
  funnelProductFromHref,
  funnelProductFromPlan,
  funnelProductFromValueEur,
  purchaseSessionIdFromCheckout,
  resetTrackingForChecks,
  saveConsent,
  trackConfirmedPaymentFunnel,
  trackFirstPdfDownload,
  trackFunnelEvent,
  trackPurchaseConversion,
  trackRoute,
} from "../lib/tracking";
import type { CheckoutIdentity } from "../lib/types";

let passed = 0;
async function check(label: string, fn: () => void | Promise<void>): Promise<void> {
  await fn();
  passed += 1;
  console.log(`ok   ${label}`);
}

function makeGastIo(resolved: CheckoutIdentity | { error: string }): GastReturnIo {
  return {
    resolve: async () => resolved,
    grantEmail: async () => null,
    recordGrant: async () => {},
    deliver: async () => "sent",
  };
}

const basePaidGuest: CheckoutIdentity = {
  email: "kunde@example.de",
  company: "Beispiel GmbH",
  stripeSessionId: "cs_live_guest_99_ok",
  stripeCustomerId: "cus_live_1",
  stub: false,
  livemode: true,
  paymentStatus: "paid",
  purchaseValueEur: 99,
  plan: "single",
  guestOrder: {
    company: "Beispiel GmbH",
    plan: "single",
    netCents: 9900,
    taxCents: 1881,
    grossCents: 11781,
    created: 1_790_000_000,
    orderNumber: "GUEST99OK",
  },
};

async function main() {
  // --- 1. Gast-Checkout Kauf-Conversion ohne Login-Code ---
  await check("gastReturnStep liefert Kauf-Conversion-Daten direkt vor Login-Code für bezahlte Live-Session", async () => {
    const step = await gastReturnStep("cs_live_guest_99_ok", null, makeGastIo(basePaidGuest));
    assert.equal(step.kind, "code");
    assert.equal(step.purchaseSessionId, "cs_live_guest_99_ok");
    assert.equal(step.purchaseValueEur, 99);
    assert.equal(step.product, "einmalig_99");

    const memberStep = await gastReturnStep(
      "cs_live_guest_148_ok",
      null,
      makeGastIo({
        ...basePaidGuest,
        stripeSessionId: "cs_live_guest_148_ok",
        purchaseValueEur: 148,
        plan: "member",
        guestOrder: { ...basePaidGuest.guestOrder!, plan: "member", netCents: 14800, grossCents: 17612 },
      }),
    );
    assert.equal(memberStep.kind, "code");
    assert.equal(memberStep.purchaseSessionId, "cs_live_guest_148_ok");
    assert.equal(memberStep.purchaseValueEur, 148);
    assert.equal(memberStep.product, "dauerhaft_148");
  });

  await check("gastReturnStep schließt 0 € (GoBD100), Testmodus, Test-Firma und Comp-Mail strikt aus", async () => {
    const freeCoupon = await gastReturnStep(
      "cs_live_gobd100_guest",
      null,
      makeGastIo({
        ...basePaidGuest,
        stripeSessionId: "cs_live_gobd100_guest",
        paymentStatus: "no_payment_required",
        purchaseValueEur: 0,
      }),
    );
    assert.equal(freeCoupon.kind, "code");
    assert.equal(freeCoupon.purchaseSessionId, "");
    assert.equal(freeCoupon.purchaseValueEur, undefined);

    const zeroPaid = await gastReturnStep(
      "cs_live_zero_guest",
      null,
      makeGastIo({ ...basePaidGuest, stripeSessionId: "cs_live_zero_guest", purchaseValueEur: 0 }),
    );
    assert.equal(zeroPaid.kind, "code");
    assert.equal(zeroPaid.purchaseSessionId, "");

    const testMode = await gastReturnStep(
      "cs_test_guest_1",
      null,
      makeGastIo({ ...basePaidGuest, stripeSessionId: "cs_test_guest_1", livemode: false }),
    );
    assert.equal(testMode.kind, "code");
    assert.equal(testMode.purchaseSessionId, "");

    const testEntity = await gastReturnStep(
      "cs_live_test_entity",
      null,
      makeGastIo({ ...basePaidGuest, stripeSessionId: "cs_live_test_entity", entityId: TEST_ENTITY_IDS[0] }),
    );
    assert.equal(testEntity.kind, "code");
    assert.equal(testEntity.purchaseSessionId, "");

    const compMail = await gastReturnStep(
      "cs_live_comp_mail",
      null,
      makeGastIo({ ...basePaidGuest, stripeSessionId: "cs_live_comp_mail", email: COMP_ACCESS_EMAILS[0] }),
    );
    assert.equal(compMail.kind, "code");
    assert.equal(compMail.purchaseSessionId, "");
  });

  await check("purchaseSessionIdFromCheckout und lib/stripe.ts erhalten 0 € & prüfen paid/livemode", () => {
    assert.equal(
      purchaseSessionIdFromCheckout({
        stub: false,
        stripeSessionId: "cs_live_ok",
        livemode: true,
        paymentStatus: "paid",
        purchaseValueEur: 99,
      }),
      "cs_live_ok",
    );
    assert.equal(
      purchaseSessionIdFromCheckout({
        stub: false,
        stripeSessionId: "cs_live_free",
        livemode: true,
        paymentStatus: "no_payment_required",
        purchaseValueEur: 0,
      }),
      "",
    );
    assert.equal(
      purchaseSessionIdFromCheckout({
        stub: false,
        stripeSessionId: "cs_test_mode",
        livemode: false,
        paymentStatus: "paid",
        purchaseValueEur: 99,
      }),
      "",
    );
    const stripeSrc = readFileSync("lib/stripe.ts", "utf8");
    assert.ok(
      stripeSrc.includes("purchaseValueEur !== undefined ? { purchaseValueEur } : {}"),
      "lib/stripe.ts verwirft purchaseValueEur === 0 nicht mehr über Truthiness",
    );
    assert.ok(stripeSrc.includes("paymentStatus: session.payment_status"));
  });

  await check("Gast-Rückkehrseite /fragebogen/zahlung-eingegangen bindet PurchaseConversion genau einmal ein", () => {
    const src = readFileSync("app/fragebogen/zahlung-eingegangen/page.tsx", "utf8");
    const first = src.indexOf("<PurchaseConversion");
    assert.ok(first !== -1, "zahlung-eingegangen bindet PurchaseConversion ein");
    assert.equal(src.indexOf("<PurchaseConversion", first + 1), -1, "genau einmal eingebunden");
    assert.ok(src.includes("step.purchaseSessionId"));
    assert.ok(src.includes("step.purchaseValueEur"));
    assert.ok(src.includes("step.product"));
  });

  // --- 2. Einheitliche 8-Stufen-Funnel-Events (Produkt × Gerät, Consent, Dedup) ---
  await check("Alle 8 Funnel-Stufen, Produkt-Mapper und UI-Einhängepunkte sind vollständig", () => {
    assert.deepEqual([...FUNNEL_STEPS], [
      "landing_view",
      "cta_click",
      "flow_start",
      "personalized_result",
      "package_select",
      "checkout_start",
      "payment_confirmed",
      "first_pdf_download",
    ]);
    assert.equal(funnelProductFromPlan("schnell"), "schnell_49");
    assert.equal(funnelProductFromPlan("single"), "einmalig_99");
    assert.equal(funnelProductFromPlan("einstieg"), "einmalig_99");
    assert.equal(funnelProductFromPlan("member"), "dauerhaft_148");
    assert.equal(funnelProductFromPlan("mitglied"), "dauerhaft_148");
    assert.equal(funnelProductFromValueEur(49), "schnell_49");
    assert.equal(funnelProductFromValueEur(99), "einmalig_99");
    assert.equal(funnelProductFromValueEur(148), "dauerhaft_148");
    assert.equal(funnelProductFromHref("/schnellversion"), "schnell_49");
    assert.equal(funnelProductFromHref("/fragebogen/paket?paket=mitglied"), "dauerhaft_148");
    assert.equal(funnelProductFromHref("/fragebogen/paket?paket=einstieg"), "einmalig_99");

    assert.ok(readFileSync("components/campaign-link.tsx", "utf8").includes('step: "cta_click"'));
    assert.ok(readFileSync("components/home-cta-link.tsx", "utf8").includes('step: "cta_click"'));
    assert.ok(readFileSync("components/basis-modul-vorschau.tsx", "utf8").includes('step: "personalized_result"'));
    assert.ok(readFileSync("app/checkout/checkout-form.tsx", "utf8").includes('step: "package_select"'));
    assert.ok(readFileSync("app/checkout/checkout-form.tsx", "utf8").includes('step: "checkout_start"'));
    assert.ok(readFileSync("components/schnellversion-kauf.tsx", "utf8").includes('step: "package_select"'));
    assert.ok(readFileSync("components/schnellversion-kauf.tsx", "utf8").includes('step: "checkout_start"'));
    assert.ok(readFileSync("components/purchase-conversion.tsx", "utf8").includes("trackConfirmedPaymentFunnel"));
    assert.ok(readFileSync("components/pdf-download-link.tsx", "utf8").includes("trackFirstPdfDownload"));
    assert.ok(readFileSync("components/funnel-pdf-link.tsx", "utf8").includes("trackFirstPdfDownload"));
    assert.ok(readFileSync("app/schnellversion/danke/page.tsx", "utf8").includes("<FunnelPdfLink"));
  });

  // --- 3. Laufzeit-Simulation: Consent-Gate, Desktop/Mobile, 8 Stufen, Deduplizierung ---
  const savedEnv = {
    ga: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
    ads: process.env.NEXT_PUBLIC_GOOGLE_ADS_ID,
    purchase: process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO,
  };

  try {
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-PAKETATEST1";
    process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = "AW-586367190";
    process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO = "AW-586367190/AbCdEf123456";

    const g = globalThis as Record<string, unknown>;
    const localMap = new Map<string, string>();
    const sessionMap = new Map<string, string>();
    const makeStore = (m: Map<string, string>) => ({
      get length() { return m.size; },
      key: (i: number) => Array.from(m.keys())[i] ?? null,
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => { m.set(k, v); },
      removeItem: (k: string) => { m.delete(k); },
      clear: () => { m.clear(); },
    });
    const listeners = new Map<string, Set<() => void>>();
    let cookieStr = "";
    let viewportWidth = 1280;
    const scripts: Array<{ id: string; async: boolean; src: string }> = [];

    g.window = {
      get innerWidth() { return viewportWidth; },
      matchMedia: (query: string) => ({
        matches: query.includes("767") ? viewportWidth < 768 : false,
      }),
      location: {
        protocol: "https:",
        pathname: "/",
        origin: "https://www.gobd-doku-erstellen.de",
        href: "https://www.gobd-doku-erstellen.de/",
        search: "",
        hash: "",
      },
      dataLayer: [] as unknown[],
      localStorage: makeStore(localMap),
      sessionStorage: makeStore(sessionMap),
      history: { replaceState: () => {} },
      addEventListener: (type: string, fn: () => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: () => void) => listeners.get(type)?.delete(fn),
      dispatchEvent: (ev: Event) => {
        listeners.get(ev.type)?.forEach((fn) => fn());
        return true;
      },
    };
    g.document = {
      get cookie() { return cookieStr; },
      set cookie(v: string) { cookieStr = v; },
      getElementById: (id: string) => scripts.find((s) => s.id === id) ?? null,
      createElement: () => ({ id: "", async: false, src: "" }),
      head: { appendChild: (el: { id: string; async: boolean; src: string }) => { scripts.push(el); } },
    };

    const funnelEvents = () => {
      const dl = ((g.window as { dataLayer?: unknown[] }).dataLayer ?? []) as Array<ArrayLike<unknown>>;
      return dl
        .map((e) => Array.from(e))
        .filter((c) => c[0] === "event" && typeof c[1] === "string" && c[1].startsWith("funnel_"));
    };

    await check("Ohne Marketing-Einwilligung werden keine Funnel-Events gesendet und nichts im Speicher abgelegt", () => {
      resetTrackingForChecks();
      trackRoute("/");
      assert.equal(trackFunnelEvent({ step: "cta_click", product: "einmalig_99" }), false);
      assert.equal(trackConfirmedPaymentFunnel("cs_live_no_consent", 99, "einmalig_99"), false);
      assert.equal(trackFirstPdfDownload({ docKey: "doc-1", product: "einmalig_99" }), false);
      assert.equal(funnelEvents().length, 0);
      assert.equal(scripts.length, 0);
      assert.equal(sessionMap.size, 0);
    });

    await check("Mit Einwilligung werden alle 8 Stufen mit Produkt & Gerätetyp (desktop/mobile) und sauberer Dedup gesendet", () => {
      resetTrackingForChecks();
      saveConsent(true);

      // Desktop-Check
      viewportWidth = 1280;
      assert.equal(detectFunnelDevice(), "desktop");
      trackRoute("/"); // 1. landing_view
      trackFunnelEvent({ step: "cta_click", product: "einmalig_99", context: "hero" }); // 2. cta_click
      trackRoute("/fragebogen"); // 3. flow_start
      trackFunnelEvent({ step: "personalized_result", product: "unbekannt", dedupKey: "res:1" }); // 4. personalized_result
      trackFunnelEvent({ step: "package_select", product: "dauerhaft_148" }); // 5. package_select
      trackFunnelEvent({ step: "checkout_start", product: "dauerhaft_148" }); // 6. checkout_start

      // 7. payment_confirmed + Deduplizierung über Reload/Login + 0-€-Ausschluss
      assert.equal(trackConfirmedPaymentFunnel("cs_live_paid_148", 148, "dauerhaft_148"), true);
      assert.equal(trackConfirmedPaymentFunnel("cs_live_paid_148", 148, "dauerhaft_148"), false);
      assert.equal(trackConfirmedPaymentFunnel("cs_live_gobd100", 0, "einmalig_99"), false);
      trackPurchaseConversion("cs_live_paid_148", 148);
      trackPurchaseConversion("cs_live_paid_148", 148);

      // Mobile-Check + 8. first_pdf_download mit Deduplizierung
      viewportWidth = 390;
      assert.equal(detectFunnelDevice(), "mobile");
      assert.equal(trackFirstPdfDownload({ docKey: "/api/download?id=doc-1", product: "schnell_49" }), true);
      assert.equal(trackFirstPdfDownload({ docKey: "/api/download?id=doc-1", product: "schnell_49" }), false);

      // Nach simuliertem Reload (In-Memory geleert) blockt sessionStorage weiterhin Doppelzählung
      resetTrackingForChecks();
      assert.equal(trackConfirmedPaymentFunnel("cs_live_paid_148", 148, "dauerhaft_148"), false);
      assert.equal(trackFirstPdfDownload({ docKey: "/api/download?id=doc-1", product: "schnell_49" }), false);

      const sent = funnelEvents();
      const names = new Set(sent.map((e) => e[1]));
      for (const step of FUNNEL_STEPS) {
        assert.ok(names.has(FUNNEL_EVENT_NAMES[step]), `Funnel-Event ${FUNNEL_EVENT_NAMES[step]} wurde gesendet`);
      }
      const pdfEvent = sent.find((e) => e[1] === "funnel_first_pdf_download")?.[2] as Record<string, string>;
      assert.equal(pdfEvent.product, "schnell_49");
      assert.equal(pdfEvent.device, "mobile");

      const paidEvent = sent.find((e) => e[1] === "funnel_payment_confirmed")?.[2] as Record<string, string>;
      assert.equal(paidEvent.product, "dauerhaft_148");
      assert.equal(paidEvent.device, "desktop");
      assert.equal(paidEvent.transaction_id, "cs_live_paid_148");

      // Widerruf stoppt sofort alle weiteren Funnel-Events
      saveConsent(false);
      assert.equal(trackFunnelEvent({ step: "cta_click", product: "einmalig_99" }), false);
    });
  } finally {
    if (savedEnv.ga === undefined) delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    else process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = savedEnv.ga;
    if (savedEnv.ads === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;
    else process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = savedEnv.ads;
    if (savedEnv.purchase === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO;
    else process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO = savedEnv.purchase;
  }

  console.log(`check:paket-a-tracking ${passed} Prüfungen ok`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
