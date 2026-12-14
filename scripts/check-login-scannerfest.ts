/**
 * Anmeldelink scannerfest (29.11.): GET zeigt nur die Bestätigungsseite,
 * erst POST meldet an und verbraucht den Link einmal. 24 h Gültigkeit.
 * Inhaber-Hinweis „Neues Konto“ nur nach POST. Abgelaufen → Seite „Neuen Link senden“.
 * Nur reine Funktionen und Mocks, kein Netz.
 *
 *   npx tsx scripts/check-login-scannerfest.ts
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  consumeMagicToken,
  createMagicToken,
  MAGIC_TTL_MS,
  magicLinkState,
  safeNextPath,
  SESSION_COOKIE,
} from "@/lib/auth";
import {
  EXPIRED_LINK_DRAFT_LEAD,
  EXPIRED_LINK_LEAD,
  OLD_LINK_LEAD,
  renewLinkHeading,
  RENEW_LINK_LABEL,
} from "@/lib/expired-onboarding-link";
import { flushLeadNoticesForTests } from "@/lib/lead-notice";
import {
  guestAnswersLikelyElsewhere,
  guestFlowLoginNext,
  LOGIN_WAIT_POLL_MS,
  LOGIN_WAIT_POLL_WINDOW_MS,
  loginWaitShouldPoll,
} from "@/lib/login-wait";
import { setMailDedupeTestHooks } from "@/lib/mail-dedupe";
import { setMeasureClaimRootForTest } from "@/lib/measure-claim";
import { installMeasureSheetClientForTest, type MeasureSheetClient } from "@/lib/measure-store";
import { setMeasureVercelEnvForTest } from "@/lib/measure-test";
import { ownerNoticesQueuedForTest, resetOwnerNoticeQueueForTest, setOwnerNoticeTestMode } from "@/lib/owner-notice";
import { completeMagicLinkRequest, renewEmailFromToken } from "@/app/api/auth/magic-link/route";
import { GET, POST } from "@/app/auth/verify/route";

const ORIGIN = "https://preview.example.test";
const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
// Nur Mocks, nichts wird versendet. Test-Adressen (gobd-test+) unterdrückt der Inhaber-Hinweis absichtlich.
const EMAIL = "person.scannerfest@firma.example";

function quiet<T>(work: () => Promise<T>): Promise<T> {
  const saved = console.info;
  console.info = () => {};
  return work().finally(() => {
    console.info = saved;
  });
}

function sessionSet(response: Response): boolean {
  return response.headers.getSetCookie().some((line) => line.startsWith(`${SESSION_COOKIE}=`));
}

function getVerify(token: string, next = "/fragebogen"): Promise<Response> {
  const url = new URL("/auth/verify", ORIGIN);
  url.searchParams.set("token", token);
  url.searchParams.set("next", next);
  return quiet(() => GET(new Request(url, { headers: { "user-agent": BROWSER } })));
}

function postVerify(token: string, next = "/fragebogen"): Promise<Response> {
  return quiet(() =>
    POST(
      new Request(new URL("/auth/verify", ORIGIN), {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, "user-agent": BROWSER },
        body: new URLSearchParams({ token, next }),
      }),
    ),
  );
}

async function main(): Promise<void> {
  process.env.MAGIC_LINK_SECRET = "check-login-scannerfest-magic";
  process.env.MEASURE_HMAC_SECRET = "check-login-scannerfest-hmac";
  process.env.npm_lifecycle_event = "check:login-scannerfest";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.RESEND_API_KEY;

  const root = mkdtempSync(path.join(tmpdir(), "login-scannerfest-"));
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
  const sent: { subject: string }[] = [];
  setMailDedupeTestHooks({
    dir: path.join(root, "mail"),
    send: async (input) => {
      sent.push({ subject: input.subject });
      return { stub: true, sent: true, id: "re_scannerfest_notice" };
    },
  });
  resetOwnerNoticeQueueForTest();

  try {
    // 1) Link-Anforderung löst keinen Inhaber-Hinweis aus.
    let delivered = "";
    const requested = await completeMagicLinkRequest(
      { email: EMAIL, next: "/fragebogen" },
      {
        deliver: async (email) => {
          delivered = email;
          return "sent";
        },
        resolveOwner: async () => "",
      },
    );
    assert.equal(requested.status, 200);
    assert.equal(delivered, EMAIL);
    await flushLeadNoticesForTests();
    assert.equal(ownerNoticesQueuedForTest(), 0, "link request queues no owner notice");

    // 2) GET verbraucht nichts und setzt keine Sitzung, auch mehrfach (Scanner).
    const token = (await createMagicToken(EMAIL)) ?? "";
    assert.ok(token, "token issued");
    for (let i = 0; i < 3; i += 1) {
      const page = await getVerify(token);
      assert.equal(page.status, 200, "GET shows the confirm page");
      assert.equal(sessionSet(page), false, "GET sets no session");
      const html = await page.text();
      assert.ok(html.includes(">Jetzt anmelden<"), "confirm button „Jetzt anmelden“");
      assert.ok(html.includes('method="post" action="/auth/verify"'), "button posts to /auth/verify");
      assert.ok(html.includes('name="next" value="/fragebogen"'), "next is kept");
      assert.ok(html.includes('class="site-header"') && html.includes("<span>GoBD Verfahrensdoku</span>") && html.includes("<svg"), "confirm page has the inline logo header");
      assert.ok(!/<nav/i.test(html), "confirm page header has no navigation");
    }
    assert.equal((await magicLinkState(token)).state, "valid", "GET leaves the token valid");
    await flushLeadNoticesForTests();
    assert.equal(ownerNoticesQueuedForTest(), 0, "GET queues no owner notice");
    assert.equal(sent.length, 0, "GET sends no owner mail");

    // 3) POST meldet an, verbraucht einmal, Hinweis genau einmal.
    const login = await postVerify(token);
    assert.equal(login.status, 303, "POST redirects with 303");
    assert.equal(new URL(login.headers.get("location") ?? "").pathname, "/fragebogen", "POST keeps next");
    assert.ok(sessionSet(login), "POST sets the session");
    await flushLeadNoticesForTests();
    assert.equal(ownerNoticesQueuedForTest(), 1, "POST queues the owner notice");
    assert.equal(sent.length, 1, "POST sends one owner mail");
    assert.equal((await magicLinkState(token)).state, "used", "POST consumed the token");
    const second = await postVerify(token);
    assert.equal(sessionSet(second), false, "second POST does not sign in");
    assert.equal(new URL(second.headers.get("location") ?? "").pathname, "/auth/abgelaufen", "second POST → renew page");
    await flushLeadNoticesForTests();
    assert.equal(sent.length, 1, "second POST sends no second notice");
    const consumedAgain = await consumeMagicToken(token);
    assert.equal(consumedAgain.state, "used", "consume is single-use");

    // 4) Grenze 24 h.
    assert.equal(MAGIC_TTL_MS, 24 * 60 * 60 * 1000, "24 h validity");
    const now = Date.now();
    const edge = (await createMagicToken("gobd-test+edge@mail.grokbot.com", now)) ?? "";
    assert.equal((await magicLinkState(edge, now + MAGIC_TTL_MS)).state, "valid", "valid at exactly 24 h");
    assert.equal((await magicLinkState(edge, now + MAGIC_TTL_MS + 1)).state, "expired", "expired after 24 h");
    assert.equal((await consumeMagicToken(edge, now + MAGIC_TTL_MS + 1)).state, "expired", "expired token is not consumed");
    assert.equal((await consumeMagicToken(edge, now + MAGIC_TTL_MS)).state, "valid", "consumable at 24 h");

    // 5) Abgelaufener Link → Seite „Neuen Link senden“, Adresse nur serverseitig.
    const old = (await createMagicToken("gobd-test+alt@mail.grokbot.com", now - MAGIC_TTL_MS - 60_000)) ?? "";
    const expiredGet = await getVerify(old);
    const where = new URL(expiredGet.headers.get("location") ?? "");
    assert.equal(where.pathname, "/auth/abgelaufen", "expired GET → renew page");
    assert.equal(where.searchParams.get("token"), old, "renew page gets the old token, not the address");
    assert.equal(where.searchParams.has("email"), false, "no address in the URL");
    assert.equal(sessionSet(expiredGet), false, "expired GET sets no session");
    const expiredPost = await postVerify(old);
    assert.equal(new URL(expiredPost.headers.get("location") ?? "").pathname, "/auth/abgelaufen", "expired POST → renew page");
    assert.equal(await renewEmailFromToken(old), "gobd-test+alt@mail.grokbot.com", "renew resolves expired");
    assert.equal(await renewEmailFromToken(token), EMAIL, "renew resolves used");
    assert.equal(await renewEmailFromToken(edge + "x"), "", "renew ignores unknown tokens");
    const fresh = (await createMagicToken("gobd-test+frisch@mail.grokbot.com")) ?? "";
    assert.equal(await renewEmailFromToken(fresh), "", "renew ignores still valid tokens");
    const bad = await getVerify("not-a-token");
    assert.equal(new URL(bad.headers.get("location") ?? "").pathname, "/auth/abgelaufen", "old link → renew page");
    assert.equal(new URL(bad.headers.get("location") ?? "").searchParams.has("token"), false, "unknown token is not echoed");
    assert.equal(renewLinkHeading("expired"), "Dieser Anmeldelink ist abgelaufen");
    assert.equal(RENEW_LINK_LABEL, "Neuen Code anfordern");
    for (const lead of [EXPIRED_LINK_LEAD, EXPIRED_LINK_DRAFT_LEAD, OLD_LINK_LEAD]) {
      assert.ok(!lead.includes("Kein Problem"), "renew lead is neutral");
      assert.ok(!lead.includes("abgelaufen"), "renew lead does not repeat the heading");
    }
    assert.ok(EXPIRED_LINK_LEAD.startsWith("Ein Anmeldelink gilt 24 Stunden und lässt sich einmal verwenden."), "renew lead wording");
    const renewPage = readFileSync("app/auth/abgelaufen/page.tsx", "utf8");
    assert.ok(renewPage.includes("RenewExpiredLinkButton") && renewPage.includes("submitLabel={RENEW_LINK_LABEL}"), "renew page offers „Neuen Link senden“");
    assert.ok(!/email=\{(link\.)?email\}/.test(renewPage), "renew page does not hand the address to the browser");
    for (const file of ["app/auth/abgelaufen/page.tsx", "app/login/page.tsx"]) {
      assert.ok(!readFileSync(file, "utf8").includes("ungültig oder abgelaufen"), `${file}: no „ungültig“ wording`);
    }

    // 6) /login ohne „Checkout-E-Mail“.
    for (const file of ["app/login/page.tsx", "app/login/login-form.tsx"]) {
      assert.ok(!readFileSync(file, "utf8").includes("Checkout-E-Mail"), `${file}: no „Checkout-E-Mail“`);
    }

    // 7) Warte-Tab und Gast-Hinweis.
    assert.equal(LOGIN_WAIT_POLL_MS, 5_000);
    assert.equal(LOGIN_WAIT_POLL_WINDOW_MS, 10 * 60 * 1000);
    assert.equal(loginWaitShouldPoll({ startedAt: 0, now: 9 * 60 * 1000, visible: true }), true);
    assert.equal(loginWaitShouldPoll({ startedAt: 0, now: 10 * 60 * 1000, visible: true }), false);
    assert.equal(loginWaitShouldPoll({ startedAt: 0, now: 1000, visible: false }), false);
    const form = readFileSync("app/login/login-form.tsx", "utf8");
    assert.ok(form.includes('addEventListener("focus"'), "waiting tab checks again on focus");
    assert.equal(guestFlowLoginNext("/fragebogen"), "/fragebogen?gast=1");
    assert.equal(safeNextPath("/fragebogen?gast=1&foo=bar"), "/fragebogen?gast=1", "guest marker survives next");
    assert.equal(guestAnswersLikelyElsewhere({ cameFromGuestFlow: true, localGuestDraft: false }), true);
    assert.equal(guestAnswersLikelyElsewhere({ cameFromGuestFlow: true, localGuestDraft: true }), false);
    assert.equal(guestAnswersLikelyElsewhere({ cameFromGuestFlow: false, localGuestDraft: false }), false);
  } finally {
    setOwnerNoticeTestMode(false);
    setMailDedupeTestHooks(null);
    setMeasureClaimRootForTest(null);
    setMeasureVercelEnvForTest(null);
    installMeasureSheetClientForTest(null);
    rmSync(root, { recursive: true, force: true });
  }
  console.log("check-login-scannerfest: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
