/**
 * Betriebs-Check-Antworten „Nein“, wegen derer in einem Modul Fragen ausgeblendet sind
 * (CoS 13.12. 12:45). Ganzes Modul: abgeleiteter Status „nicht vorhanden“ aus lauter „Nein“.
 * Teil eines Moduls (Modul 12 Personal/Zeiterfassung, Modul 13 Online/Retouren,
 * Zahlungsdienstleister): die Teil-Antwort steht auf „Nein“, das Modul selbst ist sichtbar.
 * Ein ausdrücklich gesetzter Modulstatus zählt nicht als Betriebs-Check-Antwort.
 */
import { CATALOG_STEPS } from "@/lib/intake-catalog";
import { MODULE } from "@/lib/module/katalog";
import { derivedModulStatus, effectiveModulStatus, isGesamt, modulZustand } from "@/lib/module/status";
import type { CheckKey } from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export function betriebsCheckNeinKeys(answers: IntakeAnswers, modulId: string): CheckKey[] {
  if (!isGesamt(answers) || !modulId) return [];
  const zustand = modulZustand(answers);
  if (!zustand.status[modulId] && derivedModulStatus(zustand, modulId).status === "nicht_vorhanden") {
    const keys: CheckKey[] =
      modulId === "m13"
        ? ["online", "retouren"]
        : modulId === "m12"
          ? ["personal", "zeiterfassung"]
          : [MODULE.find((m) => m.id === modulId)?.trigger].filter((k): k is CheckKey => Boolean(k));
    return keys.filter((key) => zustand.check[key] === "nein");
  }
  if (effectiveModulStatus(answers, modulId).status !== "tool") return [];
  const out: CheckKey[] = [];
  for (const step of CATALOG_STEPS) {
    if (!step.when?.modul?.includes(modulId)) continue;
    for (const question of step.questions) {
      const teil = question.when?.teil;
      if (teil && zustand.check[teil] === "nein" && !out.includes(teil)) out.push(teil);
    }
  }
  return out;
}

/** Erster Katalogschritt des Moduls, unabhängig vom Status. */
export function ersterModulSchrittId(modulId: string): string {
  const exact = `step-M${modulId.slice(1)}`;
  return (
    CATALOG_STEPS.find((step) => step.id === exact)?.id ??
    CATALOG_STEPS.find((step) => step.when?.modul?.includes(modulId))?.id ??
    ""
  );
}
