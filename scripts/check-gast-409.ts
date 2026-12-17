/**
 * GB-80: Gast-Checkout mit einer E-Mail, die schon ein Konto mit Firma hat.
 * Gast sieht „Für diese E-Mail-Adresse besteht bereits ein Konto. …“ mit Link „Anmelden“,
 * angemeldete Konten behalten „Für jede weitere Firma …“.
 * Nur lokale Dateien, kein Netz, kein Stripe, keine Mail.
 *
 *   npm run check:gast-409
 */
import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { POST as postCheckout } from "../app/api/checkout/route";
import { CheckoutErrorNotice } from "../app/checkout/checkout-form";
import { SESSION_COOKIE, createSessionToken, loginPath } from "../lib/auth";
import { toEntity } from "../lib/entities";
import { FRAGEBOGEN_PATH } from "../lib/fragebogen";
import {
  GAST_KONTO_BESTEHT,
  GAST_KONTO_BESTEHT_CODE,
  GAST_KONTO_LOGIN,
} from "../lib/gast-kauf";
import { V3_ONE_FIRM_MESSAGE } from "../lib/v3-firm-limit";
import { clearAllSheetReadCaches, getFileFallbackDir } from "../lib/store";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const BESTAND = "bestand-gb80@example.com";
const NEU = "neu-gb80@example.com";
const WEITERE = "Für jede weitere Firma legen Sie bitte ein eigenes Konto mit einer eigenen E-Mail-Adresse an.";

async function readTextIfPresent(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function restoreText(file: string, previous: string | null): Promise<void> {
  if (previous === null) await rm(file, { force: true });
  else await writeFile(file, previous, "utf8");
}

function checkoutRequest(email: string, sessionEmail?: string, extra: Record<string, unknown> = {}): Request {
  return new Request("http://localhost/api/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(sessionEmail ? { cookie: SESSION_COOKIE + "=" + createSessionToken(sessionEmail) } : {}),
    },
    body: JSON.stringify({
      email,
      company: "Neue Firma GmbH",
      entrepreneur: true,
      acceptedDisclaimer: true,
      acceptedTerms: true,
      paket: "einstieg",
      gast: !sessionEmail,
      ...extra,
    }),
  });
}

