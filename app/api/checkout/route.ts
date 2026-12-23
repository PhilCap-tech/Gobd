import { NextResponse } from "next/server";
import { v3FirmDenial } from "@/lib/v3-firm-limit";
import { sessionEmailFromRequest } from "@/lib/auth";
import { GAST_KONTO_BESTEHT, GAST_KONTO_BESTEHT_CODE, GAST_KONTO_LOGIN } from "@/lib/gast-kauf";
import { compCheckoutRedirect, isCompAccessEmail } from "@/lib/comp-access";
import { ds24CheckoutRedirect } from "@/lib/digistore24-access";
import { boundCheckoutEntityId } from "@/lib/checkout-entity";
import { isStripeSecretConfigured } from "@/lib/env";
import { listLifecycleByEmail } from "@/lib/kuendigung-store";
import { findLatestStripeCustomerIdByEmail, getEntity, listEntitiesByEmail } from "@/lib/store";
import {
  coveredIntakePath,
  firmPosition,
  firmStartDecision,
  loadIncludedFirmCoverage,
} from "@/lib/subscription-coverage";
import {
  CHECKOUT_SESSION_ROUTE,
  createCheckoutSession,
  verifyStripeCustomerId,
} from "@/lib/stripe";
import { emailsEqual } from "@/lib/types";
import { loadPlanAccess } from "@/lib/plan-access";
import { memberFromPackage, planCheckoutKind, type PlanCheckoutKind } from "@/lib/plan-checkout";
import {
  intakeGuestStartEnabled,
  intakeLoginFirstEnabled,
  isPricingV2,
  memberPreselected,
} from "@/lib/pricing-model";
import { logError } from "@/lib/log-error";
import { sanitizeAttribution, type StripeAttribution } from "@/lib/stripe-attribution";
import { openCredit, schnellversionCouponId } from "@/lib/schnellversion-credit";
import { schnellversion49Enabled } from "@/lib/schnellversion-flag";
import {
  claimOpenCreditCheckout,
  CREDIT_CHECKOUT_BUSY_MESSAGE,
  creditPricePath,
  publishOpenCreditCheckout,
  releaseOpenCreditCheckout,
  rememberUpgradeCheckout,
} from "@/lib/schnellversion-credit-sessions";
import { creditStillOpen, listSvPurchases, releaseSvCreditHold, reserveSvCredit } from "@/lib/schnellversion-record";
import { randomUUID } from "node:crypto";

