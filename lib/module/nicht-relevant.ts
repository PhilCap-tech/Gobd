/**
 * „Nicht relevant“ je Modul (Philip 14.12.2026): Aktion in der Modulübersicht
 * des Dashboards, mit Pflichtgrund (1–200 Zeichen) und „Rückgängig“.
 *
 * Prüfer-Funde vom 14.12.2026 (code-fachpruefung.md):
 * - F-F1 Die Begründung bleibt im PDF-Kapitel stehen (gesamt-document.ts schützt das Kapitel).
 * - F-F2 Sperre statt Widerspruch: siehe nichtRelevantSperre in status.ts.
 * - F-F3 Grund ist Pflicht, Warnung bei vorhandenen Angaben (Komponente).
 * - F-F5 Reinigung entfernt nur Zeichen mit Bedeutung in Markdown; „<“, „>“ und „_“ bleiben.
 *   Das PDF kennt nur `**`, `*…*` und Links, die Oberfläche escaped Text (React).
 * - F-F6 m02, m03, m04, m07 bleiben abwählbar, aber nur mit Grund.
 *
 * Gespeichert wird im bestehenden Modulstatus des Entwurfs
 * (answers.module.status[modulId] = { status: "nicht_relevant", reason?, vorher? }).
 * Kein neuer Speicher, keine Migration: bestehende Entwürfe tragen diesen Wert nie
 * von selbst, nur die Aktion setzt ihn.
 *
 * Grundmodule sind nicht abwählbar: alle Module vom Typ „kern“ (m01, m09, m15–m24).
 * Der Katalog führt sie als „immer aktiv“, die Statusableitung setzt sie immer auf
 * „tool“, und die Freigabe für Mitwirkende behält sie immer. Der Generator braucht
 * m01 (Unternehmen, Beginn, Zuständigkeiten im Kopf und in Kapitel 1), m09
 * (Buchführung/Kanzlei) und m24 (Anlagenliste in Anhang B); m15–m23 beschreiben die
 * Rahmenkapitel (Teil 3/4), die jede Verfahrensdokumentation enthält.
 */
import {
  BETRIEBS_CHECK_STEP_ID,
  CATALOG_STEPS,
  catalogQuestionApplies,
  catalogStepApplies,
} from "@/lib/intake-catalog";
import { activityFollowupsFor } from "@/lib/intake-present";
import { requestedStep } from "@/lib/modul-sprung";
import { NICHT_RELEVANT_GRUND_MAX, bereinigeGrund, grundGueltig, grundZuLang } from "@/lib/module/grund";
import { MODULE, modulById } from "@/lib/module/katalog";
import {
  effectiveModulStatus,
  modulZustand,
  nichtRelevantSperre,
  setModulEintrag,
  type NichtRelevantSperre,
} from "@/lib/module/status";
import type { ModulEintrag } from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export const NICHT_RELEVANT_SATZ = "Dieser Bereich ist für das Unternehmen nicht einschlägig.";
export const NICHT_RELEVANT_LABEL = "Nicht relevant";
export const NICHT_RELEVANT_RUECKGAENGIG = "Rückgängig";
export const NICHT_RELEVANT_GRUND_LABEL = "Grund (erforderlich, höchstens 200 Zeichen)";
export const NICHT_RELEVANT_GRUND_FEHLT = "Bitte nennen Sie einen kurzen Grund (1 bis 200 Zeichen).";
export const NICHT_RELEVANT_WARNUNG_ANGABEN =
  "In diesem Modul sind bereits Angaben vorhanden. Wenn Sie es als nicht relevant markieren, erscheinen diese Angaben nicht in der Dokumentation. Die Angaben bleiben gespeichert und sind über Rückgängig wieder verfügbar.";
export const NICHT_RELEVANT_BESTAETIGEN = "Trotzdem als nicht relevant markieren";
export const NICHT_RELEVANT_VORSCHAU = "In der Vorschau nicht verfügbar.";
export const NICHT_RELEVANT_GRUNDMODUL = "Dieses Modul gehört zur Grundlage jeder Verfahrensdokumentation und kann nicht als nicht relevant markiert werden.";
export { NICHT_RELEVANT_GRUND_MAX, bereinigeGrund, grundGueltig, grundZuLang };
/** F5: Hinweis im Betriebs-Check. */
export const NICHT_RELEVANT_CHECK_HINWEIS =
  "Sie haben Bereiche als „Nicht relevant“ markiert. Antworten Sie hier bei einem solchen Bereich mit „Ja“, gilt die Markierung nicht mehr, solange die Antwort „Ja“ lautet.";
