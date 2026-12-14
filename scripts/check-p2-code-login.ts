/**
 * P2 Punkt 1: Code-Login.
 * - 400 bei falschem und bei gesperrtem Code mit getrennten Texten, beide weisen auf den Link aus der Mail hin.
 * - 429 an den Stundengrenzen: Retry-After (Sekunden bis zur nächsten vollen Stunde) und Wartezeit im Text.
 * - Grenzen unverändert (8/h Adresse, 20/h IP, 30/h Prüfen).
 * - Ohne JS gilt weiter /login?error=...
 * Nur lokale Dateien, kein Netz, keine Mail.
 *
 *   npm run check:p2-code-login
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { createMagicToken } from "@/lib/auth";
import {
  LOGIN_CODE_EMAIL_HOURLY_CAP,
  LOGIN_CODE_MAX_ATTEMPTS,
  LOGIN_RATE_HOURLY_CAPS,
  loginRateRetryAfterSeconds,
  saveLoginCode,
} from "@/lib/login-code";
import {
  LOGIN_CODE_FAILED_NOTICE,
  LOGIN_CODE_LOCKED_NOTICE,
  loginCodeLimitedNotice,
  loginLinkLimitedNotice,
  loginWaitPhrase,
} from "@/lib/login-code-copy";
import { setMeasureClaimRootForTest } from "@/lib/measure-claim";
import { installMeasureSheetClientForTest, type MeasureSheetClient } from "@/lib/measure-store";
import { setMeasureVercelEnvForTest } from "@/lib/measure-test";
import { resetOwnerNoticeQueueForTest, setOwnerNoticeTestMode } from "@/lib/owner-notice";
import { POST as codePost } from "@/app/api/auth/code/route";
import { completeMagicLinkRequest } from "@/app/api/auth/magic-link/route";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const ORIGIN = "https://preview.example.test";
const RUN = randomBytes(4).toString("hex");
const BANNED = /fertig|reicht|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|bestseller/i;

function codeRequest(body: Record<string, unknown>, ip: string): Request {
  return new Request(new URL("/api/auth/code", ORIGIN), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: ORIGIN,
      "user-agent": "Mozilla/5.0 check",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

async function quiet<T>(work: () => Promise<T>): Promise<T> {
  const saved = { info: console.info, warn: console.warn, error: console.error };
  console.info = () => undefined;
  console.warn = () => undefined;
  console.error = () => undefined;
  try {
    return await work();
  } finally {
    console.info = saved.info;
    console.warn = saved.warn;
    console.error = saved.error;
  }
}

async function main(): Promise<void> {
  process.env.MAGIC_LINK_SECRET = "check-p2-code-login-magic";
  process.env.MEASURE_HMAC_SECRET = "check-p2-code-login-hmac";
  process.env.npm_lifecycle_event = "check:p2-code-login";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_REGION;
  const root = mkdtempSync(path.join(tmpdir(), "p2-code-login-"));
  mkdirSync(path.join(root, "claims"), { recursive: true });
  setMeasureClaimRootForTest(path.join(root, "claims"));
  setMeasureVercelEnvForTest("production");
  installMeasureSheetClientForTest({
    client: {
      async get() {
        return { data: { sheets: [{ properties: { title: "messluecken", sheetId: 1 } }] } };
      },
      async batchUpdate() {
        return { data: { replies: [] } };
      },
      async valuesGet() {
        return { data: { values: [["date", "metric", "n", "channel", "cohort"]] } };
      },
      async valuesAppend() {
        return { data: {} };
      },
    } as MeasureSheetClient,
    configured: true,
  });
  setOwnerNoticeTestMode(true);
  resetOwnerNoticeQueueForTest();

  // Grenzen unverändert.
  ok(
    LOGIN_RATE_HOURLY_CAPS.requestEmail === 8 && LOGIN_RATE_HOURLY_CAPS.requestIp === 20 && LOGIN_RATE_HOURLY_CAPS.codeIp === 30,
    "Grenzen unverändert: 8/h je Adresse, 20/h je IP, 30/h Prüfen je IP",
  );
  ok(LOGIN_CODE_EMAIL_HOURLY_CAP === 10 && LOGIN_CODE_MAX_ATTEMPTS === 5, "Grenzen unverändert: 10 Prüfungen/h je Adresse, 5 Versuche je Code");

  // Wartezeit: Sekunden bis zur nächsten vollen Stunde.
  const HOUR = 3600 * 1000;
  const base = Math.floor(Date.now() / HOUR) * HOUR;
  ok(loginRateRetryAfterSeconds(base) === 3600, "zu Beginn der Stunde: 3600 s");
  ok(loginRateRetryAfterSeconds(base + HOUR - 1) === 1, "eine Millisekunde vor Stundenende: 1 s");
  ok(loginRateRetryAfterSeconds(base + 25 * 60 * 1000) === 35 * 60, "25 Minuten nach Stundenbeginn: 2100 s");
  ok(loginRateRetryAfterSeconds(base + 30 * 1000) === 3570, "30 s nach Stundenbeginn: 3570 s");
  ok(loginWaitPhrase(45) === "etwa 45 Sekunden", "kurz: Sekunden");
  ok(loginWaitPhrase(90) === "etwa 90 Sekunden", "90 s bleibt Sekunden");
  ok(loginWaitPhrase(91) === "etwa 2 Minuten", "91 s: aufgerundet 2 Minuten");
  ok(loginWaitPhrase(2100) === "etwa 35 Minuten", "2100 s: 35 Minuten");
  ok(loginWaitPhrase(3600) === "etwa 60 Minuten", "3600 s: 60 Minuten");
  ok(loginCodeLimitedNotice(2100).includes("in etwa 35 Minuten erneut") && loginCodeLimitedNotice(2100).includes("Link aus der Mail"), "Code-429-Text nennt Wartezeit und den Link");
  ok(loginLinkLimitedNotice(2100) === "Zu viele Anfragen für einen Anmeldelink. Bitte versuchen Sie es in etwa 35 Minuten erneut.", "Link-429-Text nennt Wartezeit");

  // Getrennte Texte.
  ok(String(LOGIN_CODE_FAILED_NOTICE) !== String(LOGIN_CODE_LOCKED_NOTICE), "falsch und gesperrt haben getrennte Texte");
  ok(LOGIN_CODE_FAILED_NOTICE.includes("Link aus der Mail"), "Text „falsch“ weist auf den Link aus der Mail hin");
  ok(LOGIN_CODE_LOCKED_NOTICE.includes("Link aus der Mail"), "Text „gesperrt“ weist auf den Link aus der Mail hin");
  ok(LOGIN_CODE_LOCKED_NOTICE.includes("gesperrt"), "Text „gesperrt“ sagt, dass der Code gesperrt ist");
  for (const text of [LOGIN_CODE_FAILED_NOTICE, LOGIN_CODE_LOCKED_NOTICE, loginCodeLimitedNotice(2100), loginLinkLimitedNotice(2100)]) {
    ok(!BANNED.test(text) && !/\b(du|dein|deine|dir)\b/i.test(text), "Sie-Form, keine verbotenen Wörter: " + text.slice(0, 40));
  }

  // Route: falscher Code, dann gesperrt.
  const email = "p2.code." + RUN + "@firma.example";
  const ip = "198.19." + parseInt(RUN.slice(0, 2), 16) + "." + parseInt(RUN.slice(2, 4), 16);
  const token = (await createMagicToken(email)) ?? "";
  ok(Boolean(token), "Link erzeugt");
  await saveLoginCode({ email, code: "483920", linkToken: token });
  const errorOf = async (response: Response) => ((await response.json()) as { error: string }).error;
  for (let i = 0; i < LOGIN_CODE_MAX_ATTEMPTS; i += 1) {
    const res = await quiet(() => codePost(codeRequest({ email, code: "000000" }, ip)));
    ok(res.status === 400, "falscher Code " + (i + 1) + ": 400");
    ok((await errorOf(res)) === LOGIN_CODE_FAILED_NOTICE, "falscher Code " + (i + 1) + ": Text „falsch“");
  }
  const locked = await quiet(() => codePost(codeRequest({ email, code: "000000" }, ip)));
  ok(locked.status === 400 && (await errorOf(locked)) === LOGIN_CODE_LOCKED_NOTICE, "gesperrter Code: 400 mit Text „gesperrt“");
  const lockedRight = await quiet(() => codePost(codeRequest({ email, code: "483920" }, ip)));
  ok(lockedRight.status === 400 && (await errorOf(lockedRight)) === LOGIN_CODE_LOCKED_NOTICE, "auch der richtige Code bleibt gesperrt, gleicher Text");
  const unknown = await quiet(() => codePost(codeRequest({ email: "p2.unbekannt." + RUN + "@firma.example", code: "123456" }, ip)));
  ok(unknown.status === 400 && (await errorOf(unknown)) === LOGIN_CODE_FAILED_NOTICE, "unbekannte Adresse: Text „falsch“, verrät kein Konto");

  // 429: Stundengrenze je Adresse (10 Prüfungen) und je IP (30).
  const limitEmail = "p2.limit." + RUN + "@firma.example";
  const limitIp = "198.20." + parseInt(RUN.slice(2, 4), 16) + "." + parseInt(RUN.slice(0, 2), 16);
  let limited: Response | null = null;
  for (let i = 0; i < LOGIN_CODE_EMAIL_HOURLY_CAP + 3; i += 1) {
    const tokenL = (await createMagicToken(limitEmail)) ?? "";
    await saveLoginCode({ email: limitEmail, code: "123123", linkToken: tokenL });
    const res = await quiet(() => codePost(codeRequest({ email: limitEmail, code: "654321" }, limitIp)));
    if (res.status === 429) {
      limited = res;
      break;
    }
  }
  ok(limited !== null, "Grenze je Adresse erreicht: 429");
  const header = Number(limited!.headers.get("retry-after"));
  const limitedBody = (await limited!.json()) as { error: string; retryAfterSeconds: number };
  ok(Number.isInteger(header) && header >= 1 && header <= 3600, "Retry-After ist ganze Sekunden zwischen 1 und 3600: " + header);
  ok(limitedBody.retryAfterSeconds === header, "Body und Header nennen denselben Wert");
  ok(limitedBody.error === loginCodeLimitedNotice(header), "Text nennt die aus Retry-After abgeleitete Wartezeit");
  ok(/in etwa \d+ (Sekunden|Minuten) erneut/.test(limitedBody.error), "Text: „in etwa X Minuten/Sekunden erneut“");

  const ipEmail = "p2.ip." + RUN + "@firma.example";
  const ipOnly = "198.21." + parseInt(RUN.slice(0, 2), 16) + "." + parseInt(RUN.slice(2, 4), 16);
  let ipLimited: Response | null = null;
  for (let i = 0; i < LOGIN_RATE_HOURLY_CAPS.codeIp + 3; i += 1) {
    const res = await quiet(() => codePost(codeRequest({ email: "p2.ip." + i + "." + RUN + "@firma.example", code: "111111" }, ipOnly)));
    if (res.status === 429) {
      ipLimited = res;
      break;
    }
  }
  void ipEmail;
  ok(ipLimited !== null, "Grenze je IP erreicht: 429");
  ok(Number(ipLimited!.headers.get("retry-after")) >= 1, "IP-429 trägt Retry-After");
  ok(/in etwa \d+ (Sekunden|Minuten) erneut/.test(((await ipLimited!.json()) as { error: string }).error), "IP-429: Wartezeit im Text");

  // Magic-Link-429 (Anfordern).
  const linkRes = await completeMagicLinkRequest(
    { email: "p2.link." + RUN + "@firma.example" },
    {
      allowRequest: async () => false,
      deliver: async () => "sent",
      resolveOwner: async () => "",
    },
  );
  const linkHeader = Number(linkRes.headers.get("retry-after"));
  const linkBody = (await linkRes.json()) as { limited?: boolean; error: string; retryAfterSeconds: number };
  ok(linkRes.status === 429 && linkBody.limited === true, "Anfordern an der Stundengrenze: 429, limited");
  ok(linkHeader >= 1 && linkHeader <= 3600 && linkBody.retryAfterSeconds === linkHeader, "Anfordern: Retry-After gesetzt, Body gleich");
  ok(linkBody.error === loginLinkLimitedNotice(linkHeader), "Anfordern: Text nennt die Wartezeit");

  // Ohne JS: Formular-Post wird auf /login?error=limit umgeleitet, die Seite zeigt den Text.
  const magic = readFileSync("app/api/auth/magic-link/route.ts", "utf8");
  ok(magic.includes('loginReturnUrl(request, body.next, false, "limit")'), "ohne JS: Umleitung auf /login?error=limit bleibt");
  ok(magic.includes('limitUrl.searchParams.set("wait"'), "ohne JS: Wartezeit als wait=… angehängt");
  const page = readFileSync("app/login/page.tsx", "utf8");
  ok(page.includes('error === "limit"') && page.includes("LOGIN_LINK_LIMITED_NOTICE"), "Login-Seite zeigt error=limit auch ohne wait");
  ok(page.includes("loginLinkLimitedNotice(waitSeconds)"), "Login-Seite zeigt die Wartezeit, wenn wait=… vorliegt");
  ok(page.includes('error === "invalid"') && page.includes('error === "send"'), "übrige ?error=-Werte bleiben");
  const codeRoute = readFileSync("app/api/auth/code/route.ts", "utf8");
  ok(!codeRoute.includes("LOGIN_CODE_LIMITED_NOTICE"), "Code-Route nutzt keinen Text ohne Wartezeit mehr");

  console.log("check-p2-code-login: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
