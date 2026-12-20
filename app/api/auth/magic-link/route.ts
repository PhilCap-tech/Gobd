import { NextResponse } from "next/server";
import { magicLinkState, safeNextPath } from "@/lib/auth";
import { checkoutSessionGrant } from "@/lib/checkout-session-grant";
import { ownerEmailForLoginNext } from "@/lib/checkout-session";
import {
  LOGIN_LINK_FAILED_NOTICE,
  LOGIN_LINK_GENERIC_OK,
  deliverLoginLinkReportingDuplicate,
  type LoginMailStatus,
} from "@/lib/login-mail";
import { loginMailLockRemainingSeconds } from "@/lib/mail-dedupe";
import { claimLoginRateSlot, loginRateRetryAfterSeconds, requestClientIp } from "@/lib/login-code";
import { queueLoginFailedAlert, queueLoginRequestedAlert } from "@/lib/activity-alert";
import { loginLinkLimitedNotice } from "@/lib/login-code-copy";
import { loginCooldownNotice } from "@/lib/login-cooldown-copy";
import {
  findDocumentById,
  findLatestDocumentByStripeSessionId,
} from "@/lib/store";
import { resolveCheckoutSession } from "@/lib/stripe";

export const runtime = "nodejs";

export async function completeMagicLinkRequest(
  body: { email?: string; next?: string; renewToken?: string; ref?: string },
  deps: {
    /** Stundengrenzen für Anfordern. false = Grenze erreicht. Ohne Angabe keine Grenze. */
    allowRequest?: (email: string) => Promise<boolean>;
    deliver: (email: string, next?: string | null) => Promise<LoginMailStatus | "duplicate">;
    resolveOwner: (next: string | null | undefined) => Promise<string>;
    /** Abgelaufener oder verwendeter Link → Adresse. Gültige oder fremde Tokens liefern "". */
    resolveRenew?: (token: string) => Promise<string>;
  },
): Promise<NextResponse> {
  const typed = body.email?.trim().toLowerCase() ?? "";
  const renewToken = typeof body.renewToken === "string" ? body.renewToken.trim() : "";
  const renewed = !typed && renewToken && deps.resolveRenew ? await deps.resolveRenew(renewToken) : "";
  const email = typed || renewed.trim().toLowerCase() || (await deps.resolveOwner(body.next)).trim().toLowerCase();
  if (!email || !email.includes("@") || /\s/.test(email)) {
    return NextResponse.json({ error: "Bitte eine gültige E-Mail angeben." }, { status: 400 });
  }

  if (deps.allowRequest && !(await deps.allowRequest(email))) {
    queueLoginFailedAlert({ email, via: "Anfordern", reason: "Rate-Limit" });
    // Gleiche Antwort für jede Adresse: die Grenze verrät nichts über ein Konto.
    const waitSeconds = loginRateRetryAfterSeconds();
    return NextResponse.json(
      { ok: false, limited: true, retryAfterSeconds: waitSeconds, error: loginLinkLimitedNotice(waitSeconds) },
      { status: 429, headers: { "Retry-After": String(waitSeconds) } },
    );
  }

  const status = await deps.deliver(email, body.next);
  queueLoginRequestedAlert({
    email,
    ref: body.ref,
    delivery: status === "sent" || status === "stub" ? "gesendet" : status === "duplicate" ? "Mailsperre (60 s)" : "fehlgeschlagen",
  });
  const retryAfterSeconds = status === "duplicate" ? await loginMailLockRemainingSeconds(email) : null;
  if (status === "failed") {
    return NextResponse.json(
      { ok: false, error: LOGIN_LINK_FAILED_NOTICE },
      { status: 503 },
    );
  }
  if (status === "duplicate" && retryAfterSeconds !== null) {
    // Keine Mail verschickt (60-s-Mailsperre). Die Sperre gilt je angefragter Adresse,
    // unabhängig davon, ob es dazu ein Konto gibt.
    return NextResponse.json(
      {
        ok: false,
        cooldown: true,
        retryAfterSeconds,
        message: loginCooldownNotice(retryAfterSeconds),
      },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
    );
  }

  return NextResponse.json({ ok: true, message: LOGIN_LINK_GENERIC_OK });
}

/** Nur abgelaufene oder bereits verwendete Anmeldelinks. Ein gültiger Link braucht keinen neuen. */
export async function renewEmailFromToken(token: string): Promise<string> {
  const link = await magicLinkState(token);
  return link.state === "expired" || link.state === "used" ? link.email : "";
}

async function resolveOwnerFromNext(next: string | null | undefined): Promise<string> {
  return ownerEmailForLoginNext(next, {
    findDocumentById,
    findLatestBySession: findLatestDocumentByStripeSessionId,
    resolveCheckout: resolveCheckoutSession,
    grantEmail: async (sessionId) => (await checkoutSessionGrant(sessionId))?.email ?? null,
  });
}

function loginReturnUrl(request: Request, next: string | undefined, sent: boolean, error = "send"): URL {
  const url = new URL("/login", request.url);
  const safe = safeNextPath(next);
  if (safe) url.searchParams.set("next", safe);
  url.searchParams.set(sent ? "sent" : "error", sent ? "1" : error);
  return url;
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  let body: { email?: string; next?: string; renewToken?: string; ref?: string };
  let formPost = false;
  if (contentType.includes("application/json")) {
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
    }
  } else {
    formPost = true;
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
    }
    const email = form.get("email");
    const next = form.get("next");
    const ref = form.get("ref");
    body = {
      email: typeof email === "string" ? email : "",
      next: typeof next === "string" ? next : "",
      ref: typeof ref === "string" ? ref : "",
    };
  }

  const ip = requestClientIp(request.headers);
  const response = await completeMagicLinkRequest(body, {
    allowRequest: async (address) =>
      (await claimLoginRateSlot("requestEmail", address)) && (await claimLoginRateSlot("requestIp", ip)),
    deliver: deliverLoginLinkReportingDuplicate,
    resolveOwner: resolveOwnerFromNext,
    resolveRenew: renewEmailFromToken,
  });
  if (!formPost) return response;
  if (response.status === 429) {
    const data = (await response.clone().json()) as { retryAfterSeconds?: number; limited?: boolean };
    if (data.limited) {
      const limitUrl = loginReturnUrl(request, body.next, false, "limit");
      if (data.retryAfterSeconds) limitUrl.searchParams.set("wait", String(data.retryAfterSeconds));
      return NextResponse.redirect(limitUrl, 303);
    }
    const url = loginReturnUrl(request, body.next, false);
    url.searchParams.delete("error");
    url.searchParams.set("cooldown", String(data.retryAfterSeconds ?? 60));
    return NextResponse.redirect(url, 303);
  }
  return NextResponse.redirect(loginReturnUrl(request, body.next, response.ok), 303);
}
