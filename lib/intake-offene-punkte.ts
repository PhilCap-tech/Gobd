/**
 * „Angaben prüfen und absenden“: Liste der offenen Punkte mit direktem Einstieg.
 * Reine Logik. Je Frage ein Eintrag (jede Frage nur einmal, auch wenn mehrere
 * Abschnitte sie zeigen), in Reihenfolge des Fragebogens, mit dem Abschnitt, in dem
 * die Frage beantwortet wird. Dazu die Module, die auf „später“ stehen.
 */
import {
  BETRIEBS_CHECK_STEP_ID,
  CATALOG_STEPS,
  MODUL_UEBERSICHT_STEP_ID,
  catalogStepTitle,
  catalogState,
  hasCatalogAnswers,
  visibleCatalogQuestions,
} from "@/lib/intake-catalog";
import { customerPrompt } from "@/lib/intake-present";
import { MODULE } from "@/lib/module/katalog";
import { effectiveModulStatus } from "@/lib/module/status";
import { suggestionCountsAsAnswered } from "@/lib/modul-verstaendnis";
import type { IntakeAnswers } from "@/lib/types";

export type OpenItemKind = "offen" | "klaeren" | "geplant" | "spaeter";

export type ReviewOpenItem = {
  /** Frage-Id; bei „später“ die Modul-Id. */
  id: string;
  kind: OpenItemKind;
  /** Frage in Kundensprache; bei „später“ „Modul n: Titel“. */
  prompt: string;
  /** Index in CATALOG_STEPS: dorthin springt der Knopf. */
  stepIndex: number;
  stepTitle: string;
};

export const OPEN_KIND_LABEL: Record<OpenItemKind, string> = {
  offen: "Noch nicht beantwortet",
  klaeren: "Muss ich klären",
  geplant: "Geplant",
  spaeter: "Später ausfüllen",
};

/** Die Übersicht gilt für den Katalog-Fragebogen (wie die Zusammenfassung). */
export function reviewUsesCatalog(answers: IntakeAnswers): boolean {
  return hasCatalogAnswers(answers) || Object.keys(answers.katalog ?? {}).length > 0;
}

export function reviewOpenItems(answers: IntakeAnswers): ReviewOpenItem[] {
  if (!reviewUsesCatalog(answers)) return [];
  const state = catalogState(answers);
  const items: ReviewOpenItem[] = [];
  const seen = new Set<string>();
  CATALOG_STEPS.forEach((step, stepIndex) => {
    if (step.id === BETRIEBS_CHECK_STEP_ID || step.id === MODUL_UEBERSICHT_STEP_ID) return;
    for (const question of visibleCatalogQuestions(stepIndex, answers)) {
      if (seen.has(question.id)) continue;
      seen.add(question.id);
      const entry = state[question.id];
      let kind: OpenItemKind | null = null;
      if (entry?.status === "unbekannt") kind = "klaeren";
      else if (entry?.status === "geplant") kind = "geplant";
      else if (
        !suggestionCountsAsAnswered(
          entry,
          question.fields.map((field) => field.key),
        )
      ) {
        kind = "offen";
      }
      if (!kind) continue;
      items.push({
        id: question.id,
        kind,
        prompt: customerPrompt(question.id, question.prompt),
        stepIndex,
        stepTitle: catalogStepTitle(stepIndex, answers),
      });
    }
  });
  const overview = CATALOG_STEPS.findIndex((step) => step.id === MODUL_UEBERSICHT_STEP_ID);
  if (overview >= 0) {
    for (const modul of MODULE) {
      if (effectiveModulStatus(answers, modul.id).status !== "offen") continue;
      items.push({
        id: modul.id,
        kind: "spaeter",
        prompt: `Modul ${modul.nr}: ${modul.titel}`,
        stepIndex: overview,
        stepTitle: catalogStepTitle(overview, answers),
      });
    }
  }
  return items;
}

export type OpenItemGroup = { stepIndex: number; stepTitle: string; items: ReviewOpenItem[] };

/** Nach Abschnitt gruppiert, in Reihenfolge der ersten Frage. */
export function groupOpenItems(items: readonly ReviewOpenItem[]): OpenItemGroup[] {
  const groups: OpenItemGroup[] = [];
  for (const item of items) {
    const last = groups.find((group) => group.stepIndex === item.stepIndex);
    if (last) last.items.push(item);
    else groups.push({ stepIndex: item.stepIndex, stepTitle: item.stepTitle, items: [item] });
  }
  return groups;
}

export function openItemsHeading(count: number): string {
  if (count === 0) return "Keine offenen Punkte";
  // Keine Sperre: offene Punkte dürfen später ergänzt werden (Tester-Recheck 14.12.2026).
  return count === 1
    ? "1 Punkt ist noch offen – Sie können diesen auch später ergänzen."
    : `${count} Punkte sind noch offen – Sie können diese auch später ergänzen.`;
}
