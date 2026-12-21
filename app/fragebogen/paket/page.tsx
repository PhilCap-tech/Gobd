import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { CheckoutForm } from "@/app/checkout/checkout-form";
import { getSessionEmail, loginPath } from "@/lib/auth";
import { entityChoices } from "@/lib/entities";
import { isStripeConfigured, isStripeTestMode } from "@/lib/env";
import {
  FRAGEBOGEN_DEFAULT_ENTITY,
  FRAGEBOGEN_PATH,
  PAKET_H1,
  PAKET_INTRO,
  fragebogenEntitiesForQuery,
  fragebogenHref,
} from "@/lib/fragebogen";
import { GAST_BEREITS_KUNDE } from "@/lib/gast-kauf";
import { GUEST_PACKAGE_LOGIN } from "@/lib/guest-start";
import { paketFirmaAusM01 } from "@/lib/einstieg-unbezahlt-copy";
import { loadIntakeDraft } from "@/lib/intake-draft";
import { emailDraftEntityId } from "@/lib/intake-draft-shared";
import { planPackageTextsV3 } from "@/lib/plan-copy";
import { intakeGuestStartEnabled, intakeLoginFirstEnabled, memberPreselected } from "@/lib/pricing-model";
import { firstQueryValue } from "@/lib/query";
import { memberFromPackage } from "@/lib/plan-checkout";
import { listEntitiesByEmail } from "@/lib/store";
import { schnellversionOffered } from "@/lib/schnellversion-flag";
import { creditHintVisible } from "@/lib/schnellversion-credit";
import { anrechnungBis, listSvPurchases } from "@/lib/schnellversion-record";
import { formatSvDate } from "@/lib/schnellversion-copy";
import { SV_ENTRY_LABEL } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Paket wählen",
  robots: { index: false, follow: false },
};

/** Paketwahl + Zahlung nach der letzten Frage (Login zuerst). */

function SchnellversionHinweis() {
  if (!schnellversionOffered()) return null;
  return (
    <p className="hint paket-schnell-hinweis">
      Nur eine sofort nutzbare Standard-Gliederung gesucht? Die{" "}
      <strong>Standardfassung (Schnellversion, {SV_ENTRY_LABEL} € netto einmalig)</strong>{" "}
      erhalten Sie nach ca. 6 Angaben:{" "}
      <a href="/schnellversion">Zur Schnellversion ({SV_ENTRY_LABEL} € netto)</a>.
    </p>
  );
}

export default async function PaketPage({
  searchParams,
}: {
  searchParams: Promise<{ draftKey?: string | string[]; entity_id?: string | string[]; paket?: string | string[] }>;
}) {
  if (!intakeLoginFirstEnabled()) redirect("/checkout");
  const params = await searchParams;
  const email = await getSessionEmail();
  if (!email && intakeGuestStartEnabled()) {
    return (
      <>
        <SiteHeader backHref={FRAGEBOGEN_PATH} backLabel="← Zum Fragebogen" />
        <main className="wrap page">
          <h1>{PAKET_H1}</h1>
          <p className="lead">{PAKET_INTRO}</p>
          <p className="hint">{GUEST_PACKAGE_LOGIN}</p>
          <p className="hint">
            <a href={loginPath(FRAGEBOGEN_PATH)}>{GAST_BEREITS_KUNDE}</a>
          </p>
          <CheckoutForm
            gast
            stripeReady={isStripeConfigured()}
            stripeTestMode={isStripeTestMode()}
            planOffer={{
              initialPackage: memberFromPackage(firstQueryValue(params.paket), memberPreselected())
                ? "mitglied"
                : "einstieg",
              packageTexts: planPackageTextsV3(),
            }}
            paketSeite
          />
          <SchnellversionHinweis />
        </main>
        <SiteFooter />
      </>
    );
  }
  if (!email) redirect(loginPath(FRAGEBOGEN_PATH));
  const draftKey = firstQueryValue(params.draftKey) ?? "";
  // Nur der eigene Login-Entwurf.
  if (!draftKey.startsWith(`email:${email.trim().toLowerCase()}:`)) redirect(FRAGEBOGEN_PATH);
  const entities = await listEntitiesByEmail(email);
  const requested = firstQueryValue(params.entity_id) ?? "";
  const keyEntity = emailDraftEntityId(draftKey);
  // Der Schlüssel entscheidet. `default` bleibt ungebunden und wird nicht
  // durch die erste Firma ersetzt. Eine fremde Id fällt sicher zurück.
  const pick = fragebogenEntitiesForQuery(
    entities,
    keyEntity === "" ? FRAGEBOGEN_DEFAULT_ENTITY : keyEntity || requested,
  );
  const bound = pick.entities[0];
  const checkoutCompany = bound?.name ?? "";
  const backHref = keyEntity === "" ? fragebogenHref(FRAGEBOGEN_DEFAULT_ENTITY) : fragebogenHref(pick.initialEntityId);
  const credit = checkoutCompany && schnellversionOffered()
    ? (await listSvPurchases(email)).find((row) => creditHintVisible(row, checkoutCompany, new Date()))
    : undefined;
  return (
    <>
      <SiteHeader backHref={backHref} backLabel="← Zum Fragebogen" />
      <main className="wrap page">
        <h1>{PAKET_H1}</h1>
        <p className="lead">{PAKET_INTRO}</p>
        {credit ? (
          <p className="hint">
            Anrechnung der 49 € für {credit.company} bis zum {formatSvDate(anrechnungBis(credit.purchasedAt))}. Die
            Anrechnung gilt einmal für dieselbe Firma.
          </p>
        ) : null}
        <CheckoutForm
          key={email}
          stripeReady={isStripeConfigured()}
          stripeTestMode={isStripeTestMode()}
          entities={entityChoices(pick.entities)}
          initialEntityId={pick.initialEntityId}
          initialCompany={paketFirmaAusM01((await loadIntakeDraft(draftKey).catch(() => null))?.answers, bound?.name ?? "")}
          initialEmail={email}
          draftKey={draftKey}
          paketSeite
          planOffer={{
            initialPackage: memberFromPackage(firstQueryValue(params.paket), memberPreselected())
              ? "mitglied"
              : "einstieg",
            packageTexts: planPackageTextsV3(),
          }}
        />
        <SchnellversionHinweis />
      </main>
      <SiteFooter />
    </>
  );
}
