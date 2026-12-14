/**
 * Rechnungsdaten aus den Stammdaten im Stripe-Checkout (Philip 14.12. 09:16).
 * Stub für Store und Stripe, kein Netz, keine Keys.
 *
 *   npx tsx scripts/check-checkout-stammdaten.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type Stripe from "stripe";
import {
  applyStammdatenToSession,
  billingStammdaten,
  loadBillingFirm,
  normalizeEuVatId,
  withStammdatenCustomer,
  type StammdatenStore,
  type StammdatenStripe,
} from "../lib/checkout-stammdaten";
import { buildCheckoutSessionParams } from "../lib/stripe";
import { buildPlanCheckoutParams } from "../lib/plan-checkout";
import type { Entity } from "../lib/entities";

let failures = 0;
function ok(cond: unknown, msg: string) {
  if (cond) console.log("ok:", msg);
  else {
    failures += 1;
    console.error("FAIL:", msg);
  }
}

const OWNER = "gobd-test+checkout-stammdaten@example.com";

function firm(over: Partial<Entity> = {}): Entity {
  return {
    entityId: "firma-1",
    userEmail: OWNER,
    name: "Musterfirma GmbH",
    street: "Testweg 5",
    zip: "28195",
    city: "Bremen",
    stnr: "",
    ustId: "",
    createdAt: "",
    updatedAt: "",
    checkoutPrefill: "",
    ...over,
  };
}

type Call = { method: string; id?: string; params?: unknown };

function stripeStub(opts: {
  byEmail?: Array<{ id: string; created: number; entityId?: string }>;
  known?: Record<string, { deleted?: boolean; entityId?: string }>;
  taxIds?: Array<{ id?: string; type: string; value: string }>;
  failCreate?: boolean;
  failTaxId?: boolean;
  /** Customer-IDs mit laufendem Abo. */
  activeSubs?: string[];
} = {}) {
  const calls: Call[] = [];
  const stub = {
    customers: {
      retrieve: async (id: string) => {
        calls.push({ method: "retrieve", id });
        const hit = opts.known?.[id];
        if (!hit) throw Object.assign(new Error("No such customer"), { code: "resource_missing" });
        return hit.deleted ? { id, deleted: true } : { id, metadata: hit.entityId ? { entityId: hit.entityId } : {} };
      },
      list: async (params: unknown) => {
        calls.push({ method: "list", params });
        return {
          data: (opts.byEmail ?? []).map((c) => ({ id: c.id, created: c.created, metadata: c.entityId ? { entityId: c.entityId } : {} })),
          has_more: false,
        };
      },
      create: async (params: unknown) => {
        calls.push({ method: "create", params });
        if (opts.failCreate) throw new Error("stripe down");
        return { id: "cus_new" };
      },
      update: async (id: string, params: unknown) => {
        calls.push({ method: "update", id, params });
        return { id };
      },
      listTaxIds: async (id: string) => {
        calls.push({ method: "listTaxIds", id });
        return { data: opts.taxIds ?? [] };
      },
      deleteTaxId: async (id: string, taxId: string) => {
        calls.push({ method: "deleteTaxId", id, params: taxId });
        return { id: taxId, deleted: true };
      },
      createTaxId: async (id: string, params: unknown) => {
        calls.push({ method: "createTaxId", id, params });
        if (opts.failTaxId) throw new Error("invalid tax id");
        return { id: "txi_1" };
      },
    },
  };
  const withSubs = {
    ...stub,
    subscriptions: {
      list: async (params: { customer: string }) => {
        calls.push({ method: "subscriptions.list", id: params.customer });
        return { data: (opts.activeSubs ?? []).includes(params.customer) ? [{ status: "active" }] : [] };
      },
    },
  };
  return { calls, stripe: withSubs as unknown as StammdatenStripe };
}

function storeStub(firms: Entity[], fail = false): StammdatenStore {
  return {
    getEntity: async (id) => {
      if (fail) throw new Error("sheet down");
      return firms.find((f) => f.entityId === id) ?? null;
    },
    listEntitiesByEmail: async (email) => {
      if (fail) throw new Error("sheet down");
      return firms.filter((f) => f.userEmail.toLowerCase() === email.toLowerCase());
    },
  };
}

