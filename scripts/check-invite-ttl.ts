/**
 * Einladungslink für Mitwirkende: 7 Tage gültig statt 20 Minuten, weiterhin
 * einmal verwendbar. Anmeldelinks bleiben bei 24 Stunden. Texte nennen
 * dieselbe Dauer. Nur lokale Dateien, kein Netz, keine Mail.
 *
 *   npx tsx scripts/check-invite-ttl.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createInviteToken, INVITE_TTL_MS, MAGIC_TTL_MS, verifyInviteToken } from "@/lib/auth";
import { INVITE_SENT_MESSAGE } from "@/lib/membership-copy";
import { buildInviteMail } from "@/lib/membership-mail";
import { loadMailLinkToken } from "@/lib/mail-link-token-store";

const DAY = 24 * 60 * 60 * 1000;

async function main(): Promise<void> {
  process.env.MAGIC_LINK_SECRET = "check-invite-ttl-magic";
  process.env.npm_lifecycle_event = "check:invite-ttl";
  delete process.env.BLOB_READ_WRITE_TOKEN;

  assert.equal(INVITE_TTL_MS, 7 * DAY, "invite link lasts 7 days");
  assert.equal(MAGIC_TTL_MS, DAY, "login link stays at 24 hours");

  const now = Date.now();
  const membershipId = `m-${randomBytes(4).toString("hex")}`;
  const token = (await createInviteToken({ membershipId, email: "mitwirkende.ttl@firma.example" }, now)) ?? "";
  assert.ok(token, "invite token issued");
  const stored = await loadMailLinkToken(token);
  assert.equal(stored?.exp, now + 7 * DAY, "stored expiry is seven days out");

  assert.ok(await verifyInviteToken(token, now + 20 * 60 * 1000 + 1), "still valid after the old 20 minutes");
  assert.ok(await verifyInviteToken(token, now + 6 * DAY), "valid on day six");
  assert.ok(await verifyInviteToken(token, now + 7 * DAY), "valid up to the limit");
  assert.equal(await verifyInviteToken(token, now + 7 * DAY + 1), null, "expired right after seven days");

  const mail = buildInviteMail({
    firmName: "Muster GmbH",
    street: "",
    zip: "",
    city: "",
    ownerEmail: "inhaber@firma.example",
    inviteUrl: `https://example.test/auth/invite?token=${token}`,
  });
  for (const body of [mail.text, mail.html]) {
    assert.ok(body.includes("Der Link ist 7 Tage gültig."), "mail names seven days");
    assert.equal(body.includes("20 Minuten"), false, "mail no longer names 20 minutes");
  }
  assert.ok(INVITE_SENT_MESSAGE.includes("7 Tage gültig"), "sent notice names seven days");
  const panel = readFileSync("app/account/firma/mitwirkende-panel.tsx", "utf8");
  assert.ok(panel.includes("Der Link ist 7 Tage gültig.") && panel.includes("Eingeladen, Link 7 Tage gültig"), "panel names seven days");
  for (const file of [
    "app/account/firma/mitwirkende-panel.tsx",
    "lib/membership-copy.ts",
    "lib/membership-mail.ts",
    "lib/auth.ts",
  ]) {
    assert.equal(readFileSync(file, "utf8").includes("20 Minuten"), false, `${file}: no „20 Minuten“`);
  }
  console.log("check-invite-ttl: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