async function reusableCustomerId(email: string): Promise<string | undefined> {
  if (!isStripeSecretConfigured()) return undefined;
  try {
    const rows = await listLifecycleByEmail(email);
    const fromLife =
      [...rows].reverse().find((row) => row.stripeCustomerId)?.stripeCustomerId ?? "";
    const id = fromLife || (await findLatestStripeCustomerIdByEmail(email)) || "";
    if (!id) return undefined;
    return (await verifyStripeCustomerId(id)) === "valid" ? id : undefined;
  } catch (error) {
    logError("[checkout] bekannter Kunde nicht geladen", error);
    return undefined;
  }
}

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: {
    email?: string;
    company?: string;
    acceptedDisclaimer?: boolean;
    entrepreneur?: boolean;
    entityId?: string;
    audience?: "kunde" | "steuerberater";
    /** Preismodell v2: `mitglied` | `einstieg`. */
    paket?: string;
    /** Preismodell v2: `entry` (Default) | `change` | `member` | `firm`. Die letzten drei nur im Konto. */
    kind?: string;
    /** Preismodell v2: AGB bestätigt. */
    acceptedTerms?: boolean;
    /** Neues Modell: Widerspruch gegen Angebots-Mails. */
    offerOptOut?: boolean;
    /** Neues Modell, Login zuerst: Entwurf aus dem Fragebogen (email:<login>:…). */
    draftKey?: string;
    /** Gastkauf (GB-76): Paketseite ohne Anmeldung. */
    gast?: boolean;
    /** Consent-konforme Kampagnen-Attribution (nur nach Marketing-Consent). */
    attribution?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const email = body.email?.trim() ?? "";
  const company = body.company?.trim() ?? "";
  const requestedEntityId = body.entityId?.trim() ?? "";
  const sessionEmail = await sessionEmailFromRequest(request);
  const v2 = isPricingV2();
  const attribution = sanitizeAttribution(body.attribution);
  const kind: PlanCheckoutKind = v2 ? planCheckoutKind(body.kind) : "entry";
  if (v2 && (kind === "addon" || kind === "reactivate")) {
    return accountV3Checkout(kind, sessionEmail, attribution);
  }
  if (v2 && kind !== "entry") {
    // Neues Modell (28.10.): 49-€-Änderung, 99,90-€-Mitgliedschaft und weitere Firmen sind abgeschaltet.
    return NextResponse.json({ error: "Das ist im Konto gerade nicht buchbar." }, { status: 404 });
  }
  const compTarget =
    compCheckoutRedirect(sessionEmail, requestedEntityId) ||
    compCheckoutRedirect(email, requestedEntityId) ||
    (await ds24CheckoutRedirect(sessionEmail, requestedEntityId));
  if (compTarget) {
    return NextResponse.json({ url: compTarget });
  }
  let entityOwnerEmail = "";
  if (requestedEntityId) {
    try {
      const entity = await getEntity(requestedEntityId);
      entityOwnerEmail = entity?.userEmail ?? "";
    } catch (error) {
      console.error(
        "[checkout] Firma nicht lesbar",
        error instanceof Error ? error.name : "error",
      );
    }
  }
  const entityId = boundCheckoutEntityId({
    checkoutEmail: email,
    entityId: requestedEntityId,
    entityOwnerEmail,
    sessionEmail,
    dropWhenSessionDiffers: true,
  });

  if (
    sessionEmail &&
    entityId &&
    emailsEqual(sessionEmail, email) &&
    !isCompAccessEmail(sessionEmail) &&
    !isCompAccessEmail(email)
  ) {
    try {
      const entities = await listEntitiesByEmail(sessionEmail);
      const coverage = await loadIncludedFirmCoverage(sessionEmail);
      const decision = firmStartDecision({
        sessionEmail,
        entityOwnerEmail,
        entityId,
        firmPosition: firmPosition(entities, entityId),
        coverage,
      });
      if (decision === "intake") {
        return NextResponse.json({ url: coveredIntakePath(entityId) });
      }
    } catch (error) {
      console.error(
        "[checkout] weitere Firma nicht geprüft",
        error instanceof Error ? error.name : "error",
      );
    }
  }

  if (!company || !email) {
    return NextResponse.json(
      { error: "Bitte Firma und E-Mail angeben." },
      { status: 400 },
    );
  }

  if (body.entrepreneur !== true) {
    return NextResponse.json(
      { error: "Bitte bestätigen Sie, dass Sie als Unternehmer bestellen." },
      { status: 400 },
    );
  }

  if (!body.acceptedDisclaimer) {
    return NextResponse.json(
      {
        error:
          "Bitte bestätigen: keine Steuerberatung und keine Rechtsberatung.",
      },
      { status: 400 },
    );
  }

  if (v2 && body.acceptedTerms !== true) {
    return NextResponse.json(
      { error: "Bitte bestätigen Sie die AGB." },
      { status: 400 },
    );
  }
  // Neues Modell (Philip 28.10.): eine Firma je v3-Konto. Kauf für eine weitere Firma gesperrt.
  if (v2) {
    try {
      const firms = await listEntitiesByEmail(email);
      const known = Boolean(entityId) && firms.some((firm) => firm.entityId === entityId);
      const denial = known ? null : await v3FirmDenial(email, firms.length);
      if (denial && !sessionEmail) {
        // GB-80: Für einen Gast passt „Für jede weitere Firma …“ nicht; Hinweis mit Anmeldung.
        return NextResponse.json(
          { error: GAST_KONTO_BESTEHT, code: GAST_KONTO_BESTEHT_CODE, loginUrl: GAST_KONTO_LOGIN },
          { status: 409 },
        );
      }
      if (denial) return NextResponse.json({ error: denial }, { status: 409 });
    } catch (error) {
      logError("[checkout] Firmenanzahl nicht geprüft", error, { level: "warn" });
    }
  }
  // Nachweis der AGB-Bestätigung (Legal 15:20): Zeitpunkt in den Stripe-Metadaten.
  const agbAcceptedAt = v2 ? new Date().toISOString() : undefined;

  let svCoupon = "";
  let svPurchaseId = "";
  let creditSlotWon = "";
  if (v2 && schnellversion49Enabled()) {
    try {
      const creditEmail = (sessionEmail ?? "").trim().toLowerCase();
      const rows = creditEmail ? await listSvPurchases(creditEmail) : [];
      const now = new Date();
      const credit = openCredit(rows, company, now);
      const coupon = credit ? schnellversionCouponId() : "";
      const openForEmail = rows.some((row) => creditStillOpen(row, row.company, now));
      if (openForEmail && !credit) {
        console.warn("[checkout] Anrechnung nicht angewendet: Firma stimmt nicht");
      }
      if (credit && !coupon) {
        console.warn("[checkout] Anrechnung nicht angewendet: Coupon-ID fehlt");
      }
      const pricePath = creditPricePath({ credit: Boolean(credit), coupon: Boolean(coupon), reserved: false });
      if (pricePath === "blocked" && credit && !coupon) {
        return NextResponse.json(
          { error: "Die Anrechnung kann gerade nicht gestartet werden. Bitte versuchen Sie es später erneut." },
          { status: 409 },
        );
      }
      if (credit && coupon) {
        const slot = await claimOpenCreditCheckout(credit.id);
        if (slot.state === "same") {
          return NextResponse.json({
            url: slot.session.url,
            stub: slot.session.stub,
            id: slot.session.sessionId,
          });
        }
        if (slot.state === "busy") {
          return NextResponse.json({ error: CREDIT_CHECKOUT_BUSY_MESSAGE }, { status: 409 });
        }
        const reserved = await reserveSvCredit(credit.id, randomUUID(), now);
        if (!reserved) {
          await releaseOpenCreditCheckout(credit.id);
          console.warn("[checkout] Anrechnung nicht angewendet: Reservierung");
          return NextResponse.json({ error: CREDIT_CHECKOUT_BUSY_MESSAGE }, { status: 409 });
        }
        svCoupon = coupon;
        svPurchaseId = credit.id;
        creditSlotWon = slot.key;
      }
    } catch (error) {
      logError("[checkout] Anrechnung nicht gelesen", error, { level: "warn" });
    }
  }

  // Gastkauf (GB-76): ohne Anmeldung kein bekannter Stripe-Kunde aus der getippten Adresse,
  // sonst zeigte Stripe fremde Rechnungsdaten vor. Rückkehr auf die Code-Seite.
  const guestReturn = v2 && kind === "entry" && body.gast === true && !sessionEmail && intakeGuestStartEnabled();
  try {
    const session = await createCheckoutSession({
      email,
      company,
      entityId: entityId || undefined,
      audience: body.audience === "steuerberater" ? "steuerberater" : "kunde",
      customerId: guestReturn ? undefined : await reusableCustomerId(email),
      route: CHECKOUT_SESSION_ROUTE,
      ...(attribution ? { attribution } : {}),
      ...(v2
        ? {
            plan: {
              kind: "entry" as const,
              member: memberFromPackage(body.paket, memberPreselected()),
              agbAcceptedAt,
              offerOptOut: body.offerOptOut === true,
              draftKey: ownLoginDraftKey(body.draftKey, sessionEmail),
              ...(guestReturn ? { guestReturn: true } : {}),
                      ...(svCoupon ? { svCoupon, svPurchaseId } : {}),
            },
          }
        : {}),
    });
    if (creditSlotWon && session.id && session.url) {
      await publishOpenCreditCheckout(creditSlotWon, {
        sessionId: session.id,
        url: session.url,
        stub: session.stub,
      });
      await rememberUpgradeCheckout(svPurchaseId, session.id);
    }
    return NextResponse.json(session);
  } catch (error) {
    if (creditSlotWon) await releaseOpenCreditCheckout(svPurchaseId);
    if (svPurchaseId) await releaseSvCreditHold(svPurchaseId);
    logError("[checkout]", error);
    return NextResponse.json(
      { error: "Checkout konnte nicht gestartet werden." },
      { status: 500 },
    );
  }
}

