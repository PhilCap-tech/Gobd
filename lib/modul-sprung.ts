/**
 * Sprung in ein Modul (aus dem Konto oder über ?schritt= / ?modul=).
 * Die Fragen eines Moduls gibt es nur bei Status „Im Tool beschreiben“. Das Öffnen
 * eines Moduls ändert nie still eine Antwort: Steht das Modul auf „nicht vorhanden“,
 * „bestehende Dokumentation“ oder „Nicht relevant“, bleibt der Status stehen, das Modul
 * zeigt einen Hinweis, und erst ein Klick auf „Im Tool beschreiben“ stellt um
 * (components/modul-ruht-hinweis.tsx). Nur ein Modul auf „Später ausfüllen“ wird beim
 * Öffnen zum Ausfüllen auf „Im Tool beschreiben“ gestellt: das ist der Beginn der Arbeit
 * und es ist keine Antwort, die verloren geht.
 * Reine Logik, kein Store, kein Netz.
 */
import { CATALOG_STEPS, catalogStepApplies, MODUL_UEBERSICHT_STEP_ID } from "@/lib/intake-catalog";
import { MODULE } from "@/lib/module/katalog";
import { betriebsCheckNeinKeys } from "@/lib/betriebs-check-nein";
import { effectiveModulStatus, isGesamt, modulZustand, nichtRelevantGrundFehlt, setModulEintrag } from "@/lib/module/status";
import { nichtRelevantAbwaehlbar } from "@/lib/module/nicht-relevant";
import type { ModulStatus } from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export type ModulSprung = {
  answers: IntakeAnswers;
  /** Index in CATALOG_STEPS oder null, wenn die Anfrage kein Modul betrifft oder nichts sichtbar wird. */
  step: number | null;
  /** Modul, dessen Status beim Öffnen von „Später ausfüllen“ auf „Im Tool beschreiben“ gestellt wurde. */
  geoeffnet: { modul: string; von: ModulStatus } | null;
};

export type RuhenderModulStatus = "nicht_vorhanden" | "extern" | "nicht_relevant";

/**
 * Ausdrücklicher Status, den das Öffnen eines Moduls nicht ändert. „Nicht relevant“ zählt auch ohne Grund
 * (Alteintrag, gilt dann als offen), die Markierung bleibt gespeichert.
 */
export function ruhenderModulStatus(answers: IntakeAnswers, modulId: string): RuhenderModulStatus | null {
  if (!isGesamt(answers) || !modulId) return null;
  // Nur ausdrücklich gesetzte Status. Ein aus dem Betriebs-Check abgeleiteter Status ist keine Modulantwort:
  // „Beginnen“ öffnet das Modul (Prod-Check #438), der Hinweis „Sie haben … Nein angegeben“ bleibt.
  if (!modulZustand(answers).status[modulId]) return null;
  // F4: eine gespeicherte Markierung „Nicht relevant“ bleibt beim Öffnen immer erhalten, auch wenn
  // eine Sperre sie gerade außer Kraft setzt und „vorher“ offen oder nicht gesetzt ist.
  if (modulZustand(answers).status[modulId]?.status === "nicht_relevant" && nichtRelevantAbwaehlbar(modulId)) {
    const effektiv = effectiveModulStatus(answers, modulId).status;
    if (effektiv === "nicht_vorhanden" || effektiv === "extern") return effektiv;
    return "nicht_relevant";
  }
  const status = effectiveModulStatus(answers, modulId).status;
  if (status === "nicht_vorhanden" || status === "extern" || status === "nicht_relevant") return status;
  return nichtRelevantGrundFehlt(answers, modulId) ? "nicht_relevant" : null;
}

/** Module, die ein Schritt abfragt (steps mit `when.modul`). */
export function modulIdsOfStep(stepId: string): string[] {
  return CATALOG_STEPS.find((step) => step.id === stepId)?.when?.modul ?? [];
}

/**
 * Angefragtes Modul: das Modul des Schritts (?schritt=step-M02), ohne Schritt ?modul=m02.
 * Die Modulübersicht (step-MO) mit ?modul= hebt nur die Zeile hervor und öffnet nichts.
 */
export function requestedModulId(stepId?: string, modulId?: string): string {
  if (stepId) {
    return modulIdsOfStep(stepId).find((id) => MODULE.some((item) => item.id === id)) ?? "";
  }
  return modulId && MODULE.some((item) => item.id === modulId) ? modulId : "";
}

