/**
 * Jedes Freitextfeld im Fragebogen (24 Module + Schnellversion) hat
 * Platzhalter und Hilfezeile. Leere Antworten tragen diese Texte nicht
 * in den Generator. Datumsfelder „gültig ab / seit wann“ erhalten heute,
 * vorhandene Werte bleiben.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  allFieldCopyStrings,
  applyDateSinceDefaults,
  DATE_SINCE_FIELDS,
  fieldCopy,
  INTAKE_FIELD_COPY,
  listQuestionnaireFreeTextFields,
} from "@/lib/intake-field-copy";
import { CATALOG_STEPS, catalogOpenPoints, projectCatalogAnswers, setCatalogValue } from "@/lib/intake-catalog";
import { renderGesamtChapters } from "@/lib/gesamt-document";
import { ensureGesamt } from "@/lib/module/status";
import { emptyAnswers } from "@/lib/types";
import { berlinTodayIso } from "@/lib/versioning";

const BANNED =
  /(?<![\p{L}\p{N}_])(?:minuten?|fertig(?:en|em|er|es|e|st)?|reich(?:test|ten|en|st|t|e)|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|pruefungssicher|bestseller)(?![\p{L}\p{N}_])/giu;
const INFORMAL_DU =
  /(?<![\p{L}\p{N}_])(?:du|dir|dich|dein|deine|deinen|deinem|deiner|deines|euch|euer|eure)(?![\p{L}\p{N}_])/giu;

let passed = 0;
function ok(cond: unknown, message: string) {
  assert.ok(cond, message);
  passed += 1;
}

const fields = listQuestionnaireFreeTextFields();
ok(fields.length >= 500, `expected a full questionnaire field list, got ${fields.length}`);

const missing: string[] = [];
const badPlaceholder: string[] = [];
const badHelp: string[] = [];
const bannedHits: string[] = [];
const duHits: string[] = [];

for (const field of fields) {
  const copy = fieldCopy(field.questionId, field.fieldKey);
  const id = `${field.questionId}.${field.fieldKey}`;
  if (!copy.placeholder || !copy.help) missing.push(id);
  if (copy.placeholder && !copy.placeholder.startsWith("z. B.")) badPlaceholder.push(`${id}: ${copy.placeholder}`);
  if (copy.help && !copy.help.startsWith("Gemeint ist")) badHelp.push(`${id}: ${copy.help}`);
  for (const text of [copy.placeholder, copy.help]) {
    const banned = text.match(BANNED);
    if (banned) bannedHits.push(`${id}: ${banned.join(", ")} in ${text}`);
    const du = text.match(INFORMAL_DU);
    if (du) duHits.push(`${id}: ${du.join(", ")} in ${text}`);
  }
}

ok(missing.length === 0, `fields missing placeholder or help: ${missing.slice(0, 20).join(", ")}`);
ok(badPlaceholder.length === 0, `placeholders must start with „z. B.“: ${badPlaceholder.slice(0, 8).join(" | ")}`);
ok(badHelp.length === 0, `help must start with „Gemeint ist“: ${badHelp.slice(0, 8).join(" | ")}`);
ok(bannedHits.length === 0, `forbidden words in field copy: ${bannedHits.slice(0, 8).join(" | ")}`);
ok(duHits.length === 0, `informal address in field copy: ${duHits.slice(0, 8).join(" | ")}`);

const extras = ["SV.firma", "SV.softwareFrei"];
for (const id of extras) {
  ok(INTAKE_FIELD_COPY[id]?.placeholder && INTAKE_FIELD_COPY[id]?.help, `${id} must have copy`);
}

const defaultValueHits = [
  ...["lib/bereiche.ts", "lib/module/fragen.ts", "content/intake-catalog/INTAKE-CATALOG-MVP-v1.json"].map((file) => {
    const text = readFileSync(file, "utf8");
    const hits: string[] = [];
    if (/defaultValue\s*:/.test(text) || /"defaultValue"/.test(text)) hits.push(file);
    return hits;
  }),
].flat();
ok(defaultValueHits.length === 0, `field definitions must not set defaultValue: ${defaultValueHits.join(", ")}`);

const catalogSources = [
  readFileSync("lib/bereiche.ts", "utf8"),
  readFileSync("lib/module/fragen.ts", "utf8"),
  readFileSync("content/intake-catalog/INTAKE-CATALOG-MVP-v1.json", "utf8"),
].join("\n");
ok(
  !/\bdefaultValue\b/.test(catalogSources),
  "catalog and module field definitions contain no defaultValue",
);

const today = berlinTodayIso();
const empty = emptyAnswers();
const dated = applyDateSinceDefaults(empty, today);
for (const { questionId, fieldKey } of DATE_SINCE_FIELDS) {
  ok(
    dated.katalog?.[questionId]?.values?.[fieldKey] === today,
    `${questionId}.${fieldKey} defaults to today (${today}) when empty`,
  );
}
let kept = setCatalogValue(emptyAnswers(), "A04", "gueltigAb", "2020-05-01");
kept = setCatalogValue(kept, "I05", "gueltigAb", "2021-07-15");
const after = applyDateSinceDefaults(kept, today);
ok(after.katalog?.A04?.values?.gueltigAb === "2020-05-01", "A04 keeps a saved date");
ok(after.katalog?.I05?.values?.gueltigAb === "2021-07-15", "I05 keeps a saved date");
ok(applyDateSinceDefaults(after, today) === after, "applyDateSinceDefaults is a no-op when dates are set");

const draft = ensureGesamt(emptyAnswers());
const projected = projectCatalogAnswers(draft);
const open = catalogOpenPoints(projected);
const chapters = renderGesamtChapters(projected, "");
const generated = [
  JSON.stringify(projected.katalog ?? {}),
  ...chapters.flatMap((chapter) => (Array.isArray(chapter.body) ? chapter.body : [chapter.body])),
  ...open.map((point) => `${point.id} ${point.text}`),
].join("\n");

const leaked: string[] = [];
for (const text of allFieldCopyStrings()) {
  if (text && generated.includes(text)) leaked.push(text);
}
ok(leaked.length === 0, `empty-draft generator leaked placeholder/help: ${leaked.slice(0, 5).join(" | ")}`);

for (const step of CATALOG_STEPS) {
  for (const question of step.questions) {
    for (const field of question.fields) {
      const rec = field as { defaultValue?: unknown; value?: unknown; default?: unknown };
      ok(rec.defaultValue == null, `${question.id}.${field.key} has defaultValue`);
    }
  }
}

ok(
  !generated.includes("z. B. Muster GmbH") && !generated.includes("Gemeint ist der Name Ihres Unternehmens"),
  "empty draft does not contain a typical company placeholder",
);

console.log(
  `check-fragebogen-placeholder: ${passed} ok, ${fields.length} free-text fields, ${DATE_SINCE_FIELDS.length} date-since fields`,
);
