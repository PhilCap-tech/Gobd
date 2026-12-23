/**
 * Consent-gated marketing tracking (Google tag + Meta Pixel).
 *
 * Google Consent Mode v2: ad_storage, ad_user_data and ad_personalization
 * (and analytics_storage for the shared GA4 tag) default to denied.
 * They are granted only after marketing consent. The gtag script is not
 * inserted before that grant, so no Ads request leaves without consent.
 *
 * NEXT_PUBLIC_GOOGLE_ADS_ID unset → no Ads config on pages.
 * NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO unset → no purchase conversion.
 * Ampel (flag-off), Kassen and Readiness do not send a Google Ads conversion. Flag-on Ampel: trackAmpelReportConversion.
 * After consent, gtag('config', AW-…) runs on marketing pages so Ads sees the tag.
 * Token landings send nothing. config and page_view pass an allowlisted page_location.
 */

import { readAdsPurchaseFlag, writeAdsPurchaseFlag } from "@/lib/browser-storage-expiry";
import { isStubCheckoutSessionId } from "@/lib/checkout-stub";
import { stripSensitiveQueryFromAddressBar, tagHitFields } from "@/lib/tag-page-url";
import { isTokenLandingPath } from "@/lib/token-pages";
import { syncAttributionWithConsent } from "@/lib/stripe-attribution";

export type ConsentChoice = {
  essential: true;
  marketing: boolean;
};

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  loaded: boolean;
  version: string;
  push: (...args: unknown[]) => void;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Consent Mode v2 defaults. analytics_storage follows the same marketing gate as GA4. */
export const GOOGLE_ADS_CONSENT_DENIED = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
} as const;

export const GOOGLE_ADS_CONSENT_GRANTED = {
  ad_storage: "granted",
  ad_user_data: "granted",
  ad_personalization: "granted",
  analytics_storage: "granted",
} as const;

/**
 * Agreed purchase conversion value. Not read from pricing.
 * Preismodell v2: Wert per NEXT_PUBLIC_PURCHASE_CONVERSION_VALUE_EUR (netto),
 * bis Growth den Wert festlegt [TODO-GROWTH]; ohne Variable 198 wie bisher.
 */
export const PURCHASE_CONVERSION_VALUE_EUR = conversionValueFromEnv(
  process.env.NEXT_PUBLIC_PURCHASE_CONVERSION_VALUE_EUR,
);

export function conversionValueFromEnv(raw: string | undefined): number {
  const value = Number(raw?.trim().replace(",", "."));
  return Number.isFinite(value) && value > 0 && value < 10000 ? value : 198;
}

/**
 * Einheitlicher Netto-Kaufwert in EUR (49 € Standardfassung, 99 € Einmalig,
 * 148 € Dauerhaft 1. Jahr bzw. realer Stripe-Nettobetrag). Ohne gültigen Wert
 * bleibt PURCHASE_CONVERSION_VALUE_EUR als Rückfallwert erhalten.
 */
export function purchaseConversionValueEur(
  valueEur?: number,
  fallback: number = PURCHASE_CONVERSION_VALUE_EUR,
): number {
  if (typeof valueEur === "number" && Number.isFinite(valueEur) && valueEur > 0 && valueEur < 10000) {
    return Math.round(valueEur * 100) / 100;
  }
  return fallback;
}
export const PURCHASE_CONVERSION_CURRENCY = "EUR";
export const PURCHASE_CONVERSION_STORAGE_PREFIX = "gobd_ads_purchase:";

export const CONSENT_STORAGE_KEY = "gobd_consent";
export const CONSENT_COOKIE = "gobd_consent";
export const CONSENT_EVENT = "gobd-consent";

const CONSENT_MAX_AGE_SEC = 60 * 60 * 24 * 180;

let pixelInitialized = false;
let googleInitialized = false;
let lastPageViewPath = "";
let lastReadinessStartPath = "";
let lastGooglePagePath = "";
let lastAdsConfigPath: string | null = null;
let kassenSubmitTracked = false;
let ampelStartTracked = false;
let ampelResultTracked = false;
let ampelSubmitTracked = false;
let consentDefaultSet = false;
let lastConsentGranted: boolean | null = null;

export function getMetaPixelId(): string {
  return process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || "";
}

