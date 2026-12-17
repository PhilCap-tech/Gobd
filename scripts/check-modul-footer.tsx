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
import { AccountDashboard } from "../components/account-dashboard";
import { ModulSeitenLeiste } from "../components/modul-seiten-leiste";
import {
  DASH_ABSENDEN_LABEL,
  DASH_ABSENDEN_VORSCHAU,
  abschlussHref,
} from "../lib/abschluss-schritt";
import { parseQuestionnaireStepParams } from "../lib/fragebogen";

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
const footer = block(form, "{onModulStep && !unpaidPrepay ? (", "{!onOverview && !onModulStep && step > firstStep && (");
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
// 8) Dashboard: „Angaben prüfen und absenden“ (Owner), Ziel Abschluss-Schritt, Vorschau deaktiviert
{
  const dash = (props: Record<string, unknown>) =>
    renderToStaticMarkup(
      createElement(AccountDashboard, {
        entityId: "ent-test",
        firmName: "Test GmbH",
        board: buildDashboard(ensureGesamt(emptyAnswers()), { hrefFor: () => "/fragebogen?entity_id=ent-test" }),
        next: null,
        writesOpen: true,
        mitwirkende: null,
        bookingHref: "",
        absendenHref: abschlussHref("/fragebogen?entity_id=ent-test&schritt=step-M03&modul=m03"),
        ...props,
      } as never),
    );
  const owner = dash({});
  ok(owner.includes("data-absenden-knopf") && owner.includes(DASH_ABSENDEN_LABEL), "Owner: Knopf „Angaben prüfen und absenden“ im Dashboard");
  ok(/<a class="btn dash-brass" href="\/fragebogen\?entity_id=ent-test&amp;schritt=abschluss" data-absenden-knopf="true">/.test(owner), "Knopf führt zum Abschluss-Schritt (?schritt=abschluss), alte Schrittparameter entfernt");
  const preview = dash({ previewReadOnly: true });
  ok(/<button type="button" class="btn dash-brass" disabled="" data-absenden-knopf="true">/.test(preview) && !preview.includes('href="/fragebogen?entity_id=ent-test&amp;schritt=abschluss"'), "Vorschau: Knopf deaktiviert, kein Link");
  ok(preview.includes(DASH_ABSENDEN_VORSCHAU), "Vorschau: Hinweis „In der Vorschau nicht verfügbar.“");
  ok(!dash({ absendenHref: "" }).includes("data-absenden"), "ohne Ziel: kein Knopf");
  const page = readFileSync("app/account/page.tsx", "utf8");
  ok(page.includes("absendenHref={dash.absendenHref}"), "Konto-Seite gibt den Knopf nur an das Owner-Dashboard");
  const mitwirkung = readFileSync("app/account/mitwirkung/[entityId]/page.tsx", "utf8");
  ok(!mitwirkung.includes("absenden") && !readFileSync("app/account/mitwirkung/modul-form.tsx", "utf8").includes("DASH_ABSENDEN"), "Mitwirkende: kein Knopf");
  // Abschluss-Schritt per Adresse
  ok(parseQuestionnaireStepParams("schritt=abschluss").schritt === "abschluss", "Adresse ?schritt=abschluss wird erkannt");
  ok(parseQuestionnaireStepParams("schritt=unsinn").schritt === "", "unbekannter Schritt weiter ignoriert");
  const intake = readFileSync("app/intake/page.tsx", "utf8");
  const fb = readFileSync("app/fragebogen/page.tsx", "utf8");
  ok(intake.includes("requestedSchritt === ABSCHLUSS_SCHRITT") && fb.includes("requestedSchritt === ABSCHLUSS_SCHRITT"), "/intake und /fragebogen reichen ?schritt=abschluss durch");
  ok(form.includes('const restoredStep = abschlussAngefragt\n          ? INTAKE_STEPS.length') && form.includes('return { answers: req.answers, step: INTAKE_STEPS.length };'), "Fragebogen öffnet mit ?schritt=abschluss den Abschluss-Schritt");
  ok(form.includes('{step === INTAKE_STEPS.length && (') && form.includes('onClick={submit}'), "Abschluss-Schritt mit Absenden unverändert vorhanden");
  const banned = /\b(fertig|reicht|garantiert|Garantie|rechtssicher|GoBD-konform|prüfungssicher|Bestseller|Minute|Minuten)\b/i;
  ok(!banned.test(DASH_ABSENDEN_LABEL) && DASH_ABSENDEN_LABEL === "Angaben prüfen und absenden", "Knopftext wie beauftragt, keine verbotenen Wörter");
  ok(abschlussHref("/intake?document_id=doc-1") === "/intake?document_id=doc-1&schritt=abschluss", "Version einer Firma: Abschluss-Schritt im selben Fragebogen");
}

