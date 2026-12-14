/**
 * P2 Punkt 5 (L2-5): Paketwahl und Abo-Block. Die Vorauswahl bleibt „Einmalig“ und nie das teurere Paket;
 * „Dauerhaft“ nur auf ausdrückliche Wahl (paket=mitglied). Der Abo-Block erscheint erst nach der Buchung.
 * Preise und Paketlogik bleiben unverändert. Kein Netz.
 *
 *   npm run check:p2-paket-abo
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aboBlockSichtbar } from "../components/account-abo";
import { dauerhaftCheckoutHref, DAUERHAFT_KARTE } from "../lib/dauerhaft-karte";
import { memberFromPackage } from "../lib/plan-checkout";
import { memberPreselected } from "../lib/pricing-model";
import { V3_ENTRY_LABEL, V3_YEAR_LABEL } from "../lib/pricing";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

delete process.env.PRICING_MEMBER_PRESELECTED;
ok(memberPreselected() === false, "Standard: das teurere Paket ist nicht vorausgewählt");
ok(memberFromPackage(undefined, memberPreselected()) === false, "ohne paket=…: Vorauswahl „Einmalig“");
ok(memberFromPackage("einstieg", false) === false, "paket=einstieg: Einmalig");
ok(memberFromPackage("mitglied", false) === true, "paket=mitglied (ausdrückliche Wahl über die Buchungskarte): Dauerhaft");
const page = readFileSync("app/fragebogen/paket/page.tsx", "utf8");
ok(page.includes('memberFromPackage(firstQueryValue(params.paket), memberPreselected())') && page.includes('? "mitglied"') && page.includes(': "einstieg"'), "Paketseite: Vorauswahl unverändert");
const href = dauerhaftCheckoutHref("ent_x", []);
ok(href === "/checkout?entity_id=ent_x", "Paketkarte verlinkt ohne paket=…, nichts vorausgewählt");
const withDraft = new URL(dauerhaftCheckoutHref("ent_x", []), "http://local.invalid");
ok(!withDraft.searchParams.has("paket"), "Ziel ohne Paketparameter");
const dash = readFileSync("components/account-dashboard.tsx", "utf8");
const card = dash.slice(dash.indexOf("data-buchung"), dash.indexOf("</section>", dash.indexOf("data-buchung")));
ok(card.includes("DAUERHAFT_KARTE.paketeTitle") && card.includes("DAUERHAFT_KARTE.paketeText") && card.includes("DAUERHAFT_KARTE.paketeButton"), "Paketkarte: neutraler Titel, Text und Knopf");
ok(!/DAUERHAFT_KARTE\.(kicker|price|priceGross|list|details|title|button)\b/.test(card), "Paketkarte: kein Paket „Dauerhaft“ und keine Preiszeile mehr");
void DAUERHAFT_KARTE; void V3_ENTRY_LABEL; void V3_YEAR_LABEL;

// Abo-Block
const base = { showAbo: true, planView: false, compAccess: false, ds24Access: false, stripeBound: false };
ok(aboBlockSichtbar(base) === false, "vor der Buchung: kein Abo-Block");
ok(aboBlockSichtbar({ ...base, stripeBound: true }) === true, "nach der Buchung (Stripe): Abo-Block");
ok(aboBlockSichtbar({ ...base, compAccess: true }) === true, "kostenfreier Zugang: Block „Zugang“");
ok(aboBlockSichtbar({ ...base, ds24Access: true }) === true, "Digistore24-Zugang: Block „Zugang“");
ok(aboBlockSichtbar({ ...base, stripeBound: true, planView: true }) === false, "mit Plan-Ansicht ersetzt diese den Block");
ok(aboBlockSichtbar({ ...base, stripeBound: true, showAbo: false }) === false, "showAbo=false blendet aus");
const account = readFileSync("app/account/page.tsx", "utf8");
ok(account.includes("aboBlockSichtbar({ showAbo, planView: Boolean(planView), compAccess, ds24Access, stripeBound })"), "Konto-Seite nutzt diese Regel");
ok(!/isPricingV2\(\)\s*\|\|\s*compAccess/.test(account), "keine Ausnahme mehr, die den Abo-Block vor der Buchung zeigt");
const abo = readFileSync("components/account-abo.tsx", "utf8");
ok(abo.includes("export function AccountAboCard") && abo.includes("Abo verwalten"), "Block selbst unverändert");
console.log("check-p2-paket-abo: ok");
