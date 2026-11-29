/**
 * Kundenmails: Onboarding, Liefermail, Anmeldelink, Readiness, Zahlung, Fehler.
 * Signatur exakt „Ihr Team von GoBD Verfahrensdoku“, kein „GoBD Ops“.
 * Anrede fällt auf „Guten Tag,“ zurück und nennt nie den Firmennamen.
 * Die Weitergabe steht in der Liefermail; es gibt keinen zweiten Versand.
 * Der Plaintext mit Namen liegt als Snapshot unter scripts/fixtures/.
 */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { POST as postMagicLink } from "@/app/api/auth/magic-link/route";
import { GET as verifyMagicLink } from "@/app/auth/verify/route";
import { openAndConfirmMagicLink } from "./helpers/verify-login";
import {
  MAGIC_TTL_MS,
  SESSION_COOKIE,
  createMagicToken,
  magicLinkUrl,
  readExpiredMagicToken,
  safeNextPath,
  verifyMagicToken,
} from "@/lib/auth";
import { isOpaqueMailLinkToken, loadMailLinkToken } from "@/lib/mail-link-token-store";
import { getMagicLinkSecret } from "@/lib/env";
import {
  EXPIRED_LINK_HEADING,
  isOnboardingIntakeNext,
  maskEmailAddress,
  renewExpiredLinkLabel,
} from "@/lib/expired-onboarding-link";
import { MAIL_ACCOUNT_URL, MAIL_SUPPORT_EMAIL, mailLinkBase } from "@/lib/mail-layout";
import { INTAKE_EFFORT_LINE } from "@/lib/offer-copy";
import {
  buildDeliveryMail,
  deliveryDocumentLinks,
  buildFailedJobMail,
  buildFailedPaymentMail,
  buildMagicLinkMail,
  buildOnboardingMail,
  buildReadinessMail,
  CUSTOMER_MAIL_SIGNATURE,
  CUSTOMER_ONBOARDING_CONTINUE_CTA,
  CUSTOMER_ONBOARDING_SIGNATURE,
  customerOnboardingDraftPath,
  PARTNER_ONBOARDING_SIGNATURE,
  referralAfterDeliveryUrl,
  REFERRAL_MICRO,
} from "@/lib/ops";

const SIGNATURE = "Ihr Team von GoBD Verfahrensdoku";
const REPLY = "info@gobd-doku-erstellen.de";
const CANONICAL = "https://www.gobd-doku-erstellen.de";
const ACCOUNT = `${CANONICAL}/account`;
/** Auf einer Vercel-Preview wechselt nur die Link-Basis. Lokal und in der Produktion bleibt die kanonische Adresse. */
const LINK_BASE = mailLinkBase();
const ACCOUNT_IN_MAIL = `${LINK_BASE}/account`;
const START =
  "https://www.gobd-doku-erstellen.de/auth/verify?token=preview-onboarding&next=%2Fintake";
const DRAFT_SESSION = "cs_owner_draft";
const DRAFT_NEXT = `/intake?session_id=${DRAFT_SESSION}`;
const CONTINUE =
  "https://www.gobd-doku-erstellen.de/auth/verify?token=preview-continue&next=%2Fintake";
const CONTINUE_LABEL = "Verfahrensdokumentation weiter ausfüllen";

const snapshotPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "customer-onboarding.txt",
);

function fail(message: string): never {
  console.error(`check-onboarding-mail: ${message}`);
  process.exit(1);
}

