/**
 * Nachbesserung der Modulsichtbarkeit für genau eine Firma (Dezember 2026).
 * Reine Logik ohne Speicherzugriff. Setzt Modulstatus „offen“/leer auf „tool“,
 * wenn das Modul übernommene Werte hat, und überträgt KA01 `art` nach
 * `kassenart`, wenn `kassenart` leer ist. m08 und alle Katalog-Status bleiben.
 */
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import { MODULE, modulFragen } from "@/lib/module/katalog";
import { canonicalJson, isEmptyValue, maskValue, mergeEmptyOnly, sha256, type MergeReport } from "@/lib/czichos-case";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);

export const VISIBILITY_MARKER = "module-visibility-applied.json";
/** Backup des Apply vom 12.12.2026 (Blob-Pfad, keine Kundendaten). */
export const PREVIOUS_APPLY_BACKUP = "gobd/backups/czichos-2026-12/2026-12-12T09-05-55-857Z-apply";
const NEVER_TOUCH = new Set(["m08"]);

export function moduleQuestionIds(modul: (typeof MODULE)[number]): string[] {
  return [...new Set([...modulFragen(modul).map((q) => q.id), ...modul.catalogIds])];
}

function answersOf(draft: IntakeDraft | null): Obj {
  return draft && isObj(draft.answers) ? (draft.answers as Obj) : {};
}

function katalogOf(draft: IntakeDraft | null): Obj {
  const k = answersOf(draft).katalog;
  return isObj(k) ? k : {};
}

function valuesOf(draft: IntakeDraft | null, qid: string): Obj {
  const entry = katalogOf(draft)[qid];
  return isObj(entry) && isObj(entry.values) ? entry.values : {};
}

function storedModuleStatus(draft: IntakeDraft | null): Record<string, string> {
  const module = answersOf(draft).module;
  const status = isObj(module) && isObj(module.status) ? module.status : {};
  const out: Record<string, string> = {};
  for (const m of MODULE) {
    const entry = status[m.id];
    out[m.id] = isObj(entry) && typeof entry.status === "string" ? entry.status : "";
  }
  return out;
}

function nonEmpty(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.some((item) => !isEmptyValue(item));
  if (isObj(value)) return Object.values(value).some((item) => !isEmptyValue(item));
  return !isEmptyValue(value);
}

export type VisibilityRule = "merge-filled" | "any-non-empty";

export type VisibilityPlan = {
  ok: boolean;
  problems: string[];
  rule: VisibilityRule;
  /** Fragen-IDs mit übernommenem bzw. vorhandenem Wert, je nach Regel. */
  valueQuestions: string[];
  statusBefore: Record<string, string>;
  statusAfter: Record<string, string>;
  modulesToTool: string[];
  copyKassenart: boolean;
  nextDraft: IntakeDraft | null;
  planHash: string;
};

/**
 * Fragen, deren Werte im früheren Merge aus goldmail kamen: derselbe Merge
 * (nur leere Felder) zwischen dem fibu-Entwurf vor dem Merge und goldmail.
 */
export function mergedQuestionIds(ownerBefore: IntakeDraft, goldmail: IntakeDraft): string[] {
  const report: MergeReport = { filled: [], skippedUpload: [], skippedIdentity: [], conflicts: [], skippedStatus: [], skippedRef: [] };
  mergeEmptyOnly(answersOf(ownerBefore), answersOf(goldmail), "answers", report);
  const ids = new Set<string>();
  for (const f of report.filled) {
    const m = /^answers\.katalog\.([^.]+)\.values\./.exec(f.path);
    if (m) ids.add(m[1]!);
  }
  return [...ids].sort();
}

function questionsWithValues(draft: IntakeDraft): string[] {
  return Object.keys(katalogOf(draft))
    .filter((qid) => Object.values(valuesOf(draft, qid)).some(nonEmpty))
    .sort();
}

