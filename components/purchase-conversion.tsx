"use client";

import { useEffect } from "react";
import { subscribeConsent, trackPurchaseConversion } from "@/lib/tracking";

/**
 * One Google Ads purchase conversion per paid Stripe checkout session.
 * Reloads are ignored via the session storage key. No send_to env, no consent,
 * or a session that is not paid: the tracker sends nothing.
 */
export function PurchaseConversion({
  sessionId,
  valueEur,
}: {
  sessionId: string;
  valueEur?: number;
}) {
  useEffect(() => {
    trackPurchaseConversion(sessionId, valueEur);
    return subscribeConsent(() => {
      trackPurchaseConversion(sessionId, valueEur);
    });
  }, [sessionId, valueEur]);

  return null;
}
