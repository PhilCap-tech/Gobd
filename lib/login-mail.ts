import { magicLinkUrl } from "@/lib/auth";
import { isMailConfigured, magicLinkDevFallbackAllowed } from "@/lib/env";
import { newLoginCode, saveLoginCode } from "@/lib/login-code";
import { rememberMailLinkResendId } from "@/lib/mail-link-token-store";
import { recordAuthDailyCount, scheduleMeasureWrite } from "@/lib/measure-record";
import { sendMagicLinkMail } from "@/lib/ops";

/** Antwort der API, ohne zu verraten, ob die Adresse schon ein Konto hat. */
export const LOGIN_LINK_GENERIC_OK = "Wir haben Ihnen einen Anmeldelink per E-Mail geschickt.";

export const LOGIN_LINK_FAILED_NOTICE =
  "Der Anmeldelink konnte gerade nicht gesendet werden. Bitte versuchen Sie es später erneut.";

export function loginLinkSentNotice(email: string): string {
  const address = email.trim();
  return address
    ? `Wir haben Ihnen einen Anmeldelink an ${address} gesendet.`
    : "Wir haben Ihnen einen Anmeldelink gesendet.";
}

export function tokenFromMailUrl(url: string): string {
  try {
    return new URL(url).searchParams.get("token") ?? "";
  } catch {
    return "";
  }
}

/** Hängt die Resend-Kennung der gerade versendeten Kundenmail an deren Anmeldelink. */
export async function rememberMailedLoginResendId(
  magicLinkUrl: string | undefined,
  resendId: string | undefined,
): Promise<void> {
  const id = resendId?.trim() ?? "";
  const raw = magicLinkUrl?.trim() ?? "";
  if (!id || !raw) return;
  try {
    await rememberMailLinkResendId(tokenFromMailUrl(raw), id);
  } catch {
    // Der Versand ist schon erfolgt. Eine fehlende Kennung lässt den Hinweis ohne diese Zeile.
  }
}

/** Hinterlegt den Code der versendeten Mail. Fehlt er, bleibt der Link nutzbar. */
async function storeMailedLoginCode(
  email: string,
  code: string,
  magicLinkUrl: string,
): Promise<boolean> {
  try {
    const saved = await saveLoginCode({ email, code, linkToken: tokenFromMailUrl(magicLinkUrl) });
    if (!saved) console.error("[auth] Anmeldecode nicht gespeichert");
    return saved;
  } catch (error) {
    console.error(
      "[auth] Anmeldecode nicht gespeichert",
      error instanceof Error ? error.name : "error",
    );
    return false;
  }
}

export type LoginMailStatus = "sent" | "stub" | "failed";

export function loginMailState(
  mailStatus: string,
): LoginMailStatus | "unknown" {
  const match = /(?:^|,)login:(sent|failed|stub)(?:,|$)/.exec(mailStatus);
  if (!match) return "unknown";
  if (match[1] === "sent" || match[1] === "failed" || match[1] === "stub") {
    return match[1];
  }
  return "unknown";
}

export function readinessMailStatus(pdf: string, login: LoginMailStatus): string {
  return `pdf:${pdf},login:${login}`;
}

/**
 * Schickt den Anmeldelink per Mail. Der Link steht nie in der Rückgabe.
 * Ohne Resend nur im lokalen Server-Log, und nur wenn der Dev-Fallback offen ist.
 */
export async function deliverLoginLink(
  email: string,
  next?: string | null,
): Promise<LoginMailStatus> {
  const status = await deliverLoginLinkReportingDuplicate(email, next);
  return status === "duplicate" ? "sent" : status;
}

/**
 * Like deliverLoginLink, but a dedupe-window duplicate stays "duplicate":
 * no new mail went out, so the intake submit must not claim one did.
 */
export async function deliverLoginLinkReportingDuplicate(
  email: string,
  next?: string | null,
): Promise<LoginMailStatus | "duplicate"> {
  const address = email.trim().toLowerCase();
  if (!address || !address.includes("@")) return "failed";
  scheduleMeasureWrite(() => recordAuthDailyCount({ metric: "link_requested" }));

  if (!isMailConfigured()) {
    if (!magicLinkDevFallbackAllowed()) {
      console.error("[auth] Anmeldelink nicht konfiguriert");
      return "failed";
    }
    const url = await magicLinkUrl(address, next);
    if (!url) return "failed";
    const devCode = newLoginCode();
    const devSaved = await storeMailedLoginCode(address, devCode, url);
    console.info(
      "[auth] dev fallback Anmeldelink — nur Server-Log, nicht in der Response",
    );
    console.info(url);
    if (devSaved) console.info(`[auth] dev fallback Anmeldecode ${devCode}`);
    return "stub";
  }

  try {
    const url = await magicLinkUrl(address, next);
    if (!url) return "failed";
    const code = newLoginCode();
    const mail = await sendMagicLinkMail({ email: address, magicLinkUrl: url, code });
    await rememberMailedLoginResendId(url, mail.id);
    if (mail.duplicate) return "duplicate";
    if (mail.sent) {
      // Der Code gilt erst, wenn die Mail wirklich rausging. Ein Duplikat ersetzt nichts.
      await storeMailedLoginCode(address, code, url);
      return "sent";
    }
    console.error("[auth] Anmeldelink fehlgeschlagen", { stub: mail.stub });
    return "failed";
  } catch (error) {
    console.error(
      "[auth] Anmeldelink fehlgeschlagen",
      error instanceof Error ? error.name : "error",
    );
    return "failed";
  }
}
