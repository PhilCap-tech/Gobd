/**
 * Customer-Auswahl bei mehreren Stripe-Customern zur E-Mail (Option A zu #455).
 * Stub, kein Netz, keine Keys.
 *
 *   npx tsx scripts/check-customer-auswahl.ts
 */
import {
  chooseStripeCustomerForEmail,
  type CustomerCandidate,
  type CustomerChoiceIo,
} from "../lib/stripe-customer-choice";

let failures = 0;
function ok(cond: unknown, msg: string) {
  if (cond) console.log("ok:", msg);
  else {
    failures += 1;
    console.error("FAIL:", msg);
  }
}

function io(customers: CustomerCandidate[], activeIds: string[], opts: { failSubs?: boolean } = {}) {
  const calls: string[] = [];
  const stub: CustomerChoiceIo = {
    listByEmail: async () => customers,
    retrieve: async (id) => customers.find((c) => c.id === id) ?? null,
    hasActiveSubscription: async (id) => {
      calls.push(id);
      if (opts.failSubs) return null;
      return activeIds.includes(id);
    },
  };
  return { stub, calls };
}

const c = (id: string, created: number, entityId = ""): CustomerCandidate => ({ id, created, entityId });

async function pick(
  customers: CustomerCandidate[],
  activeIds: string[],
  input: { sheetIds?: string[]; entityId?: string; newestByEmail?: string },
  opts: { failSubs?: boolean } = {},
) {
  const s = io(customers, activeIds, opts);
  const newest = input.newestByEmail ?? [...customers].sort((a, b) => b.created - a.created)[0]?.id ?? "";
  const out = await chooseStripeCustomerForEmail(
    { email: "konto@example.com", sheetIds: input.sheetIds ?? [], entityId: input.entityId ?? "", newestByEmail: newest },
    s.stub,
  );
  return { ...out, calls: s.calls };
}

async function main() {
  // Abgebrochener Checkout ohne Abo (neuerer Customer) + älterer Customer mit Abo
  {
    const r = await pick([c("cus_alt_abo", 1), c("cus_neu_abbruch", 9, "firma-1")], ["cus_alt_abo"], { sheetIds: ["cus_alt_abo"] });
    ok(r.customerId === "cus_alt_abo", "abgebrochener Checkout: Portal nimmt den älteren Customer mit Abo (ohne entityId-Treffer)");
    const r2 = await pick([c("cus_alt_abo", 1), c("cus_neu_abbruch", 9)], ["cus_alt_abo"], { sheetIds: [] });
    ok(r2.customerId === "cus_alt_abo", "abgebrochener Checkout ohne Sheet-ID: älterer Customer mit Abo");
    const r3 = await pick([c("cus_alt_abo", 1), c("cus_neu_abbruch", 9)], ["cus_alt_abo"], { sheetIds: ["cus_neu_abbruch"] });
    ok(r3.customerId === "cus_alt_abo", "Sheet-ID des abgebrochenen Customers ohne Abo verdrängt den Customer mit Abo nicht");
  }
  // entityId-Priorität
  {
    const list = [c("cus_a", 1, "firma-a"), c("cus_b", 5, "firma-b")];
    ok((await pick(list, ["cus_b"], { entityId: "firma-a" })).customerId === "cus_a", "entityId firma-a: Customer von A, auch wenn B ein Abo hat");
    ok((await pick(list, ["cus_a"], { entityId: "firma-b" })).customerId === "cus_b", "entityId firma-b: Customer von B");
    ok((await pick(list, ["cus_a"], { entityId: "firma-b", sheetIds: ["cus_b"] })).customerId === "cus_b", "Sheet-ID passt zu Schritt 1: erlaubt");
    ok((await pick(list, [], { entityId: "firma-c" })).customerId === "cus_b", "entityId ohne Treffer: weiter zu Schritt 2/3");
    const dup = [c("cus_a1", 1, "firma-a"), c("cus_a2", 3, "firma-a"), c("cus_x", 9)];
    ok((await pick(dup, [], { entityId: "firma-a" })).customerId === "cus_a2", "mehrere Customer der Firma: neuester davon");
    const noSubs = await pick(list, ["cus_b"], { entityId: "firma-a" });
    ok(noSubs.calls.length === 0, "Treffer in Schritt 1: keine Abo-Abfrage");
  }
  // Fallback neuester
  {
    const list = [c("cus_1", 1), c("cus_2", 7)];
    ok((await pick(list, [], {})).customerId === "cus_2", "kein Firmen-Treffer, kein Abo: neuester Customer zur E-Mail");
    ok((await pick(list, [], { sheetIds: ["cus_1"] })).customerId === "cus_1", "kein Firmen-Treffer, kein Abo: gültige Sheet-ID wie bisher zuerst");
    ok((await pick(list, [], {}, { failSubs: true })).customerId === "cus_2", "Abo nicht lesbar: bisherige Wahl");
  }
  // Schritt 2: Sheet-ID mit Abo bevorzugt
  {
    const list = [c("cus_s1", 1), c("cus_s2", 4), c("cus_neu", 8)];
    ok((await pick(list, ["cus_s1", "cus_s2"], { sheetIds: ["cus_s1"] })).customerId === "cus_s1", "Sheet-ID mit laufendem Abo bleibt vor neuerem Customer mit Abo");
    ok((await pick(list, ["cus_s2"], { sheetIds: [] })).customerId === "cus_s2", "laufendes Abo: past_due/active/trialing zählt, neuester mit Abo");
  }
  // Ein Customer: unverändert
  {
    const one = await pick([c("cus_only", 1, "andere")], [], { entityId: "firma-1", sheetIds: [] });
    ok(one.customerId === "cus_only" && one.calls.length === 0, "ein Customer: bleibt gewählt, keine Abo-Abfrage");
    ok((await pick([c("cus_sheet", 1)], [], { sheetIds: ["cus_sheet"], newestByEmail: "" })).customerId === "cus_sheet", "ein Customer, Sheet-ID: Sheet-ID wie bisher");
    ok((await pick([], [], { sheetIds: [] })).customerId === null, "kein Customer: null wie bisher");
  }

  if (failures > 0) {
    console.error(failures + " Prüfung(en) fehlgeschlagen");
    process.exit(1);
  }
  console.log("check:customer-auswahl ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
