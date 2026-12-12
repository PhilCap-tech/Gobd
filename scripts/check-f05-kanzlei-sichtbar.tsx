/**
 * F05 „Welche Kanzlei?“: ein gespeicherter kanzleiName ist sichtbar, auch wenn
 * kanzleiBeteiligt nicht „ja“ ist. Bei „ja“ bleibt das Verhalten unverändert.
 * Prüft außerdem Kapiteltext und Fortschrittszähler. Kein Netz, keine Kundendaten.
 */
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { P1QuestionFields } from "../components/intake-p1-fields";
import { catalogAnswerLine } from "../lib/intake-catalog";
import { renderGesamtChapters } from "../lib/gesamt-document";
import { modulFortschritt, ensureGesamt } from "../lib/module/status";
import { hiddenQuestion, betriebFacts } from "../lib/module/aussagen";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const NAME = "Kanzlei Beispiel";

function answers(values: Record<string, unknown>, status = ""): IntakeAnswers {
  const base = ensureGesamt(emptyAnswers());
  return { ...base, katalog: { ...(base.katalog ?? {}), F05: { status, values } } } as IntakeAnswers;
}

function render(a: IntakeAnswers): string {
  return renderToStaticMarkup(createElement(P1QuestionFields, { questionId: "F05", answers: a, onChange: () => {} }));
}

const showsName = (html: string) => html.includes("Welche Kanzlei?") && html.includes(`value="${NAME}"`);

for (const gate of ["", "nein", "unbekannt"]) {
  const a = answers({ kanzleiBeteiligt: gate, kanzleiName: NAME });
  ok(showsName(render(a)), `Name sichtbar bei kanzleiBeteiligt="${gate}"`);
  ok(modulFortschritt(a, "m21").beantwortet >= 1, `Zähler m21 zählt den Wert bei kanzleiBeteiligt="${gate}"`);
  const line = catalogAnswerLine("F05", a);
  ok(line?.details.some((d) => d.includes(NAME)), `Kapiteltext nennt den Namen bei kanzleiBeteiligt="${gate}"`);
  ok(!hiddenQuestion("F05", betriebFacts(a)), `F05 wird im Dokument nicht ausgeblendet bei kanzleiBeteiligt="${gate}"`);
}

// Ohne Namen: nichts Neues, solange nicht „ja“.
for (const gate of ["", "nein", "unbekannt"]) {
  ok(!render(answers({ kanzleiBeteiligt: gate })).includes("Welche Kanzlei?"), `ohne Namen bleibt das Feld verborgen bei kanzleiBeteiligt="${gate}"`);
}

// „ja“ unverändert: Name, Aufgaben und Vereinbarung sichtbar, auch ohne Namen.
const ja = render(answers({ kanzleiBeteiligt: "ja" }));
ok(ja.includes("Welche Kanzlei?") && ja.includes("Welche Aufgaben übernimmt sie?") && ja.includes("Liegt die Vereinbarung vor?"), "bei „ja“ wie bisher alle Kanzleifelder");
ok(showsName(render(answers({ kanzleiBeteiligt: "ja", kanzleiName: NAME }))), "bei „ja“ mit Namen wie bisher");
ok(render(answers({ kanzleiBeteiligt: "nein", kanzleiName: NAME })).includes("Dann entfallen die Fragen zur Kanzlei."), "Hinweis bei „nein“ bleibt");

for (const gate of ["", "nein", "unbekannt"]) {
  const chapters = renderGesamtChapters(answers({ kanzleiBeteiligt: gate, kanzleiName: NAME }), "Keine offenen Punkte.");
  const body = chapters.map((c) => c.body).join("\n");
  ok(body.includes(NAME), `Gesamtdokument enthält den Namen bei kanzleiBeteiligt="${gate}"`);
  ok(!body.includes("Externe Steuerberatung** — keine"), `Gesamtdokument sagt bei gespeichertem Namen nicht „keine“ (kanzleiBeteiligt="${gate}")`);
}
{
  const body = renderGesamtChapters(answers({ kanzleiBeteiligt: "nein" }), "Keine offenen Punkte.").map((c) => c.body).join("\n");
  ok(!body.includes(NAME) && body.includes("Externe Steuerberatung** — keine"), "ohne Namen bleibt „nein“ wie bisher „keine“");
}

console.log("check-f05-kanzlei-sichtbar: alle Prüfungen bestanden");