export const NICHT_RELEVANT_GRUND_ERGAENZEN = "Bitte Begründung ergänzen";

export const GRUNDMODULE: readonly string[] = MODULE.filter((modul) => modul.typ === "kern").map((modul) => modul.id);

export function istGrundmodul(modulId: string): boolean {
  return GRUNDMODULE.includes(modulId);
}

export function nichtRelevantAbwaehlbar(modulId: string): boolean {
  return Boolean(modulById(modulId)) && !istGrundmodul(modulId);
}

export function istNichtRelevant(answers: IntakeAnswers, modulId: string): boolean {
  return effectiveModulStatus(answers, modulId).status === "nicht_relevant";
}

/** Setzen (Grund bereits geprüft). Der bisherige ausdrückliche Eintrag bleibt in „vorher“ für „Rückgängig“. */
export function setzeNichtRelevant(answers: IntakeAnswers, modulId: string, grund: unknown): IntakeAnswers {
  const stored = modulZustand(answers).status[modulId];
  const vorher = stored?.status === "nicht_relevant" ? stored.vorher : stored;
  const reason = bereinigeGrund(grund);
  const eintrag: ModulEintrag = {
    status: "nicht_relevant",
    ...(reason ? { reason } : {}),
    ...(vorher ? { vorher: ohneVorher(vorher) } : {}),
  };
  return setModulEintrag(answers, modulId, eintrag);
}

/** Rückgängig: der Eintrag davor kommt zurück, ohne ihn gilt wieder der abgeleitete Status. */
export function nimmNichtRelevantZurueck(answers: IntakeAnswers, modulId: string): IntakeAnswers {
  const stored = modulZustand(answers).status[modulId];
  if (stored?.status !== "nicht_relevant") return answers;
  return setModulEintrag(answers, modulId, stored.vorher ? ohneVorher(stored.vorher) : null);
}

function ohneVorher(eintrag: ModulEintrag | Omit<ModulEintrag, "vorher">): Omit<ModulEintrag, "vorher"> {
  const copy = { ...eintrag } as ModulEintrag;
  delete copy.vorher;
  return copy;
}

/** Grundmodule mit „nicht_relevant“ im Entwurf (Server lehnt so einen PUT mit 400 ab). */
export function grundmoduleNichtRelevant(answers: IntakeAnswers | null | undefined): string[] {
  const status = answers?.module?.status;
  if (!status || typeof status !== "object") return [];
  return Object.entries(status)
    .filter(([id, entry]) => istGrundmodul(id) && (entry as { status?: string } | undefined)?.status === "nicht_relevant")
    .map(([id]) => id)
    .sort();
}

/**
 * „Nicht relevant“-Einträge abwählbarer Module ohne Grund (Server: POST /api/intake lehnt mit 400 ab).
 * Grundmodule meldet grundmoduleNichtRelevant.
 */
export function nichtRelevantOhneGrund(answers: IntakeAnswers | null | undefined): string[] {
  const status = answers?.module?.status;
  if (!status || typeof status !== "object") return [];
  return Object.entries(status)
    .filter(
      ([id, entry]) =>
        nichtRelevantAbwaehlbar(id) &&
        (entry as { status?: string } | undefined)?.status === "nicht_relevant" &&
        !grundGueltig((entry as { reason?: unknown }).reason),
    )
    .map(([id]) => id)
    .sort();
}

/** Kurzgründe aller „nicht_relevant“-Einträge serverseitig bereinigen (vor dem Speichern). */
export function bereinigeNichtRelevant(answers: IntakeAnswers): IntakeAnswers {
  const status = answers.module?.status;
  if (!answers.module || !status || typeof status !== "object") return answers;
  let changed = false;
  const next: Record<string, ModulEintrag> = { ...status };
  for (const [id, entry] of Object.entries(status)) {
    if (!entry || entry.status !== "nicht_relevant") continue;
    const reason = bereinigeGrund(entry.reason);
    const clean: ModulEintrag = { status: "nicht_relevant", ...(reason ? { reason } : {}) };
    if (entry.vorher && typeof entry.vorher === "object" && entry.vorher.status !== "nicht_relevant") {
      clean.vorher = ohneVorher(entry.vorher);
    }
    if (JSON.stringify(clean) !== JSON.stringify(entry)) changed = true;
    next[id] = clean;
  }
  return changed ? { ...answers, module: { ...answers.module, status: next } } : answers;
}

