/**
 * „Angaben prüfen und absenden“: Liste der offenen Punkte mit direktem Einstieg
 * sowie Prioritäts- und Zuständigkeits-Führung (Paket E — Kernfragen zuerst).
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

export type OpenItemPriority = "kern" | "weitere" | "spaeter";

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

/** Kernmodule als Grundlage für den ersten nutzbaren Entwurf. */
export const KERN_MODULE_IDS = new Set<string>(["m01", "m09", "m15", "m17"]);

/** Module mit typischer Zuarbeit (Steuerberatung, IT, Lohn) oder laufender Pflege. */
export const SPAETER_MODULE_IDS = new Set<string>([
  "m12",
  "m18",
  "m19",
  "m21",
  "m22",
  "m23",
  "m24",
]);

export const OPEN_ITEM_PRIORITIES: readonly OpenItemPriority[] = ["kern", "weitere", "spaeter"];

export type PriorityMeta = {
  id: OpenItemPriority;
  title: string;
  subtitle: string;
  badge: string;
};

export const OPEN_ITEM_PRIORITY_META: Record<OpenItemPriority, PriorityMeta> = {
  kern: {
    id: "kern",
    title: "Kernfragen zuerst",
    subtitle: "Grundlagen für Ihren ersten nutzbaren Entwurf (Unternehmen, Buchführung, Archivierung, Systeme).",
    badge: "Kernfrage",
  },
  weitere: {
    id: "weitere",
    title: "Weitere eigene Angaben",
    subtitle: "Laufende Abläufe im Betrieb (Verkauf, Einkauf, Belege, Zahlungen, Kontrollen).",
    badge: "Eigene Angabe",
  },
  spaeter: {
    id: "spaeter",
    title: "Zuarbeit & später erledigen",
    subtitle: "Punkte für Steuerberatung, IT, Lohnabrechnung oder zurückgestellte Module — diese können Sie später ergänzen.",
    badge: "Zuarbeit / später",
  },
};

export const EARLY_DRAFT_HINT =
  "Sie können bereits jetzt einen ersten nutzbaren Entwurf erstellen, auch wenn noch Detailpunkte offen sind. Was offen bleibt, erscheint in der Liste offener Punkte in Ihrer PDF und lässt sich jederzeit ergänzen.";

export function priorityForModuleId(modulId: string | null | undefined): OpenItemPriority {
  if (modulId && KERN_MODULE_IDS.has(modulId)) return "kern";
  if (modulId && SPAETER_MODULE_IDS.has(modulId)) return "spaeter";
  return "weitere";
}

export function openItemModuleId(item: ReviewOpenItem): string | null {
  if (item.kind === "spaeter") return item.id;
  return CATALOG_STEPS[item.stepIndex]?.when?.modul?.[0] ?? null;
}

export function openItemPriority(item: ReviewOpenItem): OpenItemPriority {
  if (item.kind === "spaeter") return "spaeter";
  return priorityForModuleId(openItemModuleId(item));
}

export function openItemResponsibility(item: ReviewOpenItem): string {
  if (item.kind === "spaeter") return "Zurückgestelltes Modul";
  const mod = openItemModuleId(item);
  if (mod === "m12") return "Lohnabrechnung / Steuerberatung";
  if (mod === "m18" || mod === "m19" || mod === "m23") return "IT / Administration";
  if (mod === "m21") return "Steuerberatung / Dienstleister";
  if (mod === "m22") return "Steuerberatung / IT";
  if (mod === "m24") return "Laufende Pflege";
  if (mod && KERN_MODULE_IDS.has(mod)) return "Kernangabe";
  return "Eigene Angabe";
}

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

export type OpenItemPrioritySection = {
  priority: OpenItemPriority;
  meta: PriorityMeta;
  items: ReviewOpenItem[];
  groups: OpenItemGroup[];
};

/**
 * Gruppiert die offenen Punkte nach Priorität & Zuständigkeit (Kernfragen → Weitere → Zuarbeit/später).
 * Summe der Einträge ist exakt identisch mit `items.length`.
 */
