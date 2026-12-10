import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { LoginForm } from "@/app/login/login-form";
import { LoginCodeForm } from "@/app/login/login-code-form";
import { getSessionEmail, magicLinkState, safeNextPath } from "@/lib/auth";
import {
  EXPIRED_LINK_DRAFT_LEAD,
  EXPIRED_LINK_LEAD,
  OLD_LINK_LEAD,
  RENEW_LINK_LABEL,
  USED_LINK_ACCOUNT_LABEL,
  USED_LINK_LEAD,
  USED_LINK_NOT_SIGNED_IN,
  isOnboardingIntakeNext,
  maskEmailAddress,
  renewLinkHeading,
} from "@/lib/expired-onboarding-link";
import { firstQueryValue } from "@/lib/query";
import { RenewExpiredLinkButton } from "./renew-link-button";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Neuen Anmeldelink senden",
  robots: { index: false, follow: false },
};

/**
 * Abgelaufener, bereits verwendeter oder alter Anmeldelink. Kein Login.
 * Die Adresse geht nicht in den Browser: angezeigt wird nur die Maske,
 * der neue Link wird über den alten Token angefordert. Ohne lesbaren Token
 * gibt es ein E-Mail-Feld.
 */
export default async function ExpiredOnboardingLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; next?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(firstQueryValue(params.next));
  const token = firstQueryValue(params.token) ?? "";

  const sessionEmail = await getSessionEmail();
  if (sessionEmail) {
    redirect(next ?? "/account");
  }

  const link = await magicLinkState(token);
  if (link.state === "valid") {
    const verify = new URLSearchParams({ token });
    if (next) verify.set("next", next);
    redirect(`/auth/verify?${verify.toString()}`);
  }
  const lead =
    link.state === "used"
      ? USED_LINK_LEAD
      : isOnboardingIntakeNext(next)
        ? EXPIRED_LINK_DRAFT_LEAD
        : EXPIRED_LINK_LEAD;

  return (
    <>
      <SiteHeader backHref="/" backLabel="← Zur Startseite" />
      <main className="wrap page">
        <h1>{renewLinkHeading(link.state)}</h1>
        {link.state === "invalid" ? (
          <>
            <p className="lead">{OLD_LINK_LEAD}</p>
            <LoginForm next={next} submitLabel={RENEW_LINK_LABEL} />
          </>
        ) : (
          <>
            <p className="lead">{lead}</p>
            {link.state === "used" ? (
              <>
                <p>
                  <a className="btn" href="/account">
                    {USED_LINK_ACCOUNT_LABEL}
                  </a>
                </p>
                <p className="hint">{USED_LINK_NOT_SIGNED_IN}</p>
              </>
            ) : null}
            <RenewExpiredLinkButton renewToken={token} masked={maskEmailAddress(link.email)} next={next} />
            {link.state === "used" ? (
              <LoginCodeForm next={next} renewToken={token} maskedEmail={maskEmailAddress(link.email)} />
            ) : null}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
