/**
 * Customer-Auswahl für Portal, Billing, Kündigung und Abo-Prüfung
 * (Option A zu #455, Präzisierung CoS 14.12.). Stub, kein Netz, keine Keys.
 *
 *   npx tsx scripts/check-customer-auswahl.ts
 */
import { readFileSync } from "node:fs";
import { customerFirmForRequest, type CustomerFirmAccessIo } from "../lib/store";
import type { Entity } from "../lib/entities";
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

const c = (id: string, created: number, entityId = ""): CustomerCandidate => ({ id, created, entityId });

async function pick(
  customers: CustomerCandidate[],
  activeIds: string[],
  input: { sheetIds?: string[]; entityId?: string; count: number },
) {
  const calls: string[] = [];
  const stub: CustomerChoiceIo = {
    listByEmail: async () => {
      calls.push("list");
      return customers;
    },
    retrieve: async (id) => customers.find((x) => x.id === id) ?? null,
    hasActiveSubscription: async (id) => {
      calls.push("sub:" + id);
      return activeIds.includes(id);
    },
  };
  const out = await chooseStripeCustomerForEmail(
    {
      email: "konto@example.com",
      sheetIds: input.sheetIds ?? [],
      firms: { entityId: input.entityId ?? "", count: input.count },
      legacyCustomerId: null,
    },
    stub,
  );
  return { ...out, calls };
}

