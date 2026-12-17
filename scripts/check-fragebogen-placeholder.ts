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
  DATE_SINCE_COMPLETION_HINT,
  DATE_SINCE_FIELDS,
  dateSinceDisplayValue,
  dateSinceIsCleared,
  dateSinceOfferVisible,
  fieldCopy,
  INTAKE_FIELD_COPY,
  listQuestionnaireFreeTextFields,
  VALID_FROM_VERSION_REQUIRED_HINT,
  validFromCompletionHint,
} from "@/lib/intake-field-copy";
import {
  CATALOG_STEPS,
  catalogOpenPoints,
  catalogStepIssues,
  markCatalogFieldCleared,
  projectCatalogAnswers,
  setCatalogStatus,
  setCatalogValue,
} from "@/lib/intake-catalog";
import { VALID_FROM_CLEARED_HINT, VALID_FROM_PAST_HINT, versionChangeDraftError, visibleIntakeChangeError } from "@/lib/versioning";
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

const eingangsOrdner = fields
  .filter((field) => {
    const id = `${field.questionId}.${field.fieldKey}`;
    if (id === "EK96.ort") return false;
    return /Ordner Eingangsrechnungen 2026/.test(fieldCopy(field.questionId, field.fieldKey).placeholder);
  })
  .map((field) => `${field.questionId}.${field.fieldKey}`);
ok(eingangsOrdner.length === 0, `Eingangsrechnungen-Ablage nur bei EK96: ${eingangsOrdner.join(", ")}`);
ok(
  /Eingangsrechnungen 2026/.test(fieldCopy("EK96", "ort").placeholder),
  "EK96.ort keeps the incoming-invoice folder example",
);
ok(
  fieldCopy("SV01", "anbieter").help === "Gemeint ist der Hersteller oder Anbieter des Vorsystems.",
  "SV01.anbieter help matches the system provider, not payment terms",
);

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

function chapterText(answers: ReturnType<typeof ensureGesamt>): string {
  return renderGesamtChapters(answers, "")
    .flatMap((chapter) => (Array.isArray(chapter.body) ? chapter.body : [chapter.body]))
    .join("\n");
}

const completed = applyDateSinceAtCompletion(empty, today);
ok(!completed.katalog?.A04?.values?.gueltigAb, "R1: A04 is not auto-set at completion");
ok(!completed.katalog?.I05?.values?.gueltigAb, "R14: I05 is not set at completion when no status is set");

const existingEmpty = ensureGesamt(emptyAnswers());
const existingDone = applyDateSinceAtCompletion(existingEmpty, today);
ok(!existingDone.katalog?.A04?.values?.gueltigAb, "existing empty draft keeps A04 empty at completion");
ok(!existingDone.katalog?.I05?.values?.gueltigAb, "R14: existing empty draft does not get I05 completion date without a status");
ok(!existingEmpty.katalog?.I05?.values?.gueltigAb, "completion helper does not mutate the original draft");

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
const openEmpty = catalogOpenPoints(confirmedEmpty);
ok(chapterText(confirmedEmpty).includes(M01_BEGINN_SATZ), "empty confirmed A04 keeps the no-backdating sentence");
ok(
  openEmpty.some((point) => point.id === "op-a04" && /Seit wann/.test(point.text)),
  "R1: OP for missing start date remains when the date was only a display prefill",
);

const finalizedA04 = applyDateSinceAtCompletion(confirmedEmpty, today);
ok(!finalizedA04.katalog?.A04?.values?.gueltigAb, "R1: confirmed untouched A04 is still empty after completion");
ok(chapterText(finalizedA04).includes(M01_BEGINN_SATZ), "R1: completion does not invent a start date for A04");
ok(
  catalogOpenPoints(finalizedA04).some((point) => point.id === "op-a04" && /Seit wann/.test(point.text)),
  "R1: OP stays when A04 was not adopted or typed",
);
ok(!chapterText(finalizedA04).includes(`offen. ${todayDe}`), "R2: empty draft completion does not print offen. plus the German date");
ok(!chapterText(finalizedA04).includes(`offen. ${today}`), "R2: no offen. plus ISO date");

const emptyDraftDone = applyDateSinceAtCompletion(ensureGesamt(emptyAnswers()), today);
ok(
  !chapterText(emptyDraftDone).includes(`offen. ${todayDe}`) && !chapterText(emptyDraftDone).includes(`offen. ${today}`),
  "R2: a date is not printed next to offen on an empty draft",
);
ok(chapterText(emptyDraftDone).includes(M01_BEGINN_SATZ), "empty draft still has the missing-start sentence after completion");