// 9) Seitenleiste bei Unterseiten
{
  const m01 = CATALOG_STEPS.map((s, i) => ({ s, i })).filter(({ s }) => s.when?.modul?.[0] === "m01").map(({ i }) => i);
  const m03 = CATALOG_STEPS.map((s, i) => ({ s, i })).filter(({ s }) => s.when?.modul?.[0] === "m03").map(({ i }) => i);
  ok(m01.length === 5 && m03.length === 1, "Modul 1 hat 5 Unterseiten, Modul 3 eine Seite");
  const leiste = (seiten: number[], aktuell: number) =>
    renderToStaticMarkup(createElement(ModulSeitenLeiste, { seiten, aktuell, onSeite: () => {} }));
  const l = leiste(m01, m01[1]);
  ok(l.includes("Seite 2 von 5"), "Leiste zeigt „Seite x von N“");
  ok((l.match(/data-modul-seite="\d"/g) ?? []).length === 5 && l.includes('data-modul-seite="zurueck"') && l.includes('data-modul-seite="vor"'), "Leiste: 5 anklickbare Seiten, vor/zurück");
  ok(l.includes('aria-current="page"'), "aktuelle Seite markiert");
  ok(/data-modul-seite="zurueck" disabled=""/.test(leiste(m01, m01[0])) && /data-modul-seite="vor" disabled=""/.test(leiste(m01, m01[4])), "erste Seite: zurück gesperrt; letzte Seite: vor gesperrt");
  ok(leiste(m03, m03[0]) === "", "Modul ohne Unterseiten: keine Leiste");
  ok(form.includes("<ModulSeitenLeiste seiten={modulSeiten} aktuell={step} onSeite={geheZuModulSeite} />"), "Fragebogen zeigt die Leiste oben im Modul");
  ok(form.includes('item.when?.modul?.[0] === CATALOG_STEPS[step]?.when?.modul?.[0]'), "Leiste nur für die Seiten desselben Moduls");
  const nav = block(form, "function geheZuModulSeite(", "\n  }\n");
  ok(nav.includes("goToStep(target)") && !/postServerDraft|fetch\(|saveModul/.test(nav), "Seitenwechsel ist nur ein Schrittwechsel wie bisher „Weiter“/„Zurück“ (Autosave-Logik: ohne Eingabe kein PUT, Vorschau speichert nicht)");
  ok(member.includes("<ModulSeitenLeiste seiten={seiten} aktuell={seite}"), "Mitwirkende: Leiste im Modul");
  ok(/onSeite=\{\(next\) => seiten\.includes\(next\) && setSeite\(next\)\}/.test(member) && member.includes("step={seite}"), "Mitwirkende: Seitenwechsel nur Anzeige, kein Speichern");
  const css = readFileSync("app/globals.css", "utf8");
  ok(/\.modul-seiten \{\s*display: flex;\s*flex-wrap: wrap;/.test(css), "390 px: Leiste bricht um (flex-wrap)");
  const footer = block(form, "{onModulStep && !unpaidPrepay ? (", "{!onOverview && !onModulStep && step > firstStep && (");
  ok((footer.match(/<button/g) ?? []).length === 2, "Footer hat weiter genau zwei Buttons");
}
console.log("check-modul-footer: alles ok");
