/**
 * Strictly consent-compliant ad/campaign attribution for Stripe Checkout metadata.
 *
 * - Before marketing consent: zero writes to sessionStorage, localStorage, or cookies;
 *   zero attribution sent to checkout endpoints. URL params stay only in ephemeral JS memory
 *   so accepting consent on the landing page can persist them immediately.
 * - On consent grant: persisted to sessionStorage under `gobd_checkout_attribution_v1`
 *   (tab/session-scoped, privacy-minimal).
 * - On consent decline or revocation: cleared immediately from memory and sessionStorage.
 * - Server-side: allowlisted, sanitized (no control chars, no email PII, <= 200 chars),
 *   never overwrites existing Stripe metadata keys, respects Stripe's 50-key / 500-char limits.
 */

export const ATTRIBUTION_STORAGE_KEY = "gobd_checkout_attribution_v1";

export const ATTRIBUTION_CAMPAIGN_KEYS = [
  "gclid",
  "gbraid",
  "wbraid",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;

export const ATTRIBUTION_ALL_KEYS = [...ATTRIBUTION_CAMPAIGN_KEYS, "landing_path"] as const;

export type AttributionCampaignKey = (typeof ATTRIBUTION_CAMPAIGN_KEYS)[number];
export type AttributionKey = (typeof ATTRIBUTION_ALL_KEYS)[number];
export type StripeAttribution = Partial<Record<AttributionKey, string>>;

/** Well below Stripe's 500-char metadata value limit. */
export const ATTRIBUTION_VALUE_MAX = 200;
export const STRIPE_METADATA_MAX_KEYS = 50;

const EMAIL_LIKE_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

/** Ephemeral in-memory capture for the current page load before consent is granted. */
let pendingMemoryAttribution: StripeAttribution | null = null;

export function sanitizeAttributionValue(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || EMAIL_LIKE_RE.test(cleaned)) return "";
  return cleaned.slice(0, ATTRIBUTION_VALUE_MAX);
}

export function sanitizeLandingPath(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let candidate = raw.replace(/[\u0000-\u001F\u007F]+/g, "").trim();
  if (!candidate) return "";
  if (/^https?:\/\//i.test(candidate)) {
    try {
      candidate = new URL(candidate).pathname;
    } catch {
      return "";
    }
  } else {
    const q = candidate.indexOf("?");
    if (q >= 0) candidate = candidate.slice(0, q);
    const h = candidate.indexOf("#");
    if (h >= 0) candidate = candidate.slice(0, h);
  }
  candidate = candidate.trim();
  if (!candidate.startsWith("/") || candidate.includes("..") || EMAIL_LIKE_RE.test(candidate)) {
    return "";
  }
  return candidate.slice(0, ATTRIBUTION_VALUE_MAX);
}

/**
 * Validates and sanitizes an unknown attribution payload against the strict 9-key allowlist.
 * Returns undefined if no real campaign/click-id parameter is present.
 */
export function sanitizeAttribution(raw: unknown): StripeAttribution | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const input = raw as Record<string, unknown>;
  const result: StripeAttribution = {};
  let hasCampaignParam = false;

  for (const key of ATTRIBUTION_CAMPAIGN_KEYS) {
    const value = sanitizeAttributionValue(input[key]);
    if (value) {
      result[key] = value;
      hasCampaignParam = true;
    }
  }

  if (!hasCampaignParam) return undefined;

  const landingPath = sanitizeLandingPath(input.landing_path);
  if (landingPath) result.landing_path = landingPath;

  return result;
}

/** Parses allowlisted campaign/click-id params + pathname from a URL search & pathname. */
export function parseAttributionFromLocation(
  search: string,
  pathname: string,
): StripeAttribution | undefined {
  const params = new URLSearchParams(search);
  const raw: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    const lower = key.toLowerCase();
    if (
      (ATTRIBUTION_CAMPAIGN_KEYS as readonly string[]).includes(lower) &&
      !(lower in raw) &&
      value.trim()
    ) {
      raw[lower] = value;
    }
  }
  if (Object.keys(raw).length === 0) return undefined;
  raw.landing_path = pathname;
  return sanitizeAttribution(raw);
}

function writeStoredAttribution(attribution: StripeAttribution): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution));
  } catch {
    /* private mode or storage unavailable */
  }
}

/** Removes stored attribution from sessionStorage and clears in-memory capture. */
export function clearStoredAttribution(): void {
  pendingMemoryAttribution = null;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(ATTRIBUTION_STORAGE_KEY);
  } catch {
    /* private mode or storage unavailable */
  }
}

/**
 * Captures ad/campaign params from window.location on page load/navigation.
 * - Without marketing consent: keeps parsed params only in JS memory (0 storage writes).
 * - With marketing consent: persists to sessionStorage.
 * - Without ad params in the URL: does not overwrite previously captured attribution.
 */
export function captureAttributionFromLocation(
  marketingConsent: boolean,
): StripeAttribution | undefined {
  if (typeof window === "undefined") return undefined;
  const parsed = parseAttributionFromLocation(
    window.location.search,
    window.location.pathname,
  );
  if (!parsed) return undefined;
  pendingMemoryAttribution = parsed;
  if (marketingConsent) {
    writeStoredAttribution(parsed);
  }
  return parsed;
}

/**
 * Synchronizes attribution storage with the current marketing consent state.
 * - Granted: persists any in-memory landing attribution immediately.
 * - Declined/Revoked: clears both memory and sessionStorage immediately.
 */
export function syncAttributionWithConsent(marketingConsent: boolean | null): void {
  // null = noch keine Entscheidung: RAM-Erfassung behalten, nichts speichern.
  if (marketingConsent === null) return;
  if (!marketingConsent) {
    clearStoredAttribution();
    return;
  }
  if (pendingMemoryAttribution) {
    writeStoredAttribution(pendingMemoryAttribution);
  }
}

/**
 * Reads sanitized attribution for checkout submission.
 * Always returns undefined without active marketing consent (0 storage access).
 */
export function readCheckoutAttribution(
  marketingConsent: boolean,
): StripeAttribution | undefined {
  if (!marketingConsent) return undefined;
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
      if (raw) {
        const parsed = sanitizeAttribution(JSON.parse(raw));
        if (parsed) return parsed;
      }
    } catch {
      /* private mode or malformed JSON */
    }
  }
  return pendingMemoryAttribution ? sanitizeAttribution(pendingMemoryAttribution) : undefined;
}

/**
 * Merges sanitized attribution fields into Stripe metadata without overwriting
 * existing keys and while respecting Stripe's 50-key and 500-char limits.
 */
export function mergeAttributionMetadata(
  existing: Record<string, string>,
  attribution?: unknown,
): Record<string, string> {
  const sanitized = sanitizeAttribution(attribution);
  if (!sanitized) return { ...existing };
  const merged: Record<string, string> = { ...existing };
  let count = Object.keys(merged).length;
  for (const key of ATTRIBUTION_ALL_KEYS) {
    const value = sanitized[key];
    if (!value) continue;
    if (key in merged) continue;
    if (count >= STRIPE_METADATA_MAX_KEYS) break;
    merged[key] = value.slice(0, 500);
    count += 1;
  }
  return merged;
}

/** Resets in-memory state for deterministic offline checks. */
export function resetAttributionForChecks(): void {
  pendingMemoryAttribution = null;
}
