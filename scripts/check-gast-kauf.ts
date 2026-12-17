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
  const guestStart = await import("@/lib/guest-start");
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
  ok(!("GAST_EINSTIEG_SATZ" in gast) && !("GAST_PAKET_HINWEIS" in gast), "Legal-Platzhalter GAST_EINSTIEG_SATZ und GAST_PAKET_HINWEIS entfernt");
  ok(guestStart.GUEST_LEAD === "Sie können ohne Anmeldung beginnen. Ihre Angaben bleiben bis zur Zahlung nur in diesem Browser auf Ihrem Gerät; nur Ihren Firmennamen und Ihre E-Mail-Adresse übermitteln wir beim Start der Zahlung an uns und an Stripe. Nach der Zahlung senden wir Ihnen einen Code an Ihre E-Mail-Adresse. Wenn Sie sich mit diesem Code in diesem Browser anmelden, übernehmen wir Ihre Angaben in Ihr Konto.", "GUEST_LEAD wörtlich (Legal Teil A §1)");
  ok(guestStart.GUEST_PACKAGE_LOGIN === "Bitte geben Sie Ihre E-Mail-Adresse an. Beim Start der Zahlung übermitteln wir sie zusammen mit Ihrem Firmennamen an Stripe; an diese Adresse senden wir Ihre Rechnung und nach der Zahlung einen Code für die Anmeldung. Melden Sie sich mit dem Code in diesem Browser an, dann übernehmen wir Ihre bisherigen Angaben in Ihr Konto. Hinweise finden Sie in unserer Datenschutzerklärung.", "GUEST_PACKAGE_LOGIN wörtlich (Legal Teil A §1b)");
  ok(gast.GAST_CODE_HINWEIS === "Geben Sie den Code in diesem Browser ein. Dann übernehmen wir Ihre bisherigen Angaben in Ihr Konto.", "Rückkehrseite: Code-Hinweis wörtlich");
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
  ok(mail.text.includes("Der Code gilt 24 Stunden und lässt sich einmal verwenden.") && !mail.text.includes("ebenfalls"), "Gastmail: „Der Code gilt 24 Stunden“ ohne „ebenfalls“");
  ok(mail.html.includes("Der Code gilt 24 Stunden und lässt sich einmal verwenden.") && !mail.html.includes("ebenfalls"), "Gastmail HTML: ohne „ebenfalls“");
  ok(LOGIN_MAIL_CODE_NOTE.startsWith("Der Code gilt ebenfalls 24 Stunden"), "normale Anmeldemail behält „ebenfalls“");
  ok(mail.text.includes(gast.gastMailCodeNote()) && gast.gastMailCodeNote() === LOGIN_MAIL_CODE_NOTE.replace("ebenfalls ", ""), "Gastmail: sonst gleicher Gültigkeitstext wie die Anmeldemail");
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
  ok(fragebogen.includes('<p className="lead">{GUEST_LEAD}</p>') && fragebogen.includes('<p className="lead">{GAST_DANACH_SATZ}</p>') && !fragebogen.includes("EINSTIEG_GAST_LEAD") && !fragebogen.includes("GAST_EINSTIEG_SATZ"), "Gastseite: neuer GUEST_LEAD, danach CoS-Satz; alter Absatz entfällt");
  ok(paket.includes("{GUEST_PACKAGE_LOGIN}") && !paket.includes("GAST_PAKET_HINWEIS"), "Paketseite für Gäste: neuer GUEST_PACKAGE_LOGIN");
  const form = readFileSync(path.join(process.cwd(), "app/intake/intake-form.tsx"), "utf8");
  ok(form.includes("window.location.assign(prepayHref)") && !form.includes("GUEST_PACKAGE_LOGIN"), "Gast: weiter zur Paketwahl ohne Anmeldung");
  const zahlung = readFileSync(path.join(process.cwd(), "app/fragebogen/zahlung-eingegangen/page.tsx"), "utf8");
  ok(zahlung.includes("<LoginCodeForm") && zahlung.includes("submitLabel={GAST_CODE_ERNEUT}"), "Rückkehrseite: Codefeld und Code erneut senden (bestehender Versand)");
  ok(zahlung.includes("<h1>Zahlung eingegangen</h1>") && !zahlung.includes("<h1>Anmelden</h1>"), "Rückkehrseite: H1 „Zahlung eingegangen“");
  ok(zahlung.includes("lead={GAST_CODE_HINWEIS}") && zahlung.includes("hidePasswordHint"), "Rückkehrseite: eigener Code-Hinweis, ohne „Kein Passwort …“");
  ok(readFileSync(path.join(process.cwd(), "app/login/login-code-form.tsx"), "utf8").includes("lead = LOGIN_CODE_LEAD"), "Anmeldeseite behält ihren Code-Hinweis");

  // Philip 17.12. 11:26: vor der Zahlung genau eine Basisseite.
  const basis = await import("@/lib/basis-angaben");
  const basisForm = readFileSync(path.join(process.cwd(), "app/fragebogen/basis-angaben-form.tsx"), "utf8");
  ok(basis.BASIS_H1 === "Angaben zu Ihrem Unternehmen" && fragebogen.split("<h1>{BASIS_H1}</h1>").length === 3, "Basisseite: H1 für Gast und angemeldet unbezahlt");
  ok(!fragebogen.includes("IntakeForm"), "/fragebogen zeigt vor der Zahlung keine Fragebogen-Seiten 1–5");
  ok((fragebogen.match(/<BasisAngabenForm/g) ?? []).length === 2, "/fragebogen: Basisseite für Gast und angemeldet unbezahlt");
  for (const label of ["Firmenname", "Rechtsform", "Straße und Hausnummer", "PLZ", "Ort", "Branche (Tätigkeiten)", "Größe (Mitarbeitende)", "E-Mail-Adresse der Person, die anlegt"]) {
    ok(basisForm.includes(">" + label + "<"), "Basisfeld: " + label);
  }
  ok(!/Geschäftsleitung|So läuft es heute|Muss ich klären/.test(basisForm), "Basisseite ohne Geschäftsleitung und ohne Status-Chips");
  ok(basis.BASIS_WEITER_PAKETAUSWAHL === "Weiter zur Paketauswahl" && basis.BASIS_WEITER_BESTELLUNG === "Weiter zur Bestellung", "Basisseite: Knopftexte wörtlich");
  ok(basis.joinStandort("Musterstraße 1", "12345", "Musterstadt") === "Musterstraße 1, 12345 Musterstadt", "Adresse im bestehenden Standort-Format");
  ok(JSON.stringify(basis.splitStandort("Musterstraße 1, 12345 Musterstadt")) === JSON.stringify({ street: "Musterstraße 1", zip: "12345", city: "Musterstadt" }), "Standort wieder in drei Felder");
  const { emptyAnswers } = await import("@/lib/types");
  const gespeichert = basis.antwortenMitBasis(emptyAnswers(), { ...basis.BASIS_LEER, company: "Muster GmbH", rechtsform: "GmbH", street: "Musterstraße 1", zip: "12345", city: "Musterstadt", branchen: ["Handwerk"], mitarbeitende: "2–5" });
  const a01 = gespeichert.katalog?.A01?.values ?? {};
  ok(a01.company === "Muster GmbH" && a01.rechtsform === "GmbH" && a01.standort === "Musterstraße 1, 12345 Musterstadt" && JSON.stringify(a01.branchen) === '["Handwerk"]' && a01.mitarbeitende === "2–5", "Basisangaben liegen in den bestehenden M01-Feldern (A01)");
  ok(basis.PAKET_KOSTENPFLICHTIG_BESTELLEN === "Kostenpflichtig bestellen", "Paketseite: „Kostenpflichtig bestellen“");
  const checkoutForm = readFileSync(path.join(process.cwd(), "app/checkout/checkout-form.tsx"), "utf8");
  ok(checkoutForm.includes("readBasisEmail(window.localStorage"), "Paketseite: E-Mail von der Basisseite vorbelegt");

  // Legal-Paket (final-paket-gastkauf 16.12., CoS 17.12. 10:38): Wortlaut und Schalter INTAKE_GUEST_START_ENABLED.
  const { applyLegalConditions, legalFlagsFor } = await import("@/lib/legal-content");
  const rd = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
  const dse = rd("content/legal/datenschutz-v3.md");
  const cookies = rd("content/legal/cookies-v3.md");
  const agb = rd("content/legal/agb-v3.md");
  const faq = rd("content/faq-v3.md");
  const off = legalFlagsFor(true, false, false, false, false, false);
  const on = legalFlagsFor(true, false, false, false, false, true);
  const gated: [string, string, string][] = [
    ["DSE §11 Z.104", "Nach der Paketwahl leiten wir Sie zur Bestellung auf die Stripe-Seite weiter, auch wenn Sie noch nicht angemeldet sind. Beim Start der Zahlung übermitteln wir Ihren Firmennamen, Ihre E-Mail-Adresse, den Zeitpunkt Ihrer Bestätigung der AGB, das gewählte Paket und interne Kennungen der Bestellung an unseren Server und an Stripe. Ihre E-Mail-Adresse ist auf der Stripe-Seite vorbelegt; Firmenname, Paket und Zeitpunkt stehen in den Angaben zur Zahlung bei Stripe.", "Nach dem vollständigen Fragebogen und vor der Erstellung Ihrer Dokumentation leiten wir Sie zur Bestellung auf die Stripe-Seite weiter."],
    ["DSE §9 Z.82", "Für den Zugang zu Ihrem Konto senden Sie uns Ihre E-Mail-Adresse. Wir senden Ihnen daraufhin eine Anmelde-E-Mail mit einem Anmeldelink (Magic-Link) und einem sechsstelligen Anmeldecode; Sie melden sich mit einem von beiden an. Haben Sie ohne vorherige Anmeldung bezahlt, senden wir Ihnen nach der Zahlung eine Anmelde-E-Mail mit einem Anmeldecode an die E-Mail-Adresse, die Stripe uns für die Zahlung bestätigt; das gilt auch, wenn für diese Adresse bereits ein Konto besteht. Eine automatische Anmeldung ohne Code findet nicht statt. Ein Passwort ist nicht erforderlich.", "Wir senden Ihnen daraufhin einen einmaligen Anmeldelink per E-Mail (Magic-Link). Ein Passwort ist nicht erforderlich."],
    ["DSE §9 Z.90", "Für jede Anmelde-E-Mail speichern wir in einem privaten Speicher bei Vercel Blob (Abschnitt 8) einen Datensatz mit Ihrer E-Mail-Adresse, dem Zweck des Links, seinem Ablaufzeitpunkt und der Versandkennung der E-Mail bei Resend. Den Anmeldecode speichern wir nicht im Klartext, sondern nur als kryptografischen Prüfwert (HMAC) mit seinem Ablaufzeitpunkt, abgelegt unter einem Hashwert Ihrer E-Mail-Adresse; zur Begrenzung von Fehleingaben legen wir je Prüfung einen Zählereintrag an, dessen Name aus Hashwerten gebildet ist. Link und Code gelten 24 Stunden und lassen sich zusammen nur einmal verwenden: Sobald Sie einen davon verwendet haben, ist der andere verbraucht. Nach fünf falschen Eingaben sperrt sich der Code.", "Für jeden Anmeldelink speichern"],
    ["FAQ Z.4", "Nichts. Sie können ohne Anmeldung beginnen und Ihre ersten Angaben kostenlos machen. Sie wählen dann Ihr Paket und bezahlen; die weiteren Angaben ergänzen Sie anschließend Schritt für Schritt in Ihrem Konto.", "Nichts. Sie können den Fragebogen kostenlos ausfüllen. Bezahlt wird erst nach der letzten Frage, direkt bevor Ihre Verfahrensdokumentation erstellt wird."],
    ["FAQ Z.7", "Sie können ohne Anmeldung beginnen. Ihre Angaben bleiben bis zur Zahlung in diesem Browser. Nach der Zahlung senden wir Ihnen einen Code an die E-Mail-Adresse aus der Zahlung; mit diesem Code melden Sie sich an, und wir übernehmen Ihre Angaben in Ihr Konto. Unbezahlte Angaben in Ihrem Browser verwenden wir nicht mehr, wenn sie seit mehr als 30 Tagen nicht gespeichert wurden.", "Sie geben Ihre E-Mail-Adresse ein und erhalten einen Login-Link."],
  ];
  for (const [name, neu, alt] of gated) {
    const src = name.startsWith("FAQ") ? faq : dse;
    const sOff = applyLegalConditions(src, off);
    const sOn = applyLegalConditions(src, on);
    ok(src.includes(alt) && src.includes("<!-- if:gaststart-off -->"), name + ": alter Text vorhanden, Block gaststart-off gesetzt");
    ok(sOn.includes(neu) && !sOn.includes(alt), name + ": Schalter an zeigt den neuen Text wörtlich");
    ok(sOff.includes(alt) && !sOff.includes(neu), name + ": Schalter aus zeigt den bisherigen Text");
  }
  for (const [name, src, neu, alt] of [
    ["DSE §17 Z.145", dse, "**Angaben vor der Zahlung (ohne Anmeldung).** Sie können ohne Anmeldung beginnen. Ihre ersten Angaben zu Ihrem Betrieb (Basisangaben) speichert der Fragebogen bis zur Zahlung nur im lokalen Speicher Ihres Browsers (siehe unten „Speicherung in Ihrem Browser“); an unseren Server werden sie in dieser Zeit nicht übertragen. Ausgenommen sind Ihr Firmenname und Ihre E-Mail-Adresse: Diese übermitteln wir beim Start der Zahlung zusammen mit dem gewählten Paket und dem Zeitpunkt Ihrer Bestätigung der AGB an unseren Server und an Stripe (Abschnitt 11). Nach der Zahlung senden wir Ihnen an die E-Mail-Adresse, die Stripe uns für die Zahlung bestätigt, einen Code für die Anmeldung (Abschnitt 9). Erst wenn Sie in dem Browser, in dem Sie die Angaben gemacht haben, angemeldet sind, übernehmen wir die Angaben in Ihr Konto. Ist in Ihrem Konto bereits ein Entwurf gespeichert, fragen wir Sie vorher, welchen Stand Sie behalten möchten; ohne Ihre Entscheidung überschreiben wir keinen Entwurf.", "Bis Sie Ihre Anmeldung über einen Anmeldelink bestätigt haben"],
    ["DSE §17 Z.147", dse, "Solange Sie nicht angemeldet sind, ist das bis zur Zahlung der einzige Speicherort Ihrer Basisangaben; ausgenommen sind Ihr Firmenname und Ihre E-Mail-Adresse, die wir beim Start der Zahlung an uns und an Stripe übermitteln (Abschnitt 11). Wir können die Angaben in Ihrem Browser weder einsehen noch wiederherstellen.", "ist das der einzige Speicherort; wir können diese Angaben"],
    ["Cookie-Zeile Z.50", cookies, "vor der Zahlung ohne Anmeldung der einzige Speicherort Ihrer Basisangaben. Beim Start der Zahlung übermitteln wir nur Ihren Firmennamen, Ihre E-Mail-Adresse, das gewählte Paket und den Zeitpunkt Ihrer Bestätigung der AGB an uns und an Stripe |", "vor der Anmeldung der einzige Speicherort, ohne Übertragung an uns"],
  ] as [string, string, string, string][]) {
    ok(applyLegalConditions(src, on).includes(neu) && !applyLegalConditions(src, off).includes(neu), name + ": neuer Text wörtlich, nur bei Schalter an");
    ok(!applyLegalConditions(src, on).includes(alt) && !applyLegalConditions(src, off).includes(alt), name + ": alter Satz entfällt");
  }
  const always: [string, string, string][] = [
    ["DSE §16 Überschrift", dse, "## 16. GoBD-Ampel (Ampel-Check)"],
    ["DSE §16 Text", dse, "Mit der kostenlosen GoBD-Ampel (Ampel-Check) beantworten Sie 10 Fragen zu Ihrer Buchführung und Dokumentation. Die meisten Fragen beantworten Sie mit „Ja“ oder „Nein“; bei zwei Fragen können Sie zusätzlich „Trifft nicht zu“ wählen. Ihren Namen, Ihre Firma oder Ihre E-Mail-Adresse fragen wir dafür nicht ab. Ihre Antworten bleiben während der Beantwortung in Ihrem Browser. Das Ergebnis mit der Ampelfarbe zeigen wir Ihnen direkt auf der Seite an, ohne dass Sie eine E-Mail-Adresse angeben müssen. Zur Auswertung, welche Schritte im Ampel-Check aufgerufen werden, zählt unsere eigene Statistik die Schritte ohne Cookies und ohne Ihre E-Mail-Adresse (Abschnitt 6). Diese Zählwerte löschen wir 24 Monate nach dem jeweiligen Zähltag.\n\nWenn Sie den ausführlichen Bericht als PDF per E-Mail anfordern, geben Sie Ihre E-Mail-Adresse ein. Wir übermitteln dann Ihre E-Mail-Adresse und Ihre Antworten an unseren Server, erstellen daraus den Bericht und senden ihn an diese Adresse. Eine Kopie des Berichts als Datei speichern wir nicht. Nach dem Versand speichern wir Ihre E-Mail-Adresse, Ihre Antworten, das Ergebnis (Punktzahl und Ampelfarbe), den Zeitpunkt der Anforderung, den Versandstatus und Ihren Status zu Informationen per E-Mail (Abschnitt 8). Zweck ist die Bereitstellung des angeforderten Berichts. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (vorvertragliche Maßnahmen).\n\nWenn Sie zusätzlich zustimmen, Informationen zu GoBD-Themen und Angeboten per E-Mail zu erhalten, senden wir Ihnen zuerst eine E-Mail mit einem Bestätigungslink. Erst nach Ihrer Bestätigung erhalten Sie solche Informationen. Wir speichern dazu den Zeitpunkt und den Status Ihrer Einwilligung, die Fassung des Einwilligungstexts und die IP-Adresse zum Zeitpunkt der Einwilligung (Abschnitt 8). Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Sie können die Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen, etwa über den Abmeldelink in unseren E-Mails.\n\nZum Schutz vor Missbrauch begrenzen wir die Zahl der Berichtsanforderungen. Dazu speichern wir Hashwerte Ihrer IP-Adresse und Ihrer E-Mail-Adresse mit dem Zeitpunkt und löschen sie nach 30 Tagen.\n\nSpeicherdauer: Anforderungen des Berichts ohne Einwilligung zu Informationen per E-Mail schwärzen wir 6 Monate nach dem Versand; Ihre E-Mail-Adresse und Ihre Antworten werden dabei entfernt. Eine nicht bestätigte Anmeldung zu solchen Informationen entfernen wir 30 Tage nach der Anmeldung. Nach einem Widerruf bewahren wir den Nachweis Ihrer Einwilligung und Ihres Widerrufs 3 Jahre ab dem Widerruf auf und löschen ihn danach. Ein täglicher Löschlauf setzt diese Fristen um. Eine Löschung können Sie außerdem jederzeit unter info@gobd-doku-erstellen.de verlangen."],
    ["AGB Z.84", agb, "Die vollständige, kundenspezifische Dokumentation darf der Kunde für eigene Compliance-Zwecke verwenden und an Berater/Prüfer weitergeben."],
    ["cookies sv49_arm (unverändert wie main)", cookies, "28 Tage; wird beim Widerruf gelöscht |"],
    ["DSE sv49_arm (unverändert wie main)", dse, "widerrufen Sie die Einwilligung, löschen wir es. Rechtsgrundlage ist Ihre Einwilligung (§ 25 Abs. 1 TDDDG, Art. 6 Abs. 1 lit. a DSGVO)."],
    ["DSE Z.40", dse, "Für die Übermittlung in die USA stützen wir uns darauf, dass Vercel Inc. im EU-U.S. Data Privacy Framework gelistet ist (Angemessenheitsbeschluss der EU-Kommission, Art. 45 DSGVO). Ergänzend sind im Vertrag mit Vercel Standardvertragsklauseln vereinbart (Art. 46 Abs. 2 lit. c DSGVO)."],
    ["DSE Z.96", dse, "Für die Übermittlung in die USA stützen wir uns darauf, dass Resend im EU-U.S. Data Privacy Framework gelistet ist (Angemessenheitsbeschluss der EU-Kommission, Art. 45 DSGVO). Ergänzend sind im Vertrag Standardvertragsklauseln vereinbart (Art. 46 Abs. 2 lit. c DSGVO)."],
    ["DSE Z.121", dse, "Für die Übermittlung in die USA stützen wir uns auf Standardvertragsklauseln oder auf einen Angemessenheitsbeschluss, sofern der jeweilige Anbieter im EU-U.S. Data Privacy Framework gelistet ist. Die Aufbewahrungsdauer in GA4 richtet sich nach der Einstellung im GA4-Konto; eingestellt sind 14 Monate."],
    ["DSE Z.129", dse, "Für Übermittlungen in die USA gelten Standardvertragsklauseln oder ein Angemessenheitsbeschluss, sofern der jeweilige Anbieter im EU-U.S. Data Privacy Framework gelistet ist."],
  ];
  for (const [name, src, neu] of always) {
    const sv = (g: boolean) => applyLegalConditions(src, legalFlagsFor(true, false, false, false, true, g));
    ok(sv(true).includes(neu) && sv(false).includes(neu), name + ": wörtlich, bei beiden Schalterstellungen");
  }
  for (const [name, src] of [["DSE", dse], ["cookies", cookies], ["AGB", agb], ["FAQ", faq]] as [string, string][]) {
    for (const flags of [on, off]) {
      const out = applyLegalConditions(src, flags);
      ok(!out.includes("<!-- if:") && !out.includes("<!-- endif"), name + ": keine Marker im Ergebnis");
      ok(!out.includes("TODO") && !out.includes("TEXT FOLGT"), name + ": kein TODO, kein Platzhalter");
    }
  }
  for (const flags of [on, off]) {
    const out = applyLegalConditions(dse, flags);
    ok(!out.includes("Readiness") && !out.includes("3-Minuten"), "DSE §16 ohne Readiness/3-Minuten");
    ok(!out.includes("offenen Bestelldatensatz") && !out.includes("30 Tage nach Beginn der Bestellung"), "Punkt 10 (B5, Löschlauf-Satz) nicht eingebaut");
    ok(!out.includes("Zertifizierung von") , "DSE ohne „Zertifizierung von …“");
  }
  ok(!agb.includes("Die fertige, kundenspezifische"), "AGB ohne Alt-Wort");
  for (const flags of [on, off]) {
    ok(!applyLegalConditions(cookies, flags).includes("nicht mehr neu gesetzt") && !applyLegalConditions(dse, flags).includes("Seit dem Ende des Tests"), "Punkt 7 Variante (b) nicht eingebaut (CoS 17.12. 14:21)");
  }
  ok(applyLegalConditions(dse, on).includes("Den Datensatz löschen wir spätestens zwei Tage nach Ablauf des Links."), "DSE §9 Z.90: Folgesatz zur Löschung bleibt");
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
