/**
 * Jedes Freitextfeld im Fragebogen (24 Module + Schnellversion) hat
 * Platzhalter und Hilfezeile. Leere Antworten tragen diese Texte nicht
 * in den Generator. Datumsfelder „gültig ab / seit wann“ zeigen heute nur
 * in der Oberfläche; gespeichert wird das Abschlussdatum erst beim Abschluss.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  allFieldCopyStrings,
  applyDateSinceAtCompletion,
  DATE_SINCE_FIELDS,
  dateSinceDisplayValue,
  dateSinceIsCleared,
  fieldCopy,
  INTAKE_FIELD_COPY,
  listQuestionnaireFreeTextFields,
} from "@/lib/intake-field-copy";
import {
  CATALOG_STEPS,
  catalogOpenPoints,
  markCatalogFieldCleared,
  projectCatalogAnswers,
  setCatalogStatus,
  setCatalogValue,
} from "@/lib/intake-catalog";
import { renderGesamtChapters } from "@/lib/gesamt-document";
import { M01_BEGINN_SATZ } from "@/lib/intake-m01";
import { ensureGesamt } from "@/lib/module/status";
import { emptyAnswers } from "@/lib/types";
import { berlinTodayIso, formatIsoDateDe } from "@/lib/versioning";

const BANNED =
  /(?<![\p{L}\p{N}_])(?:minuten?|fertig(?:en|em|er|es|e|st)?|reich(?:test|ten|en|st|t|e)|garantiert|garantie|rechtssicher|gobd-konform|prüfungssicher|pruefungssicher|bestseller)(?![\p{L}\p{N}_])/giu;
const INFORMAL_DU =
  /(?<![\p{L}\p{N}_])(?:du|dir|dich|dein|deine|deinen|deinem|deiner|deines|euch|euer|eure)(?![\p{L}\p{N}_])/giu;

let passed = 0;
function ok(cond: unknown, message: string) {
  assert.ok(cond, message);
  passed += 1;
}

function catalogFieldOf(questionId: string, fieldKey: string) {
  for (const step of CATALOG_STEPS) {
    for (const question of step.questions) {
      if (question.id !== questionId) continue;
      return question.fields.find((field) => field.key === fieldKey);
    }
  }
  return undefined;
}

const fields = listQuestionnaireFreeTextFields();
ok(fields.length >= 500, `expected a full questionnaire field list, got ${fields.length}`);

const missing: string[] = [];
const badPlaceholder: string[] = [];
const badHelp: string[] = [];
const bannedHits: string[] = [];
const duHits: string[] = [];
const stutter: string[] = [];
const genericPlaceholder: string[] = [];
const typoHits: string[] = [];

for (const field of fields) {
  const catalogField = catalogFieldOf(field.questionId, field.fieldKey);
  const copy = fieldCopy(field.questionId, field.fieldKey, catalogField);
  const id = `${field.questionId}.${field.fieldKey}`;
  if (!copy.placeholder || !copy.help) missing.push(id);
  if (copy.placeholder && !copy.placeholder.startsWith("z. B.")) badPlaceholder.push(`${id}: ${copy.placeholder}`);
  if (copy.help && !copy.help.startsWith("Gemeint ist") && !copy.help.startsWith("Gemeint sind")) {
    badHelp.push(`${id}: ${copy.help}`);
  }
  for (const text of [copy.placeholder, copy.help]) {
    const banned = text.match(BANNED);
    if (banned) bannedHits.push(`${id}: ${banned.join(", ")} in ${text}`);
    const du = text.match(INFORMAL_DU);
    if (du) duHits.push(`${id}: ${du.join(", ")} in ${text}`);
  }
  if (/Gemeint ist gemeint/i.test(copy.help)) stutter.push(id);
  if (/z\. B\. eine kurze Angabe zu/.test(copy.placeholder)) genericPlaceholder.push(id);
  if (/Nachfassung/.test(`${copy.placeholder} ${copy.help}`)) typoHits.push(id);
}

ok(missing.length === 0, `fields missing placeholder or help: ${missing.slice(0, 20).join(", ")}`);
ok(badPlaceholder.length === 0, `placeholders must start with „z. B.“: ${badPlaceholder.slice(0, 8).join(" | ")}`);
ok(badHelp.length === 0, `help must start with „Gemeint ist/sind“: ${badHelp.slice(0, 8).join(" | ")}`);
ok(bannedHits.length === 0, `forbidden words in field copy: ${bannedHits.slice(0, 8).join(" | ")}`);
ok(duHits.length === 0, `informal address in field copy: ${duHits.slice(0, 8).join(" | ")}`);
ok(stutter.length === 0, `stutter „Gemeint ist gemeint“: ${stutter.join(", ")}`);
ok(genericPlaceholder.length === 0, `generic meta-placeholder: ${genericPlaceholder.join(", ")}`);
ok(typoHits.length === 0, `typo Nachfassung: ${typoHits.join(", ")}`);

const invoiceExample = fields
  .filter((field) => /rechnung@ihre-firma\.de, Ablage in DATEV/.test(fieldCopy(field.questionId, field.fieldKey).placeholder))
  .map((field) => `${field.questionId}.${field.fieldKey}`);
ok(invoiceExample.length === 0, `generic invoice example still used: ${invoiceExample.join(", ")}`);

const ablaufPlaceholders = new Map<string, string[]>();
for (const field of fields) {
  const key = field.fieldKey;
  if (key !== "ablauf" && !key.endsWith(".ablauf")) continue;
  const placeholder = fieldCopy(field.questionId, key, catalogFieldOf(field.questionId, key)).placeholder;
  const list = ablaufPlaceholders.get(placeholder) ?? [];
  list.push(`${field.questionId}.${key}`);
  ablaufPlaceholders.set(placeholder, list);
}
const repeatedAblauf = [...ablaufPlaceholders.entries()].filter(([, ids]) => ids.length > 2);
ok(
  repeatedAblauf.length === 0,
  `ablauf examples reused too often: ${repeatedAblauf
    .slice(0, 5)
    .map(([text, ids]) => `${ids.length}× ${text.slice(0, 60)} (${ids.slice(0, 3).join(", ")})`)
    .join(" | ")}`,
);

const x93Pdf = fields
  .filter((field) => /\d{2}$/.test(field.questionId) && field.questionId.endsWith("93") && field.fieldKey === "format")
  .filter((field) => {
    const placeholder = fieldCopy(field.questionId, field.fieldKey).placeholder;
    return /\bPDF\b|XRechnung/.test(placeholder);
  })
  .map((field) => `${field.questionId}.${field.fieldKey}`);
ok(x93Pdf.length === 0, `X93.format must not offer PDF/XRechnung: ${x93Pdf.join(", ")}`);

const kasseOutsideKa = fields
  .filter((field) => {
    if (field.questionId.startsWith("KA")) return false;
    if (!/\d{2}$/.test(field.questionId)) return false;
    if (!field.questionId.endsWith("91")) return false;
    if (field.fieldKey !== "systeme" && field.fieldKey !== "schnittstellen") return false;
    return /Kasse/.test(fieldCopy(field.questionId, field.fieldKey).placeholder);
  })
  .map((field) => `${field.questionId}.${field.fieldKey}`);
ok(kasseOutsideKa.length === 0, `Kasse example outside Kasse module: ${kasseOutsideKa.join(", ")}`);

const extras = ["SV.firma", "SV.softwareFrei"];
for (const id of extras) {
  ok(INTAKE_FIELD_COPY[id]?.placeholder && INTAKE_FIELD_COPY[id]?.help, `${id} must have copy`);
}

const ww01 = catalogFieldOf("WW01", "vorgaenge");
const af01 = catalogFieldOf("AF01", "ablauf");
ok(ww01?.placeholder?.startsWith("z. B."), "WW01.vorgaenge catalog placeholder starts with z. B.");
ok(af01?.placeholder?.startsWith("z. B."), "AF01.ablauf catalog placeholder starts with z. B.");
ok(fieldCopy("WW01", "vorgaenge", ww01).placeholder.startsWith("z. B."), "fieldCopy(WW01, field) starts with z. B.");
ok(fieldCopy("AF01", "ablauf", af01).placeholder.startsWith("z. B."), "fieldCopy(AF01, field) starts with z. B.");
ok((fieldCopy("AF01", "ablauf", af01).help || "").length <= 120, "AF01 help is at most 120 characters");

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
const todayDe = formatIsoDateDe(today);
const empty = emptyAnswers();
for (const { questionId, fieldKey } of DATE_SINCE_FIELDS) {
  ok(!empty.katalog?.[questionId]?.values?.[fieldKey], `${questionId}.${fieldKey} stays empty in a new draft`);
  ok(
    dateSinceDisplayValue("", false, true, today) === today,
    `${questionId}.${fieldKey} displays today without storing it`,
  );
  ok(dateSinceDisplayValue("", true, true, today) === "", "cleared date stays visually empty");
  ok(dateSinceDisplayValue("", false, false, today) === "", "unmounted display stays empty to avoid hydration mismatch");
}

const completed = applyDateSinceAtCompletion(empty, today);
for (const { questionId, fieldKey } of DATE_SINCE_FIELDS) {
  ok(
    completed.katalog?.[questionId]?.values?.[fieldKey] === today,
    `${questionId}.${fieldKey} is set to the completion date when untouched`,
  );
}

// Existing draft whose date fields were never touched (empty, no cleared marker).
const existingEmpty = ensureGesamt(emptyAnswers());
ok(
  applyDateSinceAtCompletion(existingEmpty, today).katalog?.A04?.values?.gueltigAb === today,
  "existing empty draft gets the completion date at completion, not on open",
);
ok(!existingEmpty.katalog?.A04?.values?.gueltigAb, "completion helper does not mutate the original draft");

let clearedDraft = markCatalogFieldCleared(emptyAnswers(), "A04", "gueltigAb");
clearedDraft = markCatalogFieldCleared(clearedDraft, "I05", "gueltigAb");
const afterClear = applyDateSinceAtCompletion(clearedDraft, today);
ok(!afterClear.katalog?.A04?.values?.gueltigAb, "cleared A04 stays empty at completion");
ok(!afterClear.katalog?.I05?.values?.gueltigAb, "cleared I05 stays empty at completion");
ok(dateSinceIsCleared(afterClear, "A04", "gueltigAb"), "A04 keeps the cleared marker");
ok(dateSinceIsCleared(afterClear, "I05", "gueltigAb"), "I05 keeps the cleared marker");

let kept = setCatalogValue(emptyAnswers(), "A04", "gueltigAb", "2020-05-01");
kept = setCatalogValue(kept, "I05", "gueltigAb", "2021-07-15");
const afterKept = applyDateSinceAtCompletion(kept, today);
ok(afterKept.katalog?.A04?.values?.gueltigAb === "2020-05-01", "A04 keeps a saved date at completion");
ok(afterKept.katalog?.I05?.values?.gueltigAb === "2021-07-15", "I05 keeps a saved date at completion");
ok(applyDateSinceAtCompletion(afterKept, today) === afterKept, "applyDateSinceAtCompletion is a no-op when dates are set");

const confirmedEmpty = setCatalogStatus(ensureGesamt(emptyAnswers()), "A04", "bestaetigt");
const projectedEmpty = projectCatalogAnswers(confirmedEmpty);
const openEmpty = catalogOpenPoints(confirmedEmpty);
const chaptersEmpty = renderGesamtChapters(projectedEmpty, "");
const generatedEmpty = [
  JSON.stringify(confirmedEmpty.katalog ?? {}),
  ...chaptersEmpty.flatMap((chapter) => (Array.isArray(chapter.body) ? chapter.body : [chapter.body])),
  ...openEmpty.map((point) => `${point.id} ${point.text}`),
].join("\n");
ok(generatedEmpty.includes(M01_BEGINN_SATZ), "empty confirmed A04 keeps the no-backdating sentence");
ok(
  openEmpty.some((point) => point.id === "op-a04" && /Seit wann/.test(point.text)),
  "OP for missing start date remains when the date was only a display prefill",
);
ok(!generatedEmpty.includes(`offen. ${today}`), "empty draft does not print offen. plus ISO date");
ok(!generatedEmpty.includes(`Gelebte Praxis. ${today}`), "display prefill does not appear as Gelebte Praxis plus ISO date");
ok(!generatedEmpty.includes(today), "empty draft PDF does not contain the ISO completion date");

const finalized = applyDateSinceAtCompletion(confirmedEmpty, today);
const chaptersDone = renderGesamtChapters(finalized, "");
const generatedDone = chaptersDone
  .flatMap((chapter) => (Array.isArray(chapter.body) ? chapter.body : [chapter.body]))
  .join("\n");
ok(generatedDone.includes(todayDe), `completed document prints the German date ${todayDe}`);
ok(!generatedDone.includes(today), "completed document does not print the raw ISO date");
ok(!generatedDone.includes(M01_BEGINN_SATZ), "completion date replaces the missing-start sentence");
ok(
  !catalogOpenPoints(finalized).some((point) => point.id === "op-a04"),
  "completion date closes the missing-start open point only after completion",
);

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

const formSource = readFileSync("app/intake/intake-form.tsx", "utf8");
ok(!/applyDateSinceDefaults/.test(formSource), "intake-form no longer writes date defaults on open");
ok(
  !/setAnswers\(\(current\) => applyDateSinceAtCompletion/.test(formSource),
  "intake-form does not write completion dates in an effect",
);

console.log(
  `check-fragebogen-placeholder: ${passed} ok, ${fields.length} free-text fields, ${DATE_SINCE_FIELDS.length} date-since fields`,
);
