import { sessionEmailFromCookieHeader } from "@/lib/auth";
import { lookupMailDedupe } from "@/lib/mail-dedupe";
import { recordNewAccount } from "@/lib/measure-record";
import { ownerNoticeEmailHash, ownerNoticeMailKey, queueOwnerNotice } from "@/lib/owner-notice";

/**
 * Ob beim Öffnen des Links oder Eingeben des Codes schon eine gültige
 * Sitzung bestand. Nur ein Ja/Nein, keine Adresse.
 */
export async function hadValidSession(request: Request): Promise<boolean> {
  return (await sessionEmailFromCookieHeader(request.headers.get("cookie"))) !== null;
}

/**
 * Nach bestätigtem Login (Link per POST oder Code): Konto zählen und den
 * Inhaber-Hinweis „Neues Konto“ höchstens einmal anstoßen. Setzt kein Cookie.
 */
export async function recordConfirmedLogin(input: {
  email: string;
  referrerHeader: string | null;
  gobdTest: string | null;
  /** Wird nur beim ersten Login gelesen. */
  resendId?: () => Promise<string | null>;
}): Promise<"ok_first" | "ok_repeat"> {
  const login = await recordNewAccount({
    email: input.email,
    referrerHeader: input.referrerHeader,
    gobdTest: input.gobdTest,
  });
  const noticeKey = ownerNoticeMailKey("account", ownerNoticeEmailHash(input.email));
  const noticeAlready = login === "repeat" || (await lookupMailDedupe(noticeKey)) !== "free";
  if (noticeAlready) return "ok_repeat";
  const resendId = input.resendId ? await input.resendId() : null;
  queueOwnerNotice({
    kind: "account",
    id: ownerNoticeEmailHash(input.email),
    title: "Neues Konto / erste Anmeldung",
    email: input.email,
    ...(resendId ? { facts: [["Versandkennung", resendId] as [string, string]] } : {}),
  });
  return "ok_first";
}
