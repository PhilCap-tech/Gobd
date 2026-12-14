/**
 * P2 Punkt 3 (L2-4): Eine als „Nicht relevant“ markierte Zeile lässt sich öffnen. Beim Aufruf per
 * URL (step-M10) erscheinen der Hinweis (N-6) und der Knopf „Im Tool beschreiben“.
 * Synthetische Daten, kein Netz.
 *
 *   npm run check:p2-nicht-relevant-oeffnen
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountModulListe } from "../components/account-modul-liste";
import { ModulRuhtHinweis } from "../components/modul-ruht-hinweis";
import { buildDashboard } from "../lib/account-dashboard";
import { CATALOG_STEPS } from "../lib/intake-catalog";
import { requestedStep, ruhenderModulStatus } from "../lib/modul-sprung";
import { nichtRelevantSperreText, setzeNichtRelevant } from "../lib/module/nicht-relevant";
import { effectiveModulStatus, ensureGesamt, modulZustand, setCheckAntwort } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

function findButton(node: ReactNode): ReactElement<{ onClick?: () => void; "data-modul-ruht-umstellen"?: boolean }> | null {
  if (!isValidElement(node)) return null;
  const props = node.props as { children?: ReactNode; "data-modul-ruht-umstellen"?: boolean };
  if (node.type === "button" && props["data-modul-ruht-umstellen"]) return node as never;
  const children = Array.isArray(props.children) ? props.children : [props.children];
  for (const child of children) {
    const hit = findButton(child);
    if (hit) return hit;
  }
  return null;
}

let base: IntakeAnswers = ensureGesamt(emptyAnswers());
base = setCheckAntwort(base, "lager", "nein");
ok(nichtRelevantSperreText(base, "m10") === "", "Ausgang: Modul 10 ist nicht gesperrt");
const marked = setzeNichtRelevant(base, "m10", "Kein Lager im Betrieb");
ok(effectiveModulStatus(marked, "m10").status === "nicht_relevant", "Modul 10 ist als nicht relevant markiert");
const before = JSON.stringify(marked);

// URL step-M10
ok(ruhenderModulStatus(marked, "m10") === "nicht_relevant", "ruhender Status: nicht_relevant");
const requested = requestedStep(marked, "step-M10");
const m10Index = CATALOG_STEPS.findIndex((step) => step.id === "step-M10");
ok(m10Index >= 0 && requested.step === m10Index, "step-M10 öffnet den Schritt des Moduls");
ok(JSON.stringify(requested.answers) === before && requested.geoeffnet === null, "Öffnen ändert keine Antwort");
const byModul = requestedStep(marked, undefined, "m10");
ok(byModul.step === m10Index && JSON.stringify(byModul.answers) === before, "?modul=m10 öffnet ebenso");

// Hinweis und Knopf
let changed: IntakeAnswers | null = null;
const hinweis = ModulRuhtHinweis({ status: "nicht_relevant", modulId: "m10", answers: marked, onChange: (next) => (changed = next) });
const markup = renderToStaticMarkup(hinweis as ReactElement);
ok(markup.includes('data-modul-ruht="nicht_relevant"'), "Hinweis (N-6) im Modul sichtbar");
ok(markup.includes("Dieses Modul ist als „Nicht relevant“ markiert. Der Status bleibt, bis Sie ihn ändern."), "Hinweistext nennt die Markierung und dass der Status bleibt");
ok(markup.includes("Ihre Begründung bleibt gespeichert."), "Hinweistext: Begründung bleibt gespeichert");
ok(markup.includes("data-modul-ruht-umstellen") && markup.includes("Im Tool beschreiben"), "Knopf „Im Tool beschreiben“ vorhanden");
ok(!markup.includes("Rückgängig"), "kein Verweis mehr auf „Rückgängig“ als einzigen Weg");
const button = findButton(hinweis);
ok(Boolean(button?.props.onClick), "Knopf hat eine Aktion");
button!.props.onClick!();
ok(changed !== null, "Klick ändert den Entwurf");
const after = changed as unknown as IntakeAnswers;
ok(effectiveModulStatus(after, "m10").status === "tool", "Klick stellt auf „Im Tool beschreiben“");
ok(modulZustand(after).status.m10?.reason === "Kein Lager im Betrieb", "Begründung bleibt gespeichert");
ok(!("vorher" in (modulZustand(after).status.m10 ?? {})), "die Rückgängig-Spur wird nicht mitgeschleppt");
ok(JSON.stringify(marked) === before, "Eingabe nicht verändert");
ok(ruhenderModulStatus(after, "m10") === null, "danach ruht das Modul nicht mehr");
// Andere Status behalten ihren Knopf.
for (const status of ["nicht_vorhanden", "extern"] as const) {
  ok(renderToStaticMarkup(ModulRuhtHinweis({ status, modulId: "m10", answers: marked, onChange: () => undefined }) as ReactElement).includes("data-modul-ruht-umstellen"), status + ": Knopf bleibt");
}
ok(ModulRuhtHinweis({ status: null, modulId: "m10", answers: marked, onChange: () => undefined }) === null, "ohne ruhenden Status kein Hinweis");

// Zeile in der Übersicht
const board = buildDashboard(marked, { hrefFor: (id) => "/account/firma/ent_x?modul=" + id });
const row = board.module.find((item) => item.modul === "m10")!;
ok(row.nichtRelevant && row.href === "/account/firma/ent_x?modul=m10", "Dashboard-Zeile: markiert, mit Ziel");
const liste = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: true }));
const rowHtml = liste.slice(liste.indexOf('id="bereich-m10"'), liste.indexOf('id="bereich-m11"'));
ok(rowHtml.includes('data-status="nicht_relevant"') || liste.includes('data-status="nicht_relevant"'), "Zeile trägt den Status nicht_relevant");
ok(rowHtml.includes('href="/account/firma/ent_x?modul=m10"') && rowHtml.includes('data-modul-oeffnen="nicht-relevant"'), "markierte Zeile hat einen Öffnen-Link auf das Modul");
ok(rowHtml.includes(">Ansehen<"), "Link heißt „Ansehen“ (bestehender Text)");
const readOnly = renderToStaticMarkup(createElement(AccountModulListe, { teile: board.teile, filterCounts: board.filterCounts, writesOpen: false }));
ok(!readOnly.includes("data-modul-oeffnen"), "ohne Schreibrecht kein Link");
const unmarked = buildDashboard(base, { hrefFor: (id) => "/x?modul=" + id });
const listeOffen = renderToStaticMarkup(createElement(AccountModulListe, { teile: unmarked.teile, filterCounts: unmarked.filterCounts, writesOpen: true }));
ok(listeOffen.includes(">Beginnen<") && !listeOffen.includes("data-modul-oeffnen"), "unmarkierte Zeilen unverändert („Beginnen“)");

// Die Fragen bleiben verborgen, der Hinweis steht im Modul.
const questionnaire = readFileSync("components/intake-questionnaire.tsx", "utf8");
ok(questionnaire.includes("<ModulRuhtHinweis status={neinHinweis ? null : ruht}") && questionnaire.includes("const fragenVerborgen"), "Modul zeigt Hinweis statt Fragen");
console.log("check-p2-nicht-relevant-oeffnen: ok");
