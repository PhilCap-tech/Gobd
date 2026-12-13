/**
 * Sprung in ein Modul (aus dem Konto oder über ?schritt= / ?modul=).
 * Die Fragen eines Moduls gibt es nur bei Status „Im Tool beschreiben“. Wer ein
 * Modul gezielt öffnet, das auf „Später ausfüllen“, „nicht vorhanden“ oder
 * „bestehende Dokumentation“ steht, bekommt trotzdem seine Fragen: das Öffnen
 * stellt den Status auf „Im Tool beschreiben“. Begründung, Verweis, Link und
 * hochgeladene Datei bleiben im Eintrag erhalten, es geht nichts verloren.
 * Reine Logik, kein Store, kein Netz.
 */
import { CATALOG_STEPS, catalogStepApplies, MODUL_UEBERSICHT_STEP_ID } from "@/lib/intake-catalog";
import { MODULE } from "@/lib/module/katalog";
import { CHECK_FRAGEN, effectiveModulStatus, isGesamt, setCheckAntwort, setModulEintrag } from "@/lib/module/status";
import type { CheckKey, ModulStatus } from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export type ModulSprung = {
  answers: IntakeAnswers;
  /** Index in CATALOG_STEPS oder null, wenn die Anfrage kein Modul betrifft oder nichts sichtbar wird. */
  step: number | null;
  /** Was das Öffnen geändert hat: Modulstatus und/oder Betriebs-Check-Antworten „Nein“. */
  geoeffnet: { modul: string; von: ModulStatus; checks: CheckKey[] } | null;
};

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
  const eintrag = effectiveModulStatus(answers, id);
  let next = answers;
  let geaendert = false;
  if (eintrag.status !== "tool") {
    next = setModulEintrag(answers, id, { ...eintrag, status: "tool" });
    geaendert = true;
  }
  // Fragen mit Betriebs-Check-Bedingung („Personal“ = Nein) blenden sich trotz Status aus.
  // Dann steht die Antwort danach auf „Weiß ich nicht“, damit die Fragen sichtbar werden.
  const checks: CheckKey[] = [];
  if (firstModulStepIndex(next, id) === null) {
    const keys = new Set<CheckKey>();
    for (const step of CATALOG_STEPS) {
      if (step.id !== `step-M${id.slice(1)}` && !step.when?.modul?.includes(id)) continue;
      for (const question of step.questions) if (question.when?.teil) keys.add(question.when.teil);
    }
    for (const key of keys) {
      if (next.module?.check?.[key] === "nein") {
        next = setCheckAntwort(next, key, "unbekannt");
        checks.push(key);
      }
    }
  }
  // Ein angefragter Schritt dieses Moduls (z. B. „Weiter ausfüllen“ an der letzten Stelle) bleibt gewählt.
  const wanted = stepId ? CATALOG_STEPS.findIndex((item) => item.id === stepId) : -1;
  const step =
    wanted >= 0 && catalogStepApplies(CATALOG_STEPS[wanted], next) ? wanted : firstModulStepIndex(next, id);
  if (step === null) return { ...none, step: null };
  const geoeffnet = geaendert || checks.length ? { modul: id, von: eintrag.status, checks } : null;
  return { answers: next, step, geoeffnet };
}

/** Hinweis nach dem Öffnen eines Moduls mit anderem Status. Sie-Form, ohne Rechtsaussage. */
export function modulSprungHinweis(geoeffnet: ModulSprung["geoeffnet"]): string {
  if (!geoeffnet) return "";
  const parts: string[] = [];
  if (geoeffnet.von === "extern") {
    parts.push(
      "Dieses Modul war auf „bestehende Dokumentation“ gestellt. Zum Ausfüllen steht es jetzt auf „Im Tool beschreiben“. Verweis, Link und hochgeladene Datei bleiben gespeichert.",
    );
  } else if (geoeffnet.von === "nicht_vorhanden") {
    parts.push(
      "Dieses Modul war auf „nicht vorhanden“ gestellt. Zum Ausfüllen steht es jetzt auf „Im Tool beschreiben“. Ihre Begründung bleibt gespeichert.",
    );
  }
  for (const key of geoeffnet.checks) {
    const label = CHECK_FRAGEN.find((item) => item.key === key)?.label ?? key;
    parts.push(
      `Ihre Antwort im Betriebs-Check zu „${label}“ war „Nein“ und steht jetzt auf „Weiß ich nicht“, damit die Fragen sichtbar sind.`,
    );
  }
  if (!parts.length) return "";
  return `${parts.join(" ")} In der Modulübersicht können Sie beides wieder ändern.`;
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
  return { ...opened, step: null };
}