/** Erster Schritt des Moduls im Katalog, unabhängig vom Status. Leer, wenn es keinen gibt. */
export function modulStepId(modulId: string): string {
  const exact = `step-M${modulId.slice(1)}`;
  return (
    CATALOG_STEPS.find((step) => step.id === exact)?.id ??
    CATALOG_STEPS.find((step) => step.when?.modul?.includes(modulId))?.id ??
    ""
  );
}

/** Erster Schritt dieses Moduls, den die Angaben sichtbar machen. */
export function firstModulStepIndex(answers: IntakeAnswers, modulId: string): number | null {
  const exact = `step-M${modulId.slice(1)}`;
  const own = CATALOG_STEPS.map((step, index) => ({ step, index })).filter(({ step }) =>
    step.id === exact || step.when?.modul?.includes(modulId),
  );
  const hit = own.find(({ step }) => catalogStepApplies(step, answers));
  return hit ? hit.index : null;
}

/**
 * Öffnet das angefragte Modul. Gibt die (ggf. umgestellten) Angaben und den
 * Zielschritt zurück. Ohne Modulbezug oder für Übersichten bleibt alles wie es ist.
 */
export function openModulSprung(answers: IntakeAnswers, stepId?: string, modulId?: string): ModulSprung {
  const none: ModulSprung = { answers, step: null, geoeffnet: null };
  if (!isGesamt(answers)) return none;
  if (stepId === MODUL_UEBERSICHT_STEP_ID) return none;
  const id = requestedModulId(stepId, modulId);
  if (!id) return none;
  const ruht = ruhenderModulStatus(answers, id);
  if (ruht) {
    // Nichts ändern: das Modul öffnet mit Hinweis, Umstellen ist eine eigene Aktion.
    const wanted = stepId ? CATALOG_STEPS.findIndex((item) => item.id === stepId) : -1;
    const own = wanted >= 0 && modulIdsOfStep(stepId ?? "").includes(id) ? wanted : CATALOG_STEPS.findIndex((item) => item.id === modulStepId(id));
    return { answers, step: own >= 0 ? own : null, geoeffnet: null };
  }
  const eintrag = effectiveModulStatus(answers, id);
  let next = answers;
  let geaendert = false;
  if (eintrag.status !== "tool") {
    next = setModulEintrag(answers, id, { ...eintrag, status: "tool" });
    geaendert = true;
  }
  // Ein angefragter Schritt dieses Moduls (z. B. „Weiter ausfüllen“ an der letzten Stelle) bleibt gewählt.
  const wanted = stepId ? CATALOG_STEPS.findIndex((item) => item.id === stepId) : -1;
  const step =
    wanted >= 0 && catalogStepApplies(CATALOG_STEPS[wanted], next) ? wanted : firstModulStepIndex(next, id);
  // Kein Schritt des Moduls sichtbar (z. B. Betriebs-Check „Nein“): nichts ändern, bisheriges Verhalten.
  if (step === null) return { ...none, step: null };
  const geoeffnet = geaendert ? { modul: id, von: eintrag.status } : null;
  return { answers: next, step, geoeffnet };
}

/**
 * Zielschritt einer Anfrage (?schritt=, ?modul=): zuerst das Modul öffnen, sonst
 * der angefragte Katalog-Schritt, falls er sichtbar ist. step === null heißt:
 * keine Anfrage, der gespeicherte Stand gilt.
 */
export function requestedStep(answers: IntakeAnswers, stepId?: string, modulId?: string): ModulSprung {
  const opened = openModulSprung(answers, stepId, modulId);
  if (opened.step !== null) return opened;
  const index = stepId ? CATALOG_STEPS.findIndex((step) => step.id === stepId) : -1;
  if (index >= 0 && catalogStepApplies(CATALOG_STEPS[index], answers)) return { ...opened, step: index };
  // Modul, dessen Fragen wegen „Nein“ im Betriebs-Check ausgeblendet sind: gezielt geöffnet zeigen,
  // ohne die Antwort zu ändern. Der Hinweis im Modul bietet „Antwort ändern“ an.
  const modul = index >= 0 ? CATALOG_STEPS[index].when?.modul?.[0] ?? "" : "";
  if (modul && betriebsCheckNeinKeys(answers, modul).length > 0) return { ...opened, step: index };
  return { ...opened, step: null };
}
