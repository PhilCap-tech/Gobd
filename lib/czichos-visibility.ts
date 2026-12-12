/**
 * Nachbesserung der Modulsichtbarkeit für genau eine Firma (Dezember 2026).
 * Reine Logik ohne Speicherzugriff. Setzt Modulstatus „offen“/leer auf „tool“,
 * wenn das Modul übernommene Werte hat, und überträgt KA01 `art` nach
 * `kassenart`, wenn `kassenart` leer ist. m08 und alle Katalog-Status bleiben.
 */
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import { CUSTOMER_UPLOAD_ROUTE, blobPathFromLocator, customerUploadHref, customerUploadOwner, isCustomerUploadPath } from "@/lib/blob-ref";
import { MODULE, modulFragen } from "@/lib/module/katalog";
import { effectiveModulStatus } from "@/lib/module/status";
import { uploadOwnerSegment } from "@/lib/upload-path";
import { CASE_OWNER as CASE_OWNER_EMAIL, canonicalJson, isEmptyValue, maskValue, mergeEmptyOnly, sha256, type MergeReport } from "@/lib/czichos-case";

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


// ---------------------------------------------------------------------------
// Alles Ausgefüllte sichtbar machen (visibility-all)
// ---------------------------------------------------------------------------

export const ALL_MARKER = "visibility-all-applied.json";
export type SourceLabel = "goldmail" | "manfred";

export type AllSource = {
  label: SourceLabel;
  /** Fundort ohne Adresse, nur zur Berichterstattung. */
  location: string;
  raw: string;
  draft: IntakeDraft;
};

export type LocationCheck = { location: string; found: boolean; bytes: number };

/** Blob-Zustand je Fundstelle des Uploads, vom Endpunkt lesend ermittelt. */
export type BlobProbe = { exists: boolean; size: number };

export type UploadDecision = {
  modul: string;
  source: SourceLabel;
  decision: "ref-only" | "copy" | "missing-skip" | "target-has-upload";
  ownerKind: "fibu-email" | "entity" | "other";
  exists: boolean;
  size: number;
  /** Nur bei copy. */
  fromPath: string;
  toPath: string;
  newUploadUrl: string;
};

export type AllConflict = { path: string; source: SourceLabel; targetLength: number; sourceLength: number };

export type AllPlan = {
  ok: boolean;
  problems: string[];
  nextDraft: IntakeDraft | null;
  planHash: string;
  modules: {
    modul: string;
    storedBefore: string;
    effectiveBefore: string;
    effectiveAfterMerge: string;
    storedAfter: string;
    effectiveAfter: string;
    values: number;
    origin: { fibu: number; goldmail: number; manfred: number };
  }[];
  modulesToTool: string[];
  untouchedByRule: { modul: string; status: string; values: number }[];
  filledCount: Record<SourceLabel, number>;
  conflicts: AllConflict[];
  skippedUpload: Record<SourceLabel, string[]>;
  uploads: UploadDecision[];
  copies: { from: string; to: string }[];
};

const META_KEY = /^(changedBy|updatedBy|createdBy|invitedBy)$/;

/** Kopie der Quelle ohne Katalog-Status, ohne Modul-Status und ohne Urheber-Metadaten. */
export function sanitizeSource(value: unknown, path = ""): unknown {
  if (Array.isArray(value)) return value.map((item) => sanitizeSource(item, path));
  if (!isObj(value)) return value;
  const out: Obj = {};
  for (const [key, v] of Object.entries(value)) {
    if (META_KEY.test(key)) continue;
    const sub = path ? `${path}.${key}` : key;
    // answers.katalog.<id>.status und answers.module.status.<m>.status
    if (key === "status" && (/^answers\.katalog\.[^.]+$/.test(path) || /^answers\.module\.status\.[^.]+$/.test(path))) continue;
    out[key] = sanitizeSource(v, sub);
  }
  return out;
}

