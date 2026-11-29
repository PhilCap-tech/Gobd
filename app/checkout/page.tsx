import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FRAGEBOGEN_PATH } from "@/lib/fragebogen";
import { JsonLd } from "@/components/json-ld";
import { RefreshStoredView } from "@/components/refresh-stored-view";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getSessionEmail } from "@/lib/auth";
import { compCheckoutRedirect, isCompAccessEmail } from "@/lib/comp-access";
import { ds24CheckoutRedirect } from "@/lib/digistore24-access";
import { entityChoices, MAX_ENTITIES_PER_ACCOUNT } from "@/lib/entities";
import { isStripeConfigured, isStripeTestMode } from "@/lib/env";
import { firstQueryValue } from "@/lib/query";
import { getOwnedEntity, listEntitiesByEmail } from "@/lib/store";
import { ALL_AREAS_LINE, INTAKE_EFFORT_LINE, PRICE_MICRO } from "@/lib/offer-copy";
import {
  coveredIntakePath,
  EXTRA_FIRM_NOTE,
  firmPosition,
  firmStartDecision,
  loadIncludedFirmCoverage,
} from "@/lib/subscription-coverage";
import { breadcrumbJsonLd, productOfferJsonLd } from "@/lib/jsonld";
import {
  MONTHLY_EUR,
  MONTHLY_GROSS_LABEL,
  SETUP_EUR,
  SETUP_GROSS_LABEL,
} from "@/lib/pricing";
import { intakeLoginFirstEnabled, isPricingV2, memberPreselected } from "@/lib/pricing-model";
import { memberFromPackage } from "@/lib/plan-checkout";
import {
  PLAN_ENTRY_PRICE_LINE,
  PLAN_MEMBER_PRICE_LINE,
  planPackageTextsV3,
} from "@/lib/plan-copy";
import { CheckoutForm } from "./checkout-form";
import { schnellversionOffered } from "@/lib/schnellversion-flag";
import { creditHintVisible } from "@/lib/schnellversion-credit";
import { anrechnungBis, listSvPurchases } from "@/lib/schnellversion-record";
import { formatSvDate } from "@/lib/schnellversion-copy";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dokumentation starten",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{
    entity_id?: string | string[];
    utm_campaign?: string | string[];
    paket?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const v2 = isPricingV2();
  const initialMember = memberFromPackage(firstQueryValue(params.paket), memberPreselected());
  const requestedEntityId = firstQueryValue(params.entity_id) ?? "";
  const email = await getSessionEmail();
  const compTarget =
    compCheckoutRedirect(email, requestedEntityId) ??
    (await ds24CheckoutRedirect(email, requestedEntityId));
  if (compTarget) redirect(compTarget);
  const partner = firstQueryValue(params.utm_campaign) === "steuerberater";
  // Neues Modell, Login zuerst: erst Fragebogen (kostenlos), Zahlung danach.
  if (intakeLoginFirstEnabled() && !partner && !requestedEntityId) redirect(FRAGEBOGEN_PATH);
  const entities = email ? await listEntitiesByEmail(email) : [];
  const owned =
    email && requestedEntityId ? await getOwnedEntity(requestedEntityId, email) : null;
  const sole = !requestedEntityId && entities.length === 1 ? entities[0] : undefined;
  const boundEntity = owned ?? sole ?? null;
  const initialEntityId = boundEntity?.entityId ?? "";
  let extraFirmNote = false;
  if (email && owned && !isCompAccessEmail(email)) {
    const coverage = await loadIncludedFirmCoverage(email);
    const position = firmPosition(entities, owned.entityId);
    const decision = firmStartDecision({
      sessionEmail: email,
      entityOwnerEmail: owned.userEmail,
      entityId: owned.entityId,
      firmPosition: position,
      coverage,
    });
    if (decision === "intake") {
      redirect(coveredIntakePath(owned.entityId));
    }
    // v2 (R1 neu): weitere Firma wird im Konto gebucht, kein neuer Einstieg.
    if (decision === "add_firm") redirect("/account#firmen");
    extraFirmNote = !coverage.planFirms && position > MAX_ENTITIES_PER_ACCOUNT;
  }

  const checkoutCompany = boundEntity?.name ?? "";
  const credit = email && checkoutCompany && schnellversionOffered()
    ? (await listSvPurchases(email)).find((row) => creditHintVisible(row, checkoutCompany, new Date()))
    : undefined;

  return (
    <>
      <JsonLd data={productOfferJsonLd()} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Startseite", path: "/" },
          { name: "Dokumentation starten", path: "/checkout" },
        ])}
      />
      <SiteHeader
        backHref={partner ? "/steuerberater" : undefined}
        backLabel={partner ? "← Zurück für Steuerberater" : undefined}
        crumbs={
          partner
            ? undefined
            : [
                { name: "Startseite", href: "/" },
                { name: "Dokumentation starten" },
              ]
        }
      />
      <main className="wrap page">
        <h1>{partner ? "Partner-Pilot starten" : "Dokumentation starten"}</h1>
        <p className="lead">
          {v2 ? (
            <>
              {partner ? (
                // Partner (Aktionscode): gleiches Modell, gleiche Listenpreise; Wortlaut Legal (Z. 96–99). Codes gelten weiter (R6).
                `Listenpreis: ${PLAN_ENTRY_PRICE_LINE}, optional Jahrespaket ${PLAN_MEMBER_PRICE_LINE}. Den Aktionscode lösen Sie im Checkout ein. Danach der Fragenkatalog.`
              ) : (
                <>
                  {PLAN_ENTRY_PRICE_LINE}, optional Jahrespaket {PLAN_MEMBER_PRICE_LINE}.{" "}
                  {ALL_AREAS_LINE}
                </>
              )}
            </>
          ) : partner ? (
            <>
              Listenpreis: {SETUP_EUR}&nbsp;€ netto ({SETUP_GROSS_LABEL}&nbsp;€
              brutto) Einrichtung plus {MONTHLY_EUR}&nbsp;€ netto (
              {MONTHLY_GROSS_LABEL}&nbsp;€ brutto) pro Monat, inkl. 19 % USt.
              Den Aktionscode lösen Sie im Checkout ein. Danach der Fragenkatalog.
            </>
          ) : (
            <>
              {PRICE_MICRO} {ALL_AREAS_LINE}
            </>
          )}
        </p>
        <p className="prose">{INTAKE_EFFORT_LINE}</p>
        {extraFirmNote ? <p className="hint">{EXTRA_FIRM_NOTE}</p> : null}
        {credit ? (
          <p className="hint">
            Anrechnung der 49 € für {credit.company} bis zum {formatSvDate(anrechnungBis(credit.purchasedAt))}. Die
            Anrechnung gilt einmal für dieselbe Firma.
          </p>
        ) : null}
        <RefreshStoredView />
        <CheckoutForm
          key={email ?? "signed-out"}
          stripeReady={isStripeConfigured()}
          stripeTestMode={isStripeTestMode()}
          entities={entityChoices(entities)}
          initialEntityId={initialEntityId}
          initialCompany={boundEntity?.name ?? ""}
          initialEmail={email ?? ""}
          audience={partner ? "steuerberater" : "kunde"}
          showIncludedFirmNote={!extraFirmNote}
          {...(v2
            ? {
                planOffer: {
                  initialPackage: initialMember ? ("mitglied" as const) : ("einstieg" as const),
                  packageTexts: planPackageTextsV3(),
                },
              }
            : {})}
        />
      </main>
      <SiteFooter />
    </>
  );
}
