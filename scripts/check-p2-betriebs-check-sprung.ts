/**
 * P2 Punkt 8: „Zum Betriebs-Check“ springt direkt zur Frage. Link mit ?schritt=step-BC und #check-<Frage>,
 * die Frage trägt diese Id, AnkerSprung scrollt und fokussiert beim Laden. Kein Netz.
 *
 *   npm run check:p2-betriebs-check-sprung
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BetriebsCheckStep } from "../components/betriebs-check";
import { buildDashboard } from "../lib/account-dashboard";
import { setzeNichtRelevant } from "../lib/module/nicht-relevant";
import { CHECK_FRAGEN, ensureGesamt, setCheckAntwort } from "../lib/module/status";
import { emptyAnswers } from "../lib/types";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const links: Array<[string, string, string]> = [
  ["bargeld", "m08", "check-bargeld"],
  ["lager", "m10", "check-lager"],
  ["personal", "m12", "check-personal"],
  ["online", "m13", "check-online"],
];
for (const [key, modul, anker] of links) {
  let answers = ensureGesamt(emptyAnswers());
  answers = setCheckAntwort(answers, key as never, "nein");
  answers = setzeNichtRelevant(answers, modul, "Kein Bedarf");
  answers = setCheckAntwort(answers, key as never, "ja");
  const row = buildDashboard(answers, { hrefFor: (id) => "/account/firma/ent_x?modul=" + id }).module.find((item) => item.modul === modul)!;
  const link = row.nichtRelevantSperreLink;
  ok(link?.text === "Zum Betriebs-Check", modul + ": Link „Zum Betriebs-Check“");
  ok(Boolean(link?.href.includes("schritt=step-BC")) && Boolean(link?.href.endsWith("#" + anker)), modul + ": Ziel " + anker + " direkt an der Frage: " + link?.href);
  const html = renderToStaticMarkup(createElement(BetriebsCheckStep, { answers, onChange: () => undefined }));
  ok(html.includes('id="' + anker + '"'), modul + ": Frage trägt die Id " + anker);
}
for (const frage of CHECK_FRAGEN) {
  const html = renderToStaticMarkup(createElement(BetriebsCheckStep, { answers: ensureGesamt(emptyAnswers()), onChange: () => undefined }));
  ok(html.includes('id="check-' + frage.key + '"'), "jede Betriebs-Check-Frage hat einen Anker: check-" + frage.key);
}
const jump = readFileSync("components/anker-sprung.tsx", "utf8");
ok(jump.includes("window.location.hash") && jump.includes("scrollIntoView") && jump.includes(".focus("), "AnkerSprung liest #…, scrollt und setzt den Fokus");
ok(readFileSync("app/intake/intake-form.tsx", "utf8").includes("<AnkerSprung aktiv={step} />"), "Fragebogen bindet AnkerSprung ein");
console.log("check-p2-betriebs-check-sprung: ok");
