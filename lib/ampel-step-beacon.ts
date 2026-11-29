import {
  ampelSubmitResultStatus,
  isKnownAmpelStepVariant,
  type AmpelStepResultStatus,
} from "@/lib/ampel-step-event";
import { sanitizeVariantValue } from "@/lib/campaign-params";
import { measurePageHints } from "@/lib/measure-client";

export type AmpelStepClientEvent =
  | { event: "ampel_q_view"; n: number }
  | { event: "ampel_q_answer"; n: number }
  | { event: "ampel_email_view" }
  | { event: "ampel_submit_click"; valid: boolean }
  | { event: "ampel_submit_result"; status: AmpelStepResultStatus }
  | { event: "consent_choice"; choice: "accept" | "reject" }
  // Flag-on path only (Ampel ohne E-Mail).
  | { event: "ampel_result_view" }
  | { event: "ampel_report_offer_view" }
  | { event: "ampel_report_submit"; valid: boolean }
  | { event: "ampel_report_sent"; status: AmpelStepResultStatus }
  | { event: "ampel_product_click" };

const seenQuestionViews = new Set<number>();
let emailViewArmed = true;

function variantField(): { v: string } | Record<string, never> {
  if (typeof window === "undefined") return {};
  const variant = sanitizeVariantValue(new URLSearchParams(window.location.search).get("v"));
  if (!variant || !isKnownAmpelStepVariant(variant)) return {};
  return { v: variant };
}

/** Headless/webdriver clients must not send Ampel step or start counts. No new fields. */
export function isAmpelWebdriverClient(nav: { webdriver?: boolean | null } | null | undefined): boolean {
  return Boolean(nav && nav.webdriver);
}

/** Beacon first. fetch keepalive covers browsers that refuse the beacon. */
export function sendAmpelStep(event: AmpelStepClientEvent): void {
  if (isAmpelWebdriverClient(typeof navigator !== "undefined" ? navigator : undefined)) return;
  try {
    const payload = JSON.stringify({ ...event, ...variantField(), ...measurePageHints() });
    const url = "/api/ampel/step";
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(url, blob)) return;
    }
    void fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // The Ampel check continues when the beacon cannot be sent.
  }
}

/** One view per question for this page load. A plain in-memory set, no storage. */
export function sendAmpelQuestionView(n: number): void {
  if (!Number.isInteger(n) || n < 1 || n > 10 || seenQuestionViews.has(n)) return;
  seenQuestionViews.add(n);
  sendAmpelStep({ event: "ampel_q_view", n });
}

export function sendAmpelEmailView(): void {
  if (!emailViewArmed) return;
  emailViewArmed = false;
  sendAmpelStep({ event: "ampel_email_view" });
}

export function armAmpelEmailView(): void {
  emailViewArmed = true;
}

export function noteAmpelSubmitResult(status: number, pending = false, timedOut = false): void {
  const mapped = ampelSubmitResultStatus({ status, pending, timedOut });
  if (!mapped) return;
  sendAmpelStep({ event: "ampel_submit_result", status: mapped });
}

export function sendAmpelConsentChoice(choice: "accept" | "reject"): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path !== "/ampel-check") return;
  sendAmpelStep({ event: "consent_choice", choice });
}

/** Flag-on path: server answer for the report request, same status mapping as ampel_submit_result. */
export function noteAmpelReportSent(status: number, pending = false, timedOut = false): void {
  const mapped = ampelSubmitResultStatus({ status, pending, timedOut });
  if (!mapped) return;
  sendAmpelStep({ event: "ampel_report_sent", status: mapped });
}