function assertMail(label: string, mail: { text: string; html: string }): void {
  if (!mail.html.includes(`<p>${SIGNATURE}</p>`)) {
    fail(`${label}: HTML signature paragraph missing`);
  }
  if (!mail.text.includes(SIGNATURE)) {
    fail(`${label}: plaintext signature missing`);
  }
  if (/GoBD Ops/i.test(mail.html) || /GoBD Ops/i.test(mail.text)) {
    fail(`${label}: contains GoBD Ops`);
  }
  if (!mail.text.includes("Betriebs-Check") || !mail.html.includes("Betriebs-Check")) {
    fail(`${label}: Betriebs-Check missing`);
  }
  if (!mail.text.includes("Später ausfüllen") || !mail.html.includes("Später ausfüllen")) {
    fail(`${label}: Später ausfüllen missing`);
  }
  if (
    !mail.text.includes("Entwurf wird gespeichert") ||
    !mail.html.includes("Entwurf wird gespeichert")
  ) {
    fail(`${label}: Entwurf wird gespeichert missing`);
  }
  if (!mail.text.includes(`Ihr Konto: ${ACCOUNT_IN_MAIL}`)) {
    fail(`${label}: Konto line missing`);
  }
  if (!mail.html.includes(`href="${ACCOUNT_IN_MAIL}"`)) {
    fail(`${label}: Konto href missing`);
  }
  if (
    !mail.text.includes(
      `Ihr Ansprechpartner: ${REPLY}. Antworten auf diese E-Mail erreichen uns unter dieser Adresse.`,
    )
  ) {
    fail(`${label}: Ansprechpartner line missing`);
  }
  if (!mail.html.includes("Ihr Ansprechpartner:") || !mail.html.includes(`href="mailto:${REPLY}"`)) {
    fail(`${label}: Ansprechpartner mailto missing`);
  }
  if (
    !mail.text.includes(CONTINUE_LABEL) ||
    !mail.text.includes(CONTINUE) ||
    !mail.html.includes(`>${CONTINUE_LABEL}</a>`) ||
    !mail.html.includes(`href="${CONTINUE.replaceAll("&", "&amp;")}"`)
  ) {
    fail(`${label}: continue button or plaintext draft link missing`);
  }
  const continueUrl = new URL(CONTINUE);
  if (!continueUrl.pathname.endsWith("/auth/verify")) {
    fail(`${label}: continue link is not the verify route`);
  }
  if (safeNextPath(continueUrl.searchParams.get("next")) !== "/intake") {
    fail(`${label}: continue link does not open the intake without a checkout session`);
  }
  if (CONTINUE.includes("session_id")) {
    fail(`${label}: continue link still carries a checkout session`);
  }
  if (/\b(du|dich|dir|dein|deine|deinem|deinen|deiner|deines)\b/i.test(`${mail.text}\n${mail.html}`)) {
    fail(`${label}: du-form`);
  }
}

if (CUSTOMER_ONBOARDING_SIGNATURE !== SIGNATURE) {
  fail(`signature constant is ${JSON.stringify(CUSTOMER_ONBOARDING_SIGNATURE)}`);
}
if (CUSTOMER_MAIL_SIGNATURE !== SIGNATURE || PARTNER_ONBOARDING_SIGNATURE !== SIGNATURE) {
  fail("customer mail signature drifted");
}
if (MAIL_SUPPORT_EMAIL !== REPLY) fail(`reply address is ${MAIL_SUPPORT_EMAIL}`);
if (MAIL_ACCOUNT_URL !== ACCOUNT) fail(`account url is ${MAIL_ACCOUNT_URL}`);

const named = buildOnboardingMail({
  company: "Muster GmbH",
  contactName: "Philip Cappelletti",
  magicLinkUrl: START,
  continueUrl: CONTINUE,
});
const companyOnly = buildOnboardingMail({
  company: "IKAT GmbH",
  contactName: "IKAT GmbH",
  magicLinkUrl: START,
  continueUrl: CONTINUE,
});
const blankName = buildOnboardingMail({
  company: "Muster GmbH",
  contactName: "   \n  ",
  magicLinkUrl: START,
  continueUrl: CONTINUE,
});

assertMail("named", named);
assertMail("company-only", companyOnly);
assertMail("blank-name", blankName);

if (!named.text.startsWith("Guten Tag Philip Cappelletti,")) {
  fail("named greeting drifted");
}
if (!companyOnly.text.startsWith("Guten Tag,")) fail("company-only greeting drifted");
if (!blankName.text.startsWith("Guten Tag,")) fail("blank-name greeting drifted");
if (companyOnly.text.includes("Guten Tag IKAT GmbH") || companyOnly.html.includes("Guten Tag IKAT GmbH")) {
  fail("onboarding greets the company name");
}

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function assertCustomerClosing(label: string, mail: { text: string; html: string }): void {
  if (!mail.html.includes(`<p>${SIGNATURE}</p>`)) fail(`${label}: HTML signature missing`);
  if (!mail.text.includes(SIGNATURE)) fail(`${label}: plaintext signature missing`);
  if (/GoBD Ops/i.test(mail.html) || /GoBD Ops/i.test(mail.text)) {
    fail(`${label}: contains GoBD Ops`);
  }
}

