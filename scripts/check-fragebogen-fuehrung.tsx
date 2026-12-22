/**
 * Fragebogen-Führung (Kundenreise 13.12.2026): S8 Menü am Handy, S10 Branchenvorlage
 * Bäckerei ohne fremde Vorschläge, S13 offene Punkte mit direktem Einstieg bei
 * „Angaben prüfen und absenden“. Synthetische Daten, kein Netz.
 *
 *   npx tsx scripts/check-fragebogen-fuehrung.tsx
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IntakeOffenePunkte } from "../components/intake-offene-punkte";
import { SiteHeader } from "../components/site-header";
import {
  CATALOG_STEPS,
  catalogStepApplies,
  catalogSummary,
  catalogQuestionApplies,
  MODUL_UEBERSICHT_STEP_ID,
  visibleCatalogQuestions,
} from "../lib/intake-catalog";
import { groupOpenItems, openItemsHeading, reviewOpenItems } from "../lib/intake-offene-punkte";
import { BRANCHEN_VORLAGEN, ensureGesamt, setModulEintrag, setVorlage } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

// Ganze Wörter (mit „Fertigung“ oder „Minuten“ ist nichts gesagt); Garantie/garantiert als Wortanfang.
const BANNED: Array<[string, RegExp]> = [
  ["fertig", /\bfertig\b/i],
  ["reicht", /\breicht\b/i],
  ["garantiert/Garantie", /\bgarantie|\bgarantiert/i],
  ["rechtssicher", /rechtssicher/i],
  ["GoBD-konform", /gobd-konform/i],
  ["prüfungssicher", /prüfungssicher/i],
  ["Bestseller", /bestseller/i],
  ["Minute", /\bminute\b/i],
];
function clean(text: string, where: string) {
  for (const [word, pattern] of BANNED) ok(!pattern.test(text), `Wortwahl: kein „${word}“ in ${where}`);
}

// S8 ------------------------------------------------------------------------------
{
  const home = renderToStaticMarkup(createElement(SiteHeader, {}));
  ok(/class="site-menu"/.test(home) && /class="site-menu-btn"[^>]*aria-expanded="false"/.test(home), "S8: Startseite: Menü-Knopf, anfangs geschlossen");
  const panel = home.slice(home.indexOf("site-menu-panel"));
  ok(/<nav[^>]*class="site-menu-panel"[^>]*hidden=""/.test(home) || /class="site-menu-panel"[^>]*hidden/.test(home), "S8: Liste anfangs verborgen");
  for (const href of ["#muster", "#ablauf", "#preise", "/ampel-check", "/blog", "/fragen"]) {
    ok(panel.includes(`href="${href}"`), `S8: Menü enthält ${href}`);
  }
  ok(panel.includes("Dokumentation erstellen"), "S8: Menü enthält den Hauptknopf");
  ok(home.includes('href="/account"'), "S8: Konto bleibt in der Kopfzeile");
  const back = renderToStaticMarkup(createElement(SiteHeader, { backHref: "/", backLabel: "← Zurück" }));
  ok(!back.includes("site-menu"), "S8: Seiten mit Zurück-Link (Anmeldung, Konto, Fragebogen) behalten ihre Kopfzeile ohne Menü");
  const crumbs = renderToStaticMarkup(createElement(SiteHeader, { crumbs: [{ name: "Start", href: "/" }, { name: "Seite" }] }));
  ok(!crumbs.includes("site-menu"), "S8: Seiten mit Pfadzeile ebenso");
  const css = readFileSync("app/globals.css", "utf8");
  ok(/\.site-menu \{\s*display: none;/.test(css), "S8: am Desktop unsichtbar");
  const mobile = css.slice(css.indexOf("@media (max-width: 800px)"));
  ok(/\.nav \.hide-sm,[^}]*\{\s*display: none;[^]*?\.site-menu \{\s*display: block;/.test(mobile), "S8: genau dort sichtbar, wo die Kopfzeile ihre Links ausblendet");
  const source = readFileSync("components/site-menu.tsx", "utf8");
  ok(source.includes('aria-expanded={open}') && source.includes("Escape") && source.includes("usePathname"), "S8: Knopf mit aria-expanded, Escape und Seitenwechsel schließen");
  clean(panel, "Menü");
}

// S10 -----------------------------------------------------------------------------
{
  const baeckerei = BRANCHEN_VORLAGEN.find((item) => item.id === "baeckerei");
  ok(baeckerei && baeckerei.label.includes("Bäckerei"), "S10: Branchenvorlage Bäckerei vorhanden");
  const applied = setVorlage(ensureGesamt(emptyAnswers()), "baeckerei");
  const tat = String(applied.katalog?.UO02?.values?.taetigkeiten ?? "");
  ok(tat.includes("Backwaren") && !/Gastronomie|Hotel|Veranstaltung|Onlineshop/.test(tat), "S10: Tätigkeit nennt Backwaren, keine Gastronomie/Hotel/Onlineshop");
  const bs = JSON.stringify(applied.katalog?.BS01?.values ?? {});
  ok(!/Gastronomie|Hotel/.test(bs), "S10: Branchenvorgänge ohne Gastronomie/Hotel");
  ok(applied.module?.vorlage === "baeckerei", "S10: Vorlage gemerkt");
  const gastro = setVorlage(ensureGesamt(emptyAnswers()), "gastro");
  ok(String(gastro.katalog?.UO02?.values?.taetigkeiten ?? "").includes("Gastronomie / Hotel"), "S10: Gastronomie bleibt unverändert");
  const fieldCopy = readFileSync("lib/intake-field-copy-data.ts", "utf8");
  ok(!fieldCopy.includes("der Onlineshop, beschrieben in einer eigenen Dokumentation"), "S10: Beispiel „der Onlineshop“ ist in keinem Platzhalter mehr");
  ok(/placeholder: "z\. B\. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist"/.test(fieldCopy), "S10: neutrales Beispiel statt Onlineshop");
  const check = readFileSync("components/betriebs-check.tsx", "utf8");
  ok(check.includes("lassen") && check.includes("nichts vorbelegt"), "S10: Hinweis, dass ohne Vorlage nichts vorbelegt wird");
  clean(JSON.stringify(applied.katalog ?? {}) + " " + BRANCHEN_VORLAGEN.map((item) => item.label).join(" "), "Bäckerei-Vorlage");
}

// S13 -----------------------------------------------------------------------------
{
  const base = ensureGesamt(emptyAnswers());
  const idx = CATALOG_STEPS.findIndex(
    (step, index) =>
      step.id.startsWith("step-M") && catalogStepApplies(step, base) && visibleCatalogQuestions(index, base).length >= 2,
  );
  ok(idx >= 0, "S13: es gibt einen Modul-Abschnitt mit mehreren Fragen");
  const questions = visibleCatalogQuestions(idx, base);
  ok(questions.length >= 2, "S13: Abschnitt mit mehreren Fragen");
  const [first, second] = questions;
  let answers: IntakeAnswers = {
    ...base,
    katalog: {
      [first.id]: { status: "bestaetigt", values: {} },
      [second.id]: { status: "unbekannt", values: {} },
    } as never,
  };
  const items = reviewOpenItems(answers);
  ok(items.length > 0, "S13: Liste nicht leer (" + items.length + " Punkte)");
  ok(new Set(items.map((item) => item.kind + item.id)).size === items.length, "S13: jede Frage höchstens einmal");
  ok(!items.some((item) => item.id === first.id), "S13: beantwortete Frage steht nicht in der Liste");
  const klaeren = items.find((item) => item.id === second.id);
  ok(klaeren?.kind === "klaeren", "S13: „Muss ich klären“ steht in der Liste");
  for (const item of items.filter((entry) => entry.kind !== "spaeter")) {
    const visible = visibleCatalogQuestions(item.stepIndex, answers).map((question) => question.id);
    assert.ok(visible.includes(item.id), `${item.id}: Einstieg führt in einen Abschnitt, der die Frage zeigt`);
  }
  ok(true, "S13: jeder Eintrag springt in einen Abschnitt, der die Frage zeigt");
  const geplant = reviewOpenItems({ ...answers, katalog: { ...answers.katalog, [first.id]: { status: "geplant", values: {} } } as never });
  ok(geplant.find((item) => item.id === first.id)?.kind === "geplant", "S13: „Geplant“ zählt als offen");

  // Alles beantwortet -> keine Fragenpunkte mehr
  const everything: Record<string, unknown> = {};
  for (let round = 0; round < 4; round += 1) {
    const current = { ...base, katalog: { ...everything } as never } as IntakeAnswers;
    CATALOG_STEPS.forEach((step, index) => {
      for (const question of visibleCatalogQuestions(index, current)) everything[question.id] = { status: "bestaetigt", values: {} };
    });
  }
  const full = { ...base, katalog: everything as never } as IntakeAnswers;
  ok(reviewOpenItems(full).filter((item) => item.kind !== "spaeter").length === 0, "S13: alles beantwortet: keine offenen Fragen");

  const spaeter = reviewOpenItems(setModulEintrag(answers, "m05", { status: "offen", reason: "", ref: "", link: "" }));
  const overview = CATALOG_STEPS.findIndex((step) => step.id === MODUL_UEBERSICHT_STEP_ID);
  const m5 = spaeter.find((item) => item.id === "m05");
  ok(m5?.kind === "spaeter" && m5.stepIndex === overview, "S13: Modul „später“ führt zur Modulübersicht");

  const groups = groupOpenItems(items);
  ok(groups.reduce((sum, group) => sum + group.items.length, 0) === items.length, "S13: Gruppen decken alle Punkte ab");
  ok(openItemsHeading(0) === "Keine offenen Punkte" && openItemsHeading(1) === "1 Punkt ist noch offen – Sie können diesen auch später ergänzen." && openItemsHeading(7) === "7 Punkte sind noch offen – Sie können diese auch später ergänzen.", "S13: Überschrift mit Zähler");

  const html = renderToStaticMarkup(createElement(IntakeOffenePunkte, { items, onOpen: () => undefined }));
  ok(html.includes(openItemsHeading(items.length)), "S13: Überschrift zeigt die Zahl der Liste");
  ok((html.match(/<button[^>]*>(Zur Frage|Zum Modul)<\/button>/g) ?? []).length === items.length, "S13: jeder Punkt hat einen Knopf direkt zur Frage");
  ok(html.includes("Liste offener Punkte in Ihrer PDF"), "S13: sagt, dass Offenes in der PDF-Liste landet");
  clean(html, "Liste offener Punkte");
  const none = renderToStaticMarkup(createElement(IntakeOffenePunkte, { items: [], onOpen: () => undefined }));
  ok(none.includes("Keine offenen Punkte"), "S13: ohne offene Punkte ein klarer Satz");

  const summaryRows = catalogSummary(answers);
  const visibleIds = new Set<string>();
  const state = answers.katalog ?? {};
  CATALOG_STEPS.forEach((step) => step.questions.forEach((question) => {
    if (catalogQuestionApplies(question, answers) || (state as Record<string, { status?: string }>)[question.id]?.status) visibleIds.add(question.id);
  }));
  ok(summaryRows.length === visibleIds.size, "S13: die Übersicht nennt jede Frage einmal (keine doppelten Abschnitte)");

  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  ok(form.includes("<IntakeOffenePunkte") && form.includes("items={openItems}") && form.includes("onOpen={openItem}") && form.includes("goToStep(item.stepIndex)"), "S13: Prüfen-Seite zeigt die Liste und springt in den Abschnitt");
  ok(form.includes("angabe-${jumpQuestion}") || form.includes("`angabe-${jumpQuestion}`"), "S13: Sprung scrollt zur Frage");
}

// Menü am Handy auf /faq, /fragen, /muster, /steuerberater/muster, /blog (Philip 13.12.) -----
{
  const crumbs = [{ name: "Startseite", href: "/" }, { name: "Seite" }];
  const withCrumbs = renderToStaticMarkup(createElement(SiteHeader, { crumbs, menu: true }));
  const withBack = renderToStaticMarkup(createElement(SiteHeader, { backHref: "/#bereiche", backLabel: "Module", menu: true }));
  for (const [name, html] of [["mit Pfadzeile", withCrumbs], ["mit Zurück-Link", withBack]] as const) {
    ok(/class="site-menu-btn"/.test(html), "Menü: Kopfzeile " + name + " mit menu zeigt den Menü-Knopf");
    const panel = html.slice(html.indexOf("site-menu-panel"));
    ok(panel.includes('href="/blog"') && panel.includes(">Blog<") && panel.includes('href="/fragen"') && panel.includes(">Fragen<"), "Menü: " + name + " enthält Blog und Fragen");
  }
  for (const file of [
    "app/faq/page.tsx",
    "app/fragen/page.tsx",
    "app/fragen/[slug]/page.tsx",
    "app/muster/page.tsx",
    "app/steuerberater/muster/page.tsx",
    "app/blog/page.tsx",
    "app/blog/[slug]/page.tsx",
  ]) {
    const src = readFileSync(file, "utf8");
    const uses = /<SiteHeader[^>]*\bmenu\b/.test(src) || /<LegalPage[^>]*\bmenu\b/.test(src);
    ok(uses, "Menü: " + file + " rendert das Menü");
  }
  ok(/<SiteHeader[^>]*menu=\{menu\}/.test(readFileSync("components/legal-page.tsx", "utf8")), "Menü: LegalPage reicht menu an die Kopfzeile");
  const menuSrc = readFileSync("components/site-menu.tsx", "utf8");
  ok(menuSrc.includes('document.addEventListener("pointerdown", onPointer)') && menuSrc.includes("!root.current.contains(event.target as Node)"), "Menü: Klick außerhalb schließt");
}
console.log("check-fragebogen-fuehrung: alles ok");
