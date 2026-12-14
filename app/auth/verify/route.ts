import { NextResponse } from "next/server";
import { buildVerifyInterstitial, VERIFY_INTERSTITIAL_HEADERS } from "@/lib/auth-verify-page";
import {
  authBrowserFamily,
  authCallIsScanner,
  classifyAuthUserAgent,
  type AuthBrowserFamily,
  type AuthUaClass,
} from "@/lib/auth-ua-class";
import {
  applySessionCookie,
  consumeMagicToken,
  magicLinkState,
  mayIssueSessionCookie,
  safeNextPath,
} from "@/lib/auth";
import { verifyPostIsSameOrigin } from "@/lib/auth-same-origin";
import { hadValidSession, recordConfirmedLogin } from "@/lib/login-complete";
import { recordLogin } from "@/lib/login-verlauf";
import { readMailLinkResendId } from "@/lib/mail-link-token-store";
import { recordAuthDailyCount, scheduleMeasureWrite } from "@/lib/measure-record";
import { queueLoginFailedAlert, queueLoginOkAlert, type LoginFailReason } from "@/lib/activity-alert";

export const runtime = "nodejs";

type VerifyResult = "ok_first" | "ok_repeat" | "expired" | "used" | "invalid" | "scanner_skip" | "confirm_page";
type VerifyMethod = "GET" | "HEAD" | "POST";

function pathOnly(value: string): string {
  try {
    return new URL(value, "http://safe.invalid").pathname || "/login";
  } catch {
    return "/login";
  }
}

function region(): string | null {
  return process.env.VERCEL_REGION?.trim() || null;
}

function logVerify(fields: {
  result: VerifyResult;
  method: VerifyMethod;
  uaClass: AuthUaClass;
  /** Ob beim Aufruf schon eine gültige Sitzung bestand. Nur ja oder nein. */
  hadSession: boolean;
  /** Eines von fünf festen Wörtern, nie die Zeichenkette. */
  browser: AuthBrowserFamily;
  target: string;
  region: string | null;
}): void {
  console.info("[auth] verify " + JSON.stringify(fields));
}

async function postedFields(request: Request): Promise<{ token: string; next: string | null }> {
  try {
    const form = await request.formData();
    const token = form.get("token");
    const next = form.get("next");
    return {
      token: typeof token === "string" ? token : "",
      next: typeof next === "string" ? next : null,
    };
  } catch {
    return { token: "", next: null };
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return handleAuthVerify(request, "GET");
}

export async function HEAD(request: Request): Promise<NextResponse> {
  return handleAuthVerify(request, "HEAD");
}

export async function POST(request: Request): Promise<NextResponse> {
  return handleAuthVerify(request, "POST");
}

function renewUrl(request: Request, token: string, next: string | null): URL {
  const renew = new URL("/auth/abgelaufen", request.url);
  if (token) renew.searchParams.set("token", token);
  if (next) renew.searchParams.set("next", next);
  return renew;
}

/**
 * GET zeigt immer nur die Bestätigungsseite („Jetzt anmelden“). Der Link wird
 * dabei weder verbraucht noch setzt er eine Sitzung, damit Link-Scanner
 * (z. B. Microsoft 365) ihn nicht entwerten. Login, Verbrauch und
 * Inhaber-Hinweis „Neues Konto“ passieren erst beim POST (Klick).
 */
async function handleAuthVerify(request: Request, method: VerifyMethod): Promise<NextResponse> {
  const url = new URL(request.url);
  const posted = method === "POST" ? await postedFields(request) : null;
  const token = posted ? posted.token : (url.searchParams.get("token") ?? "");
  const next = safeNextPath(posted ? posted.next : url.searchParams.get("next"));
  const userAgent = request.headers.get("user-agent");
  const uaClass = classifyAuthUserAgent(userAgent);
  const browser = authBrowserFamily(userAgent);
  const hadSession = await hadValidSession(request);
  const referrerHeader = request.headers.get("referer");
  const gobdTest = url.searchParams.get("gobd_test");
  let result: VerifyResult = "invalid";
  /** Nur für den internen Alarm; die Antwort ändert sich dadurch nie. */
  let alertEmail: string | null = null;
  let alertFail: LoginFailReason | null = null;
  let alertOk = false;
  let target = "/login";
  let response = NextResponse.redirect(new URL("/login", request.url));
  try {
    if (method === "POST" && !verifyPostIsSameOrigin(request)) {
      result = "invalid";
      target = "/login";
      response = NextResponse.redirect(new URL("/login", request.url));
      return response;
    }
    if (method !== "POST") {
      const scanner = authCallIsScanner({ method, uaClass });
      if (scanner) {
        scheduleMeasureWrite(() =>
          recordAuthDailyCount({
            metric: "verify_scanner",
            referrerHeader,
            gobdTest,
          }),
        );
      }
      if (method === "HEAD") {
        result = "scanner_skip";
        target = "/login";
        response = NextResponse.redirect(new URL("/login", request.url));
        return response;
      }
      const state = await magicLinkState(token);
      if (state.state === "valid") {
        result = scanner ? "scanner_skip" : "confirm_page";
        target = "/auth/verify";
        response = new NextResponse(buildVerifyInterstitial({ token, next }), {
          status: 200,
          headers: VERIFY_INTERSTITIAL_HEADERS,
        });
        return response;
      }
      result = state.state;
      if (!scanner) {
        alertFail = state.state === "expired" ? "abgelaufen" : state.state === "used" ? "benutzt" : "ungültig";
        alertEmail = state.state === "invalid" ? null : state.email;
      }
      target = "/auth/abgelaufen";
      response = NextResponse.redirect(renewUrl(request, state.state === "invalid" ? "" : token, next));
      return response;
    }
    scheduleMeasureWrite(() =>
      recordAuthDailyCount({
        metric: "verify_human",
        referrerHeader,
        gobdTest,
      }),
    );
    const consumed = await consumeMagicToken(token);
    const email = consumed.state === "valid" ? consumed.email : null;
    if (email && mayIssueSessionCookie({ channel: "magic", targetEmail: email })) {
      target = pathOnly(next ?? "/account");
      const redirect = NextResponse.redirect(new URL(next ?? "/account", request.url), 303);
      applySessionCookie(redirect, email);
      await recordLogin({ email, kind: "link" });
      response = redirect;
      result = await recordConfirmedLogin({
        email,
        referrerHeader,
        gobdTest: url.searchParams.get("gobd_test"),
        resendId: () => readMailLinkResendId(token),
      });
      alertOk = true;
      alertEmail = email;
      return response;
    }
    result = consumed.state === "valid" ? "invalid" : consumed.state;
    alertFail = consumed.state === "expired" ? "abgelaufen" : consumed.state === "used" ? "benutzt" : "ungültig";
    alertEmail = consumed.state === "expired" || consumed.state === "used" ? consumed.email : null;
    target = "/auth/abgelaufen";
    response = NextResponse.redirect(
      renewUrl(request, consumed.state === "expired" || consumed.state === "used" ? token : "", next),
      303,
    );
    return response;
  } finally {
    logVerify({ result, method, uaClass, hadSession, browser, target, region: region() });
    if (alertOk && alertEmail) queueLoginOkAlert({ email: alertEmail, via: "Link" });
    else if (alertFail) queueLoginFailedAlert({ email: alertEmail, via: "Link", reason: alertFail });
  }
}
