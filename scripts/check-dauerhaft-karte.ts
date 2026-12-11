/**
 * Konto-Buchungskarte „Dauerhaft“ (Flag `offer_dauerhaft_card` an der Firma).
 * Synthetische Daten, kein Netz, kein Stripe, keine Mail.
 *  - Flag aus / leer / Spalte fehlt: keine Karte, Firmenkarte byte-gleich zur Basis.
 *  - Flag an + Inhaber:in: Karte, Ziel mit Firma und Paket „Dauerhaft“.
 *  - Mitwirkende (Sitzung ≠ Inhaber:in): keine Karte.
 *  - Flag überlebt das Zurückschreiben der Zeile; fehlende Spalte wird nicht erzeugt.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountCompanyCard } from "../components/account-company-card";
import { AccountDauerhaftCard, AccountMitwirkendeCard } from "../components/account-dauerhaft";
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
import {
  V3_ENTRY_CENTS,
  V3_ENTRY_WITH_YEAR_GROSS_LABEL,
  V3_ENTRY_WITH_YEAR_LABEL,
  V3_YEAR_CENTS,
} from "../lib/pricing";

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

// 5) Rendering der Karte -------------------------------------------------------
{
  const href = dauerhaftCheckoutHref("ent_beispiel", [loginDraft()]);
  const html = renderToStaticMarkup(createElement(AccountDauerhaftCard, { checkoutHref: href }));
  for (const text of [
    DAUERHAFT_KARTE.kicker,
    DAUERHAFT_KARTE.title,
    DAUERHAFT_KARTE.intro,
    ...DAUERHAFT_KARTE.list,
    DAUERHAFT_KARTE.note,
    DAUERHAFT_KARTE.packageName,
    DAUERHAFT_KARTE.price,
    DAUERHAFT_KARTE.priceSub,
    DAUERHAFT_KARTE.button,
    DAUERHAFT_KARTE.secure,
  ]) {
    ok(html.includes(text), `Karte zeigt: ${text.slice(0, 48)}`);
  }
  ok(html.includes('href="/fragebogen/paket?'), "Knopf ist ein Link in die Paketwahl");
  ok(html.includes("entity_id=ent_beispiel") && html.includes("paket=mitglied"), "Link trägt Firma und Paket");
  ok(!/<form|<button|onClick|fetch\(/.test(html), "Karte löst selbst keinen Kauf aus (kein Formular, kein Button, kein Fetch)");
  ok(!/Entwurf|Variante|nicht live|Fortschritt|von \d+ Modulen/i.test(html), "kein Entwurfsstreifen, kein Fortschritts-Platzhalter");
}

// 6) Preise stimmen mit lib/pricing.ts ---------------------------------------
ok(V3_ENTRY_CENTS === 9900 && V3_YEAR_CENTS === 4900, "Preise unverändert: 99 € + 49 €");
ok(DAUERHAFT_KARTE.price === "99 € + 49 €/Jahr", "Preiszeile 99 € + 49 €/Jahr");
ok(
  DAUERHAFT_KARTE.priceSub.includes(`${V3_ENTRY_WITH_YEAR_LABEL} €`) &&
    DAUERHAFT_KARTE.priceSub.includes(`${V3_ENTRY_WITH_YEAR_GROSS_LABEL} €`),
  "netto/brutto im ersten Jahr = lib/pricing.ts",
);

// 7) Firmenkarte: ohne Flag unverändert ------------------------------------------
// Kein eingefrorener Snapshot: das Markup hängt vom Preismodell ab (Prod: PRICING_MODEL=v2,
// „Weiter ausfüllen“ → /fragebogen statt /intake). Verglichen wird deshalb innerhalb
// desselben Laufs: ohne Statusmarke = leere Statusmarke, und ohne Flag kein Markup der neuen Karten.
{
  const off = renderCompanyCard();
  ok(renderCompanyCard({ statusLabel: "" }) === off, "leere Statusmarke = ohne Statusmarke");
  const NEU = /pay-|member-list|account-mitwirkende|dauerhaft|mitwirkende-konto/i;
  ok(!NEU.test(off), "ohne Flag: kein Markup der Buchungs- oder Mitwirkenden-Karte in der Firmenkarte");
  ok(off.startsWith('<article class="card entity-card"><h2>'), "ohne Flag: Firmenkarte beginnt wie bisher mit <article><h2>");
  const flaggedHtml = renderCompanyCard({ statusLabel: DAUERHAFT_KARTE.companyStatus });
  ok(flaggedHtml.includes(`<span class="pay-status">${DAUERHAFT_KARTE.companyStatus}</span>`), "mit Flag: Marke „Noch nicht bestellt“");
  ok(flaggedHtml.includes("Beispiel Handel GmbH"), "mit Flag: Firmenname bleibt");
  // Einziger Unterschied mit Flag: die Kopfzeile mit der Marke. Zurückgebaut muss sie der Karte ohne Flag entsprechen.
  const unwrapped = flaggedHtml.replace(
    /<div class="pay-head"><div>([\s\S]*?)<\/div><span class="pay-status">[^<]*<\/span><\/div>/,
    "$1",
  );
  ok(unwrapped !== flaggedHtml, "mit Flag: Kopfzeile mit Marke vorhanden");
  ok(unwrapped === off, "mit Flag: außer Kopfzeile und Marke ist die Firmenkarte identisch");

  // Seite: beide neuen Karten und die Marke hängen an karteEntity (nur mit Flag).
  const page = readFileSync(new URL("../app/account/page.tsx", import.meta.url), "utf8");
  ok(/\{karteEntity \? \(\s*<AccountDauerhaftCard/.test(page), "Seite: Buchungskarte nur bei karteEntity");
  ok(/\{karteEntity \? \(\s*<AccountMitwirkendeCard/.test(page), "Seite: Mitwirkenden-Karte nur bei karteEntity");
  ok(/statusLabel=\{\s*karteEntity &&/.test(page), "Seite: Statusmarke nur bei karteEntity");
  ok((page.match(/<AccountDauerhaftCard|<AccountMitwirkendeCard/g) ?? []).length === 2, "Seite: je eine Stelle für beide neuen Karten");
}

// 8) Mitwirkende-Karte aus echten Mitgliedschaften --------------------------------------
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
  const html = renderToStaticMarkup(createElement(AccountMitwirkendeCard, { entityId: "ent_beispiel", members: items }));
  ok(html.includes(MITWIRKENDE_KARTE.title) && html.includes(MITWIRKENDE_KARTE.intro), "Titel und Einleitung");
  ok(html.includes("a@example.com") && html.includes("Alle aktiven Module"), "aktive Person mit allen Modulen");
  ok(html.includes("b@example.com") && html.includes("Module 1, 3"), "Modulumfang je Person");
  ok(html.includes("d@example.com") && html.includes(MITWIRKENDE_KARTE.statusInvited), "eingeladene Person: Eingeladen");
  ok(!html.includes("c@example.com"), "widerrufene Person nicht sichtbar");
  ok(html.includes('href="/account/firma/ent_beispiel#mitwirkende-heading"'), "Verwalten führt zum bestehenden Mitwirkende-Panel");

  const two = mitwirkendeKarteItems(rows.slice(0, 2));
  const twoHtml = renderToStaticMarkup(createElement(AccountMitwirkendeCard, { entityId: "ent_beispiel", members: two }));
  ok(twoHtml.includes("2 von 2 aktiv") && twoHtml.includes('class="pay-status ok">2 von 2 aktiv'), "2 von 2 aktiv, grüne Marke");
  const failed = renderToStaticMarkup(createElement(AccountMitwirkendeCard, { entityId: "ent_beispiel", members: null }));
  ok(failed.includes(MITWIRKENDE_KARTE.unavailable) && !failed.includes("<ul"), "Liste nicht lesbar: Hinweis statt Liste");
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

// 10) Keine Mail, kein Stripe-Aufruf im neuen Code --------------------------------------
{
  for (const file of ["../lib/dauerhaft-karte.ts", "../components/account-dauerhaft.tsx"]) {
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
