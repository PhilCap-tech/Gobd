import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isRealLoginNavigation, queueMailClickAlert, validActivityRef } from "@/lib/activity-alert";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getSessionEmail, safeNextPath } from "@/lib/auth";
import { checkoutSessionGrant } from "@/lib/checkout-session-grant";
import {
  LOGIN_FOR_ANSWERS_COPY,
  loginClientFields,
  ownerEmailForLoginNext,
} from "@/lib/checkout-session";
import { firstQueryValue } from "@/lib/query";
import {
  findDocumentById,
  findLatestDocumentByStripeSessionId,
} from "@/lib/store";
import { resolveCheckoutSession } from "@/lib/stripe";
import { LOGIN_LINK_LIMITED_NOTICE, loginLinkLimitedNotice } from "@/lib/login-code-copy";
import { loginCooldownNotice } from "@/lib/login-cooldown-copy";
import { LoginCodeForm } from "./login-code-form";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Anmelden",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string | string[];
    next?: string | string[];
    sent?: string | string[];
    cooldown?: string | string[];
    wait?: string | string[];
    ref?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(firstQueryValue(params.next));
  // Mail-Klick: nur die Kennung aus dem Button der Kundenmail, ohne Cookie und ohne Identität.
  const ref = validActivityRef(firstQueryValue(params.ref));
  if (ref && isRealLoginNavigation(await headers())) queueMailClickAlert(ref);
  const email = await getSessionEmail();
  if (email) {
    redirect(next ?? "/account");
  }

  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const sent = Array.isArray(params.sent) ? params.sent[0] : params.sent;
  const cooldownRaw = firstQueryValue(params.cooldown) ?? "";
  const cooldownSeconds = /^\d{1,2}$/.test(cooldownRaw) ? Math.min(60, Number(cooldownRaw)) : 0;
  const waitRaw = firstQueryValue(params.wait) ?? "";
  const waitSeconds = /^\d{1,4}$/.test(waitRaw) ? Math.min(3600, Number(waitRaw)) : 0;
  const checkoutEmail = await ownerEmailForLoginNext(next, {
    findDocumentById,
    findLatestBySession: findLatestDocumentByStripeSessionId,
    resolveCheckout: resolveCheckoutSession,
    grantEmail: async (sessionId) => (await checkoutSessionGrant(sessionId))?.email ?? null,
  });
  const fields = loginClientFields({
    next,
    checkoutEmail,
    sessionEmail: null,
  });

  return (
    <>
      <SiteHeader backHref="/" backLabel="← Zur Startseite" />
      <main className="wrap page">
        <h1>Anmelden</h1>
        <p className="lead">
          {fields.explain
            ? LOGIN_FOR_ANSWERS_COPY
            : "Geben Sie Ihre E-Mail-Adresse ein. Sie erhalten einen Anmeldelink, ein Passwort brauchen Sie nicht."}
        </p>
        {error === "invalid" && (
          <p className="error">
            Dieser Anmeldelink lässt sich nicht mehr verwenden. Fordern Sie hier einfach einen neuen an.
          </p>
        )}
        {error === "limit" && (
          <p className="error">{waitSeconds > 0 ? loginLinkLimitedNotice(waitSeconds) : LOGIN_LINK_LIMITED_NOTICE}</p>
        )}
        {error === "send" && (
          <p className="error">
            Der Anmeldelink konnte gerade nicht gesendet werden. Bitte versuchen Sie es später erneut.
          </p>
        )}
        {cooldownSeconds > 0 ? <p className="banner">{loginCooldownNotice(cooldownSeconds)}</p> : null}
        <LoginForm
          next={next}
          refId={ref}
          maskedEmail={fields.masked}
          resolveOwner={fields.resolveOwner}
          initialSent={sent === "1"}
        />
        <LoginCodeForm next={next} resolveOwner={fields.resolveOwner} maskedEmail={fields.masked} />
      </main>
      <SiteFooter />
    </>
  );
}
