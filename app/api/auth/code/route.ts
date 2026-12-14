import { NextResponse } from "next/server";
import { applySessionCookie, mayIssueSessionCookie, safeNextPath } from "@/lib/auth";
import { authBrowserFamily } from "@/lib/auth-ua-class";
import { verifyPostIsSameOrigin } from "@/lib/auth-same-origin";
import { checkoutSessionGrant } from "@/lib/checkout-session-grant";
import { ownerEmailForLoginNext } from "@/lib/checkout-session";
import {
  claimLoginRateSlot,
  consumeLoginCode,
  LOGIN_CODE_MAX_ATTEMPTS,
  loginRateRetryAfterSeconds,
  requestClientIp,
} from "@/lib/login-code";
import { queueLoginFailedAlert, queueLoginOkAlert } from "@/lib/activity-alert";
import { hadValidSession, recordConfirmedLogin } from "@/lib/login-complete";
import { recordLogin } from "@/lib/login-verlauf";
import { LOGIN_CODE_FAILED_NOTICE, LOGIN_CODE_LOCKED_NOTICE, loginCodeLimitedNotice } from "@/lib/login-code-copy";
import { renewEmailFromToken } from "@/app/api/auth/magic-link/route";
import { findDocumentById, findLatestDocumentByStripeSessionId } from "@/lib/store";
import { resolveCheckoutSession } from "@/lib/stripe";

export const runtime = "nodejs";

type CodeBody = { email?: string; renewToken?: string; next?: string; code?: string };
type CodeLogResult = "ok_first" | "ok_repeat" | "invalid" | "limited" | "bad_request" | "cross_origin";

function logCode(fields: {
  result: CodeLogResult;
  hadSession: boolean;
  browser: string;
  region: string | null;
}): void {
  console.info("[auth] code " + JSON.stringify(fields));
}

/** 429 an den Stundengrenzen: Retry-After bis zur nächsten vollen Stunde und die Wartezeit im Text. */
function limitedResponse(): NextResponse {
  const seconds = loginRateRetryAfterSeconds();
  return NextResponse.json(
    { ok: false, retryAfterSeconds: seconds, error: loginCodeLimitedNotice(seconds) },
    { status: 429, headers: { "Retry-After": String(seconds) } },
  );
}

async function resolveOwnerFromNext(next: string | null | undefined): Promise<string> {
  return ownerEmailForLoginNext(next, {
    findDocumentById,
    findLatestBySession: findLatestDocumentByStripeSessionId,
    resolveCheckout: resolveCheckoutSession,
    grantEmail: async (sessionId) => (await checkoutSessionGrant(sessionId))?.email ?? null,
  });
}

/**
 * Anmeldung mit dem sechsstelligen Code aus der Anmeldemail. Die Adresse
 * kommt getippt, über den alten Link (renewToken) oder aus dem Ziel (next),
 * wie beim Anfordern des Links. Jeder Fehler sieht gleich aus.
 */
export async function completeLoginCodeRequest(
  request: Request,
  body: CodeBody,
  deps: {
    resolveOwner: (next: string | null | undefined) => Promise<string>;
    resolveRenew: (token: string) => Promise<string>;
  },
): Promise<NextResponse> {
  const userAgent = request.headers.get("user-agent");
  const browser = authBrowserFamily(userAgent);
  const hadSession = await hadValidSession(request);
  const region = process.env.VERCEL_REGION?.trim() || null;
  let result: CodeLogResult = "invalid";
  try {
    if (!verifyPostIsSameOrigin(request)) {
      result = "cross_origin";
      return NextResponse.json({ ok: false, error: LOGIN_CODE_FAILED_NOTICE }, { status: 400 });
    }
    const typed = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const renewToken = typeof body.renewToken === "string" ? body.renewToken.trim() : "";
    const next = typeof body.next === "string" ? body.next : undefined;
    const email =
      typed ||
      (renewToken ? (await deps.resolveRenew(renewToken)).trim().toLowerCase() : "") ||
      (await deps.resolveOwner(next)).trim().toLowerCase();
    if (!email || !email.includes("@") || /\s/.test(email)) {
      result = "bad_request";
      return NextResponse.json({ ok: false, error: "Bitte eine gültige E-Mail angeben." }, { status: 400 });
    }
    if (!(await claimLoginRateSlot("codeIp", requestClientIp(request.headers)))) {
      result = "limited";
      queueLoginFailedAlert({ email, via: "Code", reason: "Rate-Limit" });
      return limitedResponse();
    }
    const checked = await consumeLoginCode({ email, code: body.code });
    if (checked.state === "limited") {
      result = "limited";
      queueLoginFailedAlert({ email, via: "Code", reason: "Rate-Limit" });
      return limitedResponse();
    }
    if (checked.state !== "ok" || !mayIssueSessionCookie({ channel: "magic", targetEmail: checked.email })) {
      result = "invalid";
      if (checked.state === "invalid") {
        const failure = checked;
        if (failure.reason === "falsch") {
          queueLoginFailedAlert({
            email,
            via: "Code",
            reason: "Code falsch",
            attempt: { n: failure.attempt ?? 0, max: LOGIN_CODE_MAX_ATTEMPTS },
          });
        } else if (failure.reason === "gesperrt") {
          queueLoginFailedAlert({ email, via: "Code", reason: "Code gesperrt" });
        } else if (failure.reason === "benutzt") {
          queueLoginFailedAlert({ email, via: "Code", reason: "benutzt" });
        } else if (failure.reason === "abgelaufen") {
          queueLoginFailedAlert({ email, via: "Code", reason: "abgelaufen" });
        } else {
          queueLoginFailedAlert({ email, via: "Code", reason: "ungültig" });
        }
      }
      // Getrennte Texte: gesperrter Code (Link aus der Mail geht weiter) und alles andere.
      const locked = checked.state === "invalid" && checked.reason === "gesperrt";
      return NextResponse.json(
        { ok: false, error: locked ? LOGIN_CODE_LOCKED_NOTICE : LOGIN_CODE_FAILED_NOTICE },
        { status: 400 },
      );
    }
    const response = NextResponse.json({ ok: true, redirect: safeNextPath(next) ?? "/account" });
    applySessionCookie(response, checked.email);
    await recordLogin({ email: checked.email, kind: "code" });
    result = await recordConfirmedLogin({
      email: checked.email,
      referrerHeader: null,
      gobdTest: null,
    });
    queueLoginOkAlert({ email: checked.email, via: "Code" });
    return response;
  } finally {
    logCode({ result, hadSession, browser, region });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: CodeBody;
  try {
    body = (await request.json()) as CodeBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Ungültige Anfrage" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "Ungültige Anfrage" }, { status: 400 });
  }
  return completeLoginCodeRequest(request, body, {
    resolveOwner: resolveOwnerFromNext,
    resolveRenew: renewEmailFromToken,
  });
}
