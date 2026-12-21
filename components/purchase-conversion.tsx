"use client";

import { useEffect } from "react";
import {
  subscribeConsent,
  trackConfirmedPaymentFunnel,
  trackPurchaseConversion,
  type FunnelProduct,
} from "@/lib/tracking";

/**
 * One Google Ads purchase conversion + GA4 funnel payment_confirmed per paid
 * Stripe checkout session. Reloads and later login hops are ignored via the
 * session-id dedup store. No consent, 0 € coupon, or unpaid session: sends nothing.
 */
export function PurchaseConversion({
  sessionId,
  valueEur,
  product,
}: {
  sessionId: string;
  valueEur?: number;
  product?: FunnelProduct;
}) {
  useEffect(() => {
    function fire() {
      trackPurchaseConversion(sessionId, valueEur);
      trackConfirmedPaymentFunnel(sessionId, valueEur, product);
    }
    fire();
    return subscribeConsent(fire);
  }, [sessionId, valueEur, product]);

  return null;
}
