/**
 * Interne Alarm-Mails zur Anmeldung (Dez 2026): Mail-Klick per ref, Anmeldelink
 * angefordert, Anmeldung erfolgreich oder fehlgeschlagen (Link und Code).
 * Prüft Ausschluss der Testadressen, ACTIVITY_ALERT_TEST_ALLOW, ref-Format,
 * Entprellen, keine Kundeninhalte, Fehler im Alarm und die Stundengrenzen.
 * Nur Mocks und lokale Dateien, kein Netz, keine echte Mail.
 *
 *   npx tsx scripts/check-aktivitaets-alarme.ts
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomInt } from "node:crypto";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  ACTIVITY_REF_PATTERN,
  activityAlertAllowList,
  activityAlertDue,
  buildActivityAlertMail,
  isActivityTestEmail,
  isRealLoginNavigation,
  queueLoginFailedAlert,
  queueLoginOkAlert,
  queueLoginRequestedAlert,
  queueMailClickAlert,
  sendActivityAlert,
  setActivityAlertTestMode,
  validActivityRef,
} from "@/lib/activity-alert";
import { createMagicToken, createSessionToken, MAGIC_TTL_MS, SESSION_COOKIE } from "@/lib/auth";
import { flushLeadNoticesForTests } from "@/lib/lead-notice";
import {
  claimLoginRateSlot,
  LOGIN_CODE_MAX_ATTEMPTS,
  LOGIN_RATE_HOURLY_CAPS,
  saveLoginCode,
} from "@/lib/login-code";
import { tokenFromMailUrl } from "@/lib/login-mail";
import { setMailDedupeTestHooks } from "@/lib/mail-dedupe";
import { setMeasureClaimRootForTest } from "@/lib/measure-claim";
import { setMeasureVercelEnvForTest } from "@/lib/measure-test";
import { completeMagicLinkRequest } from "@/app/api/auth/magic-link/route";
import { POST as codePost } from "@/app/api/auth/code/route";
import { GET as verifyGet, POST as verifyPost } from "@/app/auth/verify/route";
import { CHECKOUT_NOTICE_TO } from "@/lib/checkout-notice";

// Eigener, leerer Speicher je Lauf: der Datei-Speicher für Anmeldelinks, Codes und
// Stundengrenzen liegt sonst im gemeinsamen Fallback (auf Vercel /tmp/gobd-data).
// Kein Blob: der Datei-Speicher gilt, solange kein Blob-Token gesetzt ist.
const STORE_ROOT = mkdtempSync(path.join(tmpdir(), "alarme-store-"));
process.env.VERCEL = "1";
process.env.TMPDIR = STORE_ROOT;

const ORIGIN = "https://preview.example.test";
const RUN = randomBytes(4).toString("hex");
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const OUTLOOK = "Mozilla/5.0 (compatible; MSIE 10.0; Windows NT 6.1; WOW64; Trident/6.0; Microsoft Outlook 16.0)";
const BANNED = /fertig|reicht|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|bestseller|minute/i;
const IP_BASE = `${randomInt(1, 255)}.${randomInt(0, 255)}`;
const ipFor = (n: number) => `198.${IP_BASE}.${n}`;
const REF_TAG = randomInt(0, 10000).toString().padStart(4, "0");
const REF = `km-czichos-${REF_TAG}`;
const REF2 = `${REF}-2`;

type Mail = { to: string; subject: string; text: string; html: string };

async function main(): Promise<void> {
  process.env.MAGIC_LINK_SECRET = "check-alarme-magic";
  process.env.MEASURE_HMAC_SECRET = "check-alarme-hmac";
  process.env.npm_lifecycle_event = "check:aktivitaets-alarme";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL_ENV;
  delete process.env.ACTIVITY_ALERT_TEST_ALLOW;

  const root = mkdtempSync(path.join(tmpdir(), "alarme-"));
  mkdirSync(path.join(root, "claims"), { recursive: true });
  setMeasureClaimRootForTest(path.join(root, "claims"));
  setMeasureVercelEnvForTest("production");
  const sent: Mail[] = [];
  let failSend = false;
  setMailDedupeTestHooks({
    dir: path.join(root, "mail"),
    send: async (input) => {
      if (failSend) throw new Error("provider down");
      sent.push({ to: String(input.to), subject: input.subject, text: input.text ?? "", html: input.html ?? "" });
      return { stub: true, sent: true, id: `re_alarm_${sent.length}` };
    },
  });
  setActivityAlertTestMode(true);
  const settle = async () => {
    await flushLeadNoticesForTests();
  };
  const take = (): Mail[] => sent.splice(0, sent.length);
  const real = `kunde.${RUN}@firma-beispiel.de`;

  try {
    // 1) ref-Format.
    assert.equal(ACTIVITY_REF_PATTERN.source, "^km-[a-z0-9]+-\\d{4}(-\\d+)?$");
    for (const ok of [REF, "km-abc123-0101-2", "km-x-9999"]) assert.equal(validActivityRef(ok), ok);
    for (const bad of ["", "km-czichos-141", "KM-czichos-1412", "km--1412", "km-czichos-1412-", "km-czichos-1412\n", "x km-a-1412", "km-a-1412?x=1", null, 5, undefined]) {
      assert.equal(validActivityRef(bad), "", `invalid ref: ${String(bad)}`);
    }

    // 2) Mail-Klick: Alarm mit ref und Zeit, entprellt je ref (10 Min), ungültig löst nichts aus.
    queueMailClickAlert(REF);
    queueMailClickAlert(REF);
    queueMailClickAlert(REF2);
    queueMailClickAlert("km-czichos-14");
    queueMailClickAlert(undefined);
    await settle();
    const clicks = take();
    assert.equal(clicks.length, 2, "one per ref, invalid ignored");
    // Die beiden Alarme laufen parallel, die Reihenfolge ist nicht festgelegt.
    clicks.sort((a, b) => a.subject.length - b.subject.length || a.subject.localeCompare(b.subject));
    assert.equal(clicks[0].to, CHECKOUT_NOTICE_TO);
    assert.equal(clicks[0].subject, `[GoBD] Mail-Link geklickt: ${REF}`);
    assert.ok(clicks[0].text.includes("ref: " + REF));
    assert.match(clicks[0].text, /Zeit \(Europe\/Berlin\): /);
    assert.equal(/E-Mail:/.test(clicks[0].text), false, "ref click carries no identity");

    // 3) Echte Navigation: HEAD (Accept */*), Prefetch und Scanner zählen nicht.
    const hdr = (h: Record<string, string>) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html,application/xhtml+xml", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" })), true);
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html" })), true, "older browsers without fetch metadata");
    assert.equal(isRealLoginNavigation(hdr({ accept: "*/*" })), false, "HEAD/curl");
    assert.equal(isRealLoginNavigation(hdr({})), false);
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html", "next-router-prefetch": "1" })), false);
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html", rsc: "1" })), false);
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html", purpose: "prefetch" })), false);
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html", "sec-purpose": "prefetch;prerender" })), false);
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html", "sec-fetch-mode": "cors" })), false);
    assert.equal(isRealLoginNavigation(hdr({ accept: "text/html", "sec-fetch-dest": "iframe" })), false);

    // 4) Testadressen ausgeschlossen, Allowlist hebt nur exakte Adressen auf.
    const tests = [
      "gobd-test@mail.grokbot.com",
      "gobd-test+abc@mail.grokbot.com",
      "delivered+x@resend.dev",
      "Delivered@Resend.dev",
      "a@example.com",
      "b@x.example.com",
      "c@firma.test",
      CHECKOUT_NOTICE_TO,
    ];
    for (const address of tests) {
      assert.equal(isActivityTestEmail(address), true, address);
      assert.equal(activityAlertDue(address), false, address);
    }
    assert.equal(activityAlertDue(real), true);
    assert.equal(activityAlertDue(""), true, "no address known");
    assert.equal(activityAlertDue("gobd-test@example-firma.de"), true, "other domain is a real account");
    queueLoginRequestedAlert({ email: "gobd-test+abc@mail.grokbot.com", delivery: "gesendet" });
    queueLoginOkAlert({ email: "delivered+q@resend.dev", via: "Link" });
    await settle();
    assert.equal(take().length, 0, "test addresses send nothing");
    assert.deepEqual(activityAlertAllowList(""), []);
    assert.deepEqual(activityAlertAllowList(" Gobd-Test+Live@mail.grokbot.com , ,kein-at"), ["gobd-test+live@mail.grokbot.com"]);
    process.env.ACTIVITY_ALERT_TEST_ALLOW = "gobd-test+live@mail.grokbot.com";
    assert.equal(activityAlertDue("gobd-test+live@mail.grokbot.com"), true, "allowed exact address");
    assert.equal(activityAlertDue("GOBD-TEST+LIVE@mail.grokbot.com"), true, "case-insensitive");
    assert.equal(activityAlertDue("gobd-test+other@mail.grokbot.com"), false, "no blanket switch");
    assert.equal(activityAlertDue("gobd-test@mail.grokbot.com"), false);
    queueLoginOkAlert({ email: "gobd-test+live@mail.grokbot.com", via: "Code" });
    await settle();
    assert.equal(take().length, 1, "allow-listed test address sends");
    delete process.env.ACTIVITY_ALERT_TEST_ALLOW;
    assert.equal(activityAlertDue("gobd-test+live@mail.grokbot.com"), false, "empty = no exception");

    // 5) Alarm-Arten, Entprellen, Inhalte.
    queueLoginRequestedAlert({ email: real, delivery: "gesendet", ref: REF });
    queueLoginRequestedAlert({ email: real, delivery: "gesendet" });
    queueLoginOkAlert({ email: real, via: "Link" });
    queueLoginFailedAlert({ email: real, via: "Code", reason: "Code falsch", attempt: { n: 2, max: 5 } });
    queueLoginFailedAlert({ email: real, via: "Code", reason: "Code falsch", attempt: { n: 3, max: 5 } });
    queueLoginFailedAlert({ email: real, via: "Code", reason: "Code gesperrt" });
    queueLoginFailedAlert({ email: null, via: "Anfordern", reason: "ungültig" });
    await settle();
    const kinds = take();
    assert.equal(kinds.length, 5, "request x1 (60 s), ok, wrong x1 (10 min), locked, invalid");
    const text = kinds.map((mail) => mail.text).join("\n---\n");
    assert.match(text, /Anmeldelink und Code angefordert/);
    assert.ok(text.includes("ref: " + REF));
    assert.match(text, /Anmeldung erfolgreich/);
    assert.match(text, /Versuch: 2\/5/);
    assert.match(text, /Grund: Code gesperrt/);
    assert.match(text, /Grund: ungültig/);
    for (const mail of kinds) {
      assert.equal(mail.to, CHECKOUT_NOTICE_TO);
      assert.equal(BANNED.test(mail.subject + mail.text), false, "no banned words");
      assert.equal(mail.html.includes("<script"), false);
    }
    const built = buildActivityAlertMail({
      kind: "login-failed",
      title: "Anmeldung <fehlgeschlagen>",
      email: " Kunde@Firma.de ",
      anchor: "x",
      windowMs: 1,
      facts: [["Grund", "a\nb"]],
    });
    assert.match(built.html, /&lt;fehlgeschlagen&gt;/);
    assert.equal(built.text.includes("\nb"), false, "newlines collapsed");
    assert.match(built.text, /E-Mail: kunde@firma\.de/);

    // 6) Fehler im Alarm: kein Wurf, Kundenanfrage läuft weiter.
    failSend = true;
    const alarmResult = await sendActivityAlert({ kind: "login-ok", title: "x", email: real + "x", anchor: "fail", windowMs: 1000 });
    assert.equal(alarmResult.sent, false);
    queueLoginOkAlert({ email: `b.${real}`, via: "Link" });
    await settle();
    const requested = await completeMagicLinkRequest(
      { email: `c.${real}`, ref: REF },
      { deliver: async () => "sent", resolveOwner: async () => "" },
    );
    await settle();
    assert.equal(requested.status, 200, "request survives a failing alert");
    failSend = false;
    take();

    // 7) Anfordern: Alarm, Stundengrenzen, gleiche Antwort für jede Adresse.
    const callIp = ipFor(1);
    const deliveries: string[] = [];
    const deps = {
      allowRequest: async (address: string) =>
        (await claimLoginRateSlot("requestEmail", address)) && (await claimLoginRateSlot("requestIp", callIp)),
      deliver: async (address: string) => {
        deliveries.push(address);
        return "sent" as const;
      },
      resolveOwner: async () => "",
    };
    const reqEmail = `anfrage.${RUN}@firma-beispiel.de`;
    const unknownEmail = `unbekannt.${RUN}@firma-beispiel.de`;
    for (let i = 0; i < LOGIN_RATE_HOURLY_CAPS.requestEmail; i += 1) {
      const response = await completeMagicLinkRequest({ email: reqEmail, ref: REF }, deps);
      assert.equal(response.status, 200);
    }
    await settle();
    const requestMails = take();
    assert.equal(requestMails.length, 1, "request alert debounced to one per 60 s");
    assert.ok(requestMails[0].text.includes("ref: " + REF));
    const limited = await completeMagicLinkRequest({ email: reqEmail }, deps);
    const limitedUnknown = await completeMagicLinkRequest({ email: unknownEmail }, {
      ...deps,
      allowRequest: async () => false,
    });
    assert.equal(limited.status, 429);
    assert.equal(limitedUnknown.status, 429);
    assert.deepEqual(await limited.json(), await limitedUnknown.json(), "limit answer is the same for any address");
    assert.equal(deliveries.length, LOGIN_RATE_HOURLY_CAPS.requestEmail, "nothing sent past the cap");
    await settle();
    const limitMails = take();
    assert.ok(limitMails.some((mail) => /Grund: Rate-Limit/.test(mail.text) && /Weg: Anfordern/.test(mail.text)));
    // IP-Grenze gilt über Adressen hinweg.
    let ipBlocked = 0;
    for (let i = 0; i < LOGIN_RATE_HOURLY_CAPS.requestIp + 3; i += 1) {
      const response = await completeMagicLinkRequest({ email: `ip${i}.${RUN}@firma-beispiel.de` }, deps);
      if (response.status === 429) ipBlocked += 1;
    }
    assert.ok(ipBlocked >= 3, "per-IP cap blocks later requests");
    await settle();
    take();

    // 8) Code-Route: falsch n/5, gesperrt, Rate-Limit je IP, Erfolg. Antworten bleiben gleich.
    const codeEmail = `code.${RUN}@firma-beispiel.de`;
    const linkToken = (await createMagicToken(codeEmail)) ?? "";
    assert.ok(linkToken);
    const linkUrl = `${ORIGIN}/auth/verify?token=${linkToken}`;
    await saveLoginCode({ email: codeEmail, code: "483920", linkToken: tokenFromMailUrl(linkUrl) });
    const codeCall = (code: string, ip: string, email = codeEmail) =>
      codePost(
        new Request(new URL("/api/auth/code", ORIGIN), {
          method: "POST",
          headers: { "content-type": "application/json", origin: ORIGIN, "user-agent": CHROME, "x-forwarded-for": ip },
          body: JSON.stringify({ email, code }),
        }),
      );
    const bodies: string[] = [];
    for (let i = 1; i <= LOGIN_CODE_MAX_ATTEMPTS; i += 1) {
      const response = await codeCall("000000", ipFor(2));
      assert.equal(response.status, 400);
      bodies.push(await response.text());
      await settle();
      const mails = take();
      assert.equal(mails.length, i === 1 ? 1 : 0, "wrong code: first attempt alerts, rest debounced");
      if (i === 1) assert.match(mails[0].text, /Grund: Code falsch/);
      if (i === 1) assert.match(mails[0].text, /Versuch: 1\/5/);
    }
    const lockedResponse = await codeCall("483920", ipFor(2));
    assert.equal(lockedResponse.status, 400, "locked even with the right code");
    bodies.push(await lockedResponse.text());
    await settle();
    const lockMails = take();
    assert.equal(lockMails.length, 1);
    assert.match(lockMails[0].text, /Grund: Code gesperrt/);
    const unknownCode = await codeCall("000000", ipFor(2), `nie.${RUN}@firma-beispiel.de`);
    assert.equal(await unknownCode.text(), bodies[0], "unknown address looks like a wrong code");
    await settle();
    const unknownMails = take();
    assert.equal(unknownMails.length, 1);
    assert.match(unknownMails[0].text, /Grund: ungültig/);
    // P2: ein gesperrter Code hat einen eigenen Text (Link aus der Mail); alle falschen Eingaben und die unbekannte Adresse sehen gleich aus.
    assert.equal(new Set(bodies.slice(0, LOGIN_CODE_MAX_ATTEMPTS)).size, 1, "all wrong codes look the same");
    assert.notEqual(bodies[LOGIN_CODE_MAX_ATTEMPTS], bodies[0], "a locked code has its own text");
    // Rate-Limit je IP.
    let limitedCode = 0;
    for (let i = 0; i < LOGIN_RATE_HOURLY_CAPS.codeIp + 3; i += 1) {
      const response = await codeCall("000000", ipFor(3), `rl${i}.${RUN}@firma-beispiel.de`);
      if (response.status === 429) limitedCode += 1;
    }
    assert.ok(limitedCode >= 3, "per-IP code cap");
    await settle();
    assert.ok(take().some((mail) => /Grund: Rate-Limit/.test(mail.text) && /Weg: Code/.test(mail.text)));
    // Erfolg per Code.
    const okEmail = `ok.${RUN}@firma-beispiel.de`;
    const okToken = (await createMagicToken(okEmail)) ?? "";
    await saveLoginCode({ email: okEmail, code: "123123", linkToken: okToken });
    const okResponse = await codeCall("123 123", ipFor(4), okEmail);
    assert.equal(okResponse.status, 200);
    await settle();
    const okMails = take();
    assert.ok(okMails.some((mail) => /Anmeldung erfolgreich/.test(mail.text) && /Weg: Code/.test(mail.text)));
    for (const mail of okMails) assert.equal(mail.text.includes("123123"), false, "no code in alarms");

    // 9) Link-Route: GET verbraucht nicht, Scanner und HEAD lösen nichts aus, POST verbraucht.
    const linkEmail = `link.${RUN}@firma-beispiel.de`;
    const lt = (await createMagicToken(linkEmail)) ?? "";
    const getVerify = (token: string, ua = CHROME) =>
      verifyGet(new Request(`${ORIGIN}/auth/verify?token=${token}`, { headers: { "user-agent": ua, "x-forwarded-for": ipFor(5) } }));
    const g1 = await getVerify(lt);
    assert.equal(g1.status, 200, "GET shows the confirm page");
    const g2 = await getVerify(lt, OUTLOOK);
    assert.equal(g2.status, 200);
    await settle();
    assert.equal(take().length, 0, "valid link GET alerts nothing");
    const post = (token: string) =>
      verifyPost(
        new Request(new URL("/auth/verify", ORIGIN), {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, "user-agent": CHROME, "x-forwarded-for": ipFor(5) },
          body: new URLSearchParams({ token, next: "/account" }),
        }),
      );
    const p1 = await post(lt);
    assert.equal(p1.status, 303);
    assert.ok(p1.headers.getSetCookie().some((line) => line.startsWith(`${SESSION_COOKIE}=`)));
    await settle();
    const loginOk = take();
    assert.ok(loginOk.some((mail) => /Anmeldung erfolgreich/.test(mail.text) && /Weg: Link/.test(mail.text) && mail.text.includes(linkEmail)));
    const g3 = await getVerify(lt);
    assert.equal(g3.status, 307, "used link redirects to the renew page");
    await settle();
    const usedMails = take();
    assert.equal(usedMails.length, 1);
    assert.match(usedMails[0].text, /Grund: benutzt/);
    const g4 = await getVerify(lt, OUTLOOK);
    assert.ok(g4.status >= 300);
    await settle();
    assert.equal(take().length, 0, "scanner on a used link alerts nothing");
    const g5 = await verifyGet(new Request(`${ORIGIN}/auth/verify?token=nope`, { headers: { "user-agent": CHROME } }));
    assert.ok(g5.status >= 300);
    await settle();
    const invalid = take();
    assert.equal(invalid.length, 1);
    assert.match(invalid[0].text, /Grund: ungültig/);
    assert.equal(invalid[0].text.includes("nope"), false, "no token in alarms");
    const expiredToken = (await createMagicToken(`alt.${RUN}@firma-beispiel.de`, Date.now() - MAGIC_TTL_MS - 5000)) ?? "";
    await getVerify(expiredToken);
    await settle();
    const expiredMails = take();
    assert.equal(expiredMails.length, 1);
    assert.match(expiredMails[0].text, /Grund: abgelaufen/);
    assert.equal(expiredMails[0].text.includes(expiredToken), false);
    const headRes = await (await import("@/app/auth/verify/route")).HEAD(
      new Request(`${ORIGIN}/auth/verify?token=nope`, { method: "HEAD", headers: { "user-agent": CHROME } }),
    );
    assert.ok(headRes.status >= 300);
    await settle();
    assert.equal(take().length, 0, "HEAD alerts nothing");

    // 10) Keine Sitzung, Cookies oder Tracking in den Quellen.
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("lib/activity-alert.ts", "utf8");
    for (const forbidden of ["cookies(", "localStorage", "sessionStorage", "document.cookie", "<img", "pixel", "gclid"]) {
      assert.equal(source.includes(forbidden), false, `no ${forbidden} in alert core`);
    }
    void createSessionToken;
    console.log("check-aktivitaets-alarme: ok");
  } finally {
    setActivityAlertTestMode(false);
    setMailDedupeTestHooks(null);
    rmSync(root, { recursive: true, force: true });
    rmSync(STORE_ROOT, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