const confirmedI05 = setCatalogStatus(ensureGesamt(emptyAnswers()), "I05", "bestaetigt");
const finalizedI05 = applyDateSinceAtCompletion(confirmedI05, today);
ok(finalizedI05.katalog?.I05?.values?.gueltigAb === today, "R14: confirmed untouched I05 gets the completion date");
ok(chapterText(finalizedI05).includes(todayDe), `completed I05 prints the German date ${todayDe}`);
ok(!chapterText(finalizedI05).includes(today), "completed I05 does not print the raw ISO date");

const plannedI05 = setCatalogStatus(ensureGesamt(emptyAnswers()), "I05", "geplant");
ok(
  !applyDateSinceAtCompletion(plannedI05, today).katalog?.I05?.values?.gueltigAb,
  "I05 with status geplant does not get the completion date",
);
const unknownI05 = setCatalogStatus(ensureGesamt(emptyAnswers()), "I05", "unbekannt");
ok(
  !applyDateSinceAtCompletion(unknownI05, today).katalog?.I05?.values?.gueltigAb,
  "I05 with status unbekannt does not get the completion date",
);

const i05Step = CATALOG_STEPS.findIndex((step) => step.questions.some((question) => question.id === "I05"));
const a04Step = CATALOG_STEPS.findIndex((step) => step.questions.some((question) => question.id === "A04"));
ok(i05Step >= 0 && a04Step >= 0, "A04 and I05 steps exist");
ok(
  !catalogStepIssues(i05Step, confirmedI05).some((issue) => issue.fieldKey === "gueltigAb" && /Datum/.test(issue.message)),
  "R4: no fill-in hint for confirmed I05 when the completion date applies",
);
const confirmedI05Cleared = markCatalogFieldCleared(confirmedI05, "I05", "gueltigAb");
ok(
  catalogStepIssues(i05Step, confirmedI05Cleared).some((issue) => issue.fieldKey === "gueltigAb" && /Datum/.test(issue.message)),
  "R4: a deliberately cleared I05 date remains a gap",
);
ok(
  !catalogStepIssues(a04Step, confirmedEmpty).some((issue) => issue.fieldKey === "gueltigAb"),
  "R1: untouched A04 date is not a blocking step issue",
);

