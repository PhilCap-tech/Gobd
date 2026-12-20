import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  AccountBillingStatus,
  AccountInvoiceList,
} from "@/components/account-billing";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getSessionEmail, loginPath } from "@/lib/auth";
import { isCompAccessEmail } from "@/lib/comp-access";
import { isStripeSecretConfigured } from "@/lib/env";
import { lifecycleNotice } from "@/lib/kuendigung";
import { listLifecycleByEmail } from "@/lib/kuendigung-store";
import { firstQueryValue } from "@/lib/query";
import { entityOptions } from "@/lib/customer-entity-option";
import {
  isContributorBillingForbidden,
  persistLinkedStripeCustomerId,
  resolveStripeCustomerForEmail,
} from "@/lib/store";
import {
  loadCustomerBilling,
  portalStatusCopy,
  portalStatusFromQuery,
} from "@/lib/stripe";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Abo & Rechnungen",
  robots: { index: false, follow: false },
};

export default async function AccountBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string | string[]; entity_id?: string | string[] }>;
}) {
  const email = await getSessionEmail();
  if (!email) {
    redirect(loginPath("/account/billing"));
  }
  const compAccess = isCompAccessEmail(email);

  const params = await searchParams;
  const requestedEntityId = firstQueryValue(params.entity_id)?.trim() ?? "";
  if (requestedEntityId && (await isContributorBillingForbidden(email, requestedEntityId))) {
    redirect("/account");
  }
  const portalStatus = portalStatusFromQuery(firstQueryValue(params.portal));
  const portalCopy = portalStatus ? portalStatusCopy(portalStatus) : null;

  const stripeReady = isStripeSecretConfigured();
  let resolved: Awaited<ReturnType<typeof resolveStripeCustomerForEmail>> = {
    customerId: null,
    lookupFailed: false,
  };
  let billing: Awaited<ReturnType<typeof loadCustomerBilling>> = {
    subscriptionStatus: "none",
    invoices: [],
    lookupFailed: false,
    customerMissing: true,
    resolvedCustomerId: "",
  };
  try {
    resolved = compAccess
      ? { customerId: null, lookupFailed: false }
      : await resolveStripeCustomerForEmail(email, entityOptions(params.entity_id));
    billing =
      stripeReady && resolved.customerId
        ? await loadCustomerBilling(resolved.customerId, { email })
        : {
            subscriptionStatus: "none",
            invoices: [],
            lookupFailed: resolved.lookupFailed,
            customerMissing: !resolved.customerId,
            resolvedCustomerId: "",
          };
    if (
      billing.resolvedCustomerId &&
      billing.resolvedCustomerId !== resolved.customerId
    ) {
      await persistLinkedStripeCustomerId(email, billing.resolvedCustomerId);
    }
  } catch (error) {
    billing = { ...billing, lookupFailed: true };
    console.error(
      "[account] Abo nicht geladen",
      error instanceof Error ? error.name : "error",
    );
  }
  if (resolved.forbidden) {
    redirect("/account");
  }
  const hasCustomer =
    Boolean(billing.resolvedCustomerId || resolved.customerId) &&
    !billing.customerMissing;
  const lookupFailed = resolved.lookupFailed || billing.lookupFailed;
  const notice = lifecycleNotice(await listLifecycleByEmail(email));

  return (
    <>
      <SiteHeader backHref="/account" backLabel="← Zum Konto" />
      <main className="wrap page">
        <p className="kicker">Konto</p>
        <h1>Abo &amp; Rechnungen</h1>
        <p className="lead">{email}</p>

        {portalCopy && (
          <p
            className={portalCopy.tone === "ok" ? "banner ok" : "banner warn"}
            role="status"
          >
            {portalCopy.text}
          </p>
        )}

        <div className="billing-stack">
          <AccountBillingStatus
            status={billing.subscriptionStatus}
            stripeReady={stripeReady}
            hasCustomer={hasCustomer}
            lookupFailed={lookupFailed}
            notice={notice}
            compAccess={compAccess}
            entityId={firstQueryValue(params.entity_id) ?? ""}
          />
          <AccountInvoiceList
            invoices={billing.invoices}
            stripeReady={stripeReady}
            hasCustomer={hasCustomer}
            lookupFailed={lookupFailed}
            compAccess={compAccess}
          />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
