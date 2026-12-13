/**
 * Paketnamen und Kundentexte (Kundenreise 13.12., S4/S5/S7 + Feinschliff).
 *
 * 1. Die kanonischen Paketnamen stehen in lib/plan-copy.ts und werden
 *    überall sonst übernommen: „Einmalig“ und „Dauerhaft“. Die alten
 *    Bezeichnungen „30 Tage“ (als Paketname), „Einstieg“ und „Mitgliedschaft“
 *    dürfen im Kundentext nicht mehr als Paketname stehen.
 * 2. In sichtbaren Texten (Stringliterale und JSX-Text in app, components,
 *    lib, ohne Admin und Rechtstexte) und in den FAQ-Dateien stehen keine
 *    Werbe- oder Zusicherungswörter und kein internes Fachwort.
 *
 * Zeilen mit allow-jargon werden übersprungen. Kommentare werden nicht gelesen.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { deToIso, isoToDe } from "../lib/de-date";
import { LegalMarkdown } from "../lib/legal-markdown";
import { memberFromPackage } from "../lib/plan-checkout";
import { memberPreselected } from "../lib/pricing-model";
import {
  PLAN_PACKAGE_ENTRY_TITLE,
  PLAN_PACKAGE_MEMBER_TITLE,
  planPackageTextsV3,
} from "../lib/plan-copy";

assert.equal(PLAN_PACKAGE_ENTRY_TITLE, "Einmalig");
assert.equal(PLAN_PACKAGE_MEMBER_TITLE, "Dauerhaft");

const texts = planPackageTextsV3();
assert.ok(texts.member.includes("„Einmalig“"), "Paket Dauerhaft verweist auf Einmalig");

/** Wörter, die in Kundentexten nie stehen (Philip/CoS 13.12.). */
const BANNED: Array<[string, RegExp]> = [
  ["Bestseller", /bestseller/i],
  // „Zufriedenheitsgarantie“ und „Geld-zurück-Garantie“ sind Begriffe der bisherigen AGB (nur altes Modell); Legal entscheidet.
  ["garantiert/Garantie", /garantiert|(?<!Zufriedenheits|Geld-zurück-|zurück: )garantie/i],
  ["rechtssicher", /rechtssicher/i],
  ["GoBD-konform", /gobd-konform/i],
  ["prüfungssicher", /prüfungssicher/i],
  ["Intake", /\bIntake\b/],
  ["Landing", /\bLanding\b/],
  ["Reverse Charge", /reverse[- ]charge/i],
  ["eingtragen", /eingtragen/i],
];

