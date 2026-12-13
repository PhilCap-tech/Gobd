/**
 * Admin-Modus prefill-module-sichtbar (POST /api/admin/czichos).
 * Nach dem Vorausfüll-Import liegen Werte in Modulen, die noch auf „Später ausfüllen“
 * (offen) stehen. Deren Fragen sind ausgeblendet (modulMatches verlangt Status „tool“),
 * deshalb fehlen die Vorschläge im Fragebogen und im Zähler.
 * Dieser Schritt stellt jedes Modul, das Werte enthält, von offen auf „tool“.
 * Modul 8 und jedes Modul mit Status extern, nicht vorhanden oder tool bleiben unverändert,
 * ebenso alle Antworten. Reine Logik, ohne Store.
 */
import { moduleQuestionIds } from "@/lib/czichos-visibility";
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import { MODULE } from "@/lib/module/katalog";
import { effectiveModulStatus, modulZustand } from "@/lib/module/status";
import type { IntakeAnswers } from "@/lib/types";

export const PREFILL_SICHTBAR_MODE = "prefill-module-sichtbar";

export type PrefillSichtbarZeile = {
  modul: string;
  /** Gespeicherter Status, "(leer)" wenn keiner gesetzt ist. */
  from: string;
  /** Wirksamer Status vorher (leer = abgeleitet). */
  wirksamVorher: string;
  to: string;
  /** Nicht leere Antwortfelder des Moduls. */
  werte: number;
  /** Davon offene importierte Vorschläge (vorschlagQuelle "import"). */
  importVorschlaege: number;
  aendern: boolean;
  grund: string;
};

export type PrefillSichtbarPlan = {
  module: PrefillSichtbarZeile[];
  modulesToTool: string[];
  nextDraft: IntakeDraft | null;
};

function nonEmpty(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.some((item) => nonEmpty(item));
  if (value && typeof value === "object") return Object.values(value as Record<string, unknown>).some((item) => nonEmpty(item));
  return value != null && value !== false;
}

type Entry = {
  values?: Record<string, unknown>;
  vorschlag?: Record<string, unknown>;
  vorschlagOk?: string[];
  vorschlagQuelle?: Record<string, unknown>;
};

function moduleCounts(answers: IntakeAnswers, modul: (typeof MODULE)[number]) {
  const katalog = (answers.katalog ?? {}) as Record<string, Entry | undefined>;
  let werte = 0;
  let importVorschlaege = 0;
  for (const qid of moduleQuestionIds(modul)) {
    const entry = katalog[qid];
    if (!entry) continue;
    for (const v of Object.values(entry.values ?? {})) if (nonEmpty(v)) werte += 1;
    const ok = new Set(entry.vorschlagOk ?? []);
    for (const [key, quelle] of Object.entries(entry.vorschlagQuelle ?? {})) {
      if (quelle !== "import" || ok.has(key)) continue;
      if (!nonEmpty(entry.values?.[key])) continue;
      if (JSON.stringify(entry.vorschlag?.[key]) !== JSON.stringify(entry.values?.[key])) continue;
      importVorschlaege += 1;
    }
  }
  return { werte, importVorschlaege };
}

export function planPrefillModuleSichtbar(draft: IntakeDraft): PrefillSichtbarPlan {
  const answers = draft.answers;
  const zustand = modulZustand(answers);
  const status = { ...zustand.status };
  const rows: PrefillSichtbarZeile[] = [];
  const modulesToTool: string[] = [];
  for (const modul of MODULE) {
    const stored = zustand.status[modul.id]?.status ?? "";
    const wirksam = effectiveModulStatus(answers, modul.id).status;
    const { werte, importVorschlaege } = moduleCounts(answers, modul);
    let aendern = false;
    let grund = "";
    if (modul.id === "m08") grund = "m08_bleibt";
    else if (wirksam === "extern") grund = "extern_bleibt";
    else if (wirksam !== "offen") grund = "status_" + wirksam;
    else if (werte === 0) grund = "keine_werte";
    else {
      aendern = true;
      grund = "offen_mit_werten";
      const prev = status[modul.id] ?? effectiveModulStatus(answers, modul.id);
      status[modul.id] = { ...prev, status: "tool" };
      modulesToTool.push(modul.id);
    }
    rows.push({
      modul: modul.id,
      from: stored || "(leer)",
      wirksamVorher: wirksam,
      to: aendern ? "tool" : stored || "(leer)",
      werte,
      importVorschlaege,
      aendern,
      grund,
    });
  }
  if (!modulesToTool.length) return { module: rows, modulesToTool, nextDraft: null };
  const nextAnswers: IntakeAnswers = { ...answers, module: { ...zustand, status } };
  const nextDraft: IntakeDraft = { ...draft, answers: nextAnswers, revision: (Number(draft.revision) || 0) + 1 };
  return { module: rows, modulesToTool, nextDraft };
}
