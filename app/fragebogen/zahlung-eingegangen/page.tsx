import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PurchaseConversion } from "@/components/purchase-conversion";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { LoginCodeForm } from "@/app/login/login-code-form";
import { LoginForm } from "@/app/login/login-form";
import { getSessionEmail } from "@/lib/auth";
import { deliverBuyerOnboarding } from "@/lib/buyer-onboarding";
import { checkoutSessionGrant, recordCheckoutSessionGrant } from "@/lib/checkout-session-grant";
import { GAST_CODE_ERNEUT, GAST_CODE_HINWEIS, gastZahlungText } from "@/lib/gast-kauf";
import { gastReturnStep } from "@/lib/gast-kauf-return";
import { firstQueryValue } from "@/lib/query";
import { resolveCheckoutSession } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Zahlung eingegangen",
  robots: { index: false, follow: false },
};

/** Rückkehr nach einem Gastkauf: Anmeldung mit dem Code aus der Bestellmail. */
export default async function GastZahlungPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string | string[] }>;
}) {
  const params = await searchParams;
  const step = await gastReturnStep(firstQueryValue(params.session_id) ?? "", await getSessionEmail(), {
    resolve: resolveCheckoutSession,
    grantEmail: async (id) => (await checkoutSessionGrant(id))?.email ?? null,
    recordGrant: async (id, email) => {
      await recordCheckoutSessionGrant({ sessionId: id, email });
    },
    deliver: deliverBuyerOnboarding,
  });
  if (step.kind === "redirect") redirect(step.to);
  return (
    <>
      <SiteHeader backHref="/" backLabel="← Zur Startseite" />
      <main className="wrap page">
        {step.purchaseSessionId ? (
          <PurchaseConversion
            sessionId={step.purchaseSessionId}
            valueEur={step.purchaseValueEur}
            product={step.product}
          />
        ) : null}
        <h1>Zahlung eingegangen</h1>
        <p className="lead">{gastZahlungText(step.email)}</p>
        <LoginCodeForm next={step.next} resolveOwner lead={GAST_CODE_HINWEIS} />
        <LoginForm next={step.next} resolveOwner submitLabel={GAST_CODE_ERNEUT} hidePasswordHint />
      </main>
      <SiteFooter />
    </>
  );
}
