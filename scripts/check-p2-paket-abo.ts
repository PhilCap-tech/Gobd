/**
 * P2 Punkt 5 (L2-5): Paketwahl und Abo-Block. Die Vorauswahl bleibt „Einmalig“ und nie das teurere Paket;
 * Hotfix 14.12.: kein Link im Konto setzt paket=mitglied; „Dauerhaft“ wählt nur der Kunde in der Paketwahl. Der Abo-Block erscheint erst nach der Buchung.
 * Preise und Paketlogik bleiben unverändert. Kein Netz.
 *
 *   npm run check:p2-paket-abo
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { aboBlockSichtbar } from "../components/account-abo";
import { dauerhaftCheckoutHref, DAUERHAFT_KARTE } from "../lib/dauerhaft-karte";
import { memberFromPackage } from "../lib/plan-checkout";
import { safeNextPath } from "../lib/auth";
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
const draftX = { draftKey: "email:a@b.example:ent_x:gesamt", stripeSessionId: "", documentId: "", entityId: "ent_x" };
const page = readFileSync("app/fragebogen/paket/page.tsx", "utf8");
ok(page.includes('memberFromPackage(firstQueryValue(params.paket), memberPreselected())') && page.includes('? "mitglied"') && page.includes(': "einstieg"'), "Paketseite: Vorauswahl unverändert");
// Hotfix 14.12. (CoS): kein Link im Konto setzt paket=mitglied, auch nicht der Weg zur Buchung beim Einladen.
ok(dauerhaftCheckoutHref("ent_x", []) === "/checkout?entity_id=ent_x", "ohne Entwurf: /checkout ohne paket=…");
const draftHref = new URL(dauerhaftCheckoutHref("ent_x", [draftX]), "http://local.invalid");
ok(draftHref.pathname === "/fragebogen/paket" && !draftHref.searchParams.has("paket"), "mit Entwurf: Paketwahl ohne paket=…");
ok(memberFromPackage(new URL(dauerhaftCheckoutHref("ent_x", []), "http://local.invalid").searchParams.get("paket") ?? undefined, memberPreselected()) === false, "Ziel des Kontolinks: Vorauswahl „Einmalig“");
const accountSrc = readFileSync("app/account/page.tsx", "utf8");
ok(!accountSrc.includes("inviteBookingHref") && !accountSrc.includes("vorauswahl"), "Übersicht: ein gemeinsamer Link ohne Vorauswahl für Paketkarte und Einlade-Sperre");
ok(accountSrc.includes('? { bookingHref: writesOpen && start !== "denied" ? bookingHref : "" }'), "Übersicht: Einlade-Sperre nutzt denselben Link ohne paket=…");
for (const file of ["app/account/firma/[id]/page.tsx", "app/account/firma/[id]/daten/page.tsx"]) {
  const src = readFileSync(file, "utf8");
  ok(src.includes("bookingHref = dauerhaftCheckoutHref(entity.entityId, drafts);"), file + ": Einlade-Buchungsweg über dieselbe Funktion ohne paket=…");
}

// Statischer Scan: „paket=mitglied“ bzw. paket: "mitglied" nur in der Paketwahl selbst.
// Erlaubt: app/fragebogen/paket/** und app/checkout/** (dort wählt der Kunde „Dauerhaft“ selbst bzw. die Wahl wird übergeben)
// und genau eine Stelle auf der Startseite: die Kachel „Dauerhaft“ (bewusste Wahl, CoS 15.12. Punkt 4).
const ALLOWED = [/^app\/fragebogen\/paket\//, /^app\/checkout\//, /^components\/landing-3stufen-pakete\.tsx$/, /^lib\/auth\.ts$/];  // lib/auth.ts: der Anmeldelink reicht die Wahl nur durch (Tester 15.12.)
const PATTERN = /paket=mitglied|paket\s*[:=]\s*["'\`]mitglied["'\`]|set\(\s*["'\`]paket["'\`]\s*,\s*["'\`]mitglied["'\`]|paket=\$\{\s*["'\`]?mitglied/;
function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx|js|jsx|mjs)$/.test(name) ? [path] : [];
  });
}
const scanned = ["app/account", "app/daten", "components", "lib"].flatMap(walk);
ok(scanned.length > 50, "Scan findet die Kontodateien (" + scanned.length + ")");
const hits: string[] = [];
for (const file of scanned) {
  if (ALLOWED.some((rule) => rule.test(file))) continue;
  readFileSync(file, "utf8").split("\n").forEach((line, index) => {
    if (PATTERN.test(line)) hits.push(file + ":" + (index + 1));
  });
}
ok(hits.length === 0, "kein paket=mitglied in app/account, app/daten, components, lib" + (hits.length ? ": " + hits.join(", ") : ""));
ok(PATTERN.test('href="/checkout?entity_id=x&paket=mitglied"') && PATTERN.test('params.set("paket", "mitglied")') && PATTERN.test("paket: 'mitglied'"), "Scan-Muster erkennt die Schreibweisen");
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
// Startseite (CoS 15.12., Punkt 4): nur die Kachel „Dauerhaft“ übergibt paket=mitglied; Einmalig bleibt die Vorauswahl.
const tiles = readFileSync("components/landing-3stufen-pakete.tsx", "utf8");
const tileHits = tiles.split("\n").filter((line) => PATTERN.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line));
ok(tileHits.length === 1 && /dauerhaft:\s*"\/fragebogen\?paket=mitglied"/.test(tileHits[0]), "Startseite: paket=mitglied nur an der Kachel „Dauerhaft“");
ok(/einmalig:\s*"\/fragebogen",/.test(tiles), "Startseite: Kachel „Einmalig“ ohne paket=…");
ok(tiles.includes('const selected = tier.id === "einmalig";'), "Startseite: vorausgewählt ist nur „Einmalig“");
ok(memberFromPackage(undefined, memberPreselected()) === false, "Ohne paket=…: Paketwahl bleibt bei „Einmalig“");
const homeSrc = readFileSync("app/page.tsx", "utf8");
ok(!PATTERN.test(homeSrc), "app/page.tsx setzt selbst kein paket=mitglied");
// CoS 15.12. (heute): paket=mitglied der Kachel „Dauerhaft“ muss im heutigen Einstieg bis zur Paketwahl kommen.
{
  const fb = readFileSync("app/fragebogen/page.tsx", "utf8");
  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  ok(fb.includes('const memberChosen = firstQueryValue(params.paket) === "mitglied";'), "Fragebogen: nur paket=mitglied zählt als bewusste Wahl");
  ok((fb.match(/prepayHref=\{prepayHref\}/g) ?? []).length === 2 && !fb.includes("prepayHref={FRAGEBOGEN_PAKET_PATH}"), "Fragebogen: Gast- und Konto-Weg geben die Wahl an das Formular weiter");
  ok(fb.includes('next={withMemberChoice(fragebogenHref('), "Fragebogen: Anmeldelink behält paket=mitglied");
  ok(!form.includes('target.set("paket", "mitglied")') && fb.includes('const prepayHref = memberChosen ?'), "Angemeldet: paket=mitglied steht nur einmal in der Paket-URL (aus prepayHref, nicht zusätzlich im Formular)");
  ok(form.includes('serializeQuestionnaireStepParams('), "Formular: Schrittwechsel behält die übrigen Parameter der Adresse");
  // Wirkung in der Paketwahl: nur mit paket=mitglied ist „Dauerhaft“ vorausgewählt.
  ok(memberFromPackage("mitglied", memberPreselected()) === true, "Paketwahl mit paket=mitglied: „Dauerhaft“ vorausgewählt");
  for (const other of [undefined, "", "einstieg", "dauerhaft", "MITGLIED"]) {
    ok(memberFromPackage(other, memberPreselected()) === false, "Paketwahl ohne bewusste Wahl (" + String(other) + "): „Einmalig“ vorausgewählt");
  }
}

// Mail-Link / Code-Login (Tester 15.12., FAIL c): next geht durch safeNextPath; paket=mitglied muss erhalten bleiben, jeder andere paket-Wert fällt weg.
{
  const next = (value: string) => safeNextPath(value);
  ok(next("/fragebogen?paket=mitglied&gast=1") === "/fragebogen?gast=1&paket=mitglied", "Gast-Weg: Anmeldelink behält paket=mitglied neben gast=1");
  ok(next("/fragebogen?paket=mitglied") === "/fragebogen?paket=mitglied", "Anmelde-Weg ohne Gaststart: Anmeldelink behält paket=mitglied");
  ok(next("/fragebogen?entity_id=firm-a&schritt=step-M01b&paket=mitglied") === "/fragebogen?entity_id=firm-a&schritt=step-M01b&paket=mitglied", "Anmeldelink behält paket=mitglied neben entity_id und schritt");
  for (const other of ["einstieg", "dauerhaft", "MITGLIED", "mitglied ", "", "mitgliedx", "<x>"]) {
    const result = next("/fragebogen?gast=1&paket=" + encodeURIComponent(other)) ?? "";
    ok(!result.includes("paket"), "Anderer paket-Wert (" + JSON.stringify(other) + ") wird im Anmeldelink verworfen: " + result);
  }
  ok(next("/fragebogen?gast=1") === "/fragebogen?gast=1", "Ohne paket bleibt der Anmeldelink wie bisher");
  ok(next("/account?paket=mitglied") === "/account", "paket wird nur für /fragebogen übernommen");
  ok(next("https://evil.example/fragebogen?paket=mitglied") === null && next("//evil.example/fragebogen?paket=mitglied") === null, "Fremde Herkunft bleibt abgelehnt (Open-Redirect-Schutz unverändert)");
  // Zurück im Fragebogen: die Wahl geht weiter bis zur Paketwahl, dort ist „Dauerhaft“ vorausgewählt.
  const landed = new URL(next("/fragebogen?paket=mitglied&gast=1")!, "http://local.invalid");
  ok(memberFromPackage(landed.searchParams.get("paket") ?? undefined, memberPreselected()) === true, "Nach dem Login: Paketwahl mit „Dauerhaft“ vorausgewählt");
  const paketPage = readFileSync("app/fragebogen/paket/page.tsx", "utf8");
  ok(paketPage.includes('initialPackage: memberFromPackage(firstQueryValue(params.paket), memberPreselected())') && !paketPage.includes("LoginForm"), "Gast-Paketseite (GB-76): Kauf ohne Anmeldung, vorausgewähltes Paket nur bei genau paket=mitglied");
}
console.log("check-p2-paket-abo: ok");
