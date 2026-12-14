/**
 * Buchungslogik „Dauerhaft“ (Flag `offer_dauerhaft_card`, Paketwahl-Ziel, Preise).
 * Rendering der Konto-Übersicht: scripts/check-account-dashboard.tsx.
 * Synthetische Daten, kein Netz, kein Stripe, keine Mail.
 *  - Flag aus / leer / Spalte fehlt: keine Karte, Firmenkarte byte-gleich zur Basis.
 *  - Flag an + Inhaber:in: Karte, Ziel mit Firma, ohne Paketvorauswahl.
 *  - Mitwirkende (Sitzung ≠ Inhaber:in): keine Karte.
 *  - Flag überlebt das Zurückschreiben der Zeile; fehlende Spalte wird nicht erzeugt.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountCompanyCard } from "../components/account-company-card";
import { accountCompanyCards } from "../lib/account-hub";
import {
  aktivVonGesamt,
  DAUERHAFT_KARTE,
  dauerhaftCheckoutHref,
  dauerhaftKarteEntity,
  MITWIRKENDE_KARTE,
  mitwirkendeKarteItems,
} from "../lib/dauerhaft-karte";
import {
  emptyEntity,
  ENTITY_SHEET_COLUMNS,
  entityOffersDauerhaftCard,
  entitySheetValues,
  parseEntity,
  type Entity,
} from "../lib/entities";
import { emptyAnswers } from "../lib/types";
import { ensureGesamt } from "../lib/module/status";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { emptyMembership, type Membership } from "../lib/memberships";
import { V3_ENTRY_CENTS, V3_YEAR_CENTS } from "../lib/pricing";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const OWNER = "inhaber@example.com";
const OTHER = "mitwirkende@example.com";

function firm(overrides: Partial<Entity> = {}): Entity {
  return {
    ...emptyEntity(),
    entityId: "ent_beispiel",
    userEmail: OWNER,
    name: "Beispiel Handel GmbH",
    street: "Musterweg 1",
    zip: "12345",
    city: "Musterstadt",
    createdAt: "2026-04-01T10:00:00.000Z",
    updatedAt: "2026-04-01T10:00:00.000Z",
    checkoutPrefill: "done",
    ...overrides,
  };
}

function loginDraft(overrides: Partial<IntakeDraft> = {}): IntakeDraft {
  return {
    draftKey: `email:${OWNER}:ent_beispiel:gesamt`,
    email: OWNER,
    stripeSessionId: "",
    documentId: "",
    entityId: "ent_beispiel",
    step: 3,
    answers: ensureGesamt(emptyAnswers()),
    updatedAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

function member(overrides: Partial<Membership>): Membership {
  return {
    ...emptyMembership(),
    membershipId: "m1",
    ownerEmail: OWNER,
    entityId: "ent_beispiel",
    ...overrides,
  };
}

function pick(entities: Entity[], sessionEmail = OWNER, extra: { compAccess?: boolean; alreadyPurchased?: boolean } = {}) {
  return dauerhaftKarteEntity({
    sessionEmail,
    entities,
    compAccess: extra.compAccess ?? false,
    alreadyPurchased: extra.alreadyPurchased ?? false,
  });
}

function renderCompanyCard(extra: { statusLabel?: string } = {}): string {
  const hub = accountCompanyCards([firm()], [], [loginDraft()]);
  return hub.groups
    .map((group) =>
      renderToStaticMarkup(
        createElement(AccountCompanyCard, {
          email: OWNER,
          group,
          empty: group.families.length === 0 && group.continueDrafts.length === 0,
          ...extra,
        }),
      ),
    )
    .join("\n");
}

// 1) Flag aus: keine Karte --------------------------------------------------
ok(!entityOffersDauerhaftCard(firm()), "ohne Wert: aus");
ok(!entityOffersDauerhaftCard(firm({ offerDauerhaftCard: "" })), "leerer Wert: aus");
ok(!entityOffersDauerhaftCard(firm({ offerDauerhaftCard: "0" })), "Wert 0: aus");
ok(!entityOffersDauerhaftCard(firm({ offerDauerhaftCard: "ja" })), "Wert ja: aus (nur \"1\")");
ok(pick([firm()]) === null, "Flag aus: keine Firma für die Karte");
ok(pick([firm({ offerDauerhaftCard: "0" })]) === null, "Flag 0: keine Karte");

// 2) Flag an + Inhaber:in ---------------------------------------------------
const flagged = firm({ offerDauerhaftCard: "1" });
ok(pick([flagged])?.entityId === "ent_beispiel", "Flag an + Inhaber:in: Firma für die Karte");
ok(
  pick([firm({ entityId: "ent_zwei", name: "Zwei GmbH" }), flagged])?.entityId === "ent_beispiel",
  "Flag gilt je Firma: nur die markierte Firma",
);
ok(pick([flagged], OWNER.toUpperCase()) !== null, "Vergleich der Mail ohne Groß-/Kleinschreibung");

// 3) Mitwirkende / Sonderfälle: keine Karte -----------------------------------
ok(pick([flagged], OTHER) === null, "Sitzung ≠ Inhaber:in (Mitwirkende): keine Karte");
ok(pick([flagged], "") === null, "ohne Sitzungsmail: keine Karte");
ok(pick([flagged], OWNER, { compAccess: true }) === null, "Comp-/Digistore24-Zugang: keine Karte");
ok(pick([flagged], OWNER, { alreadyPurchased: true }) === null, "Plan oder offene Zahlung: keine Karte mehr");

// 4) Ziel des Knopfs: Firma und Paket vorbelegt ----------------------------------
{
  const withDraft = dauerhaftCheckoutHref("ent_beispiel", [loginDraft()]);
  const url = new URL(withDraft, "http://local.invalid");
  ok(url.pathname === "/fragebogen/paket", "mit Login-Entwurf: bestehende Paketwahl");
  ok(url.searchParams.get("draftKey") === `email:${OWNER}:ent_beispiel:gesamt`, "Entwurfsschlüssel der Firma geht mit");
  ok(url.searchParams.get("entity_id") === "ent_beispiel", "Paketwahl: Firma vorbelegt");
  ok(url.searchParams.get("paket") === "mitglied", "Paketwahl: Paket „Dauerhaft“ (mitglied) vorbelegt");
  const neutral = new URL(dauerhaftCheckoutHref("ent_beispiel", [loginDraft()], { vorauswahl: "keine" }), "http://local.invalid");
  ok(neutral.pathname === "/fragebogen/paket" && neutral.searchParams.get("draftKey") === url.searchParams.get("draftKey") && neutral.searchParams.get("paket") === null, "neutrale Paketkarte: gleiches Ziel, kein Paket vorbelegt");

  const noDraft = new URL(dauerhaftCheckoutHref("ent_beispiel", []), "http://local.invalid");
  ok(noDraft.pathname === "/checkout", "ohne Entwurf: bestehender /checkout");
  ok(noDraft.searchParams.get("entity_id") === "ent_beispiel", "/checkout: entity_id wie im bisherigen Kaufweg");
  ok(noDraft.searchParams.get("paket") === "mitglied", "/checkout: Paket „Dauerhaft“ vorbelegt");

  const foreign = new URL(
    dauerhaftCheckoutHref("ent_beispiel", [loginDraft({ draftKey: `email:${OWNER}:ent_andere:gesamt`, entityId: "ent_andere" })]),
    "http://local.invalid",
  );
  ok(foreign.pathname === "/checkout", "Entwurf einer anderen Firma wird nicht übernommen");
  const paid = new URL(
    dauerhaftCheckoutHref("ent_beispiel", [loginDraft({ stripeSessionId: "cs_test_x" })]),
    "http://local.invalid",
  );
  ok(paid.pathname === "/checkout", "bereits gebundener Entwurf wird nicht als Login-Entwurf genommen");
}

// 5) Preise stimmen mit lib/pricing.ts (Design A, Philip 13.12.) -----------------
ok(V3_ENTRY_CENTS === 9900 && V3_YEAR_CENTS === 4900, "Preise unverändert: 99 € + 49 €");
ok(DAUERHAFT_KARTE.price === "99 € einmalig + 49 €/Jahr netto", "Preiszeile 99 € einmalig + 49 €/Jahr netto");
ok(DAUERHAFT_KARTE.button === "Jetzt kompletten Zugang buchen", "Knopftext Einladen-Sperre wie freigegeben");
ok(DAUERHAFT_KARTE.paketeTitle === "Pakete" && DAUERHAFT_KARTE.paketeButton === "Pakete ansehen", "neutrale Paketkarte: Titel und Knopf (CoS 14.12.)");
ok(
  DAUERHAFT_KARTE.paketeText ===
    "Sie haben die Wahl zwischen den Paketen „Einmalig“ und „Dauerhaft“. Die Zahlung wird erst fällig, wenn die Verfahrensdokumentation erstellt werden soll.",
  "neutrale Paketkarte: Text wie freigegeben",
);

// 6) Firmenkarte: kein Badge „Noch nicht bestellt“ (Philip 14.12.) ---------------------
{
  const off = renderCompanyCard();
  ok(renderCompanyCard({ statusLabel: "" }) === off, "leere Statusmarke = ohne Statusmarke");
  ok(off.startsWith('<article class="card entity-card"><h2>'), "ungebucht: Firmenkarte beginnt mit <article><h2>, ohne Kopfzeile");
  ok(!off.includes("pay-status") && !off.includes("Noch nicht bestellt"), "ungebucht: kein Status-Badge");
  const page = readFileSync("app/account/page.tsx", "utf8");
  ok(!page.includes("companyStatus") && !page.includes("Noch nicht bestellt"), "Konto-Seite gibt keine Marke „Noch nicht bestellt“ mehr an die Firmenkarte");
  ok(!JSON.stringify(DAUERHAFT_KARTE).includes("Noch nicht bestellt"), "Text „Noch nicht bestellt“ entfernt");
  // Gebucht: eine übergebene Marke rendert wie bisher (Komponente unverändert).
  const booked = renderCompanyCard({ statusLabel: "Gebucht" });
  ok(booked.includes('<span class="pay-status">Gebucht</span>'), "gebucht: Badge rendert wie bisher");
  const unwrapped = booked.replace(
    /<div class="pay-head"><div>([\s\S]*?)<\/div><span class="pay-status">[^<]*<\/span><\/div>/,
    "$1",
  );
  ok(unwrapped === off, "gebucht: außer Kopfzeile und Marke ist die Firmenkarte identisch");
}

// 7) Mitwirkende aus echten Mitgliedschaften --------------------------------------
{
  const rows = [
    member({ membershipId: "m1", memberEmail: "a@example.com", status: "active", moduleIds: "" }),
    member({ membershipId: "m2", memberEmail: "b@example.com", status: "active", moduleIds: "m01,m03" }),
    member({ membershipId: "m3", memberEmail: "c@example.com", status: "revoked" }),
    member({ membershipId: "m4", memberEmail: "d@example.com", status: "pending" }),
  ];
  const items = mitwirkendeKarteItems(rows);
  ok(items.length === 3, "widerrufene Mitgliedschaften fehlen");
  ok(aktivVonGesamt(items) === "2 von 3 aktiv", "Zähler: 2 von 3 aktiv");
}

// 9) Sheet-Spalte: lesen, zurückschreiben, fehlende Spalte -----------------------------
{
  const withCol = [...ENTITY_SHEET_COLUMNS];
  ok(withCol.includes("offer_dauerhaft_card"), "Spalte offer_dauerhaft_card ist Teil des Entities-Kopfs");
  const oldHeader = withCol.filter((col) => col !== "offer_dauerhaft_card");
  const oldRow = entitySheetValues(flagged, oldHeader);
  ok(oldRow.length === oldHeader.length, "Kopf ohne Spalte: Zeile bekommt keine zusätzliche Zelle");
  const parsedOld = parseEntity(oldHeader, oldRow);
  ok(!entityOffersDauerhaftCard(parsedOld), "fehlende Spalte = aus");

  const row = entitySheetValues(flagged, withCol);
  ok(parseEntity(withCol, row).offerDauerhaftCard === "1", "Spalte mit 1 wird gelesen");
  // Firma speichern (Konto): updateEntity kopiert die Zeile; das Flag bleibt.
  const resaved: Entity = { ...parseEntity(withCol, row), name: "Beispiel Handel GmbH & Co.", updatedAt: "2026-12-11T10:00:00.000Z" };
  ok(entitySheetValues(resaved, withCol)[withCol.indexOf("offer_dauerhaft_card")] === "1", "Flag bleibt beim Speichern der Firma");
  const reordered = ["offer_dauerhaft_card", ...oldHeader];
  ok(
    parseEntity(reordered, entitySheetValues(flagged, reordered)).offerDauerhaftCard === "1",
    "Spaltenreihenfolge egal (Zuordnung über den Kopf)",
  );
}

// 10) Keine Mail, kein Stripe-Aufruf in der Kartenlogik ------------------------------
{
  for (const file of ["../lib/dauerhaft-karte.ts", "../components/account-dashboard.tsx"]) {
    const src = readFileSync(new URL(file, import.meta.url), "utf8");
    ok(!/from "@\/lib\/(stripe|mail|resend|email|membership-mail|onboarding)/.test(src), `${file}: keine Mail-/Stripe-Imports`);
    ok(!/fetch\(|sendMail|resend/i.test(src), `${file}: kein Netzaufruf`);
  }
}

// 11) Wortliste im Kartentext ----------------------------------------------------------------
{
  const all = [
    ...Object.values(DAUERHAFT_KARTE).flatMap((v) => (Array.isArray(v) ? v : [v])),
    ...Object.values(MITWIRKENDE_KARTE),
  ].join(" ");
  ok(!/fertig|reicht|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|bestseller|minute/i.test(all), "keine verbotenen Wörter im Kartentext");
}

console.log("check-dauerhaft-karte: alles ok");