const DOWNLOAD = "https://www.gobd-doku-erstellen.de/api/docs/preview/download";
const deliveryCompany = buildDeliveryMail({
  company: "IKAT GmbH",
  contactName: "IKAT GmbH",
  downloadUrl: DOWNLOAD,
  version: 1,
});
const deliveryBlank = buildDeliveryMail({
  company: "IKAT GmbH",
  contactName: "   ",
  downloadUrl: DOWNLOAD,
  version: 1,
});
const deliveryPerson = buildDeliveryMail({
  company: "IKAT GmbH",
  contactName: "Anna Berg",
  downloadUrl: DOWNLOAD,
  version: 1,
});

for (const [label, mail] of [
  ["delivery-company", deliveryCompany],
  ["delivery-blank", deliveryBlank],
  ["delivery-person", deliveryPerson],
] as const) {
  assertCustomerClosing(label, mail);
  if (mail.subject !== "Ihr Entwurf der Verfahrensdokumentation") {
    fail(`${label}: subject drifted`);
  }
  if (occurrences(mail.text, "Gern weitergeben") !== 1 || occurrences(mail.html, "Gern weitergeben") !== 1) {
    fail(`${label}: share section must appear once`);
  }
  if (!mail.text.includes(referralAfterDeliveryUrl())) fail(`${label}: share URL missing`);
  if (!mail.html.includes(`href="${referralAfterDeliveryUrl().replaceAll("&", "&amp;")}"`)) {
    fail(`${label}: share href missing`);
  }
  const priceToken = ["v2", "v3"].includes((process.env.PRICING_MODEL ?? "").trim().toLowerCase()) ? "Jahrespaket" : "149 €";
  if (occurrences(mail.text, priceToken) !== 1 || occurrences(mail.html, priceToken) !== 1) {
    fail(`${label}: price line must appear once`);
  }
  if (!mail.text.includes(REFERRAL_MICRO) || !mail.html.includes(REFERRAL_MICRO)) {
    fail(`${label}: single price line missing`);
  }
  if (
    mail.text.includes(INTAKE_EFFORT_LINE) ||
    mail.html.includes(INTAKE_EFFORT_LINE) ||
    mail.text.includes("Betriebs-Check") ||
    mail.html.includes("Betriebs-Check")
  ) {
    fail(`${label}: re-explains the Betriebs-Check`);
  }
  if (mail.text.includes("Guten Tag IKAT GmbH") || mail.html.includes("Guten Tag IKAT GmbH")) {
    fail(`${label}: greets the company name`);
  }
}

if (!deliveryCompany.text.startsWith("Guten Tag,") || !deliveryBlank.text.startsWith("Guten Tag,")) {
  fail("delivery salutation must fall back to Guten Tag,");
}
if (!deliveryPerson.text.startsWith("Guten Tag Anna Berg,")) {
  fail("delivery salutation must use the contact name");
}

const readinessCompany = buildReadinessMail({
  name: "IKAT GmbH",
  company: "IKAT GmbH",
  brancheLabel: "Handwerk",
  downloadUrl: DOWNLOAD,
});
const readinessWhitespace = buildReadinessMail({
  name: "  IKAT   GmbH  ",
  company: "ikat gmbh",
  brancheLabel: "Handwerk",
  downloadUrl: DOWNLOAD,
});
const readinessPerson = buildReadinessMail({
  name: "Anna Berg",
  company: "IKAT GmbH",
  brancheLabel: "Handwerk",
  downloadUrl: DOWNLOAD,
});
for (const [label, mail] of [
  ["readiness-company", readinessCompany],
  ["readiness-whitespace", readinessWhitespace],
] as const) {
  assertCustomerClosing(label, mail);
  if (!mail.text.startsWith("Guten Tag,") || !mail.html.includes("<p>Guten Tag,</p>")) {
    fail(`${label}: salutation must fall back to Guten Tag,`);
  }
  if (mail.text.includes("Guten Tag IKAT GmbH") || mail.html.includes("Guten Tag IKAT GmbH")) {
    fail(`${label}: greets the company name`);
  }
}
assertCustomerClosing("readiness-person", readinessPerson);
if (!readinessPerson.text.startsWith("Guten Tag Anna Berg,")) {
  fail("readiness salutation must use the contact name");
}
if (
  readinessPerson.text.includes("Guten Tag IKAT GmbH") ||
  readinessPerson.html.includes("Guten Tag IKAT GmbH")
) {
  fail("readiness person mail greets the company name");
}