export function buildVisibilityPlan(input: {
  target: IntakeDraft | null;
  targetKey: string;
  entityIds: string[];
  ownerBefore: IntakeDraft | null;
  goldmail: IntakeDraft | null;
  alreadyApplied: boolean;
}): VisibilityPlan {
  const problems: string[] = [];
  const { target } = input;
  if (input.entityIds.length !== 1) problems.push(input.entityIds.length === 0 ? "owner_entity_missing" : "owner_has_multiple_entities");
  if (!target) problems.push("target_draft_missing");
  if (target && target.draftKey !== input.targetKey) problems.push("target_draft_key");
  if (input.alreadyApplied) problems.push("already_applied");

  const rule: VisibilityRule = input.ownerBefore && input.goldmail ? "merge-filled" : "any-non-empty";
  const valueQuestions =
    rule === "merge-filled" ? mergedQuestionIds(input.ownerBefore!, input.goldmail!) : target ? questionsWithValues(target) : [];
  const valued = new Set(valueQuestions);

  const statusBefore = storedModuleStatus(target);
  const statusAfter = { ...statusBefore };
  const modulesToTool: string[] = [];
  if (target) {
    for (const modul of MODULE) {
      if (NEVER_TOUCH.has(modul.id)) continue;
      const stored = statusBefore[modul.id] ?? "";
      if (stored !== "" && stored !== "offen") continue;
      if (!moduleQuestionIds(modul).some((qid) => valued.has(qid))) continue;
      modulesToTool.push(modul.id);
      statusAfter[modul.id] = "tool";
    }
  }

  const ka = valuesOf(target, "KA01");
  const copyKassenart = Boolean(target) && !nonEmpty(ka.kassenart) && nonEmpty(ka.art);

  let nextDraft: IntakeDraft | null = null;
  if (target && (modulesToTool.length > 0 || copyKassenart)) {
    const answers = JSON.parse(JSON.stringify(answersOf(target))) as Obj;
    const module = isObj(answers.module) ? answers.module : { version: 1, check: {}, status: {} };
    const status = isObj(module.status) ? module.status : {};
    for (const id of modulesToTool) {
      const prev = isObj(status[id]) ? status[id] : {};
      status[id] = { ...prev, status: "tool" };
    }
    module.status = status;
    answers.module = module;
    if (copyKassenart) {
      const katalog = isObj(answers.katalog) ? answers.katalog : {};
      const entry = isObj(katalog.KA01) ? katalog.KA01 : {};
      const values = isObj(entry.values) ? entry.values : {};
      values.kassenart = values.art;
      entry.values = values;
      katalog.KA01 = entry;
      answers.katalog = katalog;
    }
    nextDraft = {
      ...target,
      answers: answers as IntakeDraft["answers"],
      revision: (Number(target.revision) || 0) + 1,
    };
  }
  if (target && !nextDraft && problems.length === 0) problems.push("nothing_to_change");

  const planHash = sha256(
    canonicalJson({
      v: "module-visibility-1",
      targetKey: input.targetKey,
      targetSha: target ? sha256(canonicalJson(target)) : null,
      rule,
      modulesToTool,
      copyKassenart,
      next: nextDraft ? sha256(canonicalJson(nextDraft)) : null,
    }),
  );
  return {
    ok: problems.length === 0,
    problems,
    rule,
    valueQuestions,
    statusBefore,
    statusAfter,
    modulesToTool,
    copyKassenart,
    nextDraft,
    planHash,
  };
}

function presence(draft: IntakeDraft | null, qid: string, key: string) {
  const v = valuesOf(draft, qid)[key];
  const present = nonEmpty(v);
  return { present, length: typeof v === "string" ? v.length : present ? JSON.stringify(v).length : 0, masked: present ? maskValue(v) : "" };
}

