/**
 * Vorausfüll-Import (Admin): setzt nur leere Antwortfelder.
 * `belegt` wird als bestätigt gespeichert, `vorschlag` als offener Vorschlag
 * (siehe vorschlag-status.ts). Vorhandene Kundenantworten werden nie überschrieben.
 * Reine Logik, ohne Store. Die Feld-ID hat die Form `FrageId.feldSchlüssel`, z. B. `A01.rechtsform`.
 */
import { CATALOG_STEPS, catalogState, type CatalogField } from "@/lib/intake-catalog";
import type { IntakeAnswers } from "@/lib/types";

export const PREFILL_MAX_EINTRAEGE = 400;

export type PrefillStatus = "vorschlag" | "belegt";

export type PrefillDiff = {
  gesetzt: { feldId: string; status: PrefillStatus }[];
  uebersprungen: { feldId: string; grund: "schon_belegt" | "bewusst_geleert" | "doppelt" }[];
  unbekannt: { feldId: string; grund: "feld_unbekannt" | "wert_ungueltig" | "status_ungueltig" | "typ_nicht_unterstuetzt" }[];
};

const FIELDS = new Map<string, CatalogField>();
for (const step of CATALOG_STEPS) {
  for (const question of step.questions) {
    for (const field of question.fields) {
      const id = `${question.id}.${field.key}`;
      if (!FIELDS.has(id)) FIELDS.set(id, field);
    }
  }
}

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= 4000;

function leer(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.every((item) => leer(item));
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).every((item) => leer(item));
  return false;
}

/** Wert passt zum Feldtyp; sonst null. */
function checkedValue(field: CatalogField, wert: unknown): string | string[] | null {
  const options = field.options?.length ? field.options : null;
  const list = (value: unknown): string[] | null =>
    Array.isArray(value) && value.length > 0 && value.length <= 50 && value.every(isText) ? value.map((item) => item.trim()) : null;
  switch (field.type) {
    case "text":
    case "textarea":
    case "date":
      return isText(wert) ? wert.trim() : null;
    case "enum":
      return isText(wert) && (!options || options.includes(wert.trim())) ? wert.trim() : null;
    case "multi": {
      const items = list(wert);
      return items && (!options || items.every((item) => options.includes(item))) ? items : null;
    }
    case "multi_or_text":
      return isText(wert) ? wert.trim() : list(wert);
    default:
      return null;
  }
}

/** Rechnet den Import auf eine Kopie der Antworten. Schreibt nichts. */
export function planPrefillImport(
  answers: IntakeAnswers,
  entries: readonly unknown[],
): { next: IntakeAnswers; diff: PrefillDiff } {
  const diff: PrefillDiff = { gesetzt: [], uebersprungen: [], unbekannt: [] };
  const state = catalogState(answers);
  const katalog = { ...state };
  const touched = new Set<string>();
  for (const raw of entries) {
    const entry = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    const feldId = typeof entry.feldId === "string" ? entry.feldId.trim() : "";
    const field = FIELDS.get(feldId);
    const label = feldId.slice(0, 80);
    if (!field) {
      diff.unbekannt.push({ feldId: label, grund: "feld_unbekannt" });
      continue;
    }
    if (entry.status !== "vorschlag" && entry.status !== "belegt") {
      diff.unbekannt.push({ feldId, grund: "status_ungueltig" });
      continue;
    }
    if (field.type === "boolean" || field.type === "repeat") {
      diff.unbekannt.push({ feldId, grund: "typ_nicht_unterstuetzt" });
      continue;
    }
    const wert = checkedValue(field, entry.wert);
    if (wert == null) {
      diff.unbekannt.push({ feldId, grund: "wert_ungueltig" });
      continue;
    }
    if (touched.has(feldId)) {
      diff.uebersprungen.push({ feldId, grund: "doppelt" });
      continue;
    }
    const [questionId, key] = [feldId.slice(0, feldId.indexOf(".")), field.key];
    const current = katalog[questionId] ?? {};
    if (!leer(current.values?.[key])) {
      diff.uebersprungen.push({ feldId, grund: "schon_belegt" });
      continue;
    }
    if (current.cleared?.includes(key)) {
      diff.uebersprungen.push({ feldId, grund: "bewusst_geleert" });
      continue;
    }
    touched.add(feldId);
    const next = { ...current, values: { ...(current.values ?? {}), [key]: wert } };
    const ok = (current.vorschlagOk ?? []).filter((item) => item !== key);
    if (entry.status === "vorschlag") {
      next.vorschlag = { ...(current.vorschlag ?? {}), [key]: wert };
      // Quellmarkierung: nur importierte Vorschläge werden markiert, gezählt und sperren.
      next.vorschlagQuelle = { ...(current.vorschlagQuelle ?? {}), [key]: "import" };
    } else if (current.vorschlag && key in current.vorschlag) {
      // Belegt: ein alter Vorschlag an diesem Feld gilt damit als bestätigt.
      ok.push(key);
    }
    if (ok.length) next.vorschlagOk = ok;
    else delete next.vorschlagOk;
    katalog[questionId] = next;
    diff.gesetzt.push({ feldId, status: entry.status });
  }
  return { next: diff.gesetzt.length ? { ...answers, katalog } : answers, diff };
}