/** Alte Paketnamen, die als Name nicht mehr vorkommen. */
const OLD_NAMES: Array<[string, RegExp]> = [
  ["Paket „30 Tage“", /Paket\s+[„"]30[- ]Tage[“"]/],
  ["Paket „Einstieg“", /Paket\s+[„"]Einstieg[“"]/],
  ["Einstieg (Erstellung", /Einstieg \(Erstellung/],
  ["Paket Mitgliedschaft", /Paket\s+[„"]?Mitglied/],
];

/** Zeilen mit diesen Formulierungen sind sachliche Abgrenzungen und kein Versprechen. */
const DISCLAIMER = /Keine Zusicherung|keine Zusicherung|Umkehr der Steuerschuldnerschaft/;

const SKIP = [
  // Admin-Oberflächen sind nicht für Kunden.
  /-admin\.tsx?$/,
  /^app\/admin\//,
  // Dokumenttext des Generators (PDF-Inhalt, Zuständigkeit Legal Draft), keine Oberfläche.
  /^lib\/satzanfang\.ts$/,
  /^lib\/schnellversion-neutral\.ts$/,
  /^app\/api\/admin\//,
  /^app\/agb\//,
  /^app\/datenschutz\//,
  /^app\/impressum\//,
  /^app\/widerruf\//,
  /^app\/cookies\//,
  /^lib\/czichos/,
  /^lib\/legal/,
  /^components\/legal-page/,
];

type Hit = { file: string; line: number; what: string; text: string };
const hits: Hit[] = [];

function scan(file: string, line: number, text: string, lines: string[]) {
  if (lines[line - 1]?.includes("allow-jargon")) return;
  if (DISCLAIMER.test(text)) return;
  for (const [name, re] of [...BANNED, ...OLD_NAMES]) {
    if (re.test(text)) hits.push({ file, line, what: name, text: text.slice(0, 120) });
  }
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = ["app", "components", "lib"]
  .flatMap(walk)
  .filter((f) => /\.tsx?$/.test(f) && !SKIP.some((re) => re.test(f)));
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const lines = src.split("\n");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      const text = ts.isJsxText(node) ? node.getText(sf) : node.text;
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      if (text.trim()) scan(file, line, text, lines);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

// Nur die FAQ des aktuellen Modells (legacy-FAQ gehört zum alten Modell).
for (const file of ["content/faq-v3.md"].filter((f) => existsSync(f))) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((l, i) => {
    if (l.startsWith(">")) return;
    scan(file, i + 1, l, lines);
  });
}

/* ---------- Verhalten ---------- */

// Das teurere Paket ist nur über paket=mitglied vorausgewählt (S4).
delete process.env.PRICING_MEMBER_PRESELECTED;
assert.equal(memberPreselected(), false, "Dauerhaft ist standardmäßig nicht vorausgewählt");
assert.equal(memberFromPackage(undefined, memberPreselected()), false, "ohne paket: Einmalig");
assert.equal(memberFromPackage("mitglied", memberPreselected()), true, "paket=mitglied: Dauerhaft");
assert.equal(memberFromPackage("einstieg", memberPreselected()), false);

// FAQ: Überschrift und Antwort getrennt, kein rohes Markdown (S7).
const faqHtml = renderToStaticMarkup(createElement(LegalMarkdown, { source: readFileSync("content/faq-v3.md", "utf8") }));
assert.ok(!faqHtml.includes("**"), "FAQ zeigt keine Sternchen");
for (const match of faqHtml.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)) {
  assert.ok(match[1].length < 120 && !match[1].includes("\n"), `Überschrift ohne Antworttext: ${match[1].slice(0, 40)}`);
}
assert.ok(faqHtml.includes("<ul") && faqHtml.includes("<strong>Paket „Einmalig“:</strong>"), "FAQ Frage 3 als Liste mit Paketnamen");
assert.ok(faqHtml.includes("<strong>Paket „Dauerhaft“:</strong>"));

// Deutsches Datumsformat (S9).
assert.equal(isoToDe("2026-12-13"), "13.12.2026");
assert.equal(deToIso("13.12.2026"), "2026-12-13");
assert.equal(deToIso("1.2.2026"), "2026-02-01");
assert.equal(deToIso("2026-12-13"), "2026-12-13");
assert.equal(deToIso("31.02.2026"), null);
assert.equal(deToIso("13.12.26"), null);
assert.equal(deToIso("12/13/2026"), null);
assert.equal(deToIso(""), null);
for (const file of ["components/intake-questionnaire.tsx", "components/intake-p1-fields.tsx", "components/version-change-fields.tsx"]) {
  assert.ok(!/type="date"/.test(readFileSync(file, "utf8")), `${file}: kein natives Datumsfeld mehr`);
}

// Die Prüfregeln greifen (Selbsttest).
for (const bad of ["Bestseller", "Das ist garantiert", "rechtssicher", "GoBD-konform", "prüfungssicher", "Weiter zum Intake", "← Zur Landing", "Reverse Charge", "Paket „30 Tage“", "Einstieg (Erstellung inkl. 30 Tage Zugang)"]) {
  assert.ok([...BANNED, ...OLD_NAMES].some(([, re]) => re.test(bad)), `Regel greift: ${bad}`);
}
for (const fine of ["Paket „Einmalig“", "Zur Startseite", "Zufriedenheitsgarantie", "30 Tage Zugang"]) {
  assert.ok(![...BANNED, ...OLD_NAMES].some(([, re]) => re.test(fine)), `Regel lässt zu: ${fine}`);
}

if (hits.length) {
  for (const h of hits) console.error(`${h.file}:${h.line} [${h.what}] ${h.text}`);
  console.error(`check:paketnamen: ${hits.length} Treffer`);
  process.exit(1);
}
console.log("check:paketnamen ok");