async function main() {
  // Auswahl per entityId
  {
    const list = [c("cus_a", 1, "firma-a"), c("cus_b", 5, "firma-b"), c("cus_alt", 9)];
    ok((await pick(list, ["cus_alt"], { entityId: "firma-a", count: 2 })).customerId === "cus_a", "mehrere Firmen, angefragt firma-a: Customer von A");
    ok((await pick(list, [], { entityId: "firma-b", count: 2 })).customerId === "cus_b", "mehrere Firmen, angefragt firma-b: Customer von B");
    ok((await pick(list, [], { entityId: "firma-a", count: 1 })).customerId === "cus_a", "eine Firma firma-a: Customer mit entityId firma-a");
    ok((await pick([c("cus_a1", 1, "firma-a"), c("cus_a2", 4, "firma-a")], [], { entityId: "firma-a", count: 1 })).customerId === "cus_a2", "mehrere Customer der Firma: neuester davon");
    ok((await pick(list, [], { entityId: "firma-a", count: 2, sheetIds: ["cus_a"] })).customerId === "cus_a", "Sheet-ID passt zur Firma: erlaubt");
  }
  // Mehrere Firmen ohne Fallback
  {
    const list = [c("cus_alt_abo", 1), c("cus_b", 5, "firma-b")];
    const r = await pick(list, ["cus_alt_abo"], { count: 2 });
    ok(r.customerId === null && !r.lookupFailed, "mehrere Firmen ohne angefragte Firma: kein Fallback per E-Mail, kein Customer");
    const r2 = await pick([c("cus_alt_abo", 1), c("cus_neu", 9)], ["cus_alt_abo"], { entityId: "firma-a", count: 2 });
    ok(r2.customerId === null, "mehrere Firmen, Firma ohne eigenen Customer: kein Alt-Customer, kein neuester");
  }
  // Eine Firma mit Alt-Customer mit Abo
  {
    const list = [c("cus_alt_abo", 1), c("cus_neu_ohne_abo", 9)];
    ok((await pick(list, ["cus_alt_abo"], { entityId: "firma-1", count: 1 })).customerId === "cus_alt_abo", "eine Firma: Alt-Customer ohne entityId mit laufendem Abo");
    ok((await pick([c("cus_alt_ohne_abo", 1)], [], { entityId: "firma-1", count: 1 })).customerId === null, "eine Firma: Alt-Customer ohne Abo dient nicht als Fallback");
    ok((await pick([c("cus_fremd", 3, "firma-x")], ["cus_fremd"], { entityId: "firma-1", count: 1 })).customerId === null, "eine Firma: Customer einer anderen Firma wird nicht genommen");
  }
  // Abgebrochener Checkout (neuerer Customer ohne Abo) + älterer Customer mit Abo
  {
    const list = [c("cus_alt_abo", 1, "firma-1"), c("cus_abbruch", 9, "firma-1")];
    ok((await pick(list, ["cus_alt_abo"], { entityId: "firma-1", count: 1, sheetIds: ["cus_alt_abo"] })).customerId === "cus_alt_abo", "Abbruch-Customer mit entityId der Firma: älterer Customer derselben Firma mit Abo gewinnt");
    ok((await pick(list, [], { entityId: "firma-1", count: 1 })).customerId === "cus_abbruch", "mehrere Customer der Firma, keiner mit Abo: neuester");
    ok((await pick([c("cus_f1", 1, "firma-1"), c("cus_f2", 5, "firma-1"), c("cus_f3", 9, "firma-1")], ["cus_f1", "cus_f2"], { entityId: "firma-1", count: 1 })).customerId === "cus_f2", "mehrere Customer der Firma mit Abo: neuester mit Abo");
    const single = await pick([c("cus_f1", 1, "firma-1"), c("cus_x", 3)], [], { entityId: "firma-1", count: 1 });
    ok(single.customerId === "cus_f1" && !single.calls.includes("sub:cus_f1"), "nur ein Customer der Firma: keine Abo-Abfrage");
    const legacyAbort = [c("cus_alt_abo", 1), c("cus_abbruch", 9)];
    ok((await pick(legacyAbort, ["cus_alt_abo"], { entityId: "firma-1", count: 1 })).customerId === "cus_alt_abo", "abgebrochener Checkout ohne entityId: älterer Alt-Customer mit Abo");
    ok((await pick(legacyAbort, ["cus_alt_abo"], { entityId: "firma-1", count: 1, sheetIds: ["cus_abbruch"] })).customerId === "cus_alt_abo", "Sheet-ID des Abbruch-Customers ohne Abo verdrängt den mit Abo nicht");
  }
  // Kein neuester per E-Mail
  {
    ok((await pick([c("cus_1", 1), c("cus_2", 7)], [], { entityId: "firma-1", count: 1 })).customerId === null, "eine Firma, kein Abo, kein entityId-Treffer: kein Customer statt neuester");
    ok((await pick([], [], { entityId: "firma-1", count: 1 })).customerId === null, "kein Customer: null");
    ok((await pick([c("cus_only", 1)], [], { count: 0 })).customerId === null, "Auswahlfunktion mit 0 Firmen: kein Customer (Store leitet Konten ohne Firma vorher auf die alte Auswahl)");
  }


  // B/C: Firmenangabe aus der Firmenkarte
  {
    const ent = (entityId: string, userEmail: string) => ({ entityId, userEmail }) as unknown as Entity;
    const access = (owned: Entity[], member: Record<string, string> = {}, all: Entity[] = []): CustomerFirmAccessIo => ({
      listEntitiesByEmail: async (email) => owned.filter((e) => e.userEmail === email),
      getEntity: async (id) => [...owned, ...all].find((e) => e.entityId === id) ?? null,
      findActiveMembership: async (_email, id) => (member[id] ? { ownerEmail: member[id]! } : null),
    });
    const OWNER = "inhaber@example.com";
    const two = access([ent("firma-a", OWNER), ent("firma-b", OWNER)]);
    const a = await customerFirmForRequest(OWNER, "firma-a", two);
    ok(a.kind === "firm" && a.entityId === "firma-a", "Firmenkarte mit eigener entity_id: Firmenregel für diese Firma");
    const foreign = await customerFirmForRequest(OWNER, "firma-fremd", two);
    ok(foreign.kind === "legacy", "fremde entity_id wird ignoriert: Fallback C");
    const none = await customerFirmForRequest(OWNER, "", two);
    ok(none.kind === "legacy", "mehrere Firmen ohne Angabe: alte Auswahl per E-Mail");
    const one = access([ent("firma-1", OWNER)]);
    const oneNone = await customerFirmForRequest(OWNER, "", one);
    ok(oneNone.kind === "firm" && oneNone.entityId === "firma-1" && oneNone.count === 1, "eine Firma ohne Angabe: neue Regel");
    const oneForeign = await customerFirmForRequest(OWNER, "firma-fremd", one);
    ok(oneForeign.kind === "firm" && oneForeign.entityId === "firma-1", "eine Firma, fremde Angabe ignoriert: neue Regel der eigenen Firma");
    ok((await customerFirmForRequest(OWNER, "", access([]))).kind === "legacy", "Konto ohne Firma: alte Auswahl per E-Mail");
    const MEMBER = "mitglied@example.com";
    const m = access([], { "firma-a": OWNER }, [ent("firma-a", OWNER)]);
    const mvDefault = await customerFirmForRequest(MEMBER, "firma-a", m);
    ok(mvDefault.kind === "forbidden", "aktive Mitwirkung (Standard ownerOnly): kein Zugriff auf Inhaber-Customer");
    const mvExplicitOwner = await customerFirmForRequest(MEMBER, "firma-a", m, { ownerOnly: true });
    ok(mvExplicitOwner.kind === "forbidden", "aktive Mitwirkung (ownerOnly: true): explizit verboten");
    const mWithOwnFirm = access([ent("firma-eigen", MEMBER)], { "firma-a": OWNER }, [ent("firma-a", OWNER)]);
    const mvOwn = await customerFirmForRequest(MEMBER, "firma-a", mWithOwnFirm);
    ok(mvOwn.kind === "forbidden", "Mitwirkender mit eigener Firma: fremde Mitwirkungs-entity_id bleibt verboten");
    const mvReadOnly = await customerFirmForRequest(MEMBER, "firma-a", m, { ownerOnly: false });
    ok(mvReadOnly.kind === "firm" && mvReadOnly.ownerEmail === OWNER && mvReadOnly.count !== 1, "aktive Mitwirkung (ownerOnly: false, nur Lesen): Firma gilt, kein Alt-Fallback");

    const portalLib = readFileSync("lib/portal.ts", "utf8");
    ok(
      portalLib.includes("isContributorBillingForbidden") && portalLib.includes("status: 403"),
      "Portal-Route weist Mitwirkende serverseitig mit 403 ab",
    );
    const portalRouteSrc = readFileSync("app/api/stripe/portal/route.ts", "utf8");
    ok(portalRouteSrc.includes("portalRedirectResponse"), "/api/stripe/portal nutzt serverseitige Portal-Prüfung");
    const kuendRouteSrc = readFileSync("app/api/account/kuendigung/route.ts", "utf8");
    ok(
      kuendRouteSrc.includes("isContributorBillingForbidden") && kuendRouteSrc.includes("status: 403"),
      "/api/account/kuendigung weist Mitwirkende serverseitig mit 403 ab",
    );
    const billingPageSrc = readFileSync("app/account/billing/page.tsx", "utf8");
    ok(
      billingPageSrc.includes("isContributorBillingForbidden") && billingPageSrc.includes('redirect("/account")'),
      "/account/billing sperrt Mitwirkende serverseitig",
    );
    const kuendPageSrc = readFileSync("app/account/kuendigung/page.tsx", "utf8");
    ok(
      kuendPageSrc.includes("isContributorBillingForbidden") && kuendPageSrc.includes('redirect("/account")'),
      "/account/kuendigung sperrt Mitwirkende serverseitig",
    );

    const card = readFileSync("components/account-company-card.tsx", "utf8");
    ok(card.includes("/account/billing?entity_id=${encodeURIComponent(entity.entityId)}") && card.includes("/account/kuendigung?entity_id=${encodeURIComponent(entity.entityId)}"), "Firmenkarte verlinkt Billing und Kündigung mit entity_id");
    const billing = readFileSync("components/account-billing.tsx", "utf8");
    ok(billing.includes('<input type="hidden" name="entity_id" value={entityId} />'), "Billing gibt entity_id an das Portal weiter");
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
