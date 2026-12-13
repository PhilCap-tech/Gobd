/**
 * Fragebogen: Modul 1 in Seiten, Etappen statt „Schritt n von 26“,
 * Speicherzeile, Modulübersicht nicht mehr vor Modul 1, alte Entwürfe.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bereichQuestionLines } from "../lib/bereich-chapter";
import { draftSavedLineVisible } from "../lib/fetch-retry";
import { renderGesamtChapters } from "../lib/gesamt-document";
import {
  CATALOG_STEPS,
  MODUL_UEBERSICHT_STEP_ID,
  catalogOpenPoints,
  catalogStepApplies,
  catalogStepIssues,
  intakeStepLabel,
  nextApplicableStep,
  prefillKnownFacts,
  previousApplicableStep,
  setCatalogStatus,
  setCatalogValue,
} from "../lib/intake-catalog";
import { stripEmptyIntakeCards } from "../lib/intake-present";
import { LEGACY_INTAKE_STEP_IDS, resumeIntakeStep } from "../lib/intake-draft-step";
import { preferIntakeSnapshot, serverSaveCoversRestore, type IntakeDraftSnapshot } from "../lib/intake-draft-shared";
import {
  M01_BEGINN_SATZ,
  M01_NOW_OPTIONAL,
  M01_OFFEN_SATZ,
  M01_PAGE_IDS,
  M01_PAGES,
  m01NeedsOpenPoint,
} from "../lib/intake-m01";
import { RECHTSFORM_FREITEXT } from "../lib/intake-present";
import { getGesamtMuster, MUSTER_VORLAGEN } from "../lib/module-muster";
import { ensureGesamt, isGesamt, setCheckAntwort, setModulEintrag } from "../lib/module/status";
import { emptyAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

function stepIndex(id: string): number {
  const index = CATALOG_STEPS.findIndex((step) => step.id === id);
  assert.ok(index >= 0, id);
  return index;
}

const gesamt = ensureGesamt(emptyAnswers());

ok(M01_PAGES.length === 5, "Modul 1 hat fünf Seiten");
ok(M01_PAGE_IDS.join() === M01_PAGES.map((page) => page.id).join(), "Seiten-Ids stimmen");
const m01Questions = M01_PAGES.flatMap((page) => page.questionIds);
ok(
  m01Questions.join() === "A01,A04,UO01,UO02,UO03,UO04,UO05,UO06",
  "Modul 1 verteilt dieselben Fragen auf die Seiten",
);
for (const page of M01_PAGES) {
  const step = CATALOG_STEPS[stepIndex(page.id)];
  ok(step.questions.map((question) => question.id).join() === page.questionIds.join(), `${page.id} enthält ${page.questionIds.join()}`);
  ok(step.when?.modul?.[0] === "m01", `${page.id} gehört zu m01`);
  ok(catalogStepIssues(stepIndex(page.id), gesamt).length === 0, `${page.id} blockiert ohne Angabe nicht`);
}

for (const item of M01_NOW_OPTIONAL) {
  const step = CATALOG_STEPS.find(
    (candidate) => candidate.id.startsWith("step-M01") && candidate.questions.some((question) => question.id === item.questionId),
  );
  const field = step?.questions.find((question) => question.id === item.questionId)?.fields.find((entry) => entry.key === item.fieldKey);
  ok(field?.required === false, `${item.questionId}.${item.fieldKey} ist in Modul 1 optional`);
  ok(step?.questions.find((question) => question.id === item.questionId)?.statusOptional === true, `${item.questionId} Stand ist optional`);
}

const legacyA01 = CATALOG_STEPS[stepIndex("step-A")].questions.find((question) => question.id === "A01");
ok(legacyA01?.fields.find((field) => field.key === "company")?.required !== false, "Bereichsfragebogen: Unternehmen bleibt Pflicht");
ok(legacyA01?.statusOptional !== true, "Bereichsfragebogen: Stand von A01 bleibt Pflicht");
const legacyA04 = CATALOG_STEPS[stepIndex("step-A")].questions.find((question) => question.id === "A04");
ok(legacyA04?.fields.find((field) => field.key === "gueltigAb")?.required !== false, "Bereichsfragebogen: Beginn-Datum bleibt Pflicht");

let sonstige = setCatalogStatus(gesamt, "A01", "bestaetigt");
sonstige = setCatalogValue(sonstige, "A01", "rechtsform", RECHTSFORM_FREITEXT);
ok(
  catalogStepIssues(stepIndex("step-M01"), sonstige).some((issue) => issue.fieldKey === "rechtsformFreitext"),
  "gewählte sonstige Rechtsform braucht den Freitext",
);
ok(catalogStepIssues(stepIndex("step-A"), emptyAnswers()).length > 0, "leerer Bereichsfragebogen blockiert weiter");

const withOneStatus = setCatalogStatus(gesamt, "H01", "unbekannt");
const points = catalogOpenPoints(withOneStatus);
for (const id of ["op-a01", "op-a04", "op-uo01", "op-uo02", "op-uo03", "op-uo04", "op-uo05", "op-uo06"]) {
  ok(points.filter((point) => point.id === id).length === 1, `${id} genau einmal`);
}
ok(
  points.find((point) => point.id === "op-a04")?.text.includes("nicht angegeben"),
  "Beginn ohne Datum ist ein offener Punkt",
);
const dated = setCatalogValue(setCatalogStatus(gesamt, "A04", "bestaetigt"), "A04", "gueltigAb", "2024-03-01");
ok(!m01NeedsOpenPoint("A04", dated.katalog?.A04), "Beginn mit Datum ist kein zusätzlicher offener Punkt");
const checkboxOnly = setCatalogValue(
  setCatalogStatus(gesamt, "A04", "bestaetigt"),
  "A04",
  "keineRueckdatierungBestaetigt",
  true,
);
ok(m01NeedsOpenPoint("A04", checkboxOnly.katalog?.A04), "Bestätigung ohne Datum bleibt offen");
let filledA01 = setCatalogStatus(gesamt, "A01", "bestaetigt");
for (const key of ["company", "standort", "rechtsform", "gf"]) {
  filledA01 = setCatalogValue(filledA01, "A01", key, "Beispiel");
}
filledA01 = setCatalogValue(filledA01, "A01", "branchen", ["Handel"]);
ok(!m01NeedsOpenPoint("A01", filledA01.katalog?.A01), "gefülltes Unternehmen erzeugt keinen offenen Punkt");

const emptyChapters = renderGesamtChapters(gesamt, "", { onlyModul: "m01" });
const emptyBody = emptyChapters.map((chapter) => chapter.body).join("\n");
ok(emptyBody.includes(M01_OFFEN_SATZ), "leeres Unternehmen steht neutral im PDF");
ok(emptyBody.includes(M01_BEGINN_SATZ), "fehlender Beginn steht neutral im PDF");
ok(emptyBody.includes("Gesellschaften und Standorte"), "UO-Frage bleibt im Kapitel");
ok(emptyBody.includes("noch zu klären. Siehe offene Punkte."), "leere Modulfrage verweist auf offene Punkte");

const uoEmpty = bereichQuestionLines(
  {
    id: "UO05",
    title: "Zeichnungs- und Freigabebefugnisse",
    prompt: "",
    fields: [{ key: "befugnisse", type: "textarea", label: "Befugnis" }],
    open: "",
  },
  { status: "bestaetigt", values: {} },
);
ok(uoEmpty.join(" ").includes(M01_OFFEN_SATZ), "bestätigte leere Befugnis wird nicht als Angabe ausgegeben");

const muster = getGesamtMuster(MUSTER_VORLAGEN[0]);
ok(muster, "Muster vorhanden");
if (muster) {
  const body = renderGesamtChapters(muster.answers, "", { onlyModul: "m01" }).map((chapter) => chapter.body).join("\n");
  ok(!body.includes(M01_OFFEN_SATZ), "gefülltes Muster benutzt den Leersatz nicht");
  ok(!body.includes(M01_BEGINN_SATZ), "gefülltes Muster erfindet keinen Beginn-Satz");
  ok(body.includes(String(muster.answers.katalog?.A01?.values?.company ?? "fehlt")), "Muster behält den Firmennamen");
}

ok(CATALOG_STEPS[nextApplicableStep(stepIndex("step-BC"), gesamt)].id === "step-M01", "nach dem Betriebs-Check kommt Modul 1");
ok(CATALOG_STEPS[previousApplicableStep(stepIndex("step-M01"), gesamt)].id === "step-BC", "Zurück aus Modul 1 führt zum Betriebs-Check");
ok(CATALOG_STEPS[nextApplicableStep(stepIndex("step-M01e"), gesamt)].id === "step-M02", "nach Modul 1 kommt Modul 2");
ok(catalogStepApplies(CATALOG_STEPS[stepIndex(MODUL_UEBERSICHT_STEP_ID)], gesamt), "Modulübersicht bleibt erreichbar");
ok(intakeStepLabel(stepIndex("step-MO"), gesamt) === "Übersicht", "Übersicht ohne 26 Schritte");

ok(LEGACY_INTAKE_STEP_IDS[6] === "step-M01", "alte Nummer 6 war die eine Modul-1-Seite");
ok(LEGACY_INTAKE_STEP_IDS[7] === "step-M02", "alte Nummer 7 war Modul 2");
ok(LEGACY_INTAKE_STEP_IDS[26] === "step-M21", "alte Nummer 26 war Modul 21");
ok(CATALOG_STEPS[resumeIntakeStep({ step: 6, answers: gesamt })].id === "step-M01", "alter Modul-1-Entwurf ohne Stand startet auf der ersten Seite");
const partialA01 = {
  katalog: {
    A01: { status: "bestaetigt" as const, values: { company: "Nordlicht GmbH", gf: "Ada Beispiel" } },
  },
} as unknown as ReturnType<typeof emptyAnswers>;
const restoredPartial = prefillKnownFacts(stripEmptyIntakeCards(ensureGesamt(partialA01)), { name: "Andere Firma" });
ok(isGesamt(restoredPartial), "unvollständiger Entwurf wird im Gesamtdokument weitergeführt");
ok(restoredPartial.katalog?.A01?.values?.company === "Nordlicht GmbH", "A01-Wert bleibt bei unvollständigen Antworten erhalten");
ok(restoredPartial.katalog?.A01?.values?.gf === "Ada Beispiel", "Geschäftsleitung aus dem alten Entwurf bleibt erhalten");
const partialStep = resumeIntakeStep({ step: 6, answers: restoredPartial });
ok(CATALOG_STEPS[partialStep]?.id === "step-M01b", "Entwurf ohne stepId landet auf der nächsten gültigen Modul-1-Seite");
const valuesOnly = {
  katalog: { A01: { values: { company: "Nordlicht GmbH" } } },
} as unknown as ReturnType<typeof emptyAnswers>;
const restoredValues = prefillKnownFacts(stripEmptyIntakeCards(ensureGesamt(valuesOnly)), { name: "Andere Firma" });
ok(
  CATALOG_STEPS[resumeIntakeStep({ step: 6, answers: restoredValues })]?.id === "step-M01",
  "A01 ohne Stand bleibt auf der Seite, die den Wert zeigt",
);
ok(
  resumeIntakeStep({ step: 6, stepId: "step-UNBEKANNT", answers: restoredPartial }) === partialStep,
  "unbekannte stepId fällt auf die numerische Schrittnummer zurück",
);
ok(
  CATALOG_STEPS[resumeIntakeStep({ step: 6, stepId: "step-M09", answers: restoredPartial })]?.id === "step-M09",
  "bekannte stepId bleibt gültig",
);
const partial = setCatalogStatus(setCatalogStatus(gesamt, "A01", "bestaetigt"), "A04", "unbekannt");
ok(
  CATALOG_STEPS[resumeIntakeStep({ step: 6, answers: partial })].id === "step-M01c",
  "alter Modul-1-Entwurf setzt auf der ersten Seite ohne Stand fort",
);
ok(CATALOG_STEPS[resumeIntakeStep({ step: 7, answers: gesamt })].id === "step-M02", "alter Entwurf in Modul 2 bleibt in Modul 2");
ok(CATALOG_STEPS[resumeIntakeStep({ step: 26, answers: gesamt })].id === "step-M21", "alter Entwurf in Modul 21 bleibt in Modul 21");
ok(CATALOG_STEPS[resumeIntakeStep({ step: 1, answers: gesamt })].id === "step-MO", "alter Entwurf auf der Übersicht bleibt dort");
ok(
  CATALOG_STEPS[resumeIntakeStep({ step: 0, stepId: "step-M01b", answers: gesamt })].id === "step-M01b",
  "gespeicherte Schritt-Id gewinnt gegen die alte Nummer",
);
const legacy = emptyAnswers();
ok(CATALOG_STEPS[resumeIntakeStep({ step: 30, answers: legacy })].id === "step-C", "alter Bereichsentwurf auf Schritt C bleibt auf Schritt C");
const kasseWeg = setModulEintrag(setCheckAntwort(gesamt, "bargeld", "nein"), "m08", {
  status: "nicht_vorhanden",
  reason: "keine Kasse",
});
ok(CATALOG_STEPS[resumeIntakeStep({ step: 13, answers: kasseWeg })].id !== "step-M08", "entfallenes Modul wird beim Fortsetzen übersprungen");
ok(CATALOG_STEPS[resumeIntakeStep({ step: 13, stepId: "step-M09", answers: kasseWeg })].id === "step-M09", "Schritt-Id Modul 9 bleibt Modul 9");

ok(!draftSavedLineVisible({ confirmed: false, failures: 0, finalSaveFailed: false }), "vor dem ersten Speichern keine Zeile");
ok(draftSavedLineVisible({ confirmed: true, failures: 0, finalSaveFailed: false }), "nach bestätigtem Speichern die Zeile");
ok(!draftSavedLineVisible({ confirmed: true, failures: 1, finalSaveFailed: false }), "bei Speicherfehler keine Erfolgszeile");
ok(!draftSavedLineVisible({ confirmed: true, failures: 0, finalSaveFailed: true }), "bei fehlgeschlagenem letzten Speichern keine Erfolgszeile");

function snap(revision: number, savedAt: string): IntakeDraftSnapshot {
  return { answers: emptyAnswers(), step: 0, revision, savedAt };
}

const serverSame = snap(4, "2026-11-23T12:00:02.000Z");
const localSame = snap(4, "2026-11-23T12:00:05.000Z");
const chosenLocal = preferIntakeSnapshot(serverSame, localSame);
ok(chosenLocal === localSame, "bei gleicher Revision gewinnt die spätere lokale Uhr");
ok(
  serverSaveCoversRestore(serverSame, chosenLocal) === serverSame.savedAt,
  "dieselbe Revision bleibt der Server-Speicherzeitpunkt, auch wenn lokal gewählt wird",
);
ok(
  serverSaveCoversRestore(serverSame, serverSame) === serverSame.savedAt,
  "ein gewählter Server-Stand trägt seine Speicherzeit",
);
const localNewer = {
  ...snap(5, "2026-11-23T12:00:09.000Z"),
  answers: { ...emptyAnswers(), gf: "noch nicht auf dem Server" },
};
ok(preferIntakeSnapshot(serverSame, localNewer) === localNewer, "eine höhere lokale Revision gewinnt");
ok(
  serverSaveCoversRestore(serverSame, localNewer) === "",
  "ein neuerer lokaler Stand behauptet kein Speichern",
);
const localSameBody = { ...snap(5, "2026-11-23T12:00:09.000Z"), answers: serverSame.answers, step: serverSame.step };
ok(
  serverSaveCoversRestore(serverSame, localSameBody) === serverSame.savedAt,
  "serverSaved nach Restore: gleiche Angaben bleiben der Server-Zeitpunkt",
);
ok(serverSaveCoversRestore(null, localSame) === "", "ohne Server-Stand keine Speicherzeile");
const legacyServer = snap(0, "2026-11-23T11:00:00.000Z");
const legacyLocal = snap(0, "2026-11-23T11:05:00.000Z");
ok(
  serverSaveCoversRestore(legacyServer, legacyLocal) === "",
  "ohne Revision ist eine spätere lokale Uhr kein gespeicherter Stand",
);

const form = readFileSync("app/intake/intake-form.tsx", "utf8");
const progress = readFileSync("components/intake-progress.tsx", "utf8");
const css = readFileSync("app/globals.css", "utf8");
ok(!form.includes("Gesamtdokument mit 24 Modulen"), "das 24-Modul-Banner ist entfernt");
// Philip 13.12.: keine große Leiste mehr; kleines „Gespeichert“ erst nach einer echten Änderung.
ok(!form.includes("DRAFT_SAVED_LINE") && !form.includes("{DRAFT_SAVED_LINE}"), "die große Leiste „Zwischenstand gespeichert“ ist entfernt");
ok(
  form.includes("{userEdited &&\n      draftSavedLineVisible(") && form.includes("data-save-stand"),
  "Punkt 1: „Gespeichert“ erscheint erst nach einer Änderung durch den Nutzer",
);
ok(
  /onChange=\{\(next\) => \{\s*setUserEdited\(true\);\s*setAnswers\(next\);/.test(form),
  "Punkt 1: nur eine Eingabe im Fragebogen setzt die Änderungs-Markierung, das Öffnen nicht",
);
ok(css.includes(".save-stand.save-stand-klein") && /\.save-stand-klein \{[^}]*position: static/.test(css), "Punkt 1: „Gespeichert“ ist klein und klebt nicht oben");
// Punkt 2
ok(form.includes("{guestMode && draftRestored ? ("), "Punkt 2: „Ihr Entwurf wurde wiederhergestellt“ nur ohne Login");
ok(
  /function beginFresh\(\) \{\s*\/\/[^\n]*\n\s*if \(!guestModeRef\.current\) return;/.test(form),
  "Punkt 2: „Neu beginnen“ verwirft eingeloggt keine Antworten",
);
// Punkt 3
ok(
  form.includes('href="/account" data-zurueck-uebersicht') && form.includes("Zurück zur Übersicht"),
  "Punkt 3: eingeloggt führt „Zurück zur Übersicht“ zum Dashboard /account",
);
ok(!form.includes(">\n            Zur Modulübersicht") || form.includes("{guestMode ? ("), "Punkt 3: eingeloggt kein Sprung in die Modulübersicht (Etappen)");
ok(form.includes("restoreSavePlan(server, chosen)"), "nach dem Laden entscheidet der Server-Stand, nicht die Snapshot-Identität");
ok(!form.includes("chosen === server"), "die Speicherzeile hängt nicht daran, dass der lokale Snapshot verliert");
ok(form.includes("Zur Modulübersicht"), "ohne Login bleibt die Modulübersicht verlinkt");
ok(form.includes("Weiter im Fragebogen"), "aus der Übersicht geht es in den Fragebogen zurück");
ok(progress.includes('className="etappen"'), "die Etappen sind die Fortschrittsanzeige");
ok(progress.includes("{etappe.label}"), "die Etappenbezeichnung steht sichtbar unter den Namen");
ok(css.includes(".save-stand") && css.includes("position: sticky") && !/\.save-stand\s*\{[^}]*position:\s*fixed/.test(css), "die Speicherzeile klebt oben und liegt nicht fest über den Buttons");
ok(!css.includes(".save-stand {\n  position: fixed"), "die Speicherzeile ist nicht fixiert");

console.log("check-intake-etappen: green");
