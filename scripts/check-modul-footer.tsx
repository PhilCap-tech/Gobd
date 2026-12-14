/**
 * Fußzeile im Fragebogen-Modul (Philip 14.12.2026): nur „Zurück zur Übersicht“ und „Speichern“.
 * Gilt für Inhaber (Fragebogen) und Mitwirkende (Mitwirkungs-Modul), auch bei 390 px.
 * Reine Quelltext- und Render-Prüfung, kein Netz.
 *
 *   npm run check:modul-footer
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MitwirkungModulForm } from "../app/account/mitwirkung/modul-form";
import { CATALOG_STEPS } from "../lib/intake-catalog";
import {
  MODUL_FOOTER_ENTFERNT,
  MODUL_FOOTER_GESPEICHERT,
  MODUL_FOOTER_SPEICHERN,
  MODUL_FOOTER_UEBERSICHT,
  MODUL_FOOTER_VORSCHAU,
} from "../lib/modul-footer";
import { STATUS_LABEL, ensureGesamt, setModulEintrag } from "../lib/module/status";
import { buildDashboard } from "../lib/account-dashboard";
import { emptyAnswers } from "../lib/types";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const form = readFileSync("app/intake/intake-form.tsx", "utf8");
const member = readFileSync("app/account/mitwirkung/modul-form.tsx", "utf8");
const verstaendnis = readFileSync("lib/modul-verstaendnis.ts", "utf8");

function block(src: string, start: string, end: string): string {
  const i = src.indexOf(start);
  assert.ok(i >= 0, "Anfang fehlt: " + start);
  const j = src.indexOf(end, i + start.length);
  assert.ok(j > i, "Ende fehlt: " + end);
  return src.slice(i, j);
}

// 1) Texte
ok(MODUL_FOOTER_UEBERSICHT === "Zurück zur Übersicht" && MODUL_FOOTER_SPEICHERN === "Speichern" && MODUL_FOOTER_GESPEICHERT === "Gespeichert", "Knopftexte „Zurück zur Übersicht“, „Speichern“, Rückmeldung „Gespeichert“");
for (const text of MODUL_FOOTER_ENTFERNT) {
  ok(!form.includes(text) && !member.includes(text) && !verstaendnis.includes(text), "entfernt: „" + text + "“");
}
ok(!form.includes("MODUL_SPAETER_"), "Fragebogen nutzt den „später ausfüllen“-Knopf nicht mehr");

// 2) Fragebogen-Modul (Inhaber): genau zwei Knöpfe, Zurück/Weiter nicht im Modul
const footer = block(form, "{onModulStep ? (", "{!onOverview && !onModulStep && step > firstStep && (");
ok((footer.match(/<button/g) ?? []).length === 2, "Modul-Fußzeile: genau zwei Knöpfe");
ok(footer.indexOf("{MODUL_FOOTER_UEBERSICHT}") >= 0 && footer.indexOf("{MODUL_FOOTER_SPEICHERN}") > footer.indexOf("{MODUL_FOOTER_UEBERSICHT}"), "Reihenfolge: „Zurück zur Übersicht“, dann „Speichern“");
ok(form.includes("{!onOverview && !onModulStep && step > firstStep && (") && form.includes("{!onOverview && !onModulStep && step < INTAKE_STEPS.length && ("), "„Zurück“ und „Weiter“ erscheinen im Modul nicht");
const modulSteps = CATALOG_STEPS.filter((s) => s.when?.modul?.[0] && s.id.startsWith("step-M") && s.id !== "step-MO");
ok(modulSteps.length >= 24 && modulSteps.some((s) => s.id === "step-M01") && modulSteps.some((s) => s.id === "step-M24"), "gilt für alle Modulschritte (" + modulSteps.length + ", inkl. Modul 1 mit Unterseiten)");

// 3) Speichern bleibt im Modul, Zurück speichert und navigiert
const speichern = block(form, "async function modulSpeichern()", "async function modulZurUebersicht()");
ok(speichern.includes("await saveModul()") && !/goToStep|location|router\./.test(speichern), "„Speichern“ speichert und bleibt im Modul");
ok(speichern.includes("setModulGespeichert(true)") && speichern.includes("setTimeout(() => setModulGespeichert(false)"), "„Speichern“ zeigt kurz „Gespeichert“");
const zurueck = block(form, "async function modulZurUebersicht()", "\n  }\n");
ok(zurueck.indexOf("await saveModul()") >= 0 && zurueck.indexOf("await saveModul()") < zurueck.indexOf('window.location.assign("/account")'), "„Zurück zur Übersicht“ speichert, dann Firmen-Dashboard /account");
ok(/if \(!ok\) \{[\s\S]*?return;/.test(zurueck), "Speichern fehlgeschlagen: keine Navigation");

// 4) Bestehende Logik: Vorschau, ohne Eingabe kein PUT, Draft-Load-Guard
const save = block(form, "async function saveModul()", "async function modulSpeichern()");
ok(save.indexOf("if (previewReadOnlyRef.current) return true;") >= 0 && save.indexOf("previewReadOnlyRef") < save.indexOf("postServerDraft"), "Vorschau: kein Speicherweg");
ok(save.indexOf("if (!userInputRef.current) return true;") >= 0 && save.indexOf("userInputRef") < save.indexOf("postServerDraft"), "Inhaber ohne Eingabe: kein PUT (#448)");
ok(save.includes("postServerDraft(revisionRef.current)"), "Speichern nutzt denselben Weg wie das Autosave (Draft-Load-Guard, Speichersperre, Konflikte)");
ok(form.includes("if (!draftSavesAllowed(loadStateRef.current)) return Promise.resolve(false);"), "Draft-Load-Guard im Speicherweg unverändert");
ok(footer.includes("disabled={previewReadOnly || modulSaving}") && footer.includes("{MODUL_FOOTER_VORSCHAU}"), "Vorschau: „Speichern“ deaktiviert mit Hinweis");
ok(zurueck.includes("if (!previewReadOnly) {"), "Vorschau: „Zurück zur Übersicht“ führt nur zurück");
ok(MODUL_FOOTER_VORSCHAU === "In der Vorschau nicht verfügbar.", "Vorschau-Hinweis wörtlich");

// 5) Mitwirkende: zwei Knöpfe, ohne Eingabe kein PUT, Zurück zur Mitwirkungs-Übersicht
{
  const answers = ensureGesamt(emptyAnswers());
  const html = renderToStaticMarkup(
    createElement(MitwirkungModulForm, {
      draftKey: "email:mitwirkung-test@example.com:ent-test:gesamt",
      ownerEmail: "inhaber-test@example.com",
      entityId: "ent-test",
      moduleId: "m03",
      step: CATALOG_STEPS.findIndex((s) => s.id === "step-M03"),
      initialAnswers: answers,
      initialRevision: 1,
      initialUpdatedAt: "",
      firm: { name: "Test GmbH", street: "", zip: "", city: "" },
    }),
  );
  const footerHtml = html.slice(html.lastIndexOf('<div class="actions"'));
  const buttons = footerHtml.match(/<button[^>]*>[^<]*<\/button>/g) ?? [];
  ok(buttons.length === 2 && buttons[0].includes(MODUL_FOOTER_UEBERSICHT) && buttons[1].includes(MODUL_FOOTER_SPEICHERN), "Mitwirkende: genau „Zurück zur Übersicht“ und „Speichern“");
  for (const text of ["Weiter", ">Zurück<", "später ausfüllen", "Entwurf speichern"]) ok(!footerHtml.includes(text), "Mitwirkende: kein „" + text + "“");
  ok(member.includes("if (!dirty) return true;"), "Mitwirkende ohne Eingabe: kein PUT");
  ok(member.includes("if (await save()) window.location.assign(" + String.fromCharCode(96) + "/account/mitwirkung/"), "Mitwirkende: „Zurück zur Übersicht“ speichert, dann Mitwirkungs-Übersicht");
  ok(member.includes("setNotice(MODUL_FOOTER_GESPEICHERT)"), "Mitwirkende: „Speichern“ zeigt „Gespeichert“ und bleibt");
}

// 6) 390 px: Knöpfe brechen um (bestehende .actions-Regel)
{
  const css = readFileSync("app/globals.css", "utf8");
  ok(/\.actions \{\s*display: flex;\s*flex-wrap: wrap;/.test(css), "390 px: .actions bricht um (flex-wrap)");
  ok(footer.includes('className="btn ghost"') && footer.includes('className="btn"'), "Knöpfe nutzen die bestehenden Klassen, keine feste Breite");
}

// 7) Bestehender Status „später“ bleibt gültig und sichtbar, keine Migration
{
  const a = setModulEintrag(ensureGesamt(emptyAnswers()), "m05", { status: "offen" });
  ok(STATUS_LABEL.offen === "Später ausfüllen", "Status „offen“ heißt weiter „Später ausfüllen“");
  ok(a.module?.status?.m05?.status === "offen" && buildDashboard(a, { hrefFor: () => "" }).module.find((m) => m.modul === "m05")?.kategorie === "offen", "gespeicherter Status „später“ wird weiter angezeigt (Dashboard: offen)");
}
console.log("check-modul-footer: alles ok");
