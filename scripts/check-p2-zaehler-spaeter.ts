/**
 * P2 Punkte 9 und 10.
 * 9: „N von 24 Bereichen begonnen“ oben auf /account und im Firmenkasten kommen aus derselben Zählquelle
 *    (buildDashboard mit denselben Firmenangaben); vorbelegte Stammdaten zählen nirgends als begonnen.
 * 10: „Später ausfüllen“ hat im Dashboard eine andere Button-Variante als „Im Tool beschreiben“.
 * Synthetische Daten, kein Netz.
 *
 *   npm run check:p2-zaehler-spaeter
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountModulListe } from "../components/account-modul-liste";
import { buildDashboard, dashLead, dashSummary } from "../lib/account-dashboard";
import { accountDraftProgress, accountDraftProgressFromDraft } from "../lib/account-progress";
import { ensureGesamt, setModulEintrag } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const firm = { name: "Muster GmbH", street: "Musterstraße 1", zip: "12345", city: "Teststadt" };
let answers: IntakeAnswers = ensureGesamt(emptyAnswers());
answers = {
  ...answers,
  katalog: {
    ...(answers.katalog ?? {}),
    A01: { values: { company: "Muster GmbH", standort: "Musterstraße 1, 12345 Teststadt" } },
  } as never,
};

// 9) gemeinsame Zählquelle
const oben = buildDashboard(answers, { hrefFor: () => "", firm }).metrics;
const ohneFirma = buildDashboard(answers, { hrefFor: () => "" }).metrics;
ok(oben.begonnen !== ohneFirma.begonnen, "Ausgang: ohne Firmenangaben zählt die Vorbelegung als begonnen (" + ohneFirma.begonnen + "), mit Firmenangaben nicht (" + oben.begonnen + ")");
const draft = { draftKey: "email:a@b.example:gesamt", answers };
const kasten = accountDraftProgressFromDraft(draft, firm);
ok(kasten.summary === dashSummary(oben), "Firmenkasten zeigt dieselbe Zahl wie die Übersicht: " + kasten.summary);
ok(kasten.summary.startsWith(oben.begonnen + " von " + oben.gesamt + " Bereichen begonnen"), "gleiche Zahl „begonnen“ und „von 24“");
ok(dashLead(oben).startsWith(oben.begonnen + " von " + oben.gesamt + " Bereichen begonnen"), "Zeile oben nutzt dieselbe Zahl");
ok(accountDraftProgress(answers, "gesamt", firm).summary === kasten.summary, "accountDraftProgress mit Firmenangaben gleich");
// Auch mit echter Eingabe bleiben beide gleich.
const mitEingabe: IntakeAnswers = {
  ...answers,
  katalog: { ...(answers.katalog ?? {}), A01: { values: { company: "Muster GmbH", standort: "Andere Straße 5, 10115 Berlin" } } } as never,
};
const obenB = buildDashboard(mitEingabe, { hrefFor: () => "", firm }).metrics;
ok(accountDraftProgressFromDraft({ draftKey: draft.draftKey, answers: mitEingabe }, firm).summary === dashSummary(obenB), "mit abweichender Eingabe: weiter gleich");
const page = readFileSync("app/account/page.tsx", "utf8");
const card = readFileSync("components/account-company-card.tsx", "utf8");
ok(page.includes("accountDraftProgressFromDraft(draft, entity)") && card.includes("accountDraftProgressFromDraft(draft, entity)"), "Konto-Seite und Firmenkasten übergeben dieselben Firmenangaben");
ok(page.includes("buildDashboard(source.answers, { hrefFor: source.hrefFor, lastEdits, firm: source.entity })"), "Übersicht oben nutzt buildDashboard mit der Firma");

// 10) Später ausfüllen
const spaeter = setModulEintrag(ensureGesamt(emptyAnswers()), "m03", { status: "offen" });
const tool = setModulEintrag(ensureGesamt(emptyAnswers()), "m03", { status: "tool" });
const render = (a: IntakeAnswers) => {
  const board = buildDashboard(a, { hrefFor: (id) => "/x?modul=" + id });
  const html = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: true }));
  const von = html.indexOf('id="bereich-m03"');
  return { board, row: html.slice(von, html.indexOf('id="bereich-m04"')) };
};
const s = render(spaeter);
const t = render(tool);
ok(s.board.module.find((item) => item.modul === "m03")!.spaeter === true, "Später ausfüllen: Zeile ist als spaeter markiert");
ok(t.board.module.find((item) => item.modul === "m03")!.spaeter === false, "Im Tool beschreiben: nicht markiert");
ok(s.row.includes("btn-spaeter") && s.row.includes('data-spaeter="true"'), "Später ausfüllen: eigene Button-Variante");
ok(!t.row.includes("btn-spaeter") && !t.row.includes("data-spaeter"), "Im Tool beschreiben: normale Variante");
const css = readFileSync("app/globals.css", "utf8");
ok(/\.btn\.btn-spaeter\s*\{[^}]*border-style:\s*dashed/.test(css), "Variante ist gestrichelt");
console.log("check-p2-zaehler-spaeter: ok");