const anmeldelink = buildMagicLinkMail({ magicLinkUrl: START });
if (anmeldelink.subject !== "Ihr Anmeldelink — GoBD Verfahrensdoku") {
  fail(`Anmeldelink subject is ${JSON.stringify(anmeldelink.subject)}`);
}
assertCustomerClosing("anmeldelink", anmeldelink);

const otherCustomerMails = [
  ["magic", anmeldelink],
  ["readiness-person-closing", readinessPerson],
  ["failed-payment", buildFailedPaymentMail()],
  ["failed-job", buildFailedJobMail()],
] as const;
for (const [label, mail] of otherCustomerMails) {
  assertCustomerClosing(label, mail);
}

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const readinessRoute = readFileSync(path.join(repoRoot, "app/api/readiness/route.ts"), "utf8");
if (!readinessRoute.includes("company: parsed.company")) {
  fail("readiness route does not pass the company into the salutation");
}
for (const rel of ["lib/ops.ts", "app/api/intake/route.ts", "app/api/document/route.ts"]) {
  const source = readFileSync(path.join(repoRoot, rel), "utf8");
  if (
    source.includes("sendReferralAfterDeliveryMail") ||
    source.includes("buildReferralAfterDeliveryMail")
  ) {
    fail(`${rel} still sends a separate referral mail`);
  }
  if (/GoBD Ops/i.test(source)) fail(`${rel} still contains GoBD Ops`);
}

if (CUSTOMER_ONBOARDING_CONTINUE_CTA !== CONTINUE_LABEL) {
  fail(`continue label is ${JSON.stringify(CUSTOMER_ONBOARDING_CONTINUE_CTA)}`);
}
if (customerOnboardingDraftPath(DRAFT_SESSION) !== DRAFT_NEXT) {
  fail(`draft path is ${customerOnboardingDraftPath(DRAFT_SESSION)}`);
}
if (customerOnboardingDraftPath("  ") !== "/intake") {
  fail("blank session must stay on /intake");
}
if (customerOnboardingDraftPath("https://evil.example") !== "/intake") {
  fail("unsafe session must not enter the draft path");
}

async function checkIssuedContinueLink(): Promise<void> {
  const purchaser = "kauf@example.com";
  const issuedContinue = await magicLinkUrl(purchaser, customerOnboardingDraftPath(DRAFT_SESSION));
  if (!issuedContinue) fail("issued continue link was not stored");
  const issued = new URL(issuedContinue);
  if (!issued.pathname.endsWith("/auth/verify")) fail("issued continue link is not /auth/verify");
  const issuedToken = issued.searchParams.get("token") ?? "";
  if ((await verifyMagicToken(issuedToken)) !== purchaser) {
    fail("issued continue token does not verify as the purchaser");
  }
  if (safeNextPath(issued.searchParams.get("next")) !== "/intake") {
    fail("issued continue link must not carry the checkout session");
  }
  if (issuedContinue.includes("session_id=cs_") || issuedContinue.includes("session_id%3Dcs_")) {
    fail("issued continue link still contains a checkout session");
  }
  if (!isOpaqueMailLinkToken(issuedToken) || issuedToken.includes(".") || issuedContinue.toLowerCase().includes(purchaser)) {
    fail("issued continue link still carries the email or a signed body");
  }
  const issuedRecord = await loadMailLinkToken(issuedToken);
  if (!issuedRecord || issuedRecord.purpose !== "magic" || issuedRecord.email !== purchaser) {
    fail("issued continue token is not a magic token for the purchaser");
  }
  if (
    typeof issuedRecord.exp !== "number" ||
    Math.abs(issuedRecord.exp - (Date.now() + MAGIC_TTL_MS)) > 5000
  ) {
    fail("issued continue token does not use the verify expiry");
  }
  const issuedMail = buildOnboardingMail({
    company: "Muster GmbH",
    contactName: "Käufer",
    magicLinkUrl: START,
    continueUrl: issuedContinue,
  });
  const issuedHref = issuedContinue.replaceAll("&", "&amp;");
  if (
    !issuedMail.html.includes(`>${CONTINUE_LABEL}</a>`) ||
    !issuedMail.html.includes(`href="${issuedHref}"`) ||
    !issuedMail.text.includes(CONTINUE_LABEL) ||
    !issuedMail.text.includes(issuedContinue)
  ) {
    fail("issued magic link is missing from the button or the plaintext fallback");
  }
}