function sessions(): Array<[string, Stripe.Checkout.SessionCreateParams]> {
  process.env.STRIPE_PRICE_SETUP_ID = "price_setup_check";
  process.env.STRIPE_PRICE_MONTHLY_ID = "price_monthly_check";
  process.env.STRIPE_PRICE_ENTRY_ID = "price_entry_check";
  process.env.STRIPE_PRICE_YEAR_ID = "price_year_check";
  return [
    ["legacy", buildCheckoutSessionParams({ email: OWNER, company: "Musterfirma GmbH", entityId: "firma-1" })],
    ["v3 entry Mitglied", buildPlanCheckoutParams({ kind: "entry", member: true, email: OWNER, company: "Musterfirma GmbH", entityId: "firma-1" })],
    ["v3 entry ohne Mitglied", buildPlanCheckoutParams({ kind: "entry", member: false, email: OWNER, company: "Musterfirma GmbH", entityId: "firma-1" })],
    ["v3 addon", buildPlanCheckoutParams({ kind: "addon", member: true, email: OWNER, company: "" })],
    ["v3 reactivate", buildPlanCheckoutParams({ kind: "reactivate", member: true, email: OWNER, company: "" })],
  ];
}

async function main() {
  // USt-IdNr.-Format
  ok(normalizeEuVatId("de 123 456 789") === "DE123456789", "USt-IdNr. wird normalisiert");
  ok(normalizeEuVatId("123456789") === "" && normalizeEuVatId("DE12345") === "", "ungültige USt-IdNr. wird verworfen");

  // Firmenwahl
  const st = storeStub([firm()]);
  ok((await loadBillingFirm({ email: OWNER, entityId: "firma-1" }, st))?.entityId === "firma-1", "gebundene eigene Firma");
  ok((await loadBillingFirm({ email: OWNER }, st))?.entityId === "firma-1", "ohne Bindung: einzige Firma des Kontos");
  ok((await loadBillingFirm({ email: "fremd@example.com", entityId: "firma-1" }, st)) === null, "fremde Firma wird nicht verwendet");
  const two = storeStub([firm(), firm({ entityId: "firma-2", name: "Zweite GmbH" })]);
  ok((await loadBillingFirm({ email: OWNER }, two)) === null, "mehrere Firmen ohne Bindung: keine Auswahl");
  ok((await loadBillingFirm({ email: OWNER, company: "zweite gmbh" }, two))?.entityId === "firma-2", "mehrere Firmen: gleicher Name");
  ok(billingStammdaten(firm({ name: "Meine Firma", street: "", zip: "", city: "" }), "")?.name === "Meine Firma", "Standardname bleibt, wenn nichts anderes da ist");
  ok(billingStammdaten(firm({ name: "Meine Firma" }), "Echte Firma")?.name === "Echte Firma", "Standardname wird durch Checkout-Firma ersetzt");

  for (const [label, base] of sessions()) {
    const pricesBefore = JSON.stringify(base.line_items);
    const invoiceBefore = JSON.stringify(base.invoice_creation ?? null);
    const modeBefore = base.mode;

    // 1) Stammdaten, kein Customer vorhanden -> neu anlegen
    {
      const s = stripeStub();
      const out = await withStammdatenCustomer(base, { email: OWNER, company: "Musterfirma GmbH", entityId: "firma-1" }, { store: storeStub([firm({ ustId: "DE123456789" })]), stripe: () => s.stripe });
      const created = s.calls.find((c) => c.method === "create")?.params as { name?: string; email?: string; address?: Record<string, string> } | undefined;
      ok(out.customer === "cus_new", `${label}: customer gesetzt`);
      ok(!("customer_email" in out) && !("customer_creation" in out), `${label}: kein customer_email/customer_creation`);
      ok(out.customer_update?.name === "auto" && out.customer_update?.address === "auto", `${label}: customer_update auto`);
      ok(out.billing_address_collection === "required", `${label}: billing_address_collection required`);
      ok(!("tax_id_collection" in out), `${label}: kein tax_id_collection`);
      ok(created?.name === "Musterfirma GmbH" && created?.email === OWNER, `${label}: Customer name + email aus Stammdaten`);
      ok(
        created?.address?.country === "DE" && created?.address?.line1 === "Testweg 5" && created?.address?.postal_code === "28195" && created?.address?.city === "Bremen",
        `${label}: Customer address aus Stammdaten, Land DE`,
      );
      const tax = s.calls.find((c) => c.method === "createTaxId");
      ok(JSON.stringify(tax?.params) === JSON.stringify({ type: "eu_vat", value: "DE123456789" }) && tax?.id === "cus_new", `${label}: USt-IdNr. als eu_vat am Customer`);
      ok(JSON.stringify(out.line_items) === pricesBefore && out.mode === modeBefore, `${label}: Preise/Price-IDs/Modus unverändert`);
      ok(JSON.stringify(out.invoice_creation ?? null) === invoiceBefore, `${label}: invoice_creation unverändert`);
    }

    // 2) Stammdaten ohne USt-IdNr.
    {
      const s = stripeStub();
      await withStammdatenCustomer(base, { email: OWNER, company: "Musterfirma GmbH", entityId: "firma-1" }, { store: storeStub([firm()]), stripe: () => s.stripe });
      ok(!s.calls.some((c) => c.method === "createTaxId"), `${label}: ohne USt-IdNr. keine Tax-ID`);
    }

    // 3) Ohne Stammdaten (keine Firma): bisheriges Verhalten, nur tax_id_collection aus
    {
      const s = stripeStub();
      const out = await withStammdatenCustomer(base, { email: OWNER, company: "Musterfirma GmbH" }, { store: storeStub([]), stripe: () => s.stripe });
      const expected = { ...base };
      delete expected.tax_id_collection;
      ok(JSON.stringify(out) === JSON.stringify(expected), `${label}: ohne Stammdaten wie bisher (nur tax_id_collection aus)`);
      ok(s.calls.length === 0, `${label}: ohne Stammdaten kein Customer-Aufruf`);
    }
  }

  const [, member] = sessions()[1]!;
  const input = { email: OWNER, company: "Musterfirma GmbH", entityId: "firma-1" };

  const touched = (s: { calls: Call[] }, id: string) =>
    s.calls.some((c) => (c.method === "update" || c.method === "listTaxIds" || c.method === "createTaxId" || c.method === "deleteTaxId") && c.id === id);

  // Wiederverwendung: bekannte ID dieser Firma
  {
    const s = stripeStub({ known: { cus_known: { entityId: "firma-1" } } });
    const out = await withStammdatenCustomer(member, { ...input, customerId: "cus_known" }, { store: storeStub([firm()]), stripe: () => s.stripe });
    const upd = s.calls.find((c) => c.method === "update");
    ok(out.customer === "cus_known" && upd?.id === "cus_known" && !s.calls.some((c) => c.method === "create"), "bekannte Customer-ID mit passender entityId wird wiederverwendet und aktualisiert");
    ok((upd?.params as { address?: { country?: string } })?.address?.country === "DE", "Aktualisierung setzt Land DE");
  }
  // Übernahme: eine Firma im Konto, Alt-Customer ohne entityId wird übernommen und bekommt metadata.entityId
  {
    const s = stripeStub({ known: { cus_legacy: {} } });
    const out = await withStammdatenCustomer(member, { ...input, customerId: "cus_legacy" }, { store: storeStub([firm()]), stripe: () => s.stripe });
    const upd = s.calls.find((c) => c.method === "update" && c.id === "cus_legacy")?.params as { metadata?: Record<string, string>; address?: { country?: string } } | undefined;
    ok(out.customer === "cus_legacy" && !s.calls.some((c) => c.method === "create"), "eine Firma: Alt-Customer ohne entityId wird im eigenen Checkout übernommen");
    ok(JSON.stringify(upd?.metadata) === JSON.stringify({ entityId: "firma-1" }), "Übernahme setzt nur metadata.entityId");
  }
  // Übernahme: Alt-Customer per E-Mail, bevorzugt der mit laufendem Abo
  {
    const s = stripeStub({ byEmail: [{ id: "cus_alt_abo", created: 1 }, { id: "cus_abbruch", created: 9 }], activeSubs: ["cus_alt_abo"] });
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm()]), stripe: () => s.stripe });
    const upd = s.calls.find((c) => c.method === "update" && c.id === "cus_alt_abo")?.params as { metadata?: Record<string, string> } | undefined;
    ok(out.customer === "cus_alt_abo" && upd?.metadata?.entityId === "firma-1" && !touched(s, "cus_abbruch"), "eine Firma: Alt-Customer mit laufendem Abo übernommen, Abbruch-Customer unberührt");
  }
  // Übernahme: mehrere Alt-Customer ohne Abo -> keine Übernahme
  {
    const s = stripeStub({ byEmail: [{ id: "cus_l1", created: 1 }, { id: "cus_l2", created: 9 }] });
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm()]), stripe: () => s.stripe });
    ok(out.customer === "cus_new" && !touched(s, "cus_l1") && !touched(s, "cus_l2"), "mehrere Alt-Customer ohne Abo: keine Übernahme, neuer Customer");
  }
  // Mehrere Firmen: keine Übernahme, Altbestand bleibt unberührt
  {
    const firms = [firm(), firm({ entityId: "firma-2", name: "Zweite GmbH" })];
    const s = stripeStub({ known: { cus_legacy: {} }, byEmail: [{ id: "cus_legacy", created: 1 }], activeSubs: ["cus_legacy"] });
    const out = await withStammdatenCustomer(member, { ...input, customerId: "cus_legacy" }, { store: storeStub(firms), stripe: () => s.stripe });
    const created = s.calls.find((c) => c.method === "create")?.params as { metadata?: Record<string, string> } | undefined;
    ok(out.customer === "cus_new" && !touched(s, "cus_legacy"), "mehrere Firmen: Altbestand ohne entityId bleibt unberührt, neuer Customer");
    ok(created?.metadata?.entityId === "firma-1", "neuer Customer trägt metadata.entityId der Firma");
  }
  // Bekannte ID einer anderen Firma: nie wiederverwenden
  {
    const s = stripeStub({ known: { cus_fremd: { entityId: "firma-2" } } });
    const out = await withStammdatenCustomer(member, { ...input, customerId: "cus_fremd" }, { store: storeStub([firm()]), stripe: () => s.stripe });
    ok(out.customer === "cus_new" && !touched(s, "cus_fremd"), "bekannte ID einer anderen Firma wird nie wiederverwendet");
  }
  // Wiederverwendung: bekannte ID gelöscht -> Liste per E-Mail, nur gleiche entityId
  {
    const s = stripeStub({
      known: { cus_old: { deleted: true } },
      byEmail: [
        { id: "cus_a", created: 1, entityId: "firma-1" },
        { id: "cus_b", created: 5, entityId: "firma-1" },
        { id: "cus_x", created: 9, entityId: "firma-2" },
        { id: "cus_alt", created: 12 },
      ],
    });
    const out = await withStammdatenCustomer(member, { ...input, customerId: "cus_old" }, { store: storeStub([firm()]), stripe: () => s.stripe });
    ok(out.customer === "cus_b" && !touched(s, "cus_x") && !touched(s, "cus_alt"), "gelöschte ID: neuester Customer dieser Firma, fremde und Altbestand ignoriert");
  }
  // Wiederverwendung: keine bekannte ID -> Liste per E-Mail
  {
    const s = stripeStub({ byEmail: [{ id: "cus_mail", created: 3, entityId: "firma-1" }] });
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm()]), stripe: () => s.stripe });
    ok(out.customer === "cus_mail" && s.calls.some((c) => c.method === "update" && c.id === "cus_mail"), "ohne bekannte ID: Customer dieser Firma per E-Mail gefunden");
  }
  // Firma A und B mit derselben E-Mail: zwei Customer, A bleibt unverändert
  {
    const firms = [firm({ entityId: "firma-a", name: "Firma A GmbH" }), firm({ entityId: "firma-b", name: "Firma B GmbH", street: "B-Weg 2" })];
    const a = stripeStub();
    const outA = await withStammdatenCustomer(member, { email: OWNER, company: "Firma A GmbH", entityId: "firma-a" }, { store: storeStub(firms), stripe: () => a.stripe });
    const aMeta = (a.calls.find((c) => c.method === "create")?.params as { metadata?: Record<string, string> })?.metadata?.entityId;
    const b = stripeStub({ known: { cus_a: { entityId: "firma-a" } }, byEmail: [{ id: "cus_a", created: 1, entityId: "firma-a" }] });
    const outB = await withStammdatenCustomer(member, { email: OWNER, company: "Firma B GmbH", entityId: "firma-b", customerId: "cus_a" }, { store: storeStub(firms), stripe: () => b.stripe });
    const bCreate = b.calls.find((c) => c.method === "create")?.params as { name?: string; metadata?: Record<string, string> } | undefined;
    ok(outA.customer === "cus_new" && aMeta === "firma-a", "Firma A: eigener Customer mit entityId firma-a");
    ok(outB.customer === "cus_new" && bCreate?.metadata?.entityId === "firma-b" && bCreate?.name === "Firma B GmbH", "Firma B mit gleicher E-Mail: eigener neuer Customer");
    ok(!touched(b, "cus_a"), "Firma A bleibt unverändert, wenn Firma B bestellt");
    const b2 = stripeStub({ known: { cus_a: { entityId: "firma-a" } }, byEmail: [{ id: "cus_a", created: 1, entityId: "firma-a" }, { id: "cus_b", created: 2, entityId: "firma-b" }] });
    const outB2 = await withStammdatenCustomer(member, { email: OWNER, company: "Firma B GmbH", entityId: "firma-b", customerId: "cus_a" }, { store: storeStub(firms), stripe: () => b2.stripe });
    ok(outB2.customer === "cus_b" && !touched(b2, "cus_a"), "Firma B erneut: Customer von B, A unberührt");
  }
  // Konto-Kauf ohne entityId: einzige Firma
  {
    const s = stripeStub();
    const addon = sessions()[3]![1];
    const out = await withStammdatenCustomer(addon, { email: OWNER, company: "" }, { store: storeStub([firm()]), stripe: () => s.stripe });
    ok(out.customer === "cus_new", "Jahrespaket ohne entityId: einzige Firma des Kontos");
  }
  // Tax-ID nicht doppelt
  {
    const s = stripeStub({ taxIds: [{ type: "eu_vat", value: "DE123456789" }] });
    await withStammdatenCustomer(member, input, { store: storeStub([firm({ ustId: "DE 123456789" })]), stripe: () => s.stripe });
    ok(!s.calls.some((c) => c.method === "createTaxId"), "vorhandene Tax-ID wird nicht doppelt angelegt");
  }
  // Tax-ID ersetzen statt sammeln
  {
    const s = stripeStub({ taxIds: [{ id: "txi_alt", type: "eu_vat", value: "DE999999999" }, { id: "txi_us", type: "us_ein", value: "12-3456789" }] });
    await withStammdatenCustomer(member, input, { store: storeStub([firm({ ustId: "DE123456789" })]), stripe: () => s.stripe });
    const createdIdx = s.calls.findIndex((c) => c.method === "createTaxId");
    const deleted = s.calls.filter((c) => c.method === "deleteTaxId");
    const deletedIdx = s.calls.findIndex((c) => c.method === "deleteTaxId");
    ok(createdIdx >= 0 && deleted.length === 1 && deleted[0]?.params === "txi_alt" && deletedIdx > createdIdx, "abweichende eu_vat wird ersetzt (neu angelegt, alte entfernt), andere Typen bleiben");
  }
  // Neue Tax-ID abgelehnt: alte bleibt
  {
    const s = stripeStub({ failTaxId: true, taxIds: [{ id: "txi_alt", type: "eu_vat", value: "DE999999999" }] });
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm({ ustId: "DE123456789" })]), stripe: () => s.stripe });
    ok(out.customer === "cus_new" && !s.calls.some((c) => c.method === "deleteTaxId"), "neue Tax-ID abgelehnt: alte eu_vat bleibt, Checkout läuft");
  }
  // Ungültige USt-IdNr.
  {
    const s = stripeStub();
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm({ ustId: "abc" })]), stripe: () => s.stripe });
    ok(out.customer === "cus_new" && !s.calls.some((c) => c.method.endsWith("TaxId")), "ungültige USt-IdNr.: keine Tax-ID, Checkout läuft");
  }
  // Tax-ID von Stripe abgelehnt
  {
    const s = stripeStub({ failTaxId: true });
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm({ ustId: "DE123456789" })]), stripe: () => s.stripe });
    ok(out.customer === "cus_new", "Tax-ID-Fehler: Customer bleibt, Checkout läuft");
  }
  // Stripe-Fehler beim Anlegen -> Fallback
  {
    const s = stripeStub({ failCreate: true });
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm()]), stripe: () => s.stripe });
    const expected = { ...member };
    delete expected.tax_id_collection;
    ok(JSON.stringify(out) === JSON.stringify(expected), "Customer-Fehler: bisheriges Verhalten");
  }
  // Store-Fehler -> Fallback
  {
    const s = stripeStub();
    const out = await withStammdatenCustomer(member, input, { store: storeStub([firm()], true), stripe: () => s.stripe });
    ok(!("customer" in out) && out.customer_email === OWNER && !("tax_id_collection" in out), "Stammdaten nicht lesbar: bisheriges Verhalten");
  }
  // apply ohne Customer entfernt nur tax_id_collection
  {
    const legacyKnown = buildCheckoutSessionParams({ email: OWNER, company: "X", customerId: "cus_prev" });
    const out = applyStammdatenToSession(legacyKnown, "");
    ok(out.customer === "cus_prev" && out.customer_update?.address === "auto" && !("tax_id_collection" in out), "bekannter Kunde ohne Stammdaten: customer bleibt wie bisher");
  }

  // Einbindung in createCheckoutSession
  const stripeSrc = readFileSync("lib/stripe.ts", "utf8");
  ok(/withStammdatenCustomer\(\s*planParams \?\? buildCheckoutSessionParams\(input\)/.test(stripeSrc) && stripeSrc.includes("sessions.create(sessionParams)"), "createCheckoutSession schickt die angepassten Parameter an Stripe");

  if (failures > 0) {
    console.error(`${failures} Prüfung(en) fehlgeschlagen`);
    process.exit(1);
  }
  console.log("check:checkout-stammdaten ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
void assert;
