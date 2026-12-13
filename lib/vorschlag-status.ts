/**
 * Status „Vorschlag“ / „bestätigt“ je Antwortfeld.
 * Gespeichert wird er bereits in der Katalogantwort: `vorschlag[feld]` hält den
 * vorausgefüllten Wert, `vorschlagOk` die bestätigten Felder. Ein Feld ist ein
 * offener Vorschlag, solange sein Wert noch genau dem Vorschlag entspricht und
 * nicht bestätigt wurde. Jede Änderung durch den Nutzer bestätigt das Feld
 * (siehe vorschlagOkAfterValueEdit). Antworten ohne Vorschlag gelten als bestätigt.
 * Gezählt, markiert und gesperrt werden nur importierte Vorschläge
 * (vorschlagQuelle[feld] === "import"). Vorschläge aus Branchenvorlagen
 * verhalten sich wie vor dem Vorschlag-Status.
 * Reine Logik, ohne Server-Importe.
 */
import {
  CATALOG_STEPS,
  catalogQuestionApplies,
  catalogState,
  catalogStepApplies,
  setVorschlagFieldOk,
} from "@/lib/intake-catalog";
import { MODULE } from "@/lib/module/katalog";
import { unconfirmedSuggestionKeys, type SuggestionEntry } from "@/lib/modul-verstaendnis";
import type { IntakeAnswers } from "@/lib/types";

export type FeldStatus = "vorschlag" | "bestaetigt";

export const VORSCHLAG_LABEL = "Vorschlag – bitte bestätigen";
export const VORSCHLAG_UEBERNEHMEN = "Übernehmen";
export const VORSCHLAG_ALLE_UEBERNEHMEN = "Alle Vorschläge übernehmen";
export const VORSCHLAG_OHNE_MODUL = "Allgemeine Angaben";

/** Feld mit offenem, importiertem Vorschlag. */
export function istImportierterVorschlag(entry: SuggestionEntry | undefined, key: string): boolean {
  return entry?.vorschlagQuelle?.[key] === "import" && unconfirmedSuggestionKeys(entry).includes(key);
}

export function feldStatus(entry: SuggestionEntry | undefined, key: string): FeldStatus {
  return istImportierterVorschlag(entry, key) ? "vorschlag" : "bestaetigt";
}

export type OffenerVorschlag = { questionId: string; modulId: string; keys: string[] };

/** Offene Vorschläge je Frage, nur in Fragen, die für diesen Betrieb gelten. */
export function offeneVorschlaege(answers: IntakeAnswers): OffenerVorschlag[] {
  const state = catalogState(answers);
  const seen = new Set<string>();
  const out: OffenerVorschlag[] = [];
  for (const step of CATALOG_STEPS) {
    if (!catalogStepApplies(step, answers)) continue;
    for (const question of step.questions) {
      if (seen.has(question.id) || !catalogQuestionApplies(question, answers)) continue;
      seen.add(question.id);
      const entry = state[question.id];
      const keys = unconfirmedSuggestionKeys(
        entry,
        question.fields.map((field) => field.key),
      ).filter((key) => istImportierterVorschlag(entry, key));
      if (keys.length) out.push({ questionId: question.id, modulId: step.when?.modul?.[0] ?? "", keys });
    }
  }
  return out;
}

export function offeneVorschlaegeAnzahl(answers: IntakeAnswers, modulId?: string): number {
  return offeneVorschlaege(answers)
    .filter((item) => modulId === undefined || item.modulId === modulId)
    .reduce((sum, item) => sum + item.keys.length, 0);
}

/** „1 Vorschlag offen“ / „3 Vorschläge offen“. Leer bei 0. */
export function vorschlaegeOffenText(count: number): string {
  if (count <= 0) return "";
  return count === 1 ? "1 Vorschlag offen" : `${count} Vorschläge offen`;
}

/** Bestätigt alle offenen importierten Vorschläge eines Moduls. Alles andere bleibt unverändert. */
export function uebernehmeAlleVorschlaege(answers: IntakeAnswers, modulId: string): IntakeAnswers {
  let next = answers;
  for (const item of offeneVorschlaege(answers)) {
    if (item.modulId !== modulId) continue;
    for (const key of item.keys) next = setVorschlagFieldOk(next, item.questionId, key, true);
  }
  return next;
}

export type VorschlagSperre = { text: string; module: string[] };

function modulName(modulId: string): string {
  const modul = MODULE.find((item) => item.id === modulId);
  return modul ? `Modul ${modul.nr}` : VORSCHLAG_OHNE_MODUL;
}

/**
 * Erzeugen und Absenden sind gesperrt, solange Vorschläge offen sind.
 * null, wenn nichts offen ist. Sonst Hinweis mit den betroffenen Modulen.
 */
export function vorschlagSperre(answers: IntakeAnswers): VorschlagSperre | null {
  const offen = offeneVorschlaege(answers);
  if (!offen.length) return null;
  const nr = (id: string) => MODULE.find((item) => item.id === id)?.nr ?? 999;
  const ids = [...new Set(offen.map((item) => item.modulId))].sort((a, b) => nr(a) - nr(b));
  const namen = ids.map(modulName);
  return { text: `Bitte prüfen Sie zuerst die offenen Vorschläge in: ${namen.join(", ")}.`, module: namen };
}