const vercelEnv = process.env.VERCEL_ENV?.trim() ?? "";
if (!vercelEnv || vercelEnv === "production") {
  if (LINK_BASE !== CANONICAL) fail(`production mail base is ${LINK_BASE}`);
}
const expected = readFileSync(snapshotPath, "utf8");
const expectedHere =
  !vercelEnv || vercelEnv === "production"
    ? expected
    : expected
        .replaceAll(`${CANONICAL}/account`, `${LINK_BASE}/account`)
        .replaceAll(`${CANONICAL}/faq`, `${LINK_BASE}/faq`)
        .replaceAll(`${CANONICAL}/impressum`, `${LINK_BASE}/impressum`)
        .replaceAll(`${CANONICAL}/datenschutz`, `${LINK_BASE}/datenschutz`);
if (named.text !== expectedHere) {
  fail(
    `snapshot mismatch (${snapshotPath}). Rendered text does not match scripts/fixtures/customer-onboarding.txt`,
  );
}

function signMagic(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getMagicLinkSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function cookieNames(response: Response): string[] {
  return response.headers.getSetCookie().map((line) => line.split("=")[0] ?? "");
}

const ENV_KEYS = ["NODE_ENV", "VERCEL_ENV", "VERCEL", "RESEND_API_KEY", "EMAIL_FROM"] as const;
const savedEnv: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) savedEnv[key] = process.env[key];

function setEnv(patch: Record<string, string | undefined>) {
  const env = process.env as Record<string, string | undefined>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
}

function restoreEnv() {
  const env = process.env as Record<string, string | undefined>;
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete env[key];
    else env[key] = savedEnv[key];
  }
}

async function capture(fn: () => Promise<void>): Promise<string> {
  const lines: string[] = [];
  const orig = { info: console.info, error: console.error, warn: console.warn };
  const sink = (...args: unknown[]) => {
    lines.push(args.map((part) => String(part)).join(" "));
  };
  console.info = sink;
  console.error = sink;
  console.warn = sink;
  try {
    await fn();
  } finally {
    console.info = orig.info;
    console.error = orig.error;
    console.warn = orig.warn;
  }
  return lines.join("\n");
}

