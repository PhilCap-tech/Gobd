"use client";

import { useEffect, useState } from "react";
import { readGuestDraftSnapshot } from "@/lib/guest-start";
import { GUEST_ELSEWHERE_HINT, GUEST_FLOW_NEXT_PARAM, guestAnswersLikelyElsewhere } from "@/lib/login-wait";

/**
 * Nach der Anmeldung aus dem Gast-Fragebogen: Fehlt der Gast-Entwurf in diesem
 * Browser, liegen die Angaben vermutlich in einem anderen Browser. Liest den
 * Speicher einmal beim Laden, bevor die Übernahme den Eintrag entfernt.
 */
export function GuestElsewhereHint({ cameFromGuestFlow }: { cameFromGuestFlow: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!cameFromGuestFlow) return;
    let localGuestDraft = false;
    try {
      localGuestDraft = readGuestDraftSnapshot(window.localStorage, Date.now()) !== null;
    } catch {
      localGuestDraft = true;
    }
    setShow(guestAnswersLikelyElsewhere({ cameFromGuestFlow, localGuestDraft }));
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has(GUEST_FLOW_NEXT_PARAM)) {
        url.searchParams.delete(GUEST_FLOW_NEXT_PARAM);
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      }
    } catch {
      /* Adresse bleibt */
    }
  }, [cameFromGuestFlow]);
  if (!show) return null;
  return (
    <p className="banner" role="status">
      {GUEST_ELSEWHERE_HINT}
    </p>
  );
}
