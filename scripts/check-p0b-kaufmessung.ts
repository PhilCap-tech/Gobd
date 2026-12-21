/**
 * P0b: Kaufmessung (49 € / 99 € / 148 €) & sv49_arm-Bereinigung.
 * Offline-Check ohne Netz, ohne Blob, ohne Live-Stripe.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SV_ENTRY_CENTS, V3_ENTRY_CENTS, V3_ENTRY_WITH_YEAR_CENTS } from "../lib/pricing";
import { netPurchaseValueEurFromStripeSession } from "../lib/stripe";
import {
  PURCHASE_CONVERSION_CURRENCY,
  PURCHASE_CONVERSION_VALUE_EUR,
  purchaseConversionValueEur,
  purchaseSessionIdFromCheckout,
  resetTrackingForChecks,
  saveConsent,
  trackPurchaseConversion,
} from "../lib/tracking";

let passed = 0;
function check(label: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`ok   ${label}`);
}

// --- 1. sv49_arm ist im aktiven App-Code bereinigt ---
check("sv49_arm wird im Browser-Helfer nicht mehr gesetzt oder gelesen", () => {
  const src = readFileSync("components/schnellversion-browser.ts", "utf8");
  assert.equal(src.includes("syncSvArm"), false);
  assert.equal(src.includes("writeArmCookie"), false);
  assert.equal(src.includes("readArmCookie"), false);
  assert.equal(src.includes("postSvEvent"), false);
  assert.ok(src.includes("clearLegacySvArmCookie"));
});

check("sv49_arm-Zuteilung ist aus lib/schnellversion-assign.ts entfernt, sv49_dl bleibt", () => {
  const src = readFileSync("lib/schnellversion-assign.ts", "utf8");
  assert.equal(src.includes("decideSvArm"), false);
  assert.equal(src.includes("parseSvArm"), false);
  assert.ok(src.includes('export const SV_DOWNLOAD_COOKIE = "sv49_dl"'));
  assert.ok(src.includes("svDownloadCookieHeader"));
});

check("Checkout, Event-Route, Funnel, Kauf und Hero nutzen kein sv49_arm / sv_arm mehr", () => {
  for (const file of [
    "app/api/checkout/route.ts",
    "app/api/schnellversion/event/route.ts",
    "lib/plan-checkout.ts",
    "lib/stripe.ts",
    "components/schnellversion-hero.tsx",
    "components/schnellversion-funnel.tsx",
    "components/schnellversion-kauf.tsx",
    "components/schnellversion-danke.tsx",
  ]) {
    const src = readFileSync(file, "utf8");
    assert.equal(src.includes("SV_ARM_COOKIE"), false, `${file} liest SV_ARM_COOKIE nicht`);
    assert.equal(src.includes("svArm"), false, `${file} nutzt svArm nicht`);
    assert.equal(src.includes("sv_arm"), false, `${file} schreibt sv_arm nicht`);
  }
});

check("Webhook bereinigt sv_arm-Zählung, behält aber sv_purchase_id-Anrechnung", () => {
  const src = readFileSync("app/api/stripe/webhook/route.ts", "utf8");
  assert.equal(src.includes("rememberPurchase99Once"), false);
  assert.ok(src.includes("markSvCreditUsed"));
  assert.ok(src.includes("expireStoredCreditSessions"));
});

// --- 2. Einheitliche Kaufmessung für alle 3 Pakete (49 € / 99 € / 148 €) ---
check("netPurchaseValueEurFromStripeSession ermittelt Nettobeträge für 49 / 99 / 148 € (nie Brutto)", () => {
  // 49 € Standardfassung (58,31 € brutto - 9,31 € USt)
  assert.equal(
    netPurchaseValueEurFromStripeSession({
      amount_total: 5831,
      total_details: { amount_tax: 931 },
      metadata: { sv49: "1" },
    }),
    49,
  );
  // 99 € Einmalig (117,81 € brutto - 18,81 € USt)
  assert.equal(
    netPurchaseValueEurFromStripeSession({
      amount_total: 11781,
      total_details: { amount_tax: 1881 },
      metadata: { gobd_kind: "entry", gobd_plan: "single" },
    }),
    99,
  );
  // 148 € Dauerhaft 1. Jahr (176,12 € brutto - 28,12 € USt)
  assert.equal(
    netPurchaseValueEurFromStripeSession({
      amount_total: 17612,
      total_details: { amount_tax: 2812 },
      metadata: { gobd_kind: "entry", gobd_plan: "member" },
    }),
    148,
  );
  // Upgrade von 49 € auf 99 € mit Anrechnung (50 € netto = 59,50 € brutto - 9,50 € USt)
  assert.equal(
    netPurchaseValueEurFromStripeSession({
      amount_total: 5950,
      total_details: { amount_tax: 950 },
      metadata: { gobd_kind: "entry", gobd_plan: "single", sv_purchase_id: "sv_1" },
    }),
    50,
  );
  // Fallback über Paket-Metadaten, wenn total_details fehlt (nimmt nie Brutto)
  assert.equal(
    netPurchaseValueEurFromStripeSession({
      amount_total: 11781,
      metadata: { gobd_kind: "entry", gobd_plan: "single" },
    }),
    V3_ENTRY_CENTS / 100,
  );
  assert.equal(
    netPurchaseValueEurFromStripeSession({
      amount_total: 17612,
      metadata: { gobd_kind: "entry", gobd_plan: "member" },
    }),
    V3_ENTRY_WITH_YEAR_CENTS / 100,
  );
  assert.equal(
    netPurchaseValueEurFromStripeSession({
      metadata: { gobd_kind: "addon", gobd_plan: "member" },
    }),
    49,
  );
  assert.equal(netPurchaseValueEurFromStripeSession({}), undefined);
});

check("purchaseConversionValueEur nutzt Paketwert und fällt sauber auf Default zurück", () => {
  assert.equal(purchaseConversionValueEur(49), 49);
  assert.equal(purchaseConversionValueEur(99), 99);
  assert.equal(purchaseConversionValueEur(148), 148);
  assert.equal(purchaseConversionValueEur(undefined), PURCHASE_CONVERSION_VALUE_EUR);
  assert.equal(purchaseConversionValueEur(0), PURCHASE_CONVERSION_VALUE_EUR);
  assert.equal(purchaseConversionValueEur(-5), PURCHASE_CONVERSION_VALUE_EUR);
  assert.equal(purchaseConversionValueEur(Number.NaN), PURCHASE_CONVERSION_VALUE_EUR);
});

check("Schnellversion-Dankeseite, /intake und /success binden PurchaseConversion einheitlich ein", () => {
  const svDanke = readFileSync("app/schnellversion/danke/page.tsx", "utf8");
  const svMountAt = svDanke.indexOf("<PurchaseConversion");
  assert.ok(svMountAt !== -1, "/schnellversion/danke bindet PurchaseConversion ein");
  assert.equal(svDanke.indexOf("<PurchaseConversion", svMountAt + 1), -1, "/schnellversion/danke bindet es genau einmal ein");
  assert.ok(svDanke.includes("SV_ENTRY_CENTS / 100"), "/schnellversion/danke übergibt 49 € netto");
  assert.ok(svDanke.includes('looked.state === "paid" && allowed'), "/schnellversion/danke misst nur bei bezahltem und berechtigtem Abruf");
  assert.ok(svDanke.includes("purchaseSessionIdFromCheckout"), "/schnellversion/danke prüft cs_-Session wie /success");

  const intake = readFileSync("app/intake/page.tsx", "utf8");
  assert.ok(intake.includes("valueEur={session.purchaseValueEur}"), "/intake übergibt Paketwert an PurchaseThanks");
  const thanks = readFileSync("app/intake/purchase-thanks.tsx", "utf8");
  assert.ok(thanks.includes("<PurchaseConversion sessionId={sessionId} valueEur={valueEur} />"));

  const success = readFileSync("app/success/page.tsx", "utf8");
  assert.ok(success.includes("<PurchaseConversion sessionId={purchaseSessionId} valueEur={purchaseValueEur} />"));
});

// --- 3. Laufzeit-Prüfung: Consent, Werte 49 / 99 / 148 €, Deduplizierung, keine PII ---
type MemStorage = {
  getItem: (k: string) => string | null;
  setItem: (k: string, v: string) => void;
  removeItem: (k: string) => void;
  clear: () => void;
};
function memStorage(): MemStorage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  };
}

const savedEnv = {
  ads: process.env.NEXT_PUBLIC_GOOGLE_ADS_ID,
  purchase: process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO,
};

try {
  process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = "AW-586367190";
  process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO = "AW-586367190/AbCdEf123456";

  const g = globalThis as Record<string, unknown>;
  const local = memStorage();
  const session = memStorage();
  const listeners = new Map<string, Set<() => void>>();
  let cookieStr = "";

  g.window = {
    location: { protocol: "https:", pathname: "/schnellversion/danke", origin: "https://www.gobd-doku-erstellen.de", href: "https://www.gobd-doku-erstellen.de/schnellversion/danke?session_id=cs_live_sv49", search: "?session_id=cs_live_sv49", hash: "" },
    dataLayer: [] as unknown[],
    localStorage: local,
    sessionStorage: session,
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
  const scripts: Array<{ id: string; async: boolean; src: string }> = [];
  g.document = {
    get cookie() { return cookieStr; },
    set cookie(v: string) { cookieStr = v; },
    getElementById: (id: string) => scripts.find((s) => s.id === id) ?? null,
    createElement: () => ({ id: "", async: false, src: "" }),
    head: { appendChild: (el: { id: string; async: boolean; src: string }) => { scripts.push(el); } },
  };

  function conversions() {
    const dl = ((g.window as { dataLayer?: unknown[] }).dataLayer ?? []) as Array<ArrayLike<unknown>>;
    return dl.map((e) => Array.from(e)).filter((c) => c[0] === "event" && c[1] === "conversion");
  }

  check("Ohne Marketing-Einwilligung sendet auch die Schnellversion-Dankeseite keine Conversion", () => {
    resetTrackingForChecks();
    trackPurchaseConversion("cs_live_sv49_no_consent", SV_ENTRY_CENTS / 100);
    assert.equal(conversions().length, 0);
  });

  check("Mit Einwilligung werden 49 €, 99 € und 148 € mit korrektem Wert, EUR und Deduplizierung gesendet", () => {
    resetTrackingForChecks();
    saveConsent(true);

    const cases: Array<[string, number]> = [
      ["cs_live_sv49_1", SV_ENTRY_CENTS / 100],
      ["cs_live_entry99_1", V3_ENTRY_CENTS / 100],
      ["cs_live_year148_1", V3_ENTRY_WITH_YEAR_CENTS / 100],
    ];
    for (const [id, expected] of cases) {
      trackPurchaseConversion(id, expected);
      // Zweiter Aufruf derselben Session wird dedupliziert
      trackPurchaseConversion(id, expected);
    }
    // Stubs / leere IDs werden verworfen
    trackPurchaseConversion("stub_sv_paid_123", 49);
    trackPurchaseConversion("mock_999", 99);
    assert.equal(purchaseSessionIdFromCheckout({ stub: false, stripeSessionId: "stub_sv_paid_123" }), "");

    const sent = conversions();
    assert.equal(sent.length, 3, "genau 3 Conversions (je 1 pro Paket)");
    // 0 € (100-%-Gutschein, z. B. GoBD100): keine bezahlte Conversion
    trackPurchaseConversion("cs_live_gobd100_1", 0);
    trackPurchaseConversion("cs_live_gobd100_2", netPurchaseValueEurFromStripeSession({ amount_total: 0, total_details: { amount_tax: 0 }, metadata: { gobd_kind: "entry", gobd_plan: "single" } }));
    assert.equal(conversions().length, 3, "0-€-Kauf meldet keine Conversion");
    for (let i = 0; i < cases.length; i += 1) {
      const [id, expected] = cases[i]!;
      const payload = sent[i]![2] as Record<string, unknown>;
      assert.equal(payload.send_to, "AW-586367190/AbCdEf123456");
      assert.equal(payload.value, expected);
      assert.equal(payload.currency, PURCHASE_CONVERSION_CURRENCY);
      assert.equal(payload.transaction_id, id);
      // Keine PII im Payload
      assert.deepEqual(Object.keys(payload).sort(), ["currency", "send_to", "transaction_id", "value"]);
    }
  });
} finally {
  if (savedEnv.ads === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;
  else process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = savedEnv.ads;
  if (savedEnv.purchase === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO;
  else process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO = savedEnv.purchase;
}

// --- Promotion-Codes & 0-€-Kauf ---
check("Checkout-Sessions: allow_promotion_codes nur ohne discounts", () => {
  const plan = readFileSync("lib/plan-checkout.ts", "utf8");
  assert.match(plan, /\.\.\.\(input\.svCoupon\s*\?\s*\{\s*discounts: \[\{ coupon: input\.svCoupon \}\],[\s\S]*?\}\s*:\s*\{ allow_promotion_codes: true \}\)/);
  assert.equal((plan.match(/allow_promotion_codes/g) ?? []).length, 1);
  assert.equal((plan.match(/discounts:/g) ?? []).length, 1);
  const legacy = readFileSync("lib/stripe.ts", "utf8");
  assert.ok(legacy.includes("allow_promotion_codes: true,"));
  assert.equal(/discounts:/.test(legacy), false);
  const sv = readFileSync("lib/schnellversion-checkout.ts", "utf8");
  assert.equal(/allow_promotion_codes|discounts:/.test(sv), false, "Schnellversion bleibt ohne Gutscheine");
});

check("0 € (100-%-Gutschein) ergibt Kaufwert 0, kein Paket-Fallback", () => {
  for (const metadata of [
    { gobd_kind: "entry", gobd_plan: "single" },
    { gobd_kind: "entry", gobd_plan: "member" },
    { gobd_kind: "addon" },
  ]) {
    assert.equal(netPurchaseValueEurFromStripeSession({ amount_total: 0, total_details: { amount_tax: 0 }, metadata }), 0);
    assert.equal(netPurchaseValueEurFromStripeSession({ amount_total: 0, metadata }), 0);
  }
});

console.log(`check:p0b-kaufmessung ${passed} Prüfungen ok`);
