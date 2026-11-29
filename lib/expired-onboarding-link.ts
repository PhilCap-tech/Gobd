/** Seite für abgelaufene, bereits verwendete oder alte Anmeldelinks. Kein Login. */

export const EXPIRED_LINK_HEADING = "Dieser Anmeldelink ist abgelaufen";
export const USED_LINK_HEADING = "Dieser Anmeldelink wurde bereits verwendet";
export const OLD_LINK_HEADING = "Dieser Anmeldelink lässt sich nicht mehr verwenden";

export const RENEW_LINK_LABEL = "Neuen Link senden";

export const EXPIRED_LINK_LEAD =
  "Kein Problem: Ein Anmeldelink gilt 24 Stunden und lässt sich einmal verwenden. Mit dem Button senden Sie sich einen neuen Link. Danach öffnet er wieder dieselbe Seite.";

/** Onboarding behält den Hinweis auf den Entwurf. */
export const EXPIRED_LINK_DRAFT_LEAD =
  "Kein Problem: Ein Anmeldelink gilt 24 Stunden und lässt sich einmal verwenden. Mit dem Button senden Sie sich einen neuen Link. Danach öffnet er wieder Ihren Entwurf.";

/** Ohne lesbaren Link: neue Anforderung über das E-Mail-Feld. */
export const OLD_LINK_LEAD =
  "Kein Problem: Geben Sie Ihre E-Mail-Adresse ein, dann senden wir Ihnen einen neuen Anmeldelink. Ihr Konto und Ihr Entwurf bleiben erhalten.";

export function renewLinkHeading(state: "expired" | "used" | "invalid"): string {
  if (state === "expired") return EXPIRED_LINK_HEADING;
  if (state === "used") return USED_LINK_HEADING;
  return OLD_LINK_HEADING;
}

/** Sichtbare Adresse: erstes Zeichen, Rest der Local-Part maskiert. */
export function maskEmailAddress(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf("@");
  if (at <= 0 || at >= trimmed.length - 1) return "Ihre E-Mail";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (!domain.includes(".")) return "Ihre E-Mail";
  return `${local.slice(0, 1)}***@${domain}`;
}

export function renewExpiredLinkLabel(maskedEmail: string): string {
  return `Neuen Link an ${maskedEmail} senden`;
}

/** Nur der Intake-Zielpfad der Onboarding-Mail, nach safeNextPath. */
export function isOnboardingIntakeNext(
  next: string | null | undefined,
): next is string {
  if (!next) return false;
  return next === "/intake" || next.startsWith("/intake?");
}
