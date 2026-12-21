/**
 * Rückkehr nach einem bezahlten Gastkauf (GB-76). Kein Login ohne Code:
 * die Seite hält den Login-Nachweis der Session fest (danach führt die nackte
 * session_id nur noch zur Anmeldung) und stößt die eine Bestellmail mit Code an.
 * Webhook und Rückkehr teilen sich dieselbe Einmal-Sperre je Session.
 *
 * Paket A (21.12.2026): Bestätigte Zahlungen (paid & amount_total > 0, keine
 * internen Tests / Comp-Konten) liefern minimale, PII-freie Conversion-Daten
 * direkt an die Rückkehrseite, damit die Kauf-Conversion unabhängig vom
 * späteren E-Mail-Anmeldecode erfasst wird.
 */
import type { BuyerOnboardingInput, BuyerOnboardingStatus } from "@/lib/buyer-onboarding";
import { isCompAccessEmail } from "@/lib/comp-access";
import { countsInReporting } from "@/lib/test-entities";
import {
  funnelProductFromPlan,
  purchaseSessionIdFromCheckout,
  type FunnelProduct,
} from "@/lib/tracking";
import type { CheckoutIdentity } from "@/lib/types";

export type GastReturnIo = {
  resolve: (sessionId: string) => Promise<CheckoutIdentity | { error: string }>;
  grantEmail: (sessionId: string) => Promise<string | null>;
  recordGrant: (sessionId: string, email: string) => Promise<void>;
  deliver: (input: BuyerOnboardingInput) => Promise<BuyerOnboardingStatus>;
};

export type GastReturnStep =
  | { kind: "redirect"; to: string }
  | {
      kind: "code";
      email: string;
      next: string;
      /** Nur bei echter bezahlter Live-Session (paid, > 0 €, kein interner Test); sonst "". */
      purchaseSessionId: string;
      purchaseValueEur?: number;
      product: FunnelProduct;
    };

function intakeFor(sessionId: string): string {
  return "/intake?session_id=" + encodeURIComponent(sessionId);
}

export async function gastReturnStep(
  sessionId: string,
  sessionEmail: string | null,
  io: GastReturnIo,
): Promise<GastReturnStep> {
  const id = sessionId.trim();
  if (!id || !/^[A-Za-z0-9_]+$/.test(id)) return { kind: "redirect", to: "/fragebogen" };
  // Angemeldet: der bisherige Weg über /intake (gleiche oder fremde Adresse).
  if (sessionEmail) return { kind: "redirect", to: intakeFor(id) };
  const resolved = await io.resolve(id);
  // Nicht bezahlt, Stub oder kein Gastkauf: /intake zeigt den bisherigen Hinweis. Keine Mail.
  if ("error" in resolved || resolved.stub || !resolved.guestOrder || !resolved.email.trim()) {
    return { kind: "redirect", to: intakeFor(id) };
  }
  const email = resolved.email.trim().toLowerCase();
  try {
    if (!(await io.grantEmail(id))) await io.recordGrant(id, email);
  } catch (error) {
    console.error("[gast-kauf] Sitzungsnachweis nicht gespeichert", error instanceof Error ? error.name : "error");
  }
  try {
    await io.deliver({
      email,
      company: resolved.guestOrder.company,
      sessionId: id,
      entityId: resolved.entityId,
      guestOrder: resolved.guestOrder,
      ...(resolved.customerName ? { checkoutNames: [resolved.customerName] } : {}),
      ...(resolved.businessName ? { extraCompanyNames: [resolved.businessName] } : {}),
    });
  } catch (error) {
    console.error("[gast-kauf] Bestellmail nicht ausgelöst", error instanceof Error ? error.name : "error");
  }
  const reportable = countsInReporting(resolved.entityId) && !isCompAccessEmail(email);
  const purchaseSessionId = reportable ? purchaseSessionIdFromCheckout(resolved) : "";
  const purchaseValueEur =
    purchaseSessionId &&
    typeof resolved.purchaseValueEur === "number" &&
    resolved.purchaseValueEur > 0
      ? resolved.purchaseValueEur
      : undefined;
  const product = funnelProductFromPlan(resolved.guestOrder.plan);
  return {
    kind: "code",
    email,
    next: intakeFor(id) + "&grant=set",
    purchaseSessionId,
    ...(purchaseValueEur !== undefined ? { purchaseValueEur } : {}),
    product,
  };
}
