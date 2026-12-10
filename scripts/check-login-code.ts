/**
 * Anmeldecode (Dez 2026): Sechsstelliger Code in der Anmeldemail neben dem Link.
 * Einmal verwendbar und gemeinsam mit dem Link verbraucht, 24 Stunden gültig,
 * Versuchsgrenze, nur ein HMAC im Speicher. Seite „Link bereits verwendet“,
 * Satz zur Sitzung (30 Tage) in der Mail, Protokoll mit hadSession und Browserfamilie.
 * Nur Mocks und lokale Dateien, kein Netz, keine Mail.
 *
 *   npx tsx scripts/check-login-code.ts
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  consumeMagicToken,
  createMagicToken,
  createSessionToken,
  MAGIC_TTL_MS,
  magicLinkState,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  SESSION_TTL_MS,
} from "@/lib/auth";
import { authBrowserFamily } from "@/lib/auth-ua-class";
import { customerMailOrigin } from "@/lib/env";
import {
  USED_LINK_ACCOUNT_LABEL,
  USED_LINK_LEAD,
  USED_LINK_NOT_SIGNED_IN,
  RENEW_SENT_NOTICE,
} from "@/lib/expired-onboarding-link";
import { flushLeadNoticesForTests } from "@/lib/lead-notice";
import {
  consumeLoginCode,
  LOGIN_CODE_EMAIL_HOURLY_CAP,
  LOGIN_CODE_MAX_ATTEMPTS,
  newLoginCode,
  normalizeLoginCode,
  saveLoginCode,
} from "@/lib/login-code";
import {
  LOGIN_CODE_FAILED_NOTICE,
  LOGIN_CODE_HINT,
  LOGIN_CODE_LEAD,
  LOGIN_CODE_LIMITED_NOTICE,
  LOGIN_CODE_SENT_HINT,
  LOGIN_MAIL_CODE_NOTE,
  loginMailCodeParagraph,
  loginMailSessionSentence,
} from "@/lib/login-code-copy";
import { deliverLoginLinkReportingDuplicate, tokenFromMailUrl } from "@/lib/login-mail";
import { setMailDedupeTestHooks } from "@/lib/mail-dedupe";
import { getFileFallbackDir } from "@/lib/store";
import { setMeasureClaimRootForTest } from "@/lib/measure-claim";
import { installMeasureSheetClientForTest, type MeasureSheetClient } from "@/lib/measure-store";
import { setMeasureVercelEnvForTest } from "@/lib/measure-test";
import { buildMagicLinkMail } from "@/lib/ops";
import { ownerNoticesQueuedForTest, resetOwnerNoticeQueueForTest, setOwnerNoticeTestMode } from "@/lib/owner-notice";
import { POST as codePost } from "@/app/api/auth/code/route";
import { GET as verifyGet, POST as verifyPost } from "@/app/auth/verify/route";

const ORIGIN = "https://preview.example.test";
// Je Lauf eigene Adressen: Versuchsmarker liegen im lokalen Speicher.
const RUN = randomBytes(4).toString("hex");
const EMAIL = `person.code.${RUN}@firma.example`;
const OTHER = `person.zwei.${RUN}@firma.example`;
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const EDGE = `${CHROME} Edg/120.0.0.0`;
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0";
const SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15";
const OUTLOOK = "Mozilla/5.0 (compatible; MSIE 10.0; Windows NT 6.1; WOW64; Trident/6.0; Microsoft Outlook 16.0)";
const IP = "203.0.113.77";
const BANNED = /fertig|reicht|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|bestseller|minute/i;

function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string) => {
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(full);
    }
  };
  walk(dir);
  return out;
}

async function captureLogs<T>(work: () => Promise<T>): Promise<{ value: T; lines: string[] }> {
  const lines: string[] = [];
  const saved = { info: console.info, warn: console.warn, error: console.error, log: console.log };
  const push = (...args: unknown[]) => {
    lines.push(args.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(" "));
  };
  console.info = push;
  console.warn = push;
  console.error = push;
  console.log = push;
  try {
    return { value: await work(), lines };
  } finally {
    console.info = saved.info;
    console.warn = saved.warn;
    console.error = saved.error;
    console.log = saved.log;
  }
}

function codeRequest(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Request {
  return new Request(new URL("/api/auth/code", ORIGIN), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: ORIGIN,
      "user-agent": CHROME,
      "x-forwarded-for": IP,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function sessionSet(response: Response): boolean {
  return response.headers.getSetCookie().some((line) => line.startsWith(`${SESSION_COOKIE}=`));
}

function wrongCode(real: string): string {
  return real === "000000" ? "000001" : "000000";
}

async function main(): Promise<void> {
  process.env.MAGIC_LINK_SECRET = "check-login-code-magic";
  process.env.MEASURE_HMAC_SECRET = "check-login-code-hmac";
  process.env.npm_lifecycle_event = "check:login-code";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_REGION;

  const root = mkdtempSync(path.join(tmpdir(), "login-code-"));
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
  const sent: { to: string; subject: string; text: string; html: string }[] = [];
  setMailDedupeTestHooks({
    dir: path.join(root, "mail"),
    send: async (input) => {
      sent.push({ to: String(input.to), subject: input.subject, text: input.text ?? "", html: input.html ?? "" });
      return { stub: true, sent: true, id: `re_code_${sent.length}` };
    },
  });
  const storeDir = path.join(getFileFallbackDir(), "mail-link");

  try {
    // 1) Code-Form.
    for (let i = 0; i < 200; i += 1) assert.match(newLoginCode(), /^\d{6}$/, "code is six digits");
    assert.equal(normalizeLoginCode("123456"), "123456");
    assert.equal(normalizeLoginCode(" 123 456 "), "123456");
    assert.equal(normalizeLoginCode("123-456"), "123456");
    assert.equal(normalizeLoginCode("12345"), null);
    assert.equal(normalizeLoginCode("1234567"), null);
    assert.equal(normalizeLoginCode("12345a"), null);
    assert.equal(normalizeLoginCode(123456), null);
    assert.equal(normalizeLoginCode(null), null);

    // 2) Ein Code, ein Link: Code verbraucht auch den Link, und umgekehrt.
    const token = (await createMagicToken(EMAIL)) ?? "";
    assert.ok(token, "link issued");
    const url = `${ORIGIN}/auth/verify?token=${token}`;
    const code = "483920";
    assert.equal(await saveLoginCode({ email: EMAIL, code, linkToken: tokenFromMailUrl(url) }), true);
    const files = listFiles(storeDir);
    assert.ok(files.length >= 2, "link and code records exist");
    for (const file of files) {
      const body = readFileSync(file, "utf8");
      assert.equal(body.includes(code), false, "store never holds the code");
      assert.equal(body.toLowerCase().includes(OTHER), false);
      if (body.includes('"logincode"')) {
        assert.equal(body.includes(EMAIL), false, "code record holds no address");
        assert.match(body, /"mac":"[0-9a-f]{64}"/, "code record holds an HMAC");
      }
    }
    const before = listFiles(storeDir).length;
    assert.deepEqual(await consumeLoginCode({ email: OTHER, code }), { state: "invalid" }, "unknown address");
    assert.equal(listFiles(storeDir).length, before, "unknown address writes nothing");
    assert.deepEqual(await consumeLoginCode({ email: EMAIL, code: wrongCode(code) }), { state: "invalid" });
    assert.deepEqual(await consumeLoginCode({ email: EMAIL, code: "12ab56" }), { state: "invalid" });
    assert.equal((await magicLinkState(token)).state, "valid", "wrong code does not use the link");
    const ok = await consumeLoginCode({ email: ` ${EMAIL.toUpperCase()} `, code: "483 920" });
    assert.deepEqual(ok, { state: "ok", email: EMAIL });
    assert.equal((await magicLinkState(token)).state, "used", "code use consumes the link");
    assert.deepEqual(await consumeLoginCode({ email: EMAIL, code }), { state: "invalid" }, "code is single use");

    const token2 = (await createMagicToken(EMAIL)) ?? "";
    await saveLoginCode({ email: EMAIL, code: "111222", linkToken: token2 });
    assert.equal((await consumeMagicToken(token2)).state, "valid");
    assert.deepEqual(await consumeLoginCode({ email: EMAIL, code: "111222" }), { state: "invalid" }, "link use consumes the code");

    // 3) Ein neuer Code ersetzt den alten.
    const token3 = (await createMagicToken(EMAIL)) ?? "";
    await saveLoginCode({ email: EMAIL, code: "333444", linkToken: token3 });
    const token4 = (await createMagicToken(EMAIL)) ?? "";
    await saveLoginCode({ email: EMAIL, code: "555666", linkToken: token4 });
    assert.deepEqual(await consumeLoginCode({ email: EMAIL, code: "333444" }), { state: "invalid" }, "old code replaced");
    assert.deepEqual(await consumeLoginCode({ email: EMAIL, code: "555666" }), { state: "ok", email: EMAIL });

    // 4) Ablauf wie der Link: 24 Stunden.
    const now = Date.now();
    const token5 = (await createMagicToken(EMAIL, now)) ?? "";
    await saveLoginCode({ email: EMAIL, code: "777888", linkToken: token5, now });
    assert.deepEqual(
      await consumeLoginCode({ email: EMAIL, code: "777888", now: now + MAGIC_TTL_MS + 1 }),
      { state: "invalid" },
      "expired after 24 hours",
    );
    assert.deepEqual(
      await consumeLoginCode({ email: EMAIL, code: "777888", now: now + MAGIC_TTL_MS }),
      { state: "ok", email: EMAIL },
      "valid up to the same moment as the link",
    );

    // 5) Versuchsgrenze je Code: nach fünf Fehlversuchen hilft auch der richtige Code nicht mehr.
    const later = now + 3 * 60 * 60 * 1000;
    const token6 = (await createMagicToken(EMAIL, later)) ?? "";
    await saveLoginCode({ email: EMAIL, code: "246810", linkToken: token6, now: later });
    for (let i = 0; i < LOGIN_CODE_MAX_ATTEMPTS; i += 1) {
      assert.deepEqual(await consumeLoginCode({ email: EMAIL, code: "999999", now: later }), { state: "invalid" });
    }
    assert.deepEqual(
      await consumeLoginCode({ email: EMAIL, code: "246810", now: later }),
      { state: "invalid" },
      "attempt cap blocks the right code",
    );
    assert.equal((await magicLinkState(token6, later)).state, "valid", "link still works after code lock");

    // 6) Grenze je Adresse und Stunde.
    const much = later + 5 * 60 * 60 * 1000;
    let limited = false;
    for (let i = 0; i < LOGIN_CODE_EMAIL_HOURLY_CAP + 2 && !limited; i += 1) {
      const tokenN = (await createMagicToken(EMAIL, much)) ?? "";
      await saveLoginCode({ email: EMAIL, code: "135791", linkToken: tokenN, now: much });
      const res = await consumeLoginCode({ email: EMAIL, code: "000000", now: much });
      limited = res.state === "limited";
    }
    assert.ok(limited, "hourly cap per address reached");
    const next = much + 60 * 60 * 1000;
    const tokenNext = (await createMagicToken(EMAIL, next)) ?? "";
    await saveLoginCode({ email: EMAIL, code: "135791", linkToken: tokenNext, now: next });
    assert.deepEqual(await consumeLoginCode({ email: EMAIL, code: "135791", now: next }), { state: "ok", email: EMAIL }, "next hour starts fresh");

    // 7) Mail: Code, Satz zur Sitzung, keine verbotenen Wörter.
    const origin = customerMailOrigin();
    const mail = buildMagicLinkMail({ magicLinkUrl: url, code: "820164" });
    const sessionSentence = loginMailSessionSentence(`${origin}/account`);
    assert.equal(
      sessionSentence,
      `Nach der Anmeldung bleiben Sie in diesem Browser 30 Tage angemeldet. Setzen Sie am besten ein Lesezeichen auf ${origin}/account, dann brauchen Sie die Mail nicht erneut zu öffnen.`,
    );
    for (const body of [mail.text, mail.html]) {
      assert.ok(body.includes("820164"), "mail has the code");
      assert.ok(body.includes(token), "mail still has the link");
      assert.ok(body.includes(loginMailCodeParagraph(`${origin}/login`).split(" ").slice(0, 6).join(" ")), "mail explains the code");
      assert.ok(body.includes(`${origin}/account`), "mail names /account");
      assert.ok(body.includes("30 Tage angemeldet"), "mail names the 30 days");
    }
    assert.ok(mail.text.includes(sessionSentence), "plain text has the sentence verbatim");
    assert.ok(mail.text.includes(LOGIN_MAIL_CODE_NOTE));
    const plain = buildMagicLinkMail({ magicLinkUrl: url });
    assert.equal(/\b\d{6}\b/.test(plain.text.replace(token, "")), false, "no code without code");
    assert.ok(plain.text.includes(sessionSentence), "session sentence also without code");
    for (const text of [
      mail.text,
      mail.subject,
      USED_LINK_LEAD,
      USED_LINK_ACCOUNT_LABEL,
      USED_LINK_NOT_SIGNED_IN,
      RENEW_SENT_NOTICE,
      LOGIN_CODE_LEAD,
      LOGIN_CODE_HINT,
      LOGIN_CODE_FAILED_NOTICE,
      LOGIN_CODE_LIMITED_NOTICE,
      LOGIN_CODE_SENT_HINT,
      LOGIN_MAIL_CODE_NOTE,
      sessionSentence,
    ]) {
      assert.equal(BANNED.test(text), false, `banned word in: ${text}`);
      assert.equal(/\b(du|dein|deine|dir)\b/i.test(text), false, `Sie-Form: ${text}`);
    }

    // 8) Versand: Code gilt erst nach echtem Versand, ein Duplikat ersetzt nichts.
    process.env.RESEND_API_KEY = "re_check_only";
    process.env.EMAIL_FROM = "check@example.test";
    const mailEmail = `person.versand.${RUN}@firma.example`;
    const first = (await captureLogs(() => deliverLoginLinkReportingDuplicate(mailEmail, "/fragebogen"))).value;
    assert.equal(first, "sent");
    const mailedCode = /\n(\d{6})\n/.exec(sent[0]?.text ?? "")?.[1] ?? "";
    assert.match(mailedCode, /^\d{6}$/, "mailed text holds the code on its own line");
    const second = (await captureLogs(() => deliverLoginLinkReportingDuplicate(mailEmail, "/fragebogen"))).value;
    assert.equal(second, "duplicate", "second request inside the window is a duplicate");
    assert.equal(sent.length, 1, "duplicate sends no second mail");
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;

    // 9) Route: Anmeldung per Code, Sitzung, Protokoll.
    const wrongRes = await captureLogs(() =>
      codePost(codeRequest({ email: mailEmail, code: wrongCode(mailedCode) })),
    );
    assert.equal(wrongRes.value.status, 400);
    assert.equal(sessionSet(wrongRes.value), false);
    assert.equal(((await wrongRes.value.json()) as { error: string }).error, LOGIN_CODE_FAILED_NOTICE);
    const cross = await captureLogs(() =>
      codePost(codeRequest({ email: mailEmail, code: mailedCode }, { origin: "https://evil.example" })),
    );
    assert.equal(cross.value.status, 400, "cross-origin refused");
    assert.equal(sessionSet(cross.value), false);

    const good = await captureLogs(() =>
      codePost(
        codeRequest(
          { email: mailEmail, code: mailedCode, next: "/fragebogen" },
          { cookie: `${SESSION_COOKIE}=${createSessionToken("person.alt@firma.example")}`, "user-agent": EDGE },
        ),
      ),
    );
    assert.equal(good.value.status, 200);
    assert.ok(sessionSet(good.value), "code login sets the session");
    const goodBody = (await good.value.json()) as { ok: boolean; redirect: string };
    assert.equal(goodBody.redirect, "/fragebogen");
    const cookieLine = good.value.headers.getSetCookie().find((line) => line.startsWith(`${SESSION_COOKIE}=`)) ?? "";
    assert.ok(/HttpOnly/i.test(cookieLine) && /SameSite=lax/i.test(cookieLine), "session cookie flags");
    assert.ok(cookieLine.includes(`Max-Age=${SESSION_MAX_AGE_SECONDS}`), "30-day cookie");
    const codeLog = good.lines.filter((line) => line.startsWith("[auth] code "));
    assert.equal(codeLog.length, 1, "one code log line");
    const fields = JSON.parse(codeLog[0].slice("[auth] code ".length)) as Record<string, unknown>;
    assert.deepEqual(Object.keys(fields).sort(), ["browser", "hadSession", "region", "result"]);
    assert.equal(fields.hadSession, true, "existing session logged");
    assert.equal(fields.browser, "Edge");
    assert.ok(fields.result === "ok_first" || fields.result === "ok_repeat");
    for (const line of good.lines) {
      for (const secret of [mailEmail, mailedCode, IP, EDGE, CHROME, "re_code_"]) {
        assert.equal(line.includes(secret), false, `log leaks ${secret.slice(0, 6)}`);
      }
    }
    const again = await captureLogs(() => codePost(codeRequest({ email: mailEmail, code: mailedCode })));
    assert.equal(again.value.status, 400, "used code does not sign in a second time");
    const againFields = JSON.parse(
      (again.lines.find((line) => line.startsWith("[auth] code ")) ?? "[auth] code {}").slice("[auth] code ".length),
    ) as Record<string, unknown>;
    assert.equal(againFields.hadSession, false, "no session logged as false");
    assert.equal(againFields.browser, "Chrome");

    // Rate-Limit-Antwort.
    const limitEmail = `person.limit.${RUN}@firma.example`;
    let status = 0;
    for (let i = 0; i < LOGIN_CODE_EMAIL_HOURLY_CAP + 3; i += 1) {
      const tokenL = (await createMagicToken(limitEmail)) ?? "";
      await saveLoginCode({ email: limitEmail, code: "123123", linkToken: tokenL });
      const res = (await captureLogs(() => codePost(codeRequest({ email: limitEmail, code: "654321" })))).value;
      status = res.status;
      if (status === 429) break;
    }
    assert.equal(status, 429, "route answers 429 at the hourly cap");

    // 10) Verify-Protokoll: hadSession und Browserfamilie, nie die Zeichenkette.
    const vToken = (await createMagicToken(OTHER)) ?? "";
    const vSessionCookie = `${SESSION_COOKIE}=${createSessionToken("person.alt@firma.example")}`;
    const getWith = (headers: Record<string, string>) =>
      captureLogs(() =>
        verifyGet(
          new Request(`${ORIGIN}/auth/verify?token=${vToken}`, {
            headers: { "x-forwarded-for": IP, ...headers },
          }),
        ),
      );
    const g1 = await getWith({ "user-agent": FIREFOX });
    const g2 = await getWith({ "user-agent": SAFARI, cookie: vSessionCookie });
    const verifyFields = (lines: string[]) =>
      JSON.parse((lines.find((line) => line.includes("[auth] verify")) ?? "").split("[auth] verify ")[1]) as Record<string, unknown>;
    assert.equal(verifyFields(g1.lines).hadSession, false);
    assert.equal(verifyFields(g1.lines).browser, "Firefox");
    assert.equal(verifyFields(g2.lines).hadSession, true);
    assert.equal(verifyFields(g2.lines).browser, "Safari");
    const g3 = await getWith({ "user-agent": OUTLOOK });
    assert.equal(verifyFields(g3.lines).browser, "Other", "scanner is Other");
    const revokedCookie = `${SESSION_COOKIE}=garbage.value`;
    const g4 = await getWith({ "user-agent": CHROME, cookie: revokedCookie });
    assert.equal(verifyFields(g4.lines).hadSession, false, "invalid cookie is no session");
    const p1 = await captureLogs(() =>
      verifyPost(
        new Request(new URL("/auth/verify", ORIGIN), {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            origin: ORIGIN,
            "user-agent": CHROME,
            "x-forwarded-for": IP,
          },
          body: new URLSearchParams({ token: vToken, next: "/account" }),
        }),
      ),
    );
    assert.equal(p1.value.status, 303);
    assert.ok(sessionSet(p1.value));
    await flushLeadNoticesForTests();
    assert.equal(verifyFields(p1.lines).browser, "Chrome");
    assert.equal(verifyFields(p1.lines).hadSession, false);
    for (const line of [...g1.lines, ...g2.lines, ...g3.lines, ...p1.lines]) {
      for (const secret of [OTHER, vToken, IP, FIREFOX, SAFARI, CHROME, OUTLOOK, vSessionCookie.split("=")[1]]) {
        assert.equal(line.includes(secret), false, "verify log leaks nothing");
      }
    }
    assert.equal(ownerNoticesQueuedForTest() >= 1, true, "link login still queues the owner notice");

    // 11) Browserfamilie.
    assert.equal(authBrowserFamily(CHROME), "Chrome");
    assert.equal(authBrowserFamily(EDGE), "Edge");
    assert.equal(authBrowserFamily(FIREFOX), "Firefox");
    assert.equal(authBrowserFamily(SAFARI), "Safari");
    assert.equal(authBrowserFamily(`${CHROME} OPR/105.0.0.0`), "Other");
    assert.equal(authBrowserFamily("curl/8.0"), "Other");
    assert.equal(authBrowserFamily(OUTLOOK), "Other");
    assert.equal(authBrowserFamily(""), "Other");
    assert.equal(authBrowserFamily(null), "Other");
    assert.equal(
      authBrowserFamily("Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1"),
      "Chrome",
    );

    // 12) Sitzungsdauer, die der Mail-Satz nennt.
    assert.equal(SESSION_TTL_MS, 30 * 24 * 60 * 60 * 1000);
    assert.equal(SESSION_MAX_AGE_SECONDS, 30 * 24 * 60 * 60);

    // 12b) Andere Mails nennen dieselbe Gültigkeit des Anmeldelinks (24 Stunden), nicht 20 Minuten.
    assert.equal(MAGIC_TTL_MS, 24 * 60 * 60 * 1000);
    const ops = readFileSync("lib/ops.ts", "utf8");
    assert.equal(ops.includes("Magic Link, 20 Minuten gültig"), false, "ops.ts no longer says 20 minutes");
    assert.equal((ops.match(/Magic Link, 24 Stunden gültig/g) ?? []).length, 4, "four labels say 24 hours");

    // 13) Quellen: Seite „Link bereits verwendet“, Codefeld, Vergleich in konstanter Zeit.
    const page = readFileSync("app/auth/abgelaufen/page.tsx", "utf8");
    assert.ok(page.includes("USED_LINK_LEAD") && page.includes('href="/account"') && page.includes("USED_LINK_ACCOUNT_LABEL"), "used page: hint + account button");
    assert.ok(page.includes("RenewExpiredLinkButton") && page.includes("LoginCodeForm"), "used page: renew + code");
    assert.ok(USED_LINK_LEAD.includes("bereits verwendet") && USED_LINK_LEAD.includes("anderen Browserfenster") && USED_LINK_LEAD.includes("30 Tage"));
    const loginPage = readFileSync("app/login/page.tsx", "utf8");
    assert.ok(loginPage.includes("LoginCodeForm"), "login page offers the code");
    const codeLib = readFileSync("lib/login-code.ts", "utf8");
    assert.ok(codeLib.includes("timingSafeEqual") && codeLib.includes("createHmac"), "constant-time HMAC compare");
    assert.equal(/\bmac\b[^\n]*===|===[^\n]*\bmac\b/.test(codeLib), false, "no plain compare of the mac");
    const form = readFileSync("app/login/login-code-form.tsx", "utf8");
    assert.ok(form.includes('autoComplete="one-time-code"') && form.includes('inputMode="numeric"'));
  } finally {
    setOwnerNoticeTestMode(false);
    setMailDedupeTestHooks(null);
    setMeasureClaimRootForTest(null);
    setMeasureVercelEnvForTest(null);
    installMeasureSheetClientForTest(null);
    rmSync(root, { recursive: true, force: true });
  }
  console.log("check-login-code: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
