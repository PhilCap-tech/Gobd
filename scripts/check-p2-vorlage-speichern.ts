/**
 * P2 Punkt 4 (L2-2): Die Branchenvorlage wird nie von selbst gewählt, und „Wird gespeichert…“ erscheint
 * nicht beim bloßen Öffnen. Statische und logische Prüfung, kein Netz.
 *
 *   npm run check:p2-vorlage-speichern
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BetriebsCheckStep } from "../components/betriebs-check";
import { savingLabelVisible } from "../lib/fetch-retry";
import { BRANCHEN_VORLAGEN, ensureGesamt, modulZustand, setVorlage } from "../lib/module/status";
import { emptyAnswers } from "../lib/types";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

// Vorlagen
const labels = BRANCHEN_VORLAGEN.map((item) => item.label);
ok(labels.includes("Bäckerei / Lebensmittelhandwerk") && labels.includes("Gastronomie / Hotel"), "Bäckerei und Gastronomie sind getrennte Vorlagen");
const leer = ensureGesamt(emptyAnswers());
ok(!modulZustand(leer).vorlage, "ein neuer Entwurf hat keine Vorlage");
const html = renderToStaticMarkup(createElement(BetriebsCheckStep, { answers: leer, onChange: () => undefined }));
ok(!html.includes('class="chip on"') || !html.slice(html.indexOf("Branchenvorlage"), html.indexOf("Software-Vorlagen")).includes("chip on"), "Betriebs-Check öffnet ohne gewählte Vorlage");
const baeckerei = setVorlage(leer, "baeckerei");
ok(modulZustand(baeckerei).vorlage === "baeckerei", "Bäckerei-Vorlage lässt sich wählen");
ok(modulZustand(setVorlage(leer, "gastro")).vorlage === "gastro", "Gastronomie nur auf ausdrückliche Wahl");
const markup = renderToStaticMarkup(createElement(BetriebsCheckStep, { answers: baeckerei, onChange: () => undefined }));
const chips = markup.slice(markup.indexOf("Branchenvorlage"), markup.indexOf("Software-Vorlagen"));
ok(/class="chip on"[^>]*>Bäckerei \/ Lebensmittelhandwerk/.test(chips) && !/class="chip on"[^>]*>Gastronomie/.test(chips), "gewählte Bäckerei-Vorlage ist markiert, Gastronomie nicht");

// Keine automatische Wahl im Betriebs-Check
const check = readFileSync("components/betriebs-check.tsx", "utf8");
const calls = check.match(/setVorlage\(/g) ?? [];
ok(calls.length === 1 && check.includes("onClick={() => onChange(setVorlage(answers, item.id))}"), "setVorlage läuft nur auf Klick");

// „Wird gespeichert…“
ok(savingLabelVisible({ saving: false, pending: false, failures: 0 }) === false, "ohne laufendes Senden keine Zeile");
const form = readFileSync("app/intake/intake-form.tsx", "utf8");
ok((form.match(/setSaving\(true\)/g) ?? []).length === 1, "setSaving(true) steht genau einmal");
const iSave = form.indexOf("setSaving(true)");
const iSkip = form.indexOf("answersUnchangedExceptModuleStatus(serverStateRef.current");
const iFetch = form.indexOf('fetchRetrying503(\n          "/api/intake/draft"');
ok(iSkip > 0 && iFetch > 0 && iSkip < iSave && iSave < iFetch, "die Zeile erscheint erst nach dem Überspringen und direkt vor dem echten Senden");
ok(!/setSaving\(true\);\s*return runDraftConflictRetries/.test(form), "kein Setzen vor dem Aufruf, der ohne PUT enden kann");
ok(form.includes(".finally(() => setSaving(false))"), "Zeile verschwindet nach dem Senden");
console.log("check-p2-vorlage-speichern: ok");