/** Google Ads account ID, e.g. AW-XXXXXXXXX. Unset → skip Ads config. */
export function getGoogleAdsId(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_ADS_ID?.trim() || "";
}

/**
 * Full Google Ads purchase send_to, e.g. AW-586367190/LABEL.
 * Unset → the purchase conversion is not sent.
 * Ampel, Kassen and Readiness do not use a conversion label.
 */
export function getGoogleAdsPurchaseSendTo(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO?.trim() || "";
}

/**
 * Ampel ohne E-Mail (Flag-Pfad): Google Ads send_to für `ampel_report_sent`, z. B. AW-586367190/LABEL.
 * Unset → keine Conversion. Freigabe DSE § 13 Fassung 2 (Philip 30.10.2026 17:28 MEZ).
 */
export function getGoogleAdsAmpelReportSendTo(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_ADS_AMPEL_REPORT_SEND_TO?.trim() || "";
}

/**
 * Full `AW-…/LABEL`, or a bare label joined with the account id.
 * A value that already starts with `AW-…/` is not prefixed again.
 */
export function normalizeGoogleAdsSendTo(raw: string, adsId = ""): string {
  let value = raw.trim();
  if (
    (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (!value) return "";
  if (/^AW-\d+\//.test(value)) return value;
  if (!value.includes("/") && /^AW-\d+$/.test(adsId)) return `${adsId}/${value}`;
  return value;
}

/**
 * Stripe checkout session id only when the lookup is a real paid session.
 * Errors, stubs and mock_ ids yield nothing, so the conversion is not armed.
 */
export function purchaseSessionIdFromCheckout(
  resolved:
    | { error: string }
    | {
        stub: boolean;
        stripeSessionId: string;
        livemode?: boolean;
        paymentStatus?: string;
        purchaseValueEur?: number;
      },
): string {
  if ("error" in resolved) return "";
  if (resolved.stub) return "";
  // Testmodus (livemode === false), 0-€-Bestellungen (GoBD100) und unbezahlte Sessions ausschließen.
  if (resolved.livemode === false) return "";
  if (resolved.paymentStatus && resolved.paymentStatus !== "paid") return "";
  if (typeof resolved.purchaseValueEur === "number" && !(resolved.purchaseValueEur > 0)) return "";
  const id = resolved.stripeSessionId.trim();
  if (!id || isStubCheckoutSessionId(id) || !id.startsWith("cs_")) return "";
  return id;
}

/** GA4 measurement ID, e.g. G-XXXXXXXX. Unset → skip GA4 config. */
export function getGaMeasurementId(): string {
  return process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "";
}

export function readConsent(): ConsentChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = parseConsent(window.localStorage.getItem(CONSENT_STORAGE_KEY));
    if (stored) return stored;
  } catch {
    /* private mode */
  }
  return parseConsent(readCookie(CONSENT_COOKIE));
}

let bannerForceOpen = false;
const bannerListeners = new Set<() => void>();

function emitBanner() {
  bannerListeners.forEach((listener) => listener());
}

export function saveConsent(marketing: boolean): ConsentChoice {
  const choice: ConsentChoice = { essential: true, marketing };
  const raw = JSON.stringify(choice);
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, raw);
  } catch {
    /* private mode */
  }
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(raw)}; Path=/; Max-Age=${CONSENT_MAX_AGE_SEC}; SameSite=Lax${secure}`;
  bannerForceOpen = false;
  if (!marketing) {
    lastPageViewPath = "";
    lastReadinessStartPath = "";
    lastGooglePagePath = "";
    ampelStartTracked = false;
    ampelResultTracked = false;
    ampelSubmitTracked = false;
    funnelDedupKeys.clear();
  }
  syncAttributionWithConsent(marketing);
  window.dispatchEvent(new Event(CONSENT_EVENT));
  emitBanner();
  return choice;
}

export function hasMarketingConsent(): boolean {
  return readConsent()?.marketing === true;
}

export function subscribeConsent(onChange: () => void): () => void {
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_EVENT, onChange);
}

export function subscribeBanner(onChange: () => void): () => void {
  bannerListeners.add(onChange);
  const unsubConsent = subscribeConsent(onChange);
  return () => {
    bannerListeners.delete(onChange);
    unsubConsent();
  };
}

export function getBannerOpen(): boolean {
  return bannerForceOpen || readConsent() === null;
}

export function openConsentBanner(): void {
  bannerForceOpen = true;
  emitBanner();
}

/** Schließt nur einen erneut geöffneten Banner (Esc). Ändert keine Einwilligung; ohne Entscheidung bleibt er offen. */
export function closeReopenedConsentBanner(): void {
  bannerForceOpen = false;
  emitBanner();
}

/**
 * Drops a leftover first-touch UTM entry. No read, no write, no consent.
 * Runs on page load so an older tab does not keep the value.
 */
export function removeLegacyFirstTouchUtm(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem("gobd_utm_first");
  } catch {
    /* private mode */
  }
}

export function enableMarketingScripts(pathname = ""): void {
  if (blockTokenLanding(pathname)) return;
  if (!hasMarketingConsent()) return;
  const pixelId = getMetaPixelId();
  if (pixelId) enableMetaPixel(pixelId);
  enableGoogleTag("", pathname);
}

/** PageView on all consented routes; custom ReadinessStart only on `/readiness`. */
export function trackRoute(pathname: string): void {
  if (blockTokenLanding(pathname)) return;
  if (pathname !== "/readiness") {
    lastReadinessStartPath = "";
  }
  applyConsentDefaultDenied();
  if (!hasMarketingConsent()) {
    applyConsentUpdate(false);
    return;
  }
  enableMarketingScripts(pathname);
  trackPageView(pathname);
  trackGooglePageView(pathname);
  trackRouteFunnelStep(pathname);
  if (pathname === "/readiness") {
    trackReadinessStart();
  }
}

/**
 * Purchase conversion on the paid success page. Sends nothing unless
 * NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_SEND_TO is set, marketing consent is
 * granted, and this checkout session was not sent before.
 * Value is PURCHASE_CONVERSION_VALUE_EUR net (198 € unless configured). Do not pass the gross total.
 */
export function trackPurchaseConversion(sessionId: string, valueEur?: number): void {
  if (blockTokenLanding()) return;
  // 0 € (100-%-Gutschein): keine bezahlte Conversion melden.
  if (typeof valueEur === "number" && !(valueEur > 0)) return;
  const id = sessionId.trim();
  const sendTo = normalizeGoogleAdsSendTo(
    getGoogleAdsPurchaseSendTo(),
    getGoogleAdsId(),
  );
  if (!id || !sendTo || !id.startsWith("cs_") || isStubCheckoutSessionId(id)) return;
  if (!hasMarketingConsent()) return;
  if (purchaseConversionAlreadySent(id)) return;
  if (!armGoogleTag(sendTo) || !window.gtag) return;
  window.gtag("event", "conversion", {
    send_to: sendTo,
    value: purchaseConversionValueEur(valueEur, PURCHASE_CONVERSION_VALUE_EUR),
    currency: PURCHASE_CONVERSION_CURRENCY,
    transaction_id: id,
  });
  markPurchaseConversionSent(id);
}

let ampelReportConversionSent = false;

/**
 * Flag-on Ampel only: Google Ads conversion `ampel_report_sent` after the server accepted the
 * report send (2xx). Marketing consent required; once per page load. Parameters: event type and
 * Ampel colour only, never the email address or the answers. Unset send_to → nothing.
 */
export function trackAmpelReportConversion(light: "gruen" | "gelb" | "rot" | ""): boolean {
  if (blockTokenLanding()) return false;
  if (typeof window === "undefined" || !hasMarketingConsent() || ampelReportConversionSent) return false;
  const sendTo = normalizeGoogleAdsSendTo(getGoogleAdsAmpelReportSendTo(), getGoogleAdsId());
  if (!sendTo) return false;
  if (!armGoogleTag(sendTo) || !window.gtag) return false;
  window.gtag("event", "conversion", {
    send_to: sendTo,
    event_type: "ampel_report_sent",
    ...(light ? { ampel_farbe: light } : {}),
  });
  ampelReportConversionSent = true;
  return true;
}

function trackPageView(pathname: string): void {
  const pixelId = getMetaPixelId();
  if (!pixelId) return;
  enableMetaPixel(pixelId);
  if (lastPageViewPath === pathname) return;
  lastPageViewPath = pathname;
  window.fbq?.("track", "PageView");
}

/** Custom event on `/readiness` (not `/readiness/success`). Standard PageView is fired separately. */
function trackReadinessStart(): void {
  const pixelId = getMetaPixelId();
  if (!pixelId) return;
  enableMetaPixel(pixelId);
  if (lastReadinessStartPath === "/readiness") return;
  lastReadinessStartPath = "/readiness";
  window.fbq?.("trackCustom", "ReadinessStart");
}

/**
 * After a successful readiness POST — before navigating to success.
 * Meta: CompleteRegistration + ReadinessSubmit.
 * GA4: custom `readiness_submit` when NEXT_PUBLIC_GA_MEASUREMENT_ID is set.
 * No Google Ads conversion. The purchase conversion is separate.
 * `onDone` runs after the GA4 event is queued, or immediately when no
 * measurement id is set, so the following client navigation can proceed.
 */
export function trackReadinessSubmit(onDone?: () => void): void {
  const finish = () => {
    onDone?.();
  };
  if (blockTokenLanding()) {
    finish();
    return;
  }
  if (!hasMarketingConsent()) {
    finish();
    return;
  }
  const pixelId = getMetaPixelId();
  if (pixelId) {
    enableMetaPixel(pixelId);
    window.fbq?.("track", "CompleteRegistration");
    window.fbq?.("trackCustom", "ReadinessSubmit");
  }
  const gaId = getGaMeasurementId();
  if (gaId && armGoogleTag() && window.gtag) {
    window.gtag("event", "readiness_submit", { send_to: gaId });
  }
  finish();
}

/**
 * GA4 `ampel_check_submit` after a successful Ampel email submit.
 * Same consent gate as the other GA4 events. No Google Ads conversion.
 */
export function trackAmpelCheckSubmit(): boolean {
  if (blockTokenLanding()) return false;
  if (typeof window === "undefined" || !hasMarketingConsent() || ampelSubmitTracked) return false;
  const sent = trackConsentedGaEvent("ampel_check_submit");
  if (!sent) return false;
  ampelSubmitTracked = true;
  return true;
}

/** Once per browser session for the Kassen email submit. */
export const KASSEN_CHECK_SUBMIT_STORAGE_KEY = "gobd_kassen_check_submit";

/**
 * Successful Kassen email submit. GA4 `kassen_check_submit` when a
 * measurement id is set. Consent-gated. No Google Ads conversion.
 * At most once per browser session, so a reload or a second submit does not
 * count again.
 */
export function trackKassenCheckSubmit(): void {
  if (blockTokenLanding()) return;
  if (typeof window === "undefined" || !hasMarketingConsent()) return;
  if (kassenSubmitTracked || readStorageFlag(window.sessionStorage, KASSEN_CHECK_SUBMIT_STORAGE_KEY)) {
    return;
  }
  if (!trackConsentedGaEvent("kassen_check_submit")) return;
  kassenSubmitTracked = true;
  writeStorageFlag(window.sessionStorage, KASSEN_CHECK_SUBMIT_STORAGE_KEY);
}

/**
 * First answer on `/ampel-check`. GA4 `ampel_start` when a measurement id is
 * set. Meta `AmpelStart` only when a pixel id is already configured.
 * No new Ads label.
 */
export function trackAmpelStart(): void {
  if (blockTokenLanding()) return;
  if (!hasMarketingConsent() || ampelStartTracked) return;
  ampelStartTracked = true;
  trackAmpelGaEvent("ampel_start");
  trackAmpelPixel("AmpelStart");
  trackFunnelEvent({
    step: "flow_start",
    product: "unbekannt",
    dedupKey: "start:ampel",
    context: "ampel",
  });
}

/**
 * Result view on `/ampel-check`, including a shared `?a=` link.
 * GA4 `ampel_result`. Meta `AmpelResult` only when a pixel id is set.
 */
export function trackAmpelResult(): void {
  if (blockTokenLanding()) return;
  if (!hasMarketingConsent() || ampelResultTracked) return;
  ampelResultTracked = true;
  trackAmpelGaEvent("ampel_result");
  trackAmpelPixel("AmpelResult");
  trackFunnelEvent({
    step: "personalized_result",
    product: "unbekannt",
    dedupKey: "result:ampel",
    context: "ampel_result",
  });
}

function trackAmpelGaEvent(name: "ampel_start" | "ampel_result"): void {
  trackConsentedGaEvent(name);
}

/** GA4 custom event after marketing consent. No event when the measurement id is unset. */
function trackConsentedGaEvent(name: string): boolean {
  const gaId = getGaMeasurementId();
  if (!gaId || !armGoogleTag() || !window.gtag) return false;
  window.gtag("event", name, { send_to: gaId });
  return true;
}

function trackAmpelPixel(name: "AmpelStart" | "AmpelResult"): void {
  const pixelId = getMetaPixelId();
  if (!pixelId) return;
  enableMetaPixel(pixelId);
  window.fbq?.("trackCustom", name);
}

/**
 * Meta's fbevents.js reads `location.href` itself. Unlike gtag, the pixel
 * cannot be given an allowlisted page_location. `?a=` and every other
 * disallowed query key must be intercepted before NEXT_PUBLIC_META_PIXEL_ID
 * is set. Leave that id unset until the filter exists, or the pixel sends
 * the raw address.
 */
function enableMetaPixel(pixelId: string): void {
  if (typeof window === "undefined" || !pixelId) return;
  if (blockTokenLanding()) return;
  ensureFbq();
  loadScript("meta-pixel", "https://connect.facebook.net/en_US/fbevents.js");
  if (pixelInitialized) return;
  window.fbq?.("init", pixelId);
  pixelInitialized = true;
}

/** Shared gtag/dataLayer. Loads only after marketing consent, and only when an id exists. */
function enableGoogleTag(purchaseLoadId = "", pathname = ""): void {
  if (typeof window === "undefined") return;
  if (blockTokenLanding(pathname)) return;
  if (!hasMarketingConsent()) {
    applyConsentUpdate(false);
    return;
  }
  const adsId = getGoogleAdsId();
  const gaId = getGaMeasurementId();
  const loadId = adsId || gaId || purchaseLoadId;
  if (!loadId) return;
  applyConsentDefaultDenied();
  applyConsentUpdate(true);
  loadScript(
    "google-gtag",
    `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(loadId)}`,
  );
  if (googleInitialized) return;
  const path = pathname || currentPath();
  const fields = tagHitFields(path);
  window.gtag?.("js", new Date());
  if (adsId) {
    window.gtag?.("config", adsId, fields);
    lastAdsConfigPath = path;
  }
  if (gaId) window.gtag?.("config", gaId, fields);
  googleInitialized = true;
}

function currentPath(): string {
  if (typeof window === "undefined") return "";
  const path = window.location?.pathname;
  return typeof path === "string" ? path : "";
}

function blockTokenLanding(pathname = ""): boolean {
  stripSensitiveQueryFromAddressBar();
  return isTokenLandingPath(pathname) || isTokenLandingPath(currentPath());
}

/** Ads config for this path. Skips a repeat on the same path. No GA4 config. */
function ensureAdsConfigForPath(path: string): void {
  const adsId = getGoogleAdsId();
  if (!adsId || !window.gtag || !path) return;
  if (lastAdsConfigPath === path || isTokenLandingPath(path)) return;
  window.gtag("config", adsId, tagHitFields(path));
  lastAdsConfigPath = path;
}

/**
 * Consent default, then consent update granted, then the tag and Ads config,
 * all before the caller queues a conversion.
 */
function armGoogleTag(sendTo = ""): boolean {
  if (typeof window === "undefined" || !hasMarketingConsent()) return false;
  const account = sendTo.split("/")[0]?.trim() ?? "";
  const loadId = getGoogleAdsId() || (account.startsWith("AW-") ? account : "");
  enableGoogleTag(loadId);
  ensureAdsConfigForPath(currentPath());
  if (typeof document === "undefined" || !document.getElementById("google-gtag")) return false;
  return typeof window.gtag === "function";
}

function ensureGtagStub(): void {
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    // gtag.js runs config, js, event and consent only for an Arguments
    // object. A plain array is ignored, so a queued GA4 config never sends.
    window.gtag = function gtag() {
      window.dataLayer?.push(arguments);
    };
  }
}

/** First Google command: Consent Mode v2 defaults denied. No network request. */
function applyConsentDefaultDenied(): void {
  if (typeof window === "undefined" || consentDefaultSet) return;
  ensureGtagStub();
  window.gtag?.("consent", "default", { ...GOOGLE_ADS_CONSENT_DENIED });
  consentDefaultSet = true;
}

function applyConsentUpdate(granted: boolean): void {
  if (typeof window === "undefined") return;
  applyConsentDefaultDenied();
  if (lastConsentGranted === granted) return;
  window.gtag?.("consent", "update", {
    ...(granted ? GOOGLE_ADS_CONSENT_GRANTED : GOOGLE_ADS_CONSENT_DENIED),
  });
  lastConsentGranted = granted;
}

function purchaseStorageKey(sessionId: string): string {
  return `${PURCHASE_CONVERSION_STORAGE_PREFIX}${sessionId}`;
}

function readStorageFlag(storage: Storage, key: string): boolean {
  try {
    return storage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeStorageFlag(storage: Storage, key: string): void {
  try {
    storage.setItem(key, "1");
  } catch {
    /* private mode */
  }
}

/**
 * Kauf-Vermerk mit Zeitpunkt; nach 90 Tagen (ADS_PURCHASE_MAX_AGE_MS) beim
 * Lesen entfernt. Altbestand "1" gilt als frisch und bekommt einen Zeitpunkt.
 */
function purchaseConversionAlreadySent(sessionId: string): boolean {
  const key = purchaseStorageKey(sessionId);
  const now = Date.now();
  let local = false;
  let session = false;
  try {
    local = readAdsPurchaseFlag(window.localStorage, key, now);
  } catch {
    local = false;
  }
  try {
    session = readAdsPurchaseFlag(window.sessionStorage, key, now);
  } catch {
    session = false;
  }
  return local || session;
}

function markPurchaseConversionSent(sessionId: string): void {
  const key = purchaseStorageKey(sessionId);
  const now = Date.now();
  try {
    writeAdsPurchaseFlag(window.localStorage, key, now);
  } catch {
    /* private mode */
  }
  try {
    writeAdsPurchaseFlag(window.sessionStorage, key, now);
  } catch {
    /* private mode */
  }
}

/** Clears in-memory guards so the prebuild check can replay consent cases. */
export function resetTrackingForChecks(): void {
  pixelInitialized = false;
  googleInitialized = false;
  lastPageViewPath = "";
  lastReadinessStartPath = "";
  lastGooglePagePath = "";
  lastAdsConfigPath = null;
  kassenSubmitTracked = false;
  ampelStartTracked = false;
  ampelResultTracked = false;
  consentDefaultSet = false;
  lastConsentGranted = null;
  funnelDedupKeys.clear();
}

function trackGooglePageView(pathname: string): void {
  if (isTokenLandingPath(pathname)) return;
  const adsId = getGoogleAdsId();
  const gaId = getGaMeasurementId();
  if (!adsId && !gaId) return;
  enableGoogleTag("", pathname);
  if (lastGooglePagePath === pathname) return;
  const first = lastGooglePagePath === "";
  lastGooglePagePath = pathname;
  if (first) return;
  // Ads config on every later page. GA4 keeps a single config plus page_view.
  if (adsId) ensureAdsConfigForPath(pathname);
  if (gaId) {
    window.gtag?.("event", "page_view", {
      ...tagHitFields(pathname),
      send_to: gaId,
    });
  }
}

function ensureFbq(): void {
  if (typeof window === "undefined" || window.fbq) return;
  const fbq: Fbq = function fbqImpl(...args: unknown[]) {
    if (fbq.callMethod) {
      fbq.callMethod(...args);
    } else {
      fbq.queue.push(args);
    }
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  window.fbq = fbq;
  window._fbq = fbq;
}

function loadScript(id: string, src: string): void {
  if (typeof document === "undefined") return;
  if (document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function parseConsent(raw: string | null): ConsentChoice | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { marketing?: unknown };
    if (typeof parsed.marketing === "boolean") {
      return { essential: true, marketing: parsed.marketing };
    }
  } catch {
    if (raw === "marketing") return { essential: true, marketing: true };
    if (raw === "essential") return { essential: true, marketing: false };
  }
  return null;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq) !== name) continue;
    return decodeURIComponent(part.slice(eq + 1));
  }
  return null;
}

// ---------------------------------------------------------------------------
// Paket A (Live-Test 21.12.2026): Einheitliche 8-Stufen-Funnel-Events
// (Produkt/Paket × Gerätetyp), strikt consent-gegatet, ohne PII.
// ---------------------------------------------------------------------------

export type FunnelProduct = "schnell_49" | "einmalig_99" | "dauerhaft_148" | "unbekannt";
export type FunnelDevice = "desktop" | "mobile";

export const FUNNEL_STEPS = [
  "landing_view",
  "cta_click",
  "flow_start",
  "personalized_result",
  "package_select",
  "checkout_start",
  "payment_confirmed",
  "first_pdf_download",
] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const FUNNEL_EVENT_NAMES: Record<FunnelStep, string> = {
  landing_view: "funnel_landing_view",
  cta_click: "funnel_cta_click",
  flow_start: "funnel_flow_start",
  personalized_result: "funnel_personalized_result",
  package_select: "funnel_package_select",
  checkout_start: "funnel_checkout_start",
  payment_confirmed: "funnel_payment_confirmed",
  first_pdf_download: "funnel_first_pdf_download",
};

export const FUNNEL_PAID_STORAGE_PREFIX = "gobd_funnel_paid:";
export const FUNNEL_PDF_STORAGE_PREFIX = "gobd_funnel_pdf:";

const funnelDedupKeys = new Set<string>();

/** SSR-sichere Gerätetyp-Erkennung für Funnel-Events (desktop | mobile). */
export function detectFunnelDevice(): FunnelDevice {
  if (typeof window === "undefined") return "desktop";
  try {
    if (typeof window.matchMedia === "function") {
      if (window.matchMedia("(max-width: 767px)").matches) return "mobile";
      if (window.matchMedia("(pointer: coarse)").matches && (window.innerWidth || 0) < 1024) {
        return "mobile";
      }
    }
    if (typeof window.innerWidth === "number" && window.innerWidth > 0 && window.innerWidth < 768) {
      return "mobile";
    }
  } catch {
    /* matchMedia unavailable */
  }
  return "desktop";
}

export function funnelProductFromPlan(plan: string | null | undefined): FunnelProduct {
  const key = (plan ?? "").trim().toLowerCase();
  if (key === "schnell" || key === "schnell_49" || key === "sv49") return "schnell_49";
  if (key === "member" || key === "mitglied" || key === "dauerhaft" || key === "dauerhaft_148") {
    return "dauerhaft_148";
  }
  if (key === "single" || key === "einstieg" || key === "einmalig" || key === "einmalig_99") {
    return "einmalig_99";
  }
  return "unbekannt";
}

export function funnelProductFromValueEur(valueEur: number | undefined): FunnelProduct {
  if (valueEur === 49) return "schnell_49";
  if (valueEur === 99) return "einmalig_99";
  if (valueEur === 148) return "dauerhaft_148";
  return "unbekannt";
}

export function funnelProductFromHref(href: string): FunnelProduct {
  const raw = href.trim();
  if (!raw) return "unbekannt";
  try {
    const parsed = new URL(raw, "https://gobd.invalid");
    if (parsed.pathname.toLowerCase().includes("/schnellversion")) return "schnell_49";
    return funnelProductFromPlan(parsed.searchParams.get("paket"));
  } catch {
    return raw.toLowerCase().includes("/schnellversion") ? "schnell_49" : "unbekannt";
  }
}

function isArticlePath(pathname: string): boolean {
  return (
    pathname === "/blog" ||
    pathname.startsWith("/blog/") ||
    pathname === "/fragen" ||
    pathname.startsWith("/fragen/") ||
    pathname.startsWith("/branchen/") ||
    pathname.startsWith("/resources/") ||
    pathname === "/muster-gliederung"
  );
}

function trackRouteFunnelStep(pathname: string): void {
  if (pathname === "/") {
    trackFunnelEvent({
      step: "landing_view",
      product: "unbekannt",
      dedupKey: "landing:/",
      context: "homepage",
    });
    return;
  }
  if (isArticlePath(pathname)) {
    trackFunnelEvent({
      step: "landing_view",
      product: "unbekannt",
      dedupKey: `landing:${pathname}`,
      context: "article",
    });
    return;
  }
  if (pathname === "/fragebogen") {
    trackFunnelEvent({
      step: "flow_start",
      product: "unbekannt",
      dedupKey: "start:/fragebogen",
      context: "fragebogen",
    });
    return;
  }
  if (pathname === "/schnellversion") {
    trackFunnelEvent({
      step: "flow_start",
      product: "schnell_49",
      dedupKey: "start:/schnellversion",
      context: "schnellversion",
    });
  }
}

export type FunnelEventInput = {
  step: FunnelStep;
  product?: FunnelProduct;
  device?: FunnelDevice;
  /** Optionale In-Memory-Deduplizierung (bei payment_confirmed / first_pdf_download zusätzlich sessionStorage). */
  dedupKey?: string;
  /** Nur für payment_confirmed: Stripe-Session-ID (keine PII). */
  transactionId?: string;
  /** Kurzer technischer Kontext ohne PII (z. B. "homepage", "gast_checkout"). */
  context?: string;
};

/**
 * Einheitliches, consent-konformes GA4-Funnel-Event mit Produkt/Paket und Gerätetyp.
 * Sendet ohne Marketing-Einwilligung, auf Token-Seiten oder ohne GA4-ID nichts.
 */
export function trackFunnelEvent(input: FunnelEventInput): boolean {
  if (typeof window === "undefined") return false;
  if (blockTokenLanding()) return false;
  if (!hasMarketingConsent()) return false;

  const dedup = input.dedupKey?.trim() ?? "";
  if (dedup && funnelDedupKeys.has(dedup)) return false;

  const storageKey =
    input.step === "payment_confirmed" && input.transactionId?.trim()
      ? `${FUNNEL_PAID_STORAGE_PREFIX}${input.transactionId.trim()}`
      : input.step === "first_pdf_download" && dedup
        ? `${FUNNEL_PDF_STORAGE_PREFIX}${dedup}`
        : "";
  if (storageKey && readStorageFlag(window.sessionStorage, storageKey)) {
    if (dedup) funnelDedupKeys.add(dedup);
    return false;
  }

  const gaId = getGaMeasurementId();
  if (!gaId || !armGoogleTag() || !window.gtag) return false;

  const product = input.product ?? "unbekannt";
  const device = input.device ?? detectFunnelDevice();
  const payload: Record<string, string> = {
    send_to: gaId,
    funnel_step: input.step,
    product,
    device,
  };
  if (input.step === "payment_confirmed" && input.transactionId?.trim()) {
    payload.transaction_id = input.transactionId.trim();
  }
  if (input.context?.trim()) {
    payload.funnel_context = input.context.trim().slice(0, 64);
  }

  window.gtag("event", FUNNEL_EVENT_NAMES[input.step], payload);
  if (dedup) funnelDedupKeys.add(dedup);
  if (storageKey) writeStorageFlag(window.sessionStorage, storageKey);
  return true;
}

/**
 * Funnel-Schritt 7 („bestätigte Zahlung“), ausgerichtet an trackPurchaseConversion:
 * 0-€-Bestellungen (GoBD100), Stubs und fehlende Einwilligung werden ausgeschlossen;
 * Deduplizierung über die Stripe-Session-ID verhindert Doppelzählung bei Login/Reload.
 */
export function trackConfirmedPaymentFunnel(
  sessionId: string,
  valueEur?: number,
  product?: FunnelProduct,
): boolean {
  if (typeof valueEur === "number" && !(valueEur > 0)) return false;
  const id = sessionId.trim();
  if (!id || !id.startsWith("cs_") || isStubCheckoutSessionId(id)) return false;
  return trackFunnelEvent({
    step: "payment_confirmed",
    product: product ?? funnelProductFromValueEur(valueEur),
    dedupKey: `paid:${id}`,
    transactionId: id,
  });
}

/**
 * Funnel-Schritt 8 („erster PDF-Download“): dedupliziert je Dokument/Session,
 * damit mehrfache Downloads derselben Datei den Erst-Download nicht aufblähen.
 */
export function trackFirstPdfDownload(input: {
  docKey: string;
  product?: FunnelProduct;
  context?: string;
}): boolean {
  const normalized = input.docKey.trim().replace(/[^A-Za-z0-9_.:/-]/g, "").slice(0, 120);
  if (!normalized) return false;
  return trackFunnelEvent({
    step: "first_pdf_download",
    product: input.product ?? "unbekannt",
    dedupKey: normalized,
    context: input.context,
  });
}