async function main(): Promise<void> {
  const env = process.env as Record<string, string | undefined>;
  for (const key of [
    "BLOB_READ_WRITE_TOKEN",
    "BLOB_STORE_ID",
    "RESEND_API_KEY",
    "STRIPE_SECRET_KEY",
    "STRIPE_PRICE_SETUP_ID",
    "STRIPE_PRICE_MONTHLY_ID",
    "GOOGLE_SERVICE_ACCOUNT_EMAIL",
    "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
    "GOOGLE_SHEETS_SPREADSHEET_ID",
    "VERCEL",
    "VERCEL_ENV",
  ]) {
    delete env[key];
  }
  env.NODE_ENV = "test";
  // Die Ein-Firma-Grenze gilt nur im neuen Preismodell.
  env.PRICING_MODEL = "v2";
  env.MAGIC_LINK_SECRET = env.MAGIC_LINK_SECRET || "check-gast-409-magic";
  clearAllSheetReadCaches();

  const dirs = [getFileFallbackDir(), path.join(tmpdir(), "gobd-data")];
  const files = dirs.flatMap((dir) => ["entities.json", "intakes.json", "plans.json"].map((name) => path.join(dir, name)));
  const previous = await Promise.all(files.map(readTextIfPresent));
  try {
    await Promise.all(dirs.map((dir) => mkdir(dir, { recursive: true })));
    const firm = toEntity(
      BESTAND,
      { name: "Bestand GmbH", street: "Teststraße 1", zip: "10115", city: "Berlin" },
      "ent_gb80_bestand",
      "2026-10-01T00:00:00.000Z",
    );
    for (const dir of dirs) {
      await writeFile(path.join(dir, "entities.json"), JSON.stringify([firm]), "utf8");
    }
    clearAllSheetReadCaches();

    // 1. Gast mit bestehendem Konto (Firma vorhanden).
    const guest = await postCheckout(checkoutRequest(BESTAND));
    const guestBody = (await guest.json()) as { error?: string; code?: string; loginUrl?: string; url?: string };
    ok(guest.status === 409, "Gast mit bestehendem Konto: 409 (got " + guest.status + ")");
    ok(
      guestBody.error === "Für diese E-Mail-Adresse besteht bereits ein Konto. Bitte melden Sie sich an, um zu bestellen." &&
        guestBody.error === GAST_KONTO_BESTEHT,
      "Gast: neuer Wortlaut wörtlich",
    );
    ok(guestBody.code === "account_exists" && guestBody.code === GAST_KONTO_BESTEHT_CODE, "Gast: code account_exists");
    ok(guestBody.loginUrl === loginPath(FRAGEBOGEN_PATH) && guestBody.loginUrl === GAST_KONTO_LOGIN, "Gast: loginUrl wie „Bereits Kunde? Anmelden“ auf der Paketseite");
    ok(!guestBody.url, "Gast: keine Checkout-URL");
    const guestNoFlag = await postCheckout(checkoutRequest(BESTAND, undefined, { gast: false }));
    const guestNoFlagBody = (await guestNoFlag.json()) as { error?: string; code?: string };
    ok(guestNoFlag.status === 409 && guestNoFlagBody.error === GAST_KONTO_BESTEHT, "ohne Sitzung auch ohne gast-Flag: neuer Wortlaut");

    // 2. Angemeldet: bisherige Meldung unverändert.
    const signedIn = await postCheckout(checkoutRequest(BESTAND, BESTAND));
    const signedInBody = (await signedIn.json()) as { error?: string; code?: string };
    ok(signedIn.status === 409, "angemeldet, weitere Firma: 409 (got " + signedIn.status + ")");
    ok(signedInBody.error === WEITERE && signedInBody.error === V3_ONE_FIRM_MESSAGE, "angemeldet: „Für jede weitere Firma …“ unverändert");
    ok(signedInBody.code === undefined, "angemeldet: kein account_exists");

    // Gast mit neuer E-Mail: kein 409, Checkout startet (lokaler Stub).
    const fresh = await postCheckout(checkoutRequest(NEU));
    const freshBody = (await fresh.json()) as { url?: string; error?: string };
    ok(fresh.status === 200 && Boolean(freshBody.url), "Gast mit neuer E-Mail: Checkout startet (got " + fresh.status + " " + (freshBody.error ?? "") + ")");
  } finally {
    await Promise.all(files.map((file, index) => restoreText(file, previous[index] ?? null)));
    clearAllSheetReadCaches();
  }

  // 3. Oberfläche: Hinweis mit Link „Anmelden“, Basisdaten im Browser bleiben.
  const notice = renderToStaticMarkup(createElement(CheckoutErrorNotice, { error: GAST_KONTO_BESTEHT, accountExists: true }));
  ok(notice.includes(GAST_KONTO_BESTEHT), "Hinweis zeigt den neuen Wortlaut");
  ok(notice.includes('<a href="' + GAST_KONTO_LOGIN + '">Anmelden</a>'), "Hinweis mit Link „Anmelden“ auf /login?next=/fragebogen");
  ok(notice.includes('role="alert"'), "Hinweis als role=alert");
  const plain = renderToStaticMarkup(createElement(CheckoutErrorNotice, { error: WEITERE, accountExists: false }));
  ok(plain.includes(WEITERE) && !plain.includes("<a "), "andere Fehler ohne Anmelde-Link");
  ok(renderToStaticMarkup(createElement(CheckoutErrorNotice, { error: "", accountExists: true })) === "", "ohne Fehler kein Hinweis");

  const form = await readFile("app/checkout/checkout-form.tsx", "utf8");
  const submit = form.slice(form.indexOf("async function onSubmit"), form.indexOf("return (", form.indexOf("async function onSubmit")));
  ok(!/removeItem|\.clear\(|removeGuestDraftEntry|removeBasis/.test(submit), "Absenden löscht keine Browser-Daten (auch nicht bei 409)");
  ok(submit.includes("setAccountExists(data.code === GAST_KONTO_BESTEHT_CODE)"), "Link bei code account_exists");
  const noticeAt = form.indexOf("<CheckoutErrorNotice");
  const buttonAt = form.indexOf('<button className="btn" type="submit"');
  ok(noticeAt > 0 && buttonAt > noticeAt && !form.slice(noticeAt, buttonAt).includes("</"), "Hinweis steht direkt über dem Bestellknopf");
  const paket = await readFile("app/fragebogen/paket/page.tsx", "utf8");
  ok(paket.includes("loginPath(FRAGEBOGEN_PATH)"), "Paketseite verlinkt die Anmeldung mit next=/fragebogen");

  console.log("check:gast-409 ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
