/**
 * P2 Punkt 6 (N-3): Der freigegebene Text „… gilt derzeit nicht …“ erscheint nicht nur im Dashboard,
 * sondern auch im Modul und im Betriebs-Check. Kein neuer Wortlaut: gleiche Funktion, gleicher Text.
 * Synthetische Daten, kein Netz.
 *
 *   npm run check:p2-aufgehoben
 */
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BetriebsCheckStep } from "../components/betriebs-check";
import { IntakeQuestionnaire } from "../components/intake-questionnaire";
import { buildDashboard } from "../lib/account-dashboard";
import { CATALOG_STEPS } from "../lib/intake-catalog";
import {
  nichtRelevantAufgehobenBeiCheck,
  nichtRelevantAufgehobenText,
  setzeNichtRelevant,
} from "../lib/module/nicht-relevant";
import { CHECK_FRAGEN, ensureGesamt, setCheckAntwort } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}
const noop = () => undefined;

// Modul 8 (Kasse) ist markiert, der Betriebs-Check sagt dann bei „Bargeld oder Kasse“ Ja.
let nein: IntakeAnswers = ensureGesamt(emptyAnswers());
nein = setCheckAntwort(nein, "bargeld", "nein");
const markiert = setzeNichtRelevant(nein, "m08", "Wir arbeiten ohne Kasse");
const gesperrt = setCheckAntwort(markiert, "bargeld", "ja");
const text = nichtRelevantAufgehobenText(gesperrt, "m08");
ok(text.includes("gilt derzeit nicht") && text.includes("im Betriebs-Check bei „Bargeld oder Kasse“ mit Ja geantwortet"), "Text aus dem Dashboard: " + text);
ok(nichtRelevantAufgehobenText(markiert, "m08") === "", "ohne Ja gilt die Markierung: kein Hinweis");

// Dashboard (unverändert)
const board = buildDashboard(gesperrt, { hrefFor: (id) => "/x?modul=" + id });
ok(board.module.find((item) => item.modul === "m08")!.nichtRelevantAufgehoben === text, "Dashboard zeigt weiter denselben Text");

// Modul
const m08 = CATALOG_STEPS.findIndex((step) => step.id === "step-M08");
ok(m08 >= 0, "Schritt des Moduls 8 vorhanden");
const modul = renderToStaticMarkup(createElement(IntakeQuestionnaire, { step: m08, answers: gesperrt, onChange: noop }));
ok(modul.includes('data-nicht-relevant-aufgehoben="m08"') && modul.includes("gilt derzeit nicht"), "Modul 8 zeigt den Hinweis „gilt derzeit nicht“");
ok(modul.includes(text.replace(/[„“]/g, (c) => c)) || modul.includes("im Betriebs-Check bei „Bargeld oder Kasse“ mit Ja geantwortet"), "Modul: gleicher Wortlaut wie im Dashboard");
const modulOhne = renderToStaticMarkup(createElement(IntakeQuestionnaire, { step: m08, answers: markiert, onChange: noop }));
ok(!modulOhne.includes("gilt derzeit nicht"), "Modul ohne Aufhebung zeigt den Hinweis nicht");
const m09 = CATALOG_STEPS.findIndex((step) => step.id === "step-M09");
ok(!renderToStaticMarkup(createElement(IntakeQuestionnaire, { step: m09, answers: gesperrt, onChange: noop })).includes("gilt derzeit nicht"), "anderes Modul zeigt ihn nicht");

// Betriebs-Check: Hinweis direkt an der auslösenden Frage
const liste = nichtRelevantAufgehobenBeiCheck(gesperrt, "bargeld");
ok(liste.length === 1 && liste[0].modul === "m08" && liste[0].text === text, "Betriebs-Check: Treffer für „bargeld“ ist Modul 8 mit dem Dashboard-Text");
ok(nichtRelevantAufgehobenBeiCheck(gesperrt, "lager").length === 0 && nichtRelevantAufgehobenBeiCheck(markiert, "bargeld").length === 0, "keine Treffer bei anderen Fragen oder ohne Ja");
const bc = renderToStaticMarkup(createElement(BetriebsCheckStep, { answers: gesperrt, onChange: noop }));
const von = bc.indexOf('id="check-bargeld"');
const bis = bc.indexOf('id="check-lager"');
const block = bc.slice(von, bis);
ok(von > 0 && bis > von && block.includes('data-nicht-relevant-aufgehoben="m08"') && block.includes("gilt derzeit nicht"), "Hinweis steht an der Frage „Bargeld oder Kasse“");
ok(block.includes("Modul 8"), "Hinweis nennt das Modul");
ok(bc.split("gilt derzeit nicht").length - 1 === 1, "genau ein Hinweis, nicht bei jeder Frage");
ok(bc.includes("data-nicht-relevant-check-hinweis"), "allgemeiner Hinweis (F5) bleibt");
const ohne = renderToStaticMarkup(createElement(BetriebsCheckStep, { answers: markiert, onChange: noop }));
ok(!ohne.includes("gilt derzeit nicht"), "ohne Ja kein Hinweis im Betriebs-Check");
for (const frage of CHECK_FRAGEN) ok(bc.includes('id="check-' + frage.key + '"'), "Frage trägt den Anker check-" + frage.key);
console.log("check-p2-aufgehoben: ok");
