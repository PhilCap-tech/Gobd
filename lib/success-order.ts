import { formatEuroCents } from "@/lib/gast-kauf";
import { lookupSuccessPurchase, type SuccessCheckoutResult } from "@/lib/success-session";
import type { CheckoutOrderAmounts } from "@/lib/types";

/**
 * Ermittelt die zugehörige Stripe-Checkout-Session-ID für die Bestellwert-Anzeige
 * auf /success (URL/Cookie -> Dokumentzeile -> letzte verarbeitete Plan-Session).
 * Historische Kunden ohne Stripe-Session (z. B. DS24 oder Altzeilen) erhalten "".
 */
export function resolveOrderSessionId(input: {
  sessionId?: string | null;
  rowStripeSessionId?: string | null;
  processedSessions?: string | null;
}): string {
  const fromQuery = input.sessionId?.trim() ?? "";
  if (fromQuery.startsWith("cs_")) return fromQuery;
  const fromRow = input.rowStripeSessionId?.trim() ?? "";
  if (fromRow.startsWith("cs_")) return fromRow;
  const processed = (input.processedSessions ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.startsWith("cs_"));
  return processed.at(-1) ?? "";
}

/**
 * Formatiert den tatsächlichen Stripe-Bestellwert für /success.
 * Behandelt 0 Cent (100-%-Gutschein wie GoBD100) und Rabatte exakt,
 * statt pauschal einen Tarifpreis (z. B. 117,81 €) anzuzeigen.
 */
export function formatSuccessOrderNote(orderAmounts: CheckoutOrderAmounts): string {
  const total = orderAmounts.amountTotalCents;
  const discount =
    typeof orderAmounts.discountCents === "number" && orderAmounts.discountCents > 0
      ? orderAmounts.discountCents
      : undefined;
  const net = orderAmounts.netCents;
  const tax = orderAmounts.taxCents;

  if (total === 0) {
    return discount !== undefined
      ? `Bestellwert laut Stripe-Zahlung: ${formatEuroCents(0)} (nach Gutschein/Rabatt von ${formatEuroCents(discount)}).`
      : `Bestellwert laut Stripe-Zahlung: ${formatEuroCents(0)} (100-%-Gutschein/Rabatt).`;
  }

  if (net !== undefined && tax !== undefined) {
    const discountPart = discount !== undefined ? `, Rabatt ${formatEuroCents(discount)}` : "";
    return `Bestellwert laut Stripe-Zahlung: ${formatEuroCents(net)} netto (${formatEuroCents(total)} brutto inkl. ${formatEuroCents(tax)} USt${discountPart}).`;
  }

  return discount !== undefined
    ? `Bestellwert laut Stripe-Zahlung: ${formatEuroCents(total)} brutto (nach Rabatt von ${formatEuroCents(discount)}).`
    : `Bestellwert laut Stripe-Zahlung: ${formatEuroCents(total)} brutto.`;
}

/**
 * Liest die tatsächlichen Bestellbeträge für /success.
 * Wiederverwendet ein bereits geladenes purchaseLookup ohne zweiten Stripe-Aufruf;
 * ruft andernfalls lookupSuccessPurchase (mit Negativ-Cache) für orderSessionId auf.
 */
export async function resolveSuccessOrderAmounts(input: {
  orderSessionId: string;
  purchaseLookup: SuccessCheckoutResult | null;
  purchaseLookupSessionId: string;
  resolve: (sessionId: string) => Promise<SuccessCheckoutResult>;
}): Promise<CheckoutOrderAmounts | null> {
  if (input.purchaseLookup && !("error" in input.purchaseLookup)) {
    return input.purchaseLookup.orderAmounts ?? null;
  }
  const target = input.orderSessionId.trim();
  if (!target.startsWith("cs_")) return null;
  // Bereits für genau diese Session erfolglos geprüft: nicht erneut anfragen.
  if (input.purchaseLookup && target === input.purchaseLookupSessionId.trim()) {
    return null;
  }
  const resolved = await lookupSuccessPurchase(target, input.resolve);
  if ("error" in resolved) return null;
  return resolved.orderAmounts ?? null;
}
