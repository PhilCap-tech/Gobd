/**
 * GB-76 Gastkauf ohne Anmeldung: Rückkehr mit Code, eine Bestellmail je Session.
 * Nur lokale Dateien, kein Netz, kein Stripe, keine Mail (Resend-Schlüssel entfernt).
 *
 *   npm run check:gast-kauf
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const BANNED = /fertig|\breicht\b|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|prüfsicher|zertifiziert|bestseller|intake|minute/i;
const ORIGIN = "https://preview.example.test";
const RUN = randomBytes(4).toString("hex");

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
  // Offline: kein Blob, keine Sheets, kein Resend, kein Stripe.
  for (const key of [
    "BLOB_READ_WRITE_TOKEN",
    "RESEND_API_KEY",
    "STRIPE_SECRET_KEY",
    "GOOGLE_SERVICE_ACCOUNT_EMAIL",
    "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
    "GOOGLE_SHEETS_SPREADSHEET_ID",
    "VERCEL_ENV",
    "VERCEL_REGION",
  ]) {
    delete process.env[key];
  }
  process.env.MAGIC_LINK_SECRET = "check-gast-kauf-magic";
  process.env.MEASURE_HMAC_SECRET = "check-gast-kauf-hmac";
  process.env.npm_lifecycle_event = "check:gast-kauf";

  const gast = await import("@/lib/gast-kauf");
  const { gastReturnStep } = await import("@/lib/gast-kauf-return");
  const { safeNextPath } = await import("@/lib/auth");
  const ops = await import("@/lib/ops");
  const onboarding = await import("@/lib/buyer-onboarding");
  const { LOGIN_MAIL_CODE_NOTE } = await import("@/lib/login-code-copy");
  const { sweepLoginCodes, LOGIN_CODE_RETENTION_MS } = await import("@/lib/login-code-sweep");

  // Bestelldaten aus der Session.
  const sid = "cs_test_a1b2c3d4e5f6g7h8" + RUN;
  const guestSession = {
    id: sid,
    success_url: "https://gobd.example" + gast.GAST_ZAHLUNG_PATH + "?session_id={CHECKOUT_SESSION_ID}",
    created: 1765843200,
    amount_total: 11781,
    total_details: { amount_tax: 1881 },
    metadata: { company: "Muster GmbH", gobd_plan: "single" },
  };
  const order = gast.gastOrderFromSession(guestSession);
  ok(order && order.netCents === 9900 && order.taxCents === 1881 && order.grossCents === 11781, "Beträge netto/USt/brutto aus der Session");
  ok(order?.orderNumber === "A1B2C3D4E5", "Bestellnummer ist die Kurzform der Session-ID");
  ok(order?.plan === "single" && gast.gastOrderFromSession({ ...guestSession, metadata: { company: "x", gobd_plan: "member" } })?.plan === "member", "Paket Einmalig/Dauerhaft aus gobd_plan");
  ok(gast.gastOrderFromSession({ ...guestSession, success_url: "https://gobd.example/intake?session_id={CHECKOUT_SESSION_ID}" }) === null, "kein Gastkauf ohne Gast-Rückkehradresse");
  ok(gast.gastReturnUrl("https://x.test") === "https://x.test/fragebogen/zahlung-eingegangen?session_id={CHECKOUT_SESSION_ID}", "Rückkehradresse des Gastkaufs");
  ok(gast.gastZahlungText("a@b.de") === "Vielen Dank, Ihre Zahlung ist eingegangen. Wir haben Ihnen einen 6-stelligen Code an a@b.de geschickt.", "freigegebener Satz wörtlich");
  ok(gast.GAST_EINSTIEG_SATZ === "[TEXT FOLGT – Legal]" && gast.GAST_PAKET_HINWEIS === "[TEXT FOLGT – Legal]", "Legal-Platzhalter gesetzt (Merge-Blocker)");
  ok(safeNextPath("/intake?session_id=" + sid + "&grant=set") === "/intake?session_id=" + sid + "&grant=set", "Ziel nach dem Code behält grant=set");

  // Checkout: Gast-Rückkehr, keine neuen Metadaten.
  const { buildPlanCheckoutParams } = await import("@/lib/plan-checkout");
  const params = await quiet(async () =>
    buildPlanCheckoutParams({
      kind: "entry",
      member: false,
      email: "gast@example.com",
      company: "Muster GmbH",
      agbAcceptedAt: "2026-12-16T13:00:00.000Z",
      prices: { entry: "price_e", year: "price_y", addonYear: "price_a" },
      guestReturn: true,
    }),
  );
  ok(String(params.success_url).includes(gast.GAST_ZAHLUNG_PATH + "?session_id={CHECKOUT_SESSION_ID}"), "Gastkauf kehrt auf die Code-Seite zurück");
  ok(params.customer_email === "gast@example.com" && !params.customer, "Gast: nur customer_email, kein bekannter Stripe-Kunde");
  const metaKeys = Object.keys(params.metadata ?? {}).sort();
  ok(
    JSON.stringify(metaKeys) === JSON.stringify(["agb_accepted_at", "audience", "company", "gobd_kind", "gobd_plan", "product"]),
    "Metadaten nur Firma, Paket, AGB-Zeitpunkt und Kennungen: " + metaKeys.join(","),
  );
  const route = readFileSync(path.join(process.cwd(), "app/api/checkout/route.ts"), "utf8");
  ok(route.includes("customerId: guestReturn ? undefined : await reusableCustomerId(email)"), "Gast: kein Kunde aus der getippten Adresse");

  // Rückkehrseite.
  const delivered: unknown[] = [];
  const grants = new Map<string, string>();
  const paid = {
    email: "Gast." + RUN + "@Example.com",
    company: "Muster GmbH",
    stripeSessionId: sid,
    stripeCustomerId: "",
    stub: false,
    guestOrder: order ?? undefined,
  };
  const io = (resolved: unknown) => ({
    resolve: async () => resolved as never,
    grantEmail: async (id: string) => grants.get(id) ?? null,
    recordGrant: async (id: string, email: string) => {
      grants.set(id, email);
    },
    deliver: async (input: unknown) => {
      delivered.push(input);
      return "sent" as const;
    },
  });
  const unpaid = await gastReturnStep(sid, null, io({ error: "not_paid" }));
  ok(unpaid.kind === "redirect" && delivered.length === 0 && grants.size === 0, "unbezahlt: keine Mail, kein Nachweis, kein Login");
  const notGuest = await gastReturnStep(sid, null, io({ ...paid, guestOrder: undefined }));
  ok(notGuest.kind === "redirect" && delivered.length === 0, "kein Gastkauf: bisheriger Weg, keine Mail von hier");
  const signedIn = await gastReturnStep(sid, "jemand@example.com", io(paid));
  ok(signedIn.kind === "redirect" && delivered.length === 0, "angemeldet: bisheriger Weg über /intake");
  const step = await gastReturnStep(sid, null, io(paid));
  ok(step.kind === "code" && step.email === paid.email.toLowerCase(), "bezahlt: Code-Seite mit der Stripe-Adresse");
  ok(step.kind === "code" && step.next === "/intake?session_id=" + sid + "&grant=set", "nach dem Code: Dankeseite");
  ok(delivered.length === 1 && (delivered[0] as { guestOrder?: unknown }).guestOrder === order, "bezahlt: Bestellmail mit Code angestoßen (Mock)");
  ok(grants.get(sid) === paid.email.toLowerCase(), "Sitzungsnachweis gesetzt: nackte session_id führt danach nur zur Anmeldung");
  ok(!("cookie" in step), "kein Login ohne Code");

  // Bestellmail.
  const mail = ops.buildGuestOrderMail({ order: order!, code: "123456", magicLinkUrl: ORIGIN + "/auth/verify?token=abc" });
  ok(mail.subject === gast.GAST_MAIL_SUBJECT, "Betreff");
  ok(mail.html.includes("123456") && mail.text.includes("123456"), "Code in der Mail");
  ok(mail.text.includes(LOGIN_MAIL_CODE_NOTE), "bestehender Gültigkeitstext");
  ok(mail.text.includes(ops.CUSTOMER_ONBOARDING_DISCLAIMER) && mail.text.includes(ops.CUSTOMER_ONBOARDING_SIGNATURE), "Hinweis und Gruß wie in der Willkommensmail");
  ok(mail.text.includes("Ihr Ansprechpartner:") && mail.text.includes("/account") && mail.text.includes("/faq"), "Konto, Fragen, Ansprechpartner wie in der Willkommensmail");
  ok(mail.text.includes("99,00 €") && mail.text.includes("18,81 €") && mail.text.includes("117,81 €") && mail.text.includes("Einmalig"), "Bestelldaten in der Mail");
  ok(mail.html.includes("https://gobd.example") === false && mail.html.includes("/auth/verify?token=abc"), "Link als Ausweg");
  const newTexts = [
    gast.GAST_MAIL_SUBJECT,
    gast.GAST_MAIL_THANKS,
    gast.GAST_MAIL_ORDER_HEADING,
    ...Object.values(gast.GAST_MAIL_LABELS),
    ...Object.values(gast.GAST_MAIL_PLAN),
    gast.GAST_MAIL_CODE_INTRO,
    gast.GAST_MAIL_LINK_INTRO,
    gast.GAST_MAIL_LINK_LABEL,
    gast.GAST_MAIL_STEPS_HEADING,
    ...gast.GAST_MAIL_STEPS,
    gast.GAST_BEREITS_KUNDE,
    gast.GAST_CODE_ERNEUT,
    gast.gastZahlungText("a@b.de"),
  ];
  for (const text of newTexts) ok(!BANNED.test(text) && !/\b(du|dein|deine|dir)\b/i.test(text), "Sie-Form, keine verbotenen Wörter: " + text.slice(0, 40));
  ok(!BANNED.test(mail.text.replace(/https?:\S+/g, "")), "ganze Mail ohne verbotene Wörter");

  // Genau eine Mail je Session, Gast und bestehender Weg.
  const root = mkdtempSync(path.join(tmpdir(), "gast-kauf-"));
  onboarding.setBuyerOnboardingTestHooks({ dir: root });
  ok(onboarding.onboardingMailKind({ guestOrder: order }) === "gast" && onboarding.onboardingMailKind({}) === "willkommen", "Gastkauf: Bestellmail statt Willkommensmail");
  const email = "gast.once." + RUN + "@example.com";
  const first = await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid, company: "Muster GmbH", guestOrder: order }));
  const second = await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid, company: "Muster GmbH", guestOrder: order }));
  const third = await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid, company: "Muster GmbH" }));
  // Auf Vercel gilt der Stub nicht als zugestellt; maßgeblich ist, dass nach einer zugestellten Mail keine zweite folgt.
  const deliveredFirst = first === "sent" || first === "stub";
  if (!deliveredFirst) await onboarding.plantBuyerOnboardingMarker(sid, { email, status: "sent", at: new Date().toISOString() });
  const second2 = deliveredFirst ? second : await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid, company: "Muster GmbH", guestOrder: order }));
  const third2 = deliveredFirst ? third : await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid, company: "Muster GmbH" }));
  ok((deliveredFirst || first === "failed") && second2 === "skipped" && third2 === "skipped", "eine Mail je Session: Webhook oder Rückkehr, wer zuerst kommt (" + [first, second2, third2].join(",") + ")");
  const sid2 = sid + "x";
  const a = await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid2, company: "Alt GmbH" }));
  const b = await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid2, company: "Alt GmbH", guestOrder: order }));
  const deliveredA = a === "sent" || a === "stub";
  if (!deliveredA) await onboarding.plantBuyerOnboardingMarker(sid2, { email, status: "sent", at: new Date().toISOString() });
  const b2 = deliveredA ? b : await quiet(() => onboarding.deliverBuyerOnboarding({ email, sessionId: sid2, company: "Alt GmbH", guestOrder: order }));
  ok((deliveredA || a === "failed") && b2 === "skipped", "bestehender Weg: Willkommensmail einmal, danach keine Gastmail (" + [a, b2].join(",") + ")");
  onboarding.setBuyerOnboardingTestHooks(null);

  // Code: falsch -> kein Login, richtig -> Login.
  const { createMagicToken } = await import("@/lib/auth");
  const { saveLoginCode } = await import("@/lib/login-code");
  const { completeLoginCodeRequest } = await import("@/app/api/auth/code/route");
  const { setOwnerNoticeTestMode, resetOwnerNoticeQueueForTest } = await import("@/lib/owner-notice");
  const { setMeasureClaimRootForTest } = await import("@/lib/measure-claim");
  const { setMeasureVercelEnvForTest } = await import("@/lib/measure-test");
  setMeasureClaimRootForTest(path.join(root, "claims"));
  setMeasureVercelEnvForTest("preview");
  setOwnerNoticeTestMode(true);
  resetOwnerNoticeQueueForTest();
  const buyer = "gast.code." + RUN + "@example.com";
  const token = (await createMagicToken(buyer)) ?? "";
  ok(await saveLoginCode({ email: buyer, code: "482917", linkToken: token }), "Code gespeichert (lokal)");
  const next = "/intake?session_id=" + sid + "&grant=set";
  const call = (code: string) =>
    quiet(() =>
      completeLoginCodeRequest(
        new Request(new URL("/api/auth/code", ORIGIN), {
          method: "POST",
          headers: { "content-type": "application/json", origin: ORIGIN, "user-agent": "Mozilla/5.0 check", "x-forwarded-for": "198.18.7." + (parseInt(RUN.slice(0, 2), 16) % 250) },
          body: JSON.stringify({ code, next }),
        }),
        { code, next },
        { resolveOwner: async (value) => (value === next ? buyer : ""), resolveRenew: async () => "" },
      ),
    );
  const wrong = await call("000000");
  ok(wrong.status === 400 && !(wrong.headers.get("set-cookie") ?? "").includes("gobd_session="), "falscher Code: kein Login");
  const right = await call("482917");
  const body = (await right.json()) as { ok?: boolean; redirect?: string };
  ok(right.status === 200 && body.ok === true && (right.headers.get("set-cookie") ?? "").includes("gobd_session="), "richtiger Code: Login");
  ok(body.redirect === next, "nach dem Login: Dankeseite mit Übernahme des Browser-Entwurfs");
  const again = await call("482917");
  ok(again.status === 400, "Code nur einmal verwendbar");

  // Löschlauf: Codes und Zähler älter als 24 Stunden.
  const now = Date.now();
  const removed: string[] = [];
  const entries = [
    { key: "alt", at: now - LOGIN_CODE_RETENTION_MS - 1 },
    { key: "grenze", at: now - LOGIN_CODE_RETENTION_MS },
    { key: "neu", at: now - 60_000 },
  ];
  const dry = await sweepLoginCodes({ list: async () => entries, remove: async (keys) => void removed.push(...keys) }, { execute: false, now });
  ok(dry.due === 2 && dry.deleted === 0 && removed.length === 0, "Trockenlauf zählt nur");
  const run = await sweepLoginCodes({ list: async () => entries, remove: async (keys) => void removed.push(...keys) }, { execute: true, now });
  ok(run.deleted === 2 && removed.join(",") === "alt,grenze", "ausführen: älter als 24 Stunden gelöscht, neuere bleiben");
  ok(LOGIN_CODE_RETENTION_MS === 24 * 60 * 60 * 1000, "Aufbewahrung 24 Stunden");

  // Seiten.
  const paket = readFileSync(path.join(process.cwd(), "app/fragebogen/paket/page.tsx"), "utf8");
  ok(paket.includes("<CheckoutForm\n            gast") && paket.includes("{GAST_BEREITS_KUNDE}") && !paket.includes("LoginForm"), "Paketseite für Gäste: Kauf ohne Anmeldung, Anmelden optional");
  const fragebogen = readFileSync(path.join(process.cwd(), "app/fragebogen/page.tsx"), "utf8");
  ok(fragebogen.includes("{GAST_EINSTIEG_SATZ}") && !fragebogen.includes("{EINSTIEG_LOGIN_SATZ}"), "Gastseite: eigener Satz statt Anmeldepflicht");
  const form = readFileSync(path.join(process.cwd(), "app/intake/intake-form.tsx"), "utf8");
  ok(form.includes("window.location.assign(prepayHref)") && !form.includes("GUEST_PACKAGE_LOGIN"), "Gast: weiter zur Paketwahl ohne Anmeldung");
  const zahlung = readFileSync(path.join(process.cwd(), "app/fragebogen/zahlung-eingegangen/page.tsx"), "utf8");
  ok(zahlung.includes("<LoginCodeForm") && zahlung.includes("submitLabel={GAST_CODE_ERNEUT}"), "Rückkehrseite: Codefeld und Code erneut senden (bestehender Versand)");
}

main().then(
  () => {
    console.log("check-gast-kauf: ok");
    process.exit(0);
  },
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