/** Nur ein eigener Login-Entwurf (email:<Sitzungs-Mail>:…) wird an den Checkout gebunden. */
function ownLoginDraftKey(raw: unknown, sessionEmail: string | null): string | undefined {
  if (typeof raw !== "string" || !sessionEmail || !intakeLoginFirstEnabled()) return undefined;
  const key = raw.trim();
  const prefix = `email:${sessionEmail.trim().toLowerCase()}:`;
  return key.startsWith(prefix) && key.length <= 450 ? key : undefined;
}

/**
 * Neues Modell (28.10.), nur angemeldet: Jahrespaket nachbuchen (innerhalb
 * der 30 Tage, Jahr ab Erstkauf) oder Konto reaktivieren (nach Ablauf,
 * 99 € + 49 €/Jahr).
 */
async function accountV3Checkout(
  kind: "addon" | "reactivate",
  sessionEmail: string | null,
  attribution?: StripeAttribution,
): Promise<NextResponse> {
  if (!sessionEmail) {
    return NextResponse.json({ error: "Bitte melden Sie sich an." }, { status: 401 });
  }
  let loaded;
  try {
    loaded = await loadPlanAccess(sessionEmail);
  } catch (error) {
    logError("[checkout] Plan nicht lesbar", error);
    return NextResponse.json(
      { error: "Bitte versuchen Sie es in einem Moment erneut." },
      { status: 503, headers: { "Retry-After": "3" } },
    );
  }
  if (!loaded) {
    return NextResponse.json({ error: "Für dieses Konto gibt es keinen passenden Kauf." }, { status: 403 });
  }
  const allowed = kind === "addon" ? loaded.access.canBecomeMember : loaded.access.canReactivate;
  if (!allowed) {
    return NextResponse.json(
      {
        error:
          kind === "addon"
            ? "Das Jahrespaket ist für dieses Konto gerade nicht buchbar."
            : "Eine Reaktivierung ist für dieses Konto gerade nicht nötig.",
      },
      { status: 409 },
    );
  }
  try {
    const session = await createCheckoutSession({
      email: sessionEmail,
      company: "",
      customerId: loaded.row.stripeCustomerId || (await reusableCustomerId(sessionEmail)),
      route: CHECKOUT_SESSION_ROUTE,
      ...(attribution ? { attribution } : {}),
      plan: { kind, member: true, firstPurchasedAt: loaded.row.purchasedAt },
    });
    return NextResponse.json(session);
  } catch (error) {
    logError("[checkout] Konto-Kauf neues Modell", error);
    return NextResponse.json({ error: "Checkout konnte nicht gestartet werden." }, { status: 500 });
  }
}