export function groupOpenItemsByPriority(items: readonly ReviewOpenItem[]): OpenItemPrioritySection[] {
  const buckets: Record<OpenItemPriority, ReviewOpenItem[]> = {
    kern: [],
    weitere: [],
    spaeter: [],
  };
  for (const item of items) {
    buckets[openItemPriority(item)].push(item);
  }
  return OPEN_ITEM_PRIORITIES.map((priority) => ({
    priority,
    meta: OPEN_ITEM_PRIORITY_META[priority],
    items: buckets[priority],
    groups: groupOpenItems(buckets[priority]),
  }));
}

/** Nächster sinnvoller offener Punkt: Kernfragen zuerst, dann weitere, dann Zuarbeit/später. */
export function nextOpenItem(items: readonly ReviewOpenItem[]): ReviewOpenItem | null {
  for (const priority of OPEN_ITEM_PRIORITIES) {
    const match = items.find((item) => openItemPriority(item) === priority);
    if (match) return match;
  }
  return null;
}

export type PriorityBucketProgress = {
  priority: OpenItemPriority;
  total: number;
  done: number;
  open: number;
};

export type OpenItemsProgress = {
  totalQuestions: number;
  doneQuestions: number;
  openTotal: number;
  byPriority: Record<OpenItemPriority, PriorityBucketProgress>;
  restDone: number;
  restOpen: number;
  restTotal: number;
  nextItem: ReviewOpenItem | null;
  canCreateDraft: boolean;
};

/**
 * Fortschritt nach Priorität & Zuständigkeit auf Basis exakt derselben Sichtbarkeits-
 * und Offen-Logik wie `reviewOpenItems(answers)`.
 * Garantiert: `byPriority.kern.open + byPriority.weitere.open + byPriority.spaeter.open === reviewOpenItems(answers).length`.
 */
export function openItemsProgress(answers: IntakeAnswers): OpenItemsProgress {
  const openItems = reviewOpenItems(answers);
  const openCounts: Record<OpenItemPriority, number> = { kern: 0, weitere: 0, spaeter: 0 };
  for (const item of openItems) openCounts[openItemPriority(item)] += 1;

  const totalCounts: Record<OpenItemPriority, number> = { kern: 0, weitere: 0, spaeter: 0 };
  if (reviewUsesCatalog(answers)) {
    const seen = new Set<string>();
    CATALOG_STEPS.forEach((step, stepIndex) => {
      if (step.id === BETRIEBS_CHECK_STEP_ID || step.id === MODUL_UEBERSICHT_STEP_ID) return;
      const mod = step.when?.modul?.[0] ?? null;
      const prio = priorityForModuleId(mod);
      for (const question of visibleCatalogQuestions(stepIndex, answers)) {
        if (seen.has(question.id)) continue;
        seen.add(question.id);
        totalCounts[prio] += 1;
      }
    });
    for (const item of openItems) {
      if (item.kind === "spaeter") totalCounts.spaeter += 1;
    }
  }

  const bucket = (priority: OpenItemPriority): PriorityBucketProgress => {
    const open = openCounts[priority];
    const total = Math.max(totalCounts[priority], open);
    return { priority, total, done: Math.max(0, total - open), open };
  };

  const byPriority: Record<OpenItemPriority, PriorityBucketProgress> = {
    kern: bucket("kern"),
    weitere: bucket("weitere"),
    spaeter: bucket("spaeter"),
  };

  const restDone = byPriority.weitere.done + byPriority.spaeter.done;
  const restOpen = byPriority.weitere.open + byPriority.spaeter.open;
  const restTotal = byPriority.weitere.total + byPriority.spaeter.total;
  const totalQuestions = byPriority.kern.total + restTotal;
  const doneQuestions = byPriority.kern.done + restDone;

  return {
    totalQuestions,
    doneQuestions,
    openTotal: openItems.length,
    byPriority,
    restDone,
    restOpen,
    restTotal,
    nextItem: nextOpenItem(openItems),
    canCreateDraft: reviewUsesCatalog(answers),
  };
}

export function openItemsHeading(count: number): string {
  if (count === 0) return "Keine offenen Punkte";
  // Keine Sperre: offene Punkte dürfen später ergänzt werden (Tester-Recheck 14.12.2026).
  return count === 1
    ? "1 Punkt ist noch offen – Sie können diesen auch später ergänzen."
    : `${count} Punkte sind noch offen – Sie können diese auch später ergänzen.`;
}