/** Bericht ohne Klartext: nur vorhanden/Länge und Statuswerte. */
export function visibilityDiff(plan: VisibilityPlan, target: IntakeDraft | null, before: Record<string, string> | null) {
  return {
    rule: plan.rule,
    valueQuestions: plan.valueQuestions,
    fields: {
      "AF01.values.ablauf": presence(target, "AF01", "ablauf"),
      "WW01.values.system": presence(target, "WW01", "system"),
      "KA01.values.system": presence(target, "KA01", "system"),
      "KA01.values.kassenart": presence(target, "KA01", "kassenart"),
      "KA01.values.art": presence(target, "KA01", "art"),
    },
    moduleStatus: MODULE.map((m) => ({
      modul: m.id,
      before: plan.statusBefore[m.id] || "(leer)",
      after: plan.statusAfter[m.id] || "(leer)",
      beforeMerge: before ? before[m.id] || "(leer)" : "not found",
    })),
    modulesToTool: plan.modulesToTool,
    copyKassenart: plan.copyKassenart,
    revisionAfter: plan.nextDraft?.revision ?? null,
  };
}

export function moduleStatusOf(draft: IntakeDraft | null): Record<string, string> | null {
  return draft ? storedModuleStatus(draft) : null;
}

export const M08_MARKER = "module-visibility-m08-applied.json";

export type M08Plan = {
  ok: boolean;
  problems: string[];
  statusBefore: string;
  statusAfter: string;
  ka01HasValue: boolean;
  nextDraft: IntakeDraft | null;
  planHash: string;
};

/** m08 von „offen“ auf „tool“, nur wenn KA01 mindestens einen Wert hat. Sonst nichts. */
export function buildM08Plan(input: {
  target: IntakeDraft | null;
  targetKey: string;
  entityIds: string[];
  alreadyApplied: boolean;
}): M08Plan {
  const problems: string[] = [];
  const { target } = input;
  if (input.entityIds.length !== 1) problems.push(input.entityIds.length === 0 ? "owner_entity_missing" : "owner_has_multiple_entities");
  if (!target) problems.push("target_draft_missing");
  if (target && target.draftKey !== input.targetKey) problems.push("target_draft_key");
  if (input.alreadyApplied) problems.push("already_applied");

  const statusBefore = storedModuleStatus(target).m08 ?? "";
  const ka01HasValue = Object.values(valuesOf(target, "KA01")).some(nonEmpty);
  let change = false;
  if (target) {
    if (statusBefore !== "offen") problems.push("m08_status_not_offen");
    if (!ka01HasValue) problems.push("ka01_empty");
    change = statusBefore === "offen" && ka01HasValue;
  }

  let nextDraft: IntakeDraft | null = null;
  if (target && change) {
    const answers = JSON.parse(JSON.stringify(answersOf(target))) as Obj;
    const module = answers.module as Obj;
    const status = module.status as Obj;
    const prev = isObj(status.m08) ? status.m08 : {};
    status.m08 = { ...prev, status: "tool" };
    nextDraft = { ...target, answers: answers as IntakeDraft["answers"], revision: (Number(target.revision) || 0) + 1 };
  }
  const statusAfter = change ? "tool" : statusBefore;
  const planHash = sha256(
    canonicalJson({
      v: "module-visibility-m08-1",
      targetKey: input.targetKey,
      targetSha: target ? sha256(canonicalJson(target)) : null,
      change,
      next: nextDraft ? sha256(canonicalJson(nextDraft)) : null,
    }),
  );
  return { ok: problems.length === 0, problems, statusBefore, statusAfter, ka01HasValue, nextDraft, planHash };
}

export function m08Diff(plan: M08Plan, target: IntakeDraft | null) {
  return {
    m08: { before: plan.statusBefore || "(leer)", after: plan.statusAfter || "(leer)" },
    fields: {
      "KA01.values.kassenart": presence(target, "KA01", "kassenart"),
      "KA01.values.system": presence(target, "KA01", "system"),
    },
    ka01HasValue: plan.ka01HasValue,
    revisionAfter: plan.nextDraft?.revision ?? null,
  };
}