/**
 * Für den Vergleich bei Mitwirkenden: ein „nicht_relevant“-Eintrag eines
 * zugewiesenen Moduls zählt wie sein Eintrag davor. So bleibt Setzen und
 * Zurücknehmen erlaubt, jede andere Statusänderung nicht.
 */
export function statusOhneNichtRelevant(
  status: Record<string, ModulEintrag> | undefined,
  allowed: ReadonlySet<string>,
): Record<string, ModulEintrag> {
  const out: Record<string, ModulEintrag> = {};
  for (const [id, entry] of Object.entries(status ?? {})) {
    if (entry?.status === "nicht_relevant" && allowed.has(id) && nichtRelevantAbwaehlbar(id)) {
      if (entry.vorher) out[id] = ohneVorher(entry.vorher) as ModulEintrag;
      continue;
    }
    out[id] = entry;
  }
  return out;
}

function sperreVon(answers: IntakeAnswers, modulId: string): NichtRelevantSperre {
  return nichtRelevantSperre(modulZustand(answers), modulId, answers.katalog);
}

/** Satzteil „wo steht die Angabe“ für den Sperr- und den Aufhebungshinweis. */
function sperreOrt(sperre: NonNullable<NichtRelevantSperre>): string {
  if (sperre.art === "check") return `im Betriebs-Check bei „${sperre.angabe}“ mit Ja geantwortet`;
  if (sperre.art === "stammdaten") return `in den Stammdaten bei „${sperre.angabe}“ ein System eingetragen`;
  if (sperre.art === "systemliste") return `in der Systemliste (Modul 17) „${sperre.angabe}“ eingetragen`;
  return `im Fragebogen bei „${sperre.angabe}“ ein System eingetragen`;
}

/** Hinweistext, wenn „Nicht relevant“ für das Modul gesperrt ist, sonst leer. Nennt die auslösende Angabe. */
export function nichtRelevantSperreText(answers: IntakeAnswers, modulId: string): string {
  const sperre = sperreVon(answers, modulId);
  if (!sperre) return "";
  // F1-c: A03 gibt es im 24-Module-Ablauf nicht, daher kein Verweis auf „dort“.
  if (sperre.frageId === "A03") return `Sie haben ${sperreOrt(sperre)}.`;
  // D4: Führt der Link zum Betriebs-Check, obwohl die Angabe woanders steht (F1-a), passt der Text dazu.
  if (sperre.art !== "check" && nichtRelevantSperreZiel(answers, modulId)?.stepId === BETRIEBS_CHECK_STEP_ID) {
    return `Sie haben ${sperreOrt(sperre)}. Bitte passen Sie die Antwort im Betriebs-Check an.`;
  }
  return `Sie haben ${sperreOrt(sperre)}. Bitte passen Sie die Angabe dort an.`;
}

/** Modul, dessen Systemfeld den Stammdatenwert spiegelt (Kasse → Modul 8 usw.). */
const STAMM_MODUL: Record<string, [string, string]> = {
  m08: ["KA01", "system"],
  m10: ["WW01", "system"],
  m12: ["LO01", "system"],
  m13: ["EC02", "system"],
};

/** Tätigkeits-Folgefelder in Modul 1 (A01), die nur bei gewählter Tätigkeit erscheinen. */
const A01_TAETIGKEIT: Record<string, string> = { gastroKasse: "Gastronomie", onlineWawi: "Onlinehandel", onlineShop: "Onlinehandel" };

function a01FeldSichtbar(answers: IntakeAnswers, feld: string): boolean {
  const taetigkeit = A01_TAETIGKEIT[feld];
  if (!taetigkeit) return true;
  const branchen = answers.katalog?.A01?.values?.branchen;
  const liste = Array.isArray(branchen) ? branchen.map(String) : typeof branchen === "string" ? branchen.split(",") : [];
  return activityFollowupsFor(liste.map((item) => item.trim())).some((group) => group.fields.some((field) => field.key === feld));
}

