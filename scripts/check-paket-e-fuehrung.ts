/**
 * Paket E (P1 — Offene-Punkte-Führung / Kernfragen zuerst):
 * - Exakte Summeninvariante: kern + weitere + spaeter === reviewOpenItems(answers).length
 * - Keine doppelten oder verlorenen Einträge
 * - Fokus-CTA wählt Kernfragen zuerst, mit sauberem Fallback
 * - UI (Review & AccountDashboard) zeigt alle 3 Gruppen, Fortschritt, frühen Entwurfs-Hinweis
 *   und KEINE „Person einladen“-Links in Fragebogen-Modulen
 * - Strenge Wortliste & formelles „Sie“
 *
 *   npx tsx scripts/check-paket-e-fuehrung.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountDashboard } from "../components/account-dashboard";
import { IntakeOffenePunkte } from "../components/intake-offene-punkte";
import { buildDashboard, dashNext } from "../lib/account-dashboard";
import { CATALOG_STEPS, visibleCatalogQuestions } from "../lib/intake-catalog";
import {
  EARLY_DRAFT_HINT,
  groupOpenItemsByPriority,
  KERN_MODULE_IDS,
  nextOpenItem,
  OPEN_ITEM_PRIORITY_META,
  openItemPriority,
  openItemsProgress,
  reviewOpenItems,
} from "../lib/intake-offene-punkte";
import { modulById, modulFragen } from "../lib/module/katalog";
import { ensureGesamt, setModulEintrag } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const BANNED: Array<[string, RegExp]> = [
  ["fertig", /fertig/i],
  ["reicht", /reicht/i],
  ["garantiert/Garantie", /garantie|garantiert/i],
  ["rechtssicher", /rechtssicher/i],
  ["GoBD-konform", /gobd-konform/i],
  ["prüfungssicher", /prüfungssicher/i],
  ["prüfsicher", /prüfsicher/i],
  ["Bestseller", /bestseller/i],
  ["Minute", /minute/i],
  ["Intake", /\bintake\b/i],
  ["Readiness", /\breadiness\b/i],
  ["zertifiziert (außer TSE)", /(?!.*\bTSE\b)zertifiziert/i],
  ["≠", /≠/],
  ["informelles Du", /\b(du|dich|dir|dein|deine|deinem|deinen|deiner|deines)\b/i],
];

function checkCleanText(htmlOrText: string, label: string) {
  const plain = htmlOrText.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");
  for (const [name, pattern] of BANNED) {
    assert.ok(!pattern.test(plain), `Wortliste/Sie-Form: kein „${name}“ in ${label}`);
  }
  ok(true, `Wortliste & Sie-Form sauber: ${label}`);
}

function idsOf(modulId: string): string[] {
  const modul = modulById(modulId)!;
  return [...new Set([...modulFragen(modul).map((q) => q.id), ...modul.catalogIds])];
}

function answerModule(answers: IntakeAnswers, modulId: string, count?: number): IntakeAnswers {
  const katalog = { ...(answers.katalog ?? {}) };
  const ids = idsOf(modulId);
  const slice = count === undefined ? ids : ids.slice(0, count);
  for (const id of slice) katalog[id] = { status: "bestaetigt", values: {} } as never;
  return { ...answers, katalog };
}

function verifyFixture(name: string, answers: IntakeAnswers) {
  const items = reviewOpenItems(answers);
  const sections = groupOpenItemsByPriority(items);
  const progress = openItemsProgress(answers);

  assert.equal(sections.length, 3, `${name}: genau 3 Prioritätsgruppen`);
  const [kernSec, weitereSec, spaeterSec] = sections;
  assert.equal(kernSec.priority, "kern");
  assert.equal(weitereSec.priority, "weitere");
  assert.equal(spaeterSec.priority, "spaeter");

  const sumSections = kernSec.items.length + weitereSec.items.length + spaeterSec.items.length;
  assert.equal(sumSections, items.length, `${name}: Summe der Gruppen === reviewOpenItems.length (${items.length})`);

  const sumProgress =
    progress.byPriority.kern.open + progress.byPriority.weitere.open + progress.byPriority.spaeter.open;
  assert.equal(sumProgress, items.length, `${name}: Fortschritt offen === reviewOpenItems.length (${items.length})`);
  assert.equal(progress.openTotal, items.length, `${name}: openTotal === reviewOpenItems.length`);
  assert.equal(progress.restOpen, progress.byPriority.weitere.open + progress.byPriority.spaeter.open);
  assert.equal(progress.doneQuestions + progress.openTotal, progress.totalQuestions, `${name}: erledigt + offen === gesamt`);

  // Keine doppelten IDs und keine verlorenen Einträge
  const allKeys = sections.flatMap((s) => s.items.map((it) => it.kind + ":" + it.id));
  assert.equal(new Set(allKeys).size, items.length, `${name}: keine Duplikate über Gruppen`);
  const srcKeys = new Set(items.map((it) => it.kind + ":" + it.id));
  for (const key of allKeys) assert.ok(srcKeys.has(key), `${name}: Schlüssel ${key} aus reviewOpenItems`);

  // Dashboard-Konsistenz
  const board = buildDashboard(answers, { hrefFor: (id) => `/fragebogen?modul=${id}` });
  assert.equal(board.fuehrung.openTotal, items.length, `${name}: Dashboard fuehrung.openTotal === reviewOpenItems.length`);

  ok(
    true,
    `${name}: Summe konsistent (${items.length} = kern:${kernSec.items.length} + weitere:${weitereSec.items.length} + spaeter:${spaeterSec.items.length})`,
  );
  return { items, sections, progress, board };
}

// 1) Leerer Gesamt-Entwurf (ohne Katalog-Einträge -> 0)
const empty = ensureGesamt(emptyAnswers());
verifyFixture("leer", empty);

// 2) Minimaler Katalog (1 Eintrag -> alle offenen Punkte sichtbar)
const minimal: IntakeAnswers = {
  ...empty,
  katalog: { A01: { status: "bestaetigt", values: {} } } as never,
};
const minRes = verifyFixture("minimal", minimal);
ok(minRes.items.length > 100, `minimal: realistische Anzahl offener Punkte (${minRes.items.length})`);
const minNext = nextOpenItem(minRes.items);
ok(minNext !== null && openItemPriority(minNext) === "kern", "minimal: nächster Schritt wählt Kernfrage zuerst");

// 3) Teilweise beantwortet + „Muss ich klären“ + „Geplant“ + Modul „Später ausfüllen“
let partial = answerModule(minimal, "m01", 3);
partial = answerModule(partial, "m02", 4);
partial = {
  ...partial,
  katalog: {
    ...(partial.katalog ?? {}),
    [idsOf("m09")[0]!]: { status: "unbekannt", values: {} },
    [idsOf("m09")[1]!]: { status: "geplant", values: {} },
  } as never,
};
partial = setModulEintrag(partial, "m05", { status: "offen", reason: "", ref: "", link: "" });
const partialRes = verifyFixture("teilweise+spaeter", partial);
ok(
  partialRes.sections[2].items.some((it) => it.kind === "spaeter" && it.id === "m05"),
  "teilweise+spaeter: zurückgestelltes Modul m05 landet in Zuarbeit/später",
);

// 4) Mit bestätigtem Betriebs-Check (Bargeld, Papier, E-Rechnung, Personal)
const withCheck: IntakeAnswers = {
  ...partial,
  module: {
    ...partial.module!,
    check: {
      ...(partial.module?.check ?? {}),
      bargeld: "ja",
      papier: "ja",
      erechnung: "ja",
      personal: "ja",
    },
  },
};
const checkRes = verifyFixture("betriebs-check-bestaetigt", withCheck);
ok(
  checkRes.sections[2].items.some((it) => CATALOG_STEPS[it.stepIndex]?.when?.modul?.[0] === "m12"),
  "betriebs-check-bestaetigt: Personal/Lohn (m12) landet in Zuarbeit/später",
);

// 5) Alle Kernfragen beantwortet -> Fallback auf „weitere“, dann auf „spaeter“, dann null
let noKern = minimal;
for (const modId of KERN_MODULE_IDS) noKern = answerModule(noKern, modId);
// Auch ggf. dynamisch eingeblendete Fragen in Kernmodulen beantworten
for (let round = 0; round < 3; round += 1) {
  const k = { ...(noKern.katalog ?? {}) };
  CATALOG_STEPS.forEach((step, idx) => {
    const mod = step.when?.modul?.[0];
    if (!mod || !KERN_MODULE_IDS.has(mod)) return;
    for (const q of visibleCatalogQuestions(idx, noKern)) k[q.id] = { status: "bestaetigt", values: {} } as never;
  });
  noKern = { ...noKern, katalog: k };
}
const noKernRes = verifyFixture("alle-kernfragen-erledigt", noKern);
assert.equal(noKernRes.progress.byPriority.kern.open, 0, "alle Kernfragen beantwortet -> kern.open === 0");
const fallbackNext = nextOpenItem(noKernRes.items);
ok(
  fallbackNext !== null && openItemPriority(fallbackNext) === "weitere",
  "Fallback: ohne offene Kernfragen springt Fokus-CTA auf „Weitere eigene Angaben“",
);

// 6) dashNext bevorzugt Kernmodul (m09) nach Abschluss von m01
const m01Done = answerModule(minimal, "m01");
const m01Board = buildDashboard(m01Done, { hrefFor: (id) => `/fragebogen?modul=${id}` });
const nextStep = dashNext(m01Board, { betriebsCheckOffen: false, betriebsCheckHref: "" });
ok(
  nextStep !== null && (nextStep.href.includes("m09") || nextStep.title.includes("Modul 1") || nextStep.title.includes("Modul 9")),
  `dashNext bevorzugt Kernmodul (${nextStep?.title})`,
);

// 7) UI-Rendering: IntakeOffenePunkte
const reviewHtml = renderToStaticMarkup(
  createElement(IntakeOffenePunkte, {
    items: checkRes.items,
    progress: checkRes.progress,
    onOpen: () => undefined,
  }),
);
ok(reviewHtml.includes('data-priority-group="kern"'), "Review-UI: Gruppe Kernfragen vorhanden");
ok(reviewHtml.includes('data-priority-group="weitere"'), "Review-UI: Gruppe Weitere eigene Angaben vorhanden");
ok(reviewHtml.includes('data-priority-group="spaeter"'), "Review-UI: Gruppe Zuarbeit & später vorhanden");
ok(reviewHtml.includes("data-next-open-cta"), "Review-UI: Fokus-CTA für nächsten Schritt vorhanden");
ok(reviewHtml.includes("data-guide-done"), "Review-UI: Fortschritt (Kernfragen vs. Rest) vorhanden");
ok(reviewHtml.includes("data-guide-later"), "Review-UI: Später-erledigen-Kachel vorhanden");
ok(reviewHtml.includes("data-early-draft-hint") && reviewHtml.includes("ersten nutzbaren Entwurf"), "Review-UI: Hinweis auf frühen nutzbaren Entwurf vorhanden");
ok(!/Person einladen/i.test(reviewHtml), "Review-UI: kein „Person einladen“-Link im Fragebogen");
checkCleanText(reviewHtml, "IntakeOffenePunkte");

// 8) UI-Rendering: AccountDashboard
const dashHtml = renderToStaticMarkup(
  createElement(AccountDashboard, {
    entityId: "ent_paket_e",
    firmName: "Musterbetrieb GmbH",
    board: checkRes.board,
    next: dashNext(checkRes.board, { betriebsCheckOffen: false, betriebsCheckHref: "" }),
    writesOpen: true,
    mitwirkende: null,
    bookingHref: "",
    absendenHref: "/intake?schritt=absenden",
  }),
);
ok(dashHtml.includes("data-offene-punkte-fuehrung"), "Dashboard-UI: Offene-Punkte-Führung sichtbar");
ok(dashHtml.includes(`data-offene-punkte-total="${checkRes.items.length}"`), "Dashboard-UI: Gesamtzahl konsistent");
ok(dashHtml.includes('data-dash-priority="kern"'), "Dashboard-UI: Kernfragen-Kachel");
ok(dashHtml.includes('data-dash-priority="weitere"'), "Dashboard-UI: Weitere-Kachel");
ok(dashHtml.includes('data-dash-priority="spaeter"'), "Dashboard-UI: Zuarbeit/später-Kachel");
ok(dashHtml.includes("ersten nutzbaren Entwurf"), "Dashboard-UI: früher Entwurfs-Hinweis");
checkCleanText(dashHtml, "AccountDashboard");

// 9) Kein „Person einladen“ in Fragebogen-Komponenten
const offeneSrc = readFileSync("components/intake-offene-punkte.tsx", "utf8");
ok(!/Person einladen|inviteHref/i.test(offeneSrc), "Quelltext intake-offene-punkte.tsx: kein Einladungs-Link");

// 10) Exportierte Copy-Konstanten prüfen
checkCleanText(EARLY_DRAFT_HINT, "EARLY_DRAFT_HINT");
for (const meta of Object.values(OPEN_ITEM_PRIORITY_META)) {
  checkCleanText(`${meta.title} ${meta.subtitle} ${meta.badge}`, `OPEN_ITEM_PRIORITY_META.${meta.id}`);
}

console.log("check-paket-e-fuehrung: alles ok");