const blankChange = { validFrom: "", validTo: "", changeSummary: "", changedBy: "a@example.com" };
ok(versionChangeDraftError(blankChange, { requireSummary: false }) === "", "R3: version 1 untouched validFrom is filled at completion");
ok(
  versionChangeDraftError({ ...blankChange, validFromCleared: true }, { requireSummary: false }) === VALID_FROM_CLEARED_HINT,
  "R3: version 1 cleared validFrom blocks completion",
);
ok(
  versionChangeDraftError({ ...blankChange, changeSummary: "Änderung" }, { requireSummary: true }) === "Gültig ab fehlt.",
  "R3: version 2 empty validFrom is required",
);
ok(
  versionChangeDraftError({ ...blankChange, changeSummary: "Änderung", validFromCleared: true }, { requireSummary: true }) ===
    "Gültig ab fehlt.",
  "R3: version 2 cleared validFrom is required",
);
ok(
  versionChangeDraftError({ ...blankChange, validFrom: "2020-01-15" }, { requireSummary: false }) === VALID_FROM_PAST_HINT,
  "R5: a stored validFrom before today asks for confirmation",
);
ok(
  versionChangeDraftError({ ...blankChange, validFrom: "2020-01-15", validFromPastConfirmed: true }, { requireSummary: false }) === "",
  "R5: a confirmed past validFrom is accepted",
);
ok(
  versionChangeDraftError({ ...blankChange, validFrom: today }, { requireSummary: false }) === "",
  "R5: today's validFrom needs no extra confirmation",
);
ok(
  VALID_FROM_VERSION_REQUIRED_HINT === "Pflichtangabe ab Version 2: bitte übernehmen oder eintragen.",
  "R13: version 2 Gültig-ab hint has the agreed wording",
);
ok(validFromCompletionHint(false) === DATE_SINCE_COMPLETION_HINT, "R13: version 1 keeps the completion-date hint");
ok(validFromCompletionHint(true) === VALID_FROM_VERSION_REQUIRED_HINT, "R13: version 2 uses the required-field hint");
const versionFieldsSource = readFileSync("components/version-change-fields.tsx", "utf8");
ok(
  versionFieldsSource.includes("summaryRequired={summaryRequired}") &&
    versionFieldsSource.includes("validFromCompletionHint(summaryRequired)"),
  "R13: ValidFromField receives summaryRequired and uses the matching hint",
);
ok(
  versionChangeDraftError({ ...blankChange, validFromCleared: true }, { requireSummary: false }) === VALID_FROM_CLEARED_HINT,
  "Q1: a cleared version 1 validFrom still blocks completion",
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

ok(dateSinceOfferVisible("") === true, "R16: empty Gültig ab / A04 still offers the hint");
ok(dateSinceOfferVisible("   ") === true, "R16: whitespace-only values still offer the hint");
ok(dateSinceOfferVisible("2026-11-30") === false, "R16: a stored date hides the offer");
ok(
  dateSinceDisplayValue("", true, true, today) === "" && dateSinceOfferVisible(""),
  "R16: after clearing, the field stays empty and the offer is visible (also after reload)",
);
const versionOfferSource = readFileSync("components/version-change-fields.tsx", "utf8");
const dateSinceSource = readFileSync("components/intake-questionnaire.tsx", "utf8");
ok(
  versionOfferSource.includes("dateSinceOfferVisible(value.validFrom)") &&
    dateSinceSource.includes("dateSinceOfferVisible(stored)"),
  "R16: Gültig ab and A04 use dateSinceOfferVisible (cleared does not hide Übernehmen)",
);
ok(
  !/setAnswers\(\(current\) => applyDateSinceAtCompletion/.test(formSource) &&
    !/applyDateSinceDefaults/.test(formSource),
  "R16/R1: opening or reloading still does not write a date",
);

const submitStart = formSource.indexOf("async function submit()");
const prepayGuard = formSource.indexOf("if (prepayHref)", submitStart);
const changeErrorCall = formSource.indexOf("versionChangeDraftError(change, {", submitStart);
ok(
  submitStart >= 0 &&
    prepayGuard > submitStart &&
    changeErrorCall > submitStart &&
    changeErrorCall < prepayGuard &&
    formSource.slice(changeErrorCall, prepayGuard).includes("requireSummary: isEdit"),
  "R17: versionChangeDraftError already runs in submit() before the Paketwahl redirect",
);
ok(
  formSource.includes("onClick={submit}") && formSource.includes("? einstiegWeiterLabel"),
  "R17: Weiter zur Paketwahl uses submit() (app/intake/intake-form.tsx:862 and :1310)",
);

ok(
  visibleIntakeChangeError(VALID_FROM_CLEARED_HINT, VALID_FROM_CLEARED_HINT) === VALID_FROM_CLEARED_HINT,
  "Gültig-ab error stays while the field is still empty",
);
ok(
  visibleIntakeChangeError(VALID_FROM_CLEARED_HINT, "") === "",
  "Gültig-ab error disappears once the date is valid",
);
ok(
  visibleIntakeChangeError(VALID_FROM_CLEARED_HINT, VALID_FROM_PAST_HINT) === "",
  "Gültig-ab-fehlt disappears when a date is entered, even if confirmation is still needed",
);
ok(
  visibleIntakeChangeError(VALID_FROM_PAST_HINT, "") === "",
  "past-date error disappears after confirmation",
);
ok(
  visibleIntakeChangeError("Speichern fehlgeschlagen.", "") === "Speichern fehlgeschlagen.",
  "unrelated submit errors stay visible",
);
ok(
  formSource.includes("visibleIntakeChangeError(") &&
    formSource.includes("versionChangeDraftError(change, { requireSummary: isEdit })"),
  "intake-form derives the visible Gültig-ab error from the current value",
);

const m24Base = ensureGesamt(emptyAnswers());
const onlyI05 = setCatalogStatus(m24Base, "I05", "bestaetigt");
ok(onlyI05.katalog?.I05?.status === "bestaetigt", "M24: clicking I05 sets I05");
ok(!onlyI05.katalog?.I01?.status, "M24: setCatalogStatus does not set I01");
ok(!onlyI05.katalog?.I02?.status, "M24: setCatalogStatus does not set I02");
ok(!onlyI05.katalog?.I06?.status, "M24: setCatalogStatus does not set I06");
const i01Kept = setCatalogStatus(setCatalogStatus(m24Base, "I01", "unbekannt"), "I05", "bestaetigt");
ok(
  i01Kept.katalog?.I01?.status === "unbekannt" && i01Kept.katalog?.I05?.status === "bestaetigt",
  "M24: a later I05 click leaves I01 unchanged",
);
const statusChipSource = readFileSync("components/intake-p1-fields.tsx", "utf8");
ok(
  statusChipSource.includes("onChange(setCatalogStatus(answers, questionId, status))") &&
    statusChipSource.includes("onChange(clearCatalogStatus(answers, questionId))"),
  "M24: ProcessStatus click sets or clears only its own questionId",
);

console.log(
  `check-fragebogen-placeholder: ${passed} ok, ${fields.length} free-text fields, ${DATE_SINCE_FIELDS.length} date-since fields`,
);