/**
 * Erster Schritt des 24-Module-Ablaufs, der die Frage zeigt (nicht die alten Schritte step-A/B/BR).
 * Ein Schritt zählt, wenn er sichtbar ist oder der Fragebogen ihn auf Anfrage öffnet
 * (ausgeblendetes Modul mit Hinweis, ohne die Antwort zu ändern).
 */
function sichtbarerSchritt(answers: IntakeAnswers, frageId: string, feld?: string): string {
  for (const step of CATALOG_STEPS) {
    if (!step.id.startsWith("step-M")) continue;
    const opened = requestedStep(answers, step.id, "");
    if (opened.step === null || CATALOG_STEPS[opened.step].id !== step.id) continue;
    if (!catalogStepApplies(step, answers)) continue;
    const question = step.questions.find((item) => item.id === frageId);
    if (!question) continue;
    // Ist der Schritt selbst sichtbar, muss auch die Frage sichtbar sein (Teil „Nein“ im Betriebs-Check).
    if (catalogStepApplies(step, answers) && !catalogQuestionApplies(question, answers)) continue;
    if (frageId === "A01" && feld && !a01FeldSichtbar(answers, feld)) continue;
    return step.id;
  }
  return "";
}

/** F1-a: Betriebs-Check-Frage des Moduls, bevorzugt eine mit „Nein“ (dadurch ist das Modul ausgeblendet). */
function checkAnkerFuerModul(answers: IntakeAnswers, modulId: string): string {
  const modul = modulById(modulId);
  const keys: string[] =
    modulId === "m13" ? ["online", "retouren"] : modulId === "m12" ? ["personal", "zeiterfassung"] : modul?.trigger ? [modul.trigger] : [];
  const check = modulZustand(answers).check as Record<string, string | undefined>;
  const key = keys.find((item) => check[item] === "nein") ?? keys[0];
  return key ? "check-" + key : "";
}

/**
 * Ziel des Links im Sperrhinweis: Schritt des Fragebogens und Linktext (F1).
 * Immer ein Schritt, der im 24-Module-Ablauf sichtbar ist. Stammdaten haben im Betriebs-Check
 * kein eigenes Feld, deshalb führt der Link zum gespiegelten Systemfeld des Moduls.
 * Gibt es keinen sichtbaren Schritt (z. B. A03 oder Modul ausgeblendet), entfällt der Link.
 */
export function nichtRelevantSperreZiel(
  answers: IntakeAnswers,
  modulId: string,
): { stepId: string; linkText: string; anker?: string } | null {
  const sperre = sperreVon(answers, modulId);
  if (!sperre) return null;
  if (sperre.art === "check") {
    return { stepId: BETRIEBS_CHECK_STEP_ID, linkText: "Zum Betriebs-Check", ...(sperre.checkKey ? { anker: "check-" + sperre.checkKey } : {}) };
  }
  if (sperre.art === "stammdaten") {
    const ziel = STAMM_MODUL[modulId];
    const stepId = ziel ? sichtbarerSchritt(answers, ziel[0], ziel[1]) : "";
    if (stepId) return { stepId, linkText: "Zum Systemfeld im Modul", ...(ziel ? { anker: ziel[0] + "-" + ziel[1] } : {}) };
    // F1-a: Modulschritt ausgeblendet, dort wären die Fragen verborgen: zum Betriebs-Check.
    if (!ziel) return null;
    const stammAnker = checkAnkerFuerModul(answers, modulId);
    return { stepId: BETRIEBS_CHECK_STEP_ID, linkText: "Zum Betriebs-Check", ...(stammAnker ? { anker: stammAnker } : {}) };
  }
  if (!sperre.frageId) return null;
  let stepId = sichtbarerSchritt(answers, sperre.frageId, sperre.feld);
  // A01-Folgefeld nur bei gewählter Tätigkeit sichtbar: sonst zum Systemfeld des Moduls.
  const ziel = STAMM_MODUL[modulId];
  if (!stepId && sperre.frageId === "A01" && ziel) stepId = sichtbarerSchritt(answers, ziel[0], ziel[1]);
  if (!stepId) {
    // F1-c: A03 gibt es im 24-Module-Ablauf nicht, daher kein Link.
    if (sperre.frageId === "A03" || !ziel) return null;
    // F1-a: Modulschritt ausgeblendet: zum Betriebs-Check statt in einen Schritt mit verborgenen Fragen.
    const modulAnker = checkAnkerFuerModul(answers, modulId);
    return { stepId: BETRIEBS_CHECK_STEP_ID, linkText: "Zum Betriebs-Check", ...(modulAnker ? { anker: modulAnker } : {}) };
  }
  // F1-b: A01-Folgefelder liegen in step-M01 (id a01-<feld>); sonst Anker des Feldes im Zielschritt.
  const anker =
    sperre.art === "systemliste"
      ? "angabe-B01"
      : sperre.frageId === "A01" && stepId === "step-M01" && sperre.feld
        ? "a01-" + sperre.feld
        : sperre.frageId === "A01" && ziel
          ? ziel[0] + "-" + ziel[1]
          : sperre.frageId && sperre.feld
            ? sperre.frageId + "-" + sperre.feld
            : sperre.frageId
              ? "angabe-" + sperre.frageId
              : "";
  return { stepId, linkText: sperre.art === "systemliste" ? "Zur Systemliste" : "Zur Angabe im Fragebogen", ...(anker ? { anker } : {}) };
}

