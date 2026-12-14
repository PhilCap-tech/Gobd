/**
 * Konto-Übersicht (Design A): Kennzahlen, x/y je Modul = modulFortschritt,
 * Gruppierung nach Teilen, Filter, Sichtbarkeit der Mitwirkenden und
 * Buchungskarte ohne „Neues Dokument“. Synthetische Daten, kein Netz.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountCompanyCard } from "../components/account-company-card";
import { AccountDashboard } from "../components/account-dashboard";
import { AccountModulListe } from "../components/account-modul-liste";
import {
  buildDashboard,
  DASH_FILTERS,
  dashFilterMatches,
  dashNext,
  dashSummary,
  lastActivityByActor,
  lastEditsFromAudit,
} from "../lib/account-dashboard";
import { accountDraftModuleHref, accountDraftProgress } from "../lib/account-progress";
import type { AuditEvent } from "../lib/audit-log";
import {
  buchungKarteZeigen,
  DAUERHAFT_KARTE,
  dauerhaftCheckoutHref,
  mitwirkendeKarteItems,
  mitwirkendeSichtbar,
} from "../lib/dauerhaft-karte";
import { emptyEntity, type Entity } from "../lib/entities";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { emptyMembership } from "../lib/memberships";
import { MODULE, modulById, modulFragen } from "../lib/module/katalog";
import { ensureGesamt, modulFortschritt, setModulEintrag } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const OWNER = "gobd-test+dashboard@mail.grokbot.com";
const MEMBER = "gobd-test+mitwirkend@mail.grokbot.com";
const INVITED = "gobd-test+eingeladen@mail.grokbot.com";

function idsOf(modulId: string): string[] {
  const modul = modulById(modulId)!;
  return [...new Set([...modulFragen(modul).map((q) => q.id), ...modul.catalogIds])];
}

function fill(answers: IntakeAnswers, modulId: string, count: number): IntakeAnswers {
  const katalog = { ...(answers.katalog ?? {}) };
  for (const id of idsOf(modulId).slice(0, count)) katalog[id] = { status: "bestaetigt", values: {} } as never;
  return { ...answers, katalog };
}

// Synthetischer Betrieb: m01 komplett, m02 teilweise, m07 mit Wert ohne Status, m18 extern.
let answers = ensureGesamt(emptyAnswers());
answers = fill(answers, "m01", idsOf("m01").length);
answers = fill(answers, "m02", 2);
{
  const id = idsOf("m07")[0]!;
  answers = { ...answers, katalog: { ...(answers.katalog ?? {}), [id]: { values: { freitext: "Synthetischer Wert" } } as never } };
}
answers = setModulEintrag(answers, "m18", { status: "extern", reason: "", ref: "IT-Konzept (synthetisch)", link: "" });

const board = buildDashboard(answers, { hrefFor: (id) => `/fragebogen?modul=${id}` });

// 1) x/y je Modul = modulFortschritt ------------------------------------------
ok(board.module.length === MODULE.length && MODULE.length === 24, "24 Module");
for (const item of board.module) {
  const ref = modulFortschritt(answers, item.modul);
  assert.equal(item.beantwortet, ref.beantwortet, `${item.modul}: beantwortet = modulFortschritt`);
  assert.equal(item.gesamt, ref.gesamt, `${item.modul}: gesamt = modulFortschritt`);
}
ok(true, "jede Modulzeile zählt wie modulFortschritt");
const m01 = board.module.find((m) => m.modul === "m01")!;
const m02 = board.module.find((m) => m.modul === "m02")!;
const m07 = board.module.find((m) => m.modul === "m07")!;
const m18 = board.module.find((m) => m.modul === "m18")!;
ok(m01.kategorie === "abgeschlossen", "alle Fragen beantwortet: abgeschlossen");
ok(m02.kategorie === "angaben" && m02.fortschritt === `2 von ${m02.gesamt} Fragen beantwortet`, "teilweise: Mit Angaben, x von y");
ok(m07.kategorie === "angaben" && m07.beantwortet === 1, "Wert ohne Status zählt (wie Modul-Übersicht)");
ok(m18.kategorie === "extern" && m18.fortschritt.includes("IT-Konzept"), "extern: verknüpfte Unterlage");
ok(board.module.filter((m) => m.kategorie === "offen").length === 20, "Rest offen");

// 2) Kennzahlen ------------------------------------------------------------------
const met = board.metrics;
ok(met.begonnen === 3, "Bereiche begonnen = abgeschlossen + mit Angaben (3)");
ok(met.abgeschlossen === 1 && met.mitAngaben === 2 && met.extern === 1 && met.offen === 20, "abgeschlossen 1, mit Angaben 2, extern 1, offen 20");
ok(met.angaben === board.module.reduce((s, m) => s + modulFortschritt(answers, m.modul).beantwortet, 0), "Angaben erfasst = Summe modulFortschritt");
ok(met.abgeschlossen + met.mitAngaben + met.extern + met.offen === 24, "Kategorien decken alle 24 ab");
ok(dashSummary(met) === "3 von 24 Bereichen begonnen, 1 abgeschlossen", "Kurztext für die Firmenkarte");
ok(accountDraftProgress(answers, "gesamt").summary === dashSummary(met), "Entwurfsblock nutzt denselben Text");

// 3) Gruppierung nach Teilen -----------------------------------------------------------
ok(board.teile.map((t) => t.teil).join() === "1,2,3,4", "vier Teile in Reihenfolge");
ok(board.teile.flatMap((t) => t.module.map((m) => m.modul)).join() === MODULE.map((m) => m.id).join(), "jedes Modul genau einmal, in Modulreihenfolge");
ok(board.teile.every((t) => t.module.every((m) => modulById(m.modul)!.teil === t.teil)), "Modul im richtigen Teil");
ok(board.teile.reduce((s, t) => s + t.begonnen, 0) === met.begonnen, "Teil-Zähler summieren zu Bereiche begonnen");

// 4) Filter ---------------------------------------------------------------------------
for (const f of DASH_FILTERS) {
  assert.equal(board.module.filter((m) => dashFilterMatches(f, m)).length, board.filterCounts[f], `Filter ${f}`);
}
ok(board.filterCounts.alle === 24, "Filter: Zähler stimmen mit den Zeilen");
const liste = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: true }));
ok((liste.match(/<li class="dash-row /g) ?? []).length === 24, "Liste zeigt anfangs alle 24 Zeilen");
ok((liste.match(/data-teil=/g) ?? []).length === 4, "vier Teil-Abschnitte");
ok(liste.includes('aria-pressed="true"') && liste.includes("Alle (24)") && liste.includes("Mit Angaben (2)"), "Chips mit Zählern");
ok(liste.includes(`2 von ${m02.gesamt} Fragen beantwortet`), "x von y in der Zeile");
const readonlyListe = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: false }));
ok(!readonlyListe.includes("Weiter ausfüllen") && !readonlyListe.includes("Beginnen<"), "nach Vertragsende keine Bearbeiten-Knöpfe");

// 5) Letzte Bearbeitung aus dem Protokoll -------------------------------------------------
const ev = (over: Partial<AuditEvent>): AuditEvent => ({
  eventId: "e", at: "2026-12-12T16:20:00.000Z", actorEmail: MEMBER, actorRole: "member", ownerEmail: OWNER,
  entityId: "ent_test", action: "draft.saved", moduleIds: "m02", draftRevision: 3, summary: "", ...over,
});
const events = [
  ev({ eventId: "a", at: "2026-12-10T08:00:00.000Z", actorEmail: OWNER, actorRole: "owner" }),
  ev({ eventId: "b" }),
  ev({ eventId: "c", action: "invite.sent", at: "2026-12-13T08:00:00.000Z", moduleIds: "m02" }),
];
const edits = lastEditsFromAudit(events);
ok(edits.get("m02")?.who === MEMBER && edits.get("m02")?.when === "12.12.2026 17:20", "letzte Bearbeitung je Modul (neuester Eintrag, Berliner Zeit)");
ok(!edits.has("m03"), "ohne Protokoll keine Angabe");
ok(lastActivityByActor(events).get(OWNER.toLowerCase())?.modulNr === 2, "letzte Tätigkeit je Person");

// 6) Nächster Schritt ---------------------------------------------------------------------
const boardEdits = buildDashboard(answers, { hrefFor: (id) => `/x?${id}`, lastEdits: edits });
const next = dashNext(boardEdits, { betriebsCheckOffen: false, betriebsCheckHref: "" });
ok(next?.title === `Modul 2 „${m02.titel}“ weiter ausfüllen` && next.href === "/x?m02", "nächster Schritt: erstes Modul mit Angaben");
ok(next!.text.includes(`2 von ${m02.gesamt}`) && next!.text.includes(MEMBER), "nächster Schritt nennt x von y und letzte Bearbeitung");
ok(dashNext(boardEdits, { betriebsCheckOffen: true, betriebsCheckHref: "/bc" })?.href === "/bc", "Betriebs-Check offen geht vor");

// 7) Sichtbarkeit Mitwirkende -----------------------------------------------------------------
const firm: Entity = { ...emptyEntity(), entityId: "ent_test", userEmail: OWNER, name: "Testbetrieb (synthetisch)" };
ok(mitwirkendeSichtbar(firm, OWNER), "Inhaber:in sieht Mitwirkende");
ok(mitwirkendeSichtbar(firm, OWNER.toUpperCase()), "Mailvergleich ohne Groß-/Kleinschreibung");
ok(!mitwirkendeSichtbar(firm, MEMBER), "Mitwirkende Person sieht die Liste nicht");
ok(!mitwirkendeSichtbar(firm, "") && !mitwirkendeSichtbar(null, OWNER), "ohne Sitzung oder Firma: nichts");
const items = mitwirkendeKarteItems([
  { ...emptyMembership(), membershipId: "m1", entityId: "ent_test", memberEmail: MEMBER, status: "active" },
  { ...emptyMembership(), membershipId: "m2", entityId: "ent_test", memberEmail: INVITED, status: "pending" },
  { ...emptyMembership(), membershipId: "m3", entityId: "ent_test", memberEmail: "gobd-test+weg@mail.grokbot.com", status: "revoked" },
]);
const page = readFileSync("app/account/page.tsx", "utf8");
ok(/if \(!entity \|\| !mitwirkendeSichtbar\(entity, email\)\) return \[\];/.test(page), "Seite: Übersicht nur für eigene Firmen der Sitzung");
ok(/entities\.filter\(\(entity\) => mitwirkendeSichtbar\(entity, email\)\)/.test(page), "Seite: Mitgliedschaften nur für eigene Firmen");

// 8) Rendering der Übersicht und Buchungskarte -------------------------------------------------
const draft: IntakeDraft = {
  draftKey: `email:${OWNER}:ent_test:gesamt`, email: OWNER, stripeSessionId: "", documentId: "", entityId: "ent_test",
  step: 3, answers, updatedAt: "2026-12-12T12:00:00.000Z",
};
const bookingHref = dauerhaftCheckoutHref("ent_test", [draft], { vorauswahl: "keine" });
const html = renderToStaticMarkup(
  createElement(AccountDashboard, {
    entityId: "ent_test",
    firmName: firm.name,
    board: boardEdits,
    next,
    writesOpen: true,
    bookingHref,
    mitwirkende: { ownerEmail: OWNER, ownerName: "", members: items, activity: lastActivityByActor(events), inviteHref: "/account/firma/ent_test#mitwirkende-heading" },
  }),
);
ok(html.includes("3 von 24") && html.includes("Bereiche begonnen") && html.includes("Angaben erfasst"), "Kennzahlen sichtbar");
ok(html.includes("Ihr nächster Schritt"), "Karte Nächster Schritt");
ok(html.includes(MEMBER) && html.includes(INVITED) && !html.includes("gobd-test+weg@"), "aktive und eingeladene Personen, widerrufene nicht");
ok(html.includes("Aktiv") && html.includes("Eingeladen"), "Status aktiv/eingeladen");
ok(html.includes('href="/account/firma/ent_test#mitwirkende-heading"') && html.includes("Weitere Person einladen"), "Einladen führt in den bestehenden Einladungsweg");
ok(html.includes(DAUERHAFT_KARTE.paketeButton) && html.includes(DAUERHAFT_KARTE.paketeText), "neutrale Paketkarte mit Text und Knopf „Pakete ansehen“");
ok(!html.includes(DAUERHAFT_KARTE.price) && !html.includes("Paket „Dauerhaft“"), "Paketkarte ohne Preiszeile und ohne „Paket Dauerhaft“");
const buy = html.slice(html.indexOf("data-buchung"));
ok(/href="\/fragebogen\/paket\?/.test(buy) && !/paket=mitglied/.test(buy), "Paketkarte führt in die Paketwahl, ohne Paket vorauszuwählen");
ok(!html.includes("Neues Dokument"), "Übersicht nennt „Neues Dokument“ nicht");
const noMembers = renderToStaticMarkup(
  createElement(AccountDashboard, { entityId: "ent_test", firmName: firm.name, board, next: null, writesOpen: true, bookingHref: "", mitwirkende: null }),
);
ok(!noMembers.includes("data-mitwirkende") && !noMembers.includes(MEMBER), "ohne Berechtigung keine Mitwirkenden");
ok(!noMembers.includes("data-buchung"), "ohne Angebot keine Buchungskarte");

// 9) Regeln der Buchungskarte ---------------------------------------------------------------
const base = { owner: true, writesOpen: true, compAccess: false, alreadyPurchased: false, flagged: false, pricingV2: true, stripeBound: false, covered: false, denied: false, hasDocument: false, hasUnpaidDraft: true };
ok(buchungKarteZeigen(base), "v2, unbezahlter Entwurf, nichts gekauft: Karte");
ok(!buchungKarteZeigen({ ...base, owner: false }), "nicht Inhaber:in: keine Karte");
ok(!buchungKarteZeigen({ ...base, alreadyPurchased: true }), "nach Kauf: keine Karte");
ok(!buchungKarteZeigen({ ...base, compAccess: true }), "Comp/Digistore24: keine Karte");
ok(!buchungKarteZeigen({ ...base, covered: true }) && !buchungKarteZeigen({ ...base, stripeBound: true }), "abgedeckt oder Stripe-Kunde: keine Karte");
ok(!buchungKarteZeigen({ ...base, pricingV2: false }), "altes Preismodell ohne Flag: keine Karte (Paketwahl Dauerhaft gibt es nur in v2)");
ok(buchungKarteZeigen({ ...base, pricingV2: false, hasUnpaidDraft: false, flagged: true }), "Flag offer_dauerhaft_card: Karte");

// 10) Firmenkarte: „Neues Dokument“ ist kein Kaufweg ------------------------------------------
const withDraft = renderToStaticMarkup(
  createElement(AccountCompanyCard, { email: OWNER, group: { entity: firm, families: [], continueDrafts: [draft] }, empty: false }),
);
ok(!withDraft.includes("Neues Dokument") && !withDraft.includes('href="/checkout'), "mit Entwurf: kein „Neues Dokument“, kein Checkout-Link");
const emptyCard = renderToStaticMarkup(
  createElement(AccountCompanyCard, { email: OWNER, group: { entity: firm, families: [] }, empty: true }),
);
ok(!/<a\b[^>]*href="\/checkout[^"]*"[^>]*>Neues Dokument</.test(emptyCard), "leere Firma: „Neues Dokument“ führt nicht in den Checkout");
const card = readFileSync("components/account-company-card.tsx", "utf8");
ok(!/newDocumentPath\([^)]*\)\s*\}\s*>\s*Neues Dokument/.test(card), "Quelltext: Neues Dokument nie mit newDocumentPath");

// 11) Modul-Link -----------------------------------------------------------------------------
const href = accountDraftModuleHref(draft, "m02");
ok(href.includes("schritt=") && !href.includes(draft.draftKey), "Modul-Link springt in den Schritt, ohne Entwurfsschlüssel");

// 12) Wortliste -------------------------------------------------------------------------------
ok(!/fertig|reicht|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|bestseller|minute/i.test(html + liste), "keine gesperrten Wörter");

console.log("check-account-dashboard: alles ok");
