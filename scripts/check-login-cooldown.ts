/**
 * 60-s-Mailsperre beim Anfordern eines Anmeldelinks (Dez 2026).
 * Innerhalb von 60 s nach der letzten Anmeldemail geht keine neue Mail raus.
 * Dann antwortet `POST /api/auth/magic-link` mit 429 und der Meldung
 * „Wir haben Ihnen gerade schon einen Link mit Code geschickt. …“ samt
 * Restsekunden. Die Antwort ist für jede angefragte Adresse gleich, ob es
 * dazu ein Konto gibt oder nicht. Nur Mocks und lokale Dateien, kein Netz.
 *
 *   npx tsx scripts/check-login-cooldown.ts
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMagicToken } from "@/lib/auth";
import { loginCooldownNotice } from "@/lib/login-cooldown-copy";
import { loginMailLockRemainingSeconds, setMailDedupeTestHooks } from "@/lib/mail-dedupe";
import { completeMagicLinkRequest, renewEmailFromToken } from "@/app/api/auth/magic-link/route";

const RUN = randomBytes(4).toString("hex");
const A = `person.sperre.${RUN}@firma.example`;
const B = `person.unbekannt.${RUN}@firma.example`;

type Reply = { status: number; body: Record<string, unknown>; retryAfter: string | null };

async function request(
  body: { email?: string; renewToken?: string },
  deliver: (email: string) => Promise<"sent" | "stub" | "failed" | "duplicate">,
): Promise<Reply> {
  const response = await completeMagicLinkRequest(body, {
    deliver,
    resolveOwner: async () => "",
    resolveRenew: renewEmailFromToken,
  });
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
    retryAfter: response.headers.get("retry-after"),
  };
}

async function main(): Promise<void> {
  process.env.MAGIC_LINK_SECRET = "check-login-cooldown-magic";
  process.env.RESEND_API_KEY = "re_check_only";
  process.env.EMAIL_FROM = "check@example.test";
  process.env.npm_lifecycle_event = "check:login-cooldown";
  delete process.env.BLOB_READ_WRITE_TOKEN;

  const root = mkdtempSync(path.join(tmpdir(), "login-cooldown-"));
  let clock = Date.now();
  const sent: string[] = [];
  setMailDedupeTestHooks({
    dir: path.join(root, "mail"),
    now: () => clock,
    send: async (input) => {
      sent.push(String(input.to));
      return { stub: true, sent: true, id: `re_cd_${sent.length}` };
    },
  });
  const { deliverLoginLinkReportingDuplicate } = await import("@/lib/login-mail");
  const deliver = (email: string) => deliverLoginLinkReportingDuplicate(email);

  try {
    assert.equal(
      loginCooldownNotice(42),
      "Wir haben Ihnen gerade schon einen Link mit Code geschickt. Bitte prüfen Sie Ihr Postfach. Sie können in 42 Sekunden erneut senden.",
      "exact wording",
    );
    assert.equal(await loginMailLockRemainingSeconds(A), null, "no lock before any mail");

    // 1) Erste Anforderung: Mail geht raus, 200.
    const first = await request({ email: A }, deliver);
    assert.equal(first.status, 200);
    assert.equal(first.body.ok, true);
    assert.equal(sent.length, 1, "first request sends one mail");

    // 2) Innerhalb von 60 s: keine Mail, 429, Meldung mit Restzeit.
    clock += 20_000;
    const second = await request({ email: A }, deliver);
    assert.equal(sent.length, 1, "locked request sends no mail");
    assert.equal(second.status, 429);
    assert.equal(second.body.ok, false);
    assert.equal(second.body.cooldown, true);
    const left = second.body.retryAfterSeconds as number;
    assert.ok(left >= 39 && left <= 40, `remaining about 40 s, got ${left}`);
    assert.equal(second.body.message, loginCooldownNotice(left));
    assert.equal(second.retryAfter, String(left), "Retry-After header");
    assert.equal("email" in second.body, false, "response has no address");

    // 3) Countdown: später weniger Restzeit.
    clock += 30_000;
    const third = await request({ email: A }, deliver);
    assert.equal(third.status, 429);
    const left3 = third.body.retryAfterSeconds as number;
    assert.ok(left3 >= 9 && left3 <= 10, `remaining about 10 s, got ${left3}`);
    assert.equal(sent.length, 1);

    // 4) Nach 60 s wieder normale Antwort und neue Mail.
    clock += 11_000;
    const fourth = await request({ email: A }, deliver);
    assert.equal(fourth.status, 200);
    assert.equal(fourth.body.ok, true);
    assert.equal(sent.length, 2, "after the window a new mail goes out");

    // 5) Andere Adresse (kein Konto nötig): gleiches Verhalten, eigene Sperre.
    const b1 = await request({ email: B }, deliver);
    assert.equal(b1.status, 200);
    assert.equal(sent.length, 3);
    clock += 5_000;
    const b2 = await request({ email: B }, deliver);
    assert.equal(b2.status, 429);
    assert.equal(b2.body.cooldown, true);
    assert.deepEqual(Object.keys(b2.body).sort(), Object.keys(second.body).sort(), "same response shape");

    // 6) „Neuen Link senden“ über den alten Link (renewToken) trifft dieselbe Sperre.
    const oldToken = (await createMagicToken(A, clock - 25 * 60 * 60 * 1000)) ?? "";
    assert.equal(await renewEmailFromToken(oldToken), A, "renew token resolves the address");
    const renew = await request({ renewToken: oldToken }, deliver);
    assert.equal(renew.status, 429, "renew within the window is locked too");
    assert.equal(sent.length, 3);

    // 7) Duplikat ohne lesbare Sperrzeit bleibt beim bisherigen Verhalten (200).
    const legacy = await request({ email: "person.legacy@firma.example" }, async () => "duplicate");
    assert.equal(legacy.status, 200);
    assert.equal(legacy.body.ok, true);

    // 8) Oberfläche: Hinweis und gesperrter Button in beiden Formularen.
    for (const file of ["app/login/login-form.tsx", "app/auth/abgelaufen/renew-link-button.tsx"]) {
      const src = readFileSync(file, "utf8");
      assert.ok(src.includes("loginCooldownNotice(cooldown.seconds)"), `${file}: shows the cooldown notice`);
      assert.ok(src.includes("cooldown.seconds > 0"), `${file}: disables the button while locked`);
      assert.ok(src.includes("data.cooldown"), `${file}: reads the cooldown flag`);
    }
    const banned = /fertig|reicht|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|bestseller|minute/i;
    assert.equal(banned.test(loginCooldownNotice(30)), false, "no banned word");
  } finally {
    setMailDedupeTestHooks(null);
    rmSync(root, { recursive: true, force: true });
  }
  console.log("check-login-cooldown: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