function getPath(root: unknown, dotted: string): unknown {
  let cur: unknown = root;
  for (const part of dotted.split(".")) {
    if (!isObj(cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function lengthOf(value: unknown): number {
  return typeof value === "string" ? value.length : JSON.stringify(value ?? "").length;
}

/** Pfad der Datei aus „/api/module-upload/file?ref=…“ oder einem Blob-Pfad. */
export function uploadBlobPath(locator: string): string | null {
  const trimmed = locator.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (trimmed.startsWith(CUSTOMER_UPLOAD_ROUTE)) {
    try {
      candidate = new URL(trimmed, "http://local.invalid").searchParams.get("ref") ?? "";
    } catch {
      return null;
    }
  }
  const path = blobPathFromLocator(candidate);
  return path && isCustomerUploadPath(path) ? path : null;
}

function ownerKindOf(path: string, ownerEmail: string, entityId: string): UploadDecision["ownerKind"] {
  const owner = (customerUploadOwner(path) ?? "").toLowerCase();
  if (owner && owner === uploadOwnerSegment(ownerEmail).toLowerCase()) return "fibu-email";
  if (owner && entityId && owner === uploadOwnerSegment(entityId).toLowerCase()) return "entity";
  return "other";
}

const UPLOAD_FIELDS = ["uploadUrl", "uploadName", "uploadAt", "uploadSize", "uploadType"] as const;

function moduleValueLeaves(answers: Obj, modulId: string): string[] {
  const modul = MODULE.find((m) => m.id === modulId);
  if (!modul) return [];
  const katalog = isObj(answers.katalog) ? answers.katalog : {};
  const leaves: string[] = [];
  for (const qid of moduleQuestionIds(modul)) {
    const entry = katalog[qid];
    const values = isObj(entry) && isObj(entry.values) ? entry.values : {};
    for (const [key, v] of Object.entries(values)) if (nonEmpty(v)) leaves.push(`answers.katalog.${qid}.values.${key}`);
  }
  return leaves;
}

export function buildAllPlan(input: {
  target: IntakeDraft | null;
  targetKey: string;
  entityIds: string[];
  sources: AllSource[];
  /** Blob-Zustand je Upload-Pfad der Quellen (aus dem Endpunkt, lesend). */
  probes: Record<string, BlobProbe>;
  alreadyApplied: boolean;
}): AllPlan {
  const problems: string[] = [];
  const { target } = input;
  const entityId = input.entityIds.length === 1 ? input.entityIds[0]! : "";
  if (input.entityIds.length !== 1) problems.push(input.entityIds.length === 0 ? "owner_entity_missing" : "owner_has_multiple_entities");
  if (!target) problems.push("target_draft_missing");
  if (target && target.draftKey !== input.targetKey) problems.push("target_draft_key");
  if (input.alreadyApplied) problems.push("already_applied");
  if (!input.sources.some((src) => src.label === "goldmail")) problems.push("goldmail_draft_missing");

  const empty = (): AllPlan => ({
    ok: false, problems, nextDraft: null, planHash: sha256(canonicalJson({ v: "visibility-all-1", problems })),
    modules: [], modulesToTool: [], untouchedByRule: [], filledCount: { goldmail: 0, manfred: 0 },
    conflicts: [], skippedUpload: { goldmail: [], manfred: [] }, uploads: [], copies: [],
  });
  if (!target) return empty();

  // 1) Zusammenführen: fibu zuerst, dann goldmail, dann manfred. Nur leere Felder werden gefüllt.
  const before = answersOf(target);
  let answers: unknown = JSON.parse(JSON.stringify(before));
  let change: unknown = JSON.parse(JSON.stringify(isObj((target as unknown as Obj).change) ? (target as unknown as Obj).change : {}));
  const filledPaths: Record<SourceLabel, string[]> = { goldmail: [], manfred: [] };
  const skippedUpload: Record<SourceLabel, string[]> = { goldmail: [], manfred: [] };
  const conflicts: AllConflict[] = [];
  const order = [...input.sources].sort((a, b) => (a.label === b.label ? 0 : a.label === "goldmail" ? -1 : 1));
  for (const src of order) {
    const report: MergeReport = { filled: [], skippedUpload: [], skippedIdentity: [], conflicts: [], skippedStatus: [], skippedRef: [] };
    const srcAnswers = sanitizeSource(answersOf(src.draft), "answers");
    const srcChange = sanitizeSource(isObj((src.draft as unknown as Obj).change) ? (src.draft as unknown as Obj).change : {}, "change");
    const answersBefore = answers;
    const changeBefore = change;
    answers = mergeEmptyOnly(answers, srcAnswers, "answers", report);
    change = mergeEmptyOnly(change, srcChange, "change", report);
    for (const f of report.filled) filledPaths[src.label].push(f.path);
    skippedUpload[src.label].push(...report.skippedUpload, ...report.skippedRef);
    for (const path of report.conflicts) {
      const root = path.startsWith("answers.") ? { answers: answersBefore } : { change: changeBefore };
      const srcRoot = path.startsWith("answers.") ? { answers: srcAnswers } : { change: srcChange };
      conflicts.push({ path, source: src.label, targetLength: lengthOf(getPath(root, path)), sourceLength: lengthOf(getPath(srcRoot, path)) });
    }
  }
  const merged = answers as Obj;

  // 2) Uploads je Modul: nur der Verweis, wenn fibu die Datei laden darf, sonst Kopie.
  const uploads: UploadDecision[] = [];
  const copies: { from: string; to: string }[] = [];
  for (const src of order) {
    const srcModule = isObj(answersOf(src.draft).module) ? (answersOf(src.draft).module as Obj) : {};
    const srcStatus = isObj(srcModule.status) ? srcModule.status : {};
    for (const [modulId, rawEntry] of Object.entries(srcStatus)) {
      if (!isObj(rawEntry) || typeof rawEntry.uploadUrl !== "string" || !rawEntry.uploadUrl.trim()) continue;
      const module = (isObj(merged.module) ? merged.module : (merged.module = { version: 1, check: {}, status: {} })) as Obj;
      const status = (isObj(module.status) ? module.status : (module.status = {})) as Obj;
      const current = isObj(status[modulId]) ? (status[modulId] as Obj) : {};
      const base = { modul: modulId, source: src.label, fromPath: "", toPath: "", newUploadUrl: "" };
      if (typeof current.uploadUrl === "string" && current.uploadUrl.trim()) {
        uploads.push({ ...base, decision: "target-has-upload", ownerKind: "other", exists: false, size: 0 });
        continue;
      }
      const path = uploadBlobPath(rawEntry.uploadUrl);
      const probe = path ? input.probes[path] : undefined;
      if (!path || !probe?.exists) {
        uploads.push({ ...base, decision: "missing-skip", ownerKind: path ? ownerKindOf(path, CASE_OWNER_EMAIL, entityId) : "other", exists: false, size: 0 });
        continue;
      }
      const kind = ownerKindOf(path, CASE_OWNER_EMAIL, entityId);
      let uploadUrl = rawEntry.uploadUrl;
      let decision: UploadDecision["decision"] = "ref-only";
      let toPath = "";
      if (kind === "other") {
        const parts = path.split("/");
        toPath = `gobd/uploads/${uploadOwnerSegment(entityId)}/${parts[3] ?? modulId}/${parts.slice(4).join("/")}`;
        uploadUrl = customerUploadHref(toPath);
        decision = "copy";
        copies.push({ from: path, to: toPath });
      }
      const next: Obj = { ...current };
      for (const key of UPLOAD_FIELDS) {
        if (isEmptyValue(next[key]) && !isEmptyValue(rawEntry[key])) next[key] = key === "uploadUrl" ? uploadUrl : rawEntry[key];
      }
      if (isEmptyValue(next.ref) && !isEmptyValue(rawEntry.ref)) next.ref = rawEntry.ref;
      status[modulId] = next;
      uploads.push({ ...base, decision, ownerKind: kind, exists: true, size: probe.size, fromPath: decision === "copy" ? path : "", toPath, newUploadUrl: "" });
    }
  }

  // 3) Modulstatus: „offen“ mit mindestens einem Wert wird „tool“. extern, nicht vorhanden, nicht zutreffend bleiben.
  const afterMerge = JSON.parse(JSON.stringify(merged)) as Obj;
  const finalAnswers = merged;
  const modulesToTool: string[] = [];
  const untouchedByRule: { modul: string; status: string; values: number }[] = [];
  const modules: AllPlan["modules"] = [];
  const storedBefore = storedModuleStatus(target);
  const module = (isObj(finalAnswers.module) ? finalAnswers.module : (finalAnswers.module = { version: 1, check: {}, status: {} })) as Obj;
  const statusMap = (isObj(module.status) ? module.status : (module.status = {})) as Obj;
  const effective = (a: Obj, id: string) => effectiveModulStatus(a as unknown as Parameters<typeof effectiveModulStatus>[0], id).status as string;
  const allFilled = [...filledPaths.goldmail.map((p) => ["goldmail", p] as const), ...filledPaths.manfred.map((p) => ["manfred", p] as const)];
  for (const modul of MODULE) {
    const leaves = moduleValueLeaves(finalAnswers, modul.id);
    const origin = { fibu: 0, goldmail: 0, manfred: 0 };
    for (const leaf of leaves) {
      const hit = allFilled.find(([, p]) => p === leaf || p.startsWith(`${leaf}.`));
      origin[hit ? hit[0] : "fibu"] += 1;
    }
    const eff0 = effective(before as Obj, modul.id);
    const effMerged = effective(afterMerge, modul.id);
    let storedAfter = storedModuleStatus({ ...target, answers: finalAnswers as unknown as IntakeDraft["answers"] })[modul.id] ?? "";
    // m08: Übernimmt der Plan den goldmail-Upload (Kopie oder nur Verweis), wird m08 „extern“, damit die UI den Upload zeigt.
    // Fehlt der Upload oder wird er nicht übernommen, gilt die normale Regel, und der Plan meldet m08_upload_missing.
    const m08Upload = modul.id === "m08" ? uploads.find((u) => u.modul === "m08" && u.decision !== "target-has-upload") : undefined;
    const m08Included = m08Upload?.decision === "copy" || m08Upload?.decision === "ref-only";
    if (modul.id === "m08" && m08Upload && !m08Included) problems.push("m08_upload_missing");
    if (modul.id === "m08" && m08Included) {
      if (effMerged !== "extern") {
        const prev = isObj(statusMap[modul.id]) ? (statusMap[modul.id] as Obj) : {};
        statusMap[modul.id] = { ...prev, status: "extern" };
        storedAfter = "extern";
      }
    } else if (effMerged === "offen" && leaves.length > 0) {
      const prev = isObj(statusMap[modul.id]) ? (statusMap[modul.id] as Obj) : {};
      statusMap[modul.id] = { ...prev, status: "tool" };
      modulesToTool.push(modul.id);
      storedAfter = "tool";
    } else if (effMerged === "nicht_vorhanden" || effMerged === "nicht_zutreffend") {
      untouchedByRule.push({ modul: modul.id, status: effMerged, values: leaves.length });
    }
    modules.push({
      modul: modul.id,
      storedBefore: storedBefore[modul.id] || "(leer)",
      effectiveBefore: eff0,
      effectiveAfterMerge: effMerged,
      storedAfter: storedAfter || "(leer)",
      effectiveAfter: effective(finalAnswers, modul.id),
      values: leaves.length,
      origin,
    });
  }

  const nextAnswers = finalAnswers as unknown as IntakeDraft["answers"];
  const changed = canonicalJson(answers) !== canonicalJson(before) || canonicalJson(change) !== canonicalJson((target as unknown as Obj).change ?? {});
  let nextDraft: IntakeDraft | null = null;
  if (changed) {
    nextDraft = { ...target, answers: nextAnswers, change: change as IntakeDraft["change"], revision: (Number(target.revision) || 0) + 1 };
  } else if (problems.length === 0) {
    problems.push("nothing_to_change");
  }

  const planHash = sha256(
    canonicalJson({
      v: "visibility-all-1",
      targetKey: input.targetKey,
      targetSha: sha256(canonicalJson(target)),
      sources: input.sources.map((src) => ({ label: src.label, sha: sha256(src.raw) })),
      probes: Object.fromEntries(Object.entries(input.probes).map(([k, v]) => [k, v])),
      modulesToTool,
      copies,
      next: nextDraft ? sha256(canonicalJson(nextDraft)) : null,
    }),
  );
  return {
    ok: problems.length === 0,
    problems,
    nextDraft,
    planHash,
    modules,
    modulesToTool,
    untouchedByRule,
    filledCount: { goldmail: filledPaths.goldmail.length, manfred: filledPaths.manfred.length },
    conflicts,
    skippedUpload,
    uploads,
    copies,
  };
}

/** Bericht ohne Klartext. */
export function allDiff(plan: AllPlan, checks: LocationCheck[]) {
  return {
    locationsChecked: checks,
    modules: plan.modules,
    modulesToTool: plan.modulesToTool,
    untouchedByRule: plan.untouchedByRule,
    filledCount: plan.filledCount,
    conflicts: plan.conflicts,
    skippedUpload: plan.skippedUpload,
    uploads: plan.uploads.map(({ newUploadUrl: _n, ...u }) => ({ ...u, fromPath: u.fromPath ? "(gobd/uploads/…)" : "", toPath: u.toPath ? "(gobd/uploads/<entity>/…)" : "" })),
    revisionAfter: plan.nextDraft?.revision ?? null,
  };
}