async function checkExpiredOnboardingLink(): Promise<void> {
  const email = "kauf@example.com";
  const expired = signMagic({ typ: "magic", email, exp: Date.now() - 60_000 });
  if ((await verifyMagicToken(expired)) !== null) fail("expired token must not verify as a login");
  if ((await readExpiredMagicToken(expired)) !== email) fail("expired token must still name the purchaser");
  const masked = maskEmailAddress(email);
  if (renewExpiredLinkLabel(masked) !== "Neuen Link an k***@example.com senden") {
    fail(`renew label is ${renewExpiredLinkLabel(masked)}`);
  }
  if (!isOnboardingIntakeNext(DRAFT_NEXT)) fail("draft next must use the expired-link page");

  const expiredResponse = await verifyMagicLink(
    new Request(
      `http://localhost/auth/verify?token=${encodeURIComponent(expired)}&next=${encodeURIComponent(DRAFT_NEXT)}`,
    ),
  );
  const expiredLocation = expiredResponse.headers.get("location") ?? "";
  if (expiredResponse.status < 300 || expiredResponse.status >= 400) {
    fail(`expired verify status is ${expiredResponse.status}`);
  }
  if (!expiredLocation.includes("/auth/abgelaufen")) {
    fail(`expired verify location is ${expiredLocation}`);
  }
  const expiredUrl = new URL(expiredLocation, "http://localhost");
  if (expiredUrl.searchParams.get("token") !== expired) fail("expired page dropped the token");
  if (safeNextPath(expiredUrl.searchParams.get("next")) !== DRAFT_NEXT) {
    fail("expired page dropped the intake draft redirect");
  }
  if (cookieNames(expiredResponse).includes(SESSION_COOKIE)) {
    fail("expired token set a session cookie");
  }

  const fresh = await createMagicToken(email);
  if (!fresh) fail("fresh token was not stored");
  if ((await readExpiredMagicToken(fresh)) !== null) fail("fresh token must not use the expired page");
  const freshResponse = await openAndConfirmMagicLink(
    new Request(
      `http://localhost/auth/verify?token=${encodeURIComponent(fresh)}&next=${encodeURIComponent(DRAFT_NEXT)}`,
    ),
  );
  const freshLocation = new URL(freshResponse.headers.get("location") ?? "", "http://localhost");
  if (freshLocation.pathname !== "/intake" || freshLocation.searchParams.get("session_id") !== DRAFT_SESSION) {
    fail(`fresh verify location is ${freshLocation.pathname}${freshLocation.search}`);
  }
  if (!cookieNames(freshResponse).includes(SESSION_COOKIE)) {
    fail("fresh token did not set a session cookie");
  }

  const tampered = `${expired.slice(0, -1)}${expired.endsWith("a") ? "b" : "a"}`;
  const tamperedResponse = await verifyMagicLink(
    new Request(
      `http://localhost/auth/verify?token=${encodeURIComponent(tampered)}&next=${encodeURIComponent(DRAFT_NEXT)}`,
    ),
  );
  const tamperedLocation = tamperedResponse.headers.get("location") ?? "";
  // Seit 29.11.: unbekannte/alte Links landen auf der Seite „Neuen Link senden“ mit E-Mail-Feld,
  // ohne Token und ohne Adresse (keine Maske, kein Vorausfüllen).
  const tamperedUrl = new URL(tamperedLocation, "http://localhost");
  if (tamperedUrl.pathname !== "/auth/abgelaufen" || tamperedUrl.searchParams.has("token") || tamperedLocation.includes(email)) {
    fail(`tampered token must reach the renew page without token or address (${tamperedLocation})`);
  }
  if (cookieNames(tamperedResponse).includes(SESSION_COOKIE)) {
    fail("tampered token set a session cookie");
  }

  const editNext = "/account/dokument/doc_owner1";
  if (safeNextPath(editNext) !== editNext) fail("re-edit path is not a safe next");
  for (const [label, next] of [
    ["login", "/account"],
    ["re-edit", editNext],
  ] as const) {
    const response = await verifyMagicLink(
      new Request(
        `http://localhost/auth/verify?token=${encodeURIComponent(expired)}&next=${encodeURIComponent(next)}`,
      ),
    );
    const location = new URL(response.headers.get("location") ?? "", "http://localhost");
    if (location.pathname !== "/auth/abgelaufen") {
      fail(`${label} expired link location is ${location.pathname}${location.search}`);
    }
    if (location.searchParams.get("token") !== expired) fail(`${label} expired page dropped the token`);
    if (safeNextPath(location.searchParams.get("next")) !== next) {
      fail(`${label} expired page dropped the redirect`);
    }
    if (cookieNames(response).includes(SESSION_COOKIE)) {
      fail(`${label} expired link set a session cookie`);
    }
  }

  const bare = await verifyMagicLink(
    new Request(`http://localhost/auth/verify?token=${encodeURIComponent(expired)}`),
  );
  const bareLocation = new URL(bare.headers.get("location") ?? "", "http://localhost");
  if (bareLocation.pathname !== "/auth/abgelaufen" || bareLocation.searchParams.get("next")) {
    fail(`expired login without next is ${bareLocation.pathname}${bareLocation.search}`);
  }
  if (cookieNames(bare).includes(SESSION_COOKIE)) {
    fail("expired login without next set a session cookie");
  }

  const unsafe = await verifyMagicLink(
    new Request(
      `http://localhost/auth/verify?token=${encodeURIComponent(expired)}&next=${encodeURIComponent("https://evil.example")}`,
    ),
  );
  const unsafeLocation = new URL(unsafe.headers.get("location") ?? "", "http://localhost");
  if (unsafeLocation.pathname !== "/auth/abgelaufen" || unsafeLocation.searchParams.get("next")) {
    fail("expired token kept an unsafe next");
  }

  const page = readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "../app/auth/abgelaufen/page.tsx"),
    "utf8",
  );
  const button = readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "../app/auth/abgelaufen/renew-link-button.tsx"),
    "utf8",
  );
  if (EXPIRED_LINK_HEADING !== "Dieser Anmeldelink ist abgelaufen") {
    fail(`expired heading is ${JSON.stringify(EXPIRED_LINK_HEADING)}`);
  }
  if (!page.includes("renewLinkHeading") || page.includes("applySessionCookie")) {
    fail("expired page heading missing or page sets a session");
  }
  if (page.includes("!isOnboardingIntakeNext(next)")) {
    fail("expired page still limits renewal to the onboarding draft");
  }
  if (!button.includes("/api/auth/magic-link") || !button.includes("RENEW_LINK_LABEL") || !button.includes("renewToken")) {
    fail("renew button does not use the existing magic-link route");
  }

  setEnv({
    RESEND_API_KEY: undefined,
    EMAIL_FROM: undefined,
    NODE_ENV: "development",
    VERCEL_ENV: undefined,
    VERCEL: undefined,
  });
  try {
    let resendBody = "";
    const logs = await capture(async () => {
      const response = await postMagicLink(
        new Request("http://localhost/api/auth/magic-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, next: DRAFT_NEXT }),
        }),
      );
      resendBody = JSON.stringify(await response.json());
      if (!response.ok) fail(`renew route status is ${response.status}`);
      if (cookieNames(response).includes(SESSION_COOKIE)) {
        fail("renew route set a session cookie");
      }
    });
    if (resendBody.includes("/auth/verify") || resendBody.includes("token=")) {
      fail("renew route returned a magic link");
    }
    if (!logs.includes("/auth/verify?")) {
      fail("renew route did not log the verify link");
    }
    if (logs.includes("session_id=cs_") || logs.includes("session_id%3Dcs_")) {
      fail("renew route logged a checkout session in the mail link");
    }
  } finally {
    restoreEnv();
  }
}