/**
 * N-3: „Nicht relevant“ ist gespeichert, gilt aber nicht mehr, weil die Angaben den Bereich
 * jetzt bejahen. Kurzer Hinweis für die Modulzeile, sonst leer.
 */
export function nichtRelevantAufgehobenText(answers: IntakeAnswers, modulId: string): string {
  if (modulZustand(answers).status[modulId]?.status !== "nicht_relevant" || !nichtRelevantAbwaehlbar(modulId)) return "";
  const sperre = sperreVon(answers, modulId);
  if (!sperre) return "";
  return `Ihre Markierung „Nicht relevant“ gilt derzeit nicht: Sie haben ${sperreOrt(sperre)}. Sie gilt wieder, sobald diese Angabe nicht mehr zutrifft.`;
}

/**
 * N-3 im Betriebs-Check: Module, deren Markierung wegen der Antwort „Ja“ bei dieser Frage derzeit nicht gilt.
 * Gleicher Text wie im Dashboard (nichtRelevantAufgehobenText), je Modul mit Nummer und Titel.
 */
export function nichtRelevantAufgehobenBeiCheck(
  answers: IntakeAnswers,
  checkKey: string,
): Array<{ modul: string; nr: number; titel: string; text: string }> {
  const out: Array<{ modul: string; nr: number; titel: string; text: string }> = [];
  for (const modul of MODULE) {
    const sperre = sperreVon(answers, modul.id);
    if (!sperre || sperre.art !== "check" || sperre.checkKey !== checkKey) continue;
    const text = nichtRelevantAufgehobenText(answers, modul.id);
    if (text) out.push({ modul: modul.id, nr: modul.nr, titel: modul.titel, text });
  }
  return out;
}

/**
 * Serverseitige Prüfung für neu gesetzte oder geänderte „Nicht relevant“-Einträge
 * (Entwurf-PUT, Mitwirkende, modul-relevanz): Grundmodul, Pflichtgrund, Sperre.
 * Unveränderte ältere Einträge blockieren das Speichern nicht.
 */
export function nichtRelevantFehler(before: IntakeAnswers | null | undefined, after: IntakeAnswers): string {
  const status = after.module?.status;
  if (!status || typeof status !== "object") return "";
  const alt = before?.module?.status ?? {};
  for (const [id, entry] of Object.entries(status)) {
    if (!entry || entry.status !== "nicht_relevant") continue;
    if (alt[id] && JSON.stringify(alt[id]) === JSON.stringify(entry)) continue;
    if (!nichtRelevantAbwaehlbar(id)) return NICHT_RELEVANT_GRUNDMODUL;
    if (!grundGueltig(entry.reason)) return NICHT_RELEVANT_GRUND_FEHLT;
    const sperre = nichtRelevantSperreText(after, id);
    if (sperre) return sperre;
  }
  return "";
}

/** Kapiteltext im PDF: genau der neutrale Satz, dazu „Begründung: …“, falls angegeben. */
export function nichtRelevantKapitelZeilen(eintrag: Pick<ModulEintrag, "reason">): string[] {
  const reason = bereinigeGrund(eintrag.reason);
  return reason ? [NICHT_RELEVANT_SATZ, "", `Begründung: ${reason}`] : [NICHT_RELEVANT_SATZ];
}