function checkDeliveryLinkBase(): void {
  const keys = ["VERCEL_ENV", "VERCEL_BRANCH_URL", "VERCEL_URL", "NEXT_PUBLIC_APP_URL"] as const;
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]])) as Record<
    (typeof keys)[number],
    string | undefined
  >;
  const restore = () => {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  };
  try {
    process.env.VERCEL_ENV = "production";
    process.env.NEXT_PUBLIC_APP_URL = "https://gobd-doku-erstellen.de";
    delete process.env.VERCEL_BRANCH_URL;
    delete process.env.VERCEL_URL;
    const prod = deliveryDocumentLinks({ documentId: "doc-1", stripeSessionId: "cs_1" });
    if (!prod.downloadUrl.startsWith(`${CANONICAL}/api/docs/doc-1/download`)) {
      fail(`production download stays on www, got ${prod.downloadUrl}`);
    }
    if (!prod.successUrl.startsWith(`${CANONICAL}/success?`)) {
      fail(`production overview stays on www, got ${prod.successUrl}`);
    }
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_BRANCH_URL = "gobd-git-preview.vercel.app";
    process.env.NEXT_PUBLIC_APP_URL = CANONICAL;
    const preview = deliveryDocumentLinks({ documentId: "doc-1", stripeSessionId: "cs_1" });
    const previewOrigin = "https://gobd-git-preview.vercel.app";
    if (!preview.downloadUrl.startsWith(`${previewOrigin}/api/docs/doc-1/download`)) {
      fail(`preview download uses the branch host, got ${preview.downloadUrl}`);
    }
    if (!preview.successUrl.startsWith(`${previewOrigin}/success?`)) {
      fail(`preview overview uses the branch host, got ${preview.successUrl}`);
    }
    const mail = buildDeliveryMail({
      contactName: "Anna Berg",
      downloadUrl: preview.downloadUrl,
      successUrl: preview.successUrl,
      version: 1,
    });
    if (!mail.html.includes(">PDF herunterladen<") || !mail.html.includes(preview.downloadUrl)) {
      fail("delivery mail download link misses the preview URL");
    }
    if (!mail.html.includes(">Zur Übersicht<") || !mail.html.includes(`${previewOrigin}/success?`)) {
      fail("delivery mail overview link misses the preview URL");
    }
  } finally {
    restore();
  }
}

checkDeliveryLinkBase();

checkIssuedContinueLink()
  .then(() => checkExpiredOnboardingLink())
  .then(() => {
    console.log("check-onboarding-mail: ok");
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
