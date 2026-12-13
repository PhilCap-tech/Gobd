/**
 * Einmalige Datenkorrektur für genau eine Firma (Dezember 2026).
 * Reine Logik ohne Speicherzugriff. Der Endpunkt steht in `czichos-admin.ts`
 * und wird in einem Folge-PR wieder entfernt.
 *
 * Die drei Adressen sind die einzigen Kundendaten im Code. Entwurfsinhalte,
 * Namen und Anschriften stehen nie hier.
 */
import { createHash } from "node:crypto";
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import type { Membership } from "@/lib/memberships";

export const CASE_OWNER = "fibu@jakob-distler.de";
export const CASE_SOURCE = "jakob.distler@goldmail.de";
export const CASE_MEMBERS = ["manfred.czichos@jakob-distler.de", CASE_SOURCE] as const;
export const CASE_MANFRED = CASE_MEMBERS[0];
export const CASE_EMAILS: readonly string[] = [CASE_OWNER, ...CASE_MEMBERS];
export const CASE_ID = "czichos-2026-12";

/** Feste Firma des Falls für den Vorausfüll-Import (prefill-import). Nur diese ID wird angefasst. */
export const PREFILL_ENTITY_ID = "b4a73b0a-788d-41f5-8dd3-80dd1b111a36";

/** Genau eine Testfirma für die Abnahme (Tester-Postfächer). Nie Kundendaten. */
export const TEST_OWNER = "gobd-test+d417o@mail.grokbot.com";
export const TEST_MEMBERS = ["gobd-test+d417m1@mail.grokbot.com", "gobd-test+d417m2@mail.grokbot.com"] as const;
export const TEST_COMPANY_NAME = "Testfirma Karte (gobd-test)";
export const CASE_BACKUP_PREFIX = `gobd/backups/${CASE_ID}`;
export const OFFER_FLAG_COLUMN = "offer_dauerhaft_card";

export function caseEmail(value: string): boolean {
  return CASE_EMAILS.includes(value.trim().toLowerCase());
}

export function defaultDraftKey(email: string): string {
  return `email:${email}:default:gesamt`;
}

export function entityDraftKey(entityId: string): string {
  return `email:${CASE_OWNER}:${entityId}:gesamt`;
}

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Feste UUID-Form aus dem Fallnamen: Probelauf und Apply meinen dieselbe ID. */
export function stableId(label: string): string {
  const hex = sha256(`${CASE_ID}:${label}`);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function testEntityId(): string {
  return stableId("testfirma-entity");
}

export function testMembershipId(memberEmail: string): string {
  return stableId(`testfirma-membership:${memberEmail}`);
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function maskValue(value: unknown): string {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length <= 3 ? `*** (${text.length})` : `${text.slice(0, 3)}… (${text.length})`;
}

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    (isObj(value) && Object.keys(value).length === 0)
  );
}

const UPLOAD_KEY = /upload|blob|datei|file|anhang/i;
const UPLOAD_VALUE = /gobd\/uploads|blob\.vercel-storage|^https?:\/\//i;
/** Identität der Quell-Adresse, nie übernehmen. */
const IDENTITY_PATHS = new Set(["change.changedBy"]);

const FILE_LIKE = /\.(pdf|docx?|xlsx?|png|jpe?g|zip|txt|csv)\b/i;

/** `ref` gehört zu einem Upload, wenn das Objekt Upload-Felder hat oder der Verweis selbst auf eine Datei zeigt. */
function refTiedToUpload(container: Obj, value: unknown): boolean {
  if (Object.keys(container).some((k) => UPLOAD_KEY.test(k) && !isEmptyValue(container[k]))) return true;
  return typeof value === "string" && (UPLOAD_VALUE.test(value) || FILE_LIKE.test(value));
}

/** Katalog-Status nur übernehmen, wenn in diesem Merge auch Werte derselben Frage aus der Quelle kamen. */
function dropUnbackedStatus(node: unknown, path: string, report: MergeReport): void {
  if (!isObj(node)) return;
  for (const [key, value] of Object.entries(node)) {
    const sub = path ? `${path}.${key}` : key;
    if (key === "status" && isObj(node.values)) {
      const filled = report.filled.find((f) => f.path === sub);
      const backed = report.filled.some((f) => f.path.startsWith(`${path}.values.`));
      if (filled && !backed) {
        delete node.status;
        report.filled = report.filled.filter((f) => f !== filled);
        report.skippedStatus.push(sub);
      }
      continue;
    }
    dropUnbackedStatus(value, sub, report);
  }
}

export type MergeReport = {
  filled: { path: string; value: unknown }[];
  skippedUpload: string[];
  skippedIdentity: string[];
  conflicts: string[];
  /** Status-Felder, deren Werte nicht aus der Quelle übernommen wurden. */
  skippedStatus: string[];
  /** Verweise (`ref`), die zu einem übersprungenen Upload gehören. */
  skippedRef: string[];
};

/** Übernimmt nur dort, wo das Ziel leer ist. Gefüllte Zielfelder bleiben unberührt. */
export function mergeEmptyOnly(
  target: unknown,
  source: unknown,
  path: string,
  report: MergeReport,
): unknown {
  if (isObj(source)) {
    const next: Obj = isObj(target) ? { ...target } : {};
    for (const [key, value] of Object.entries(source)) {
      const sub = path ? `${path}.${key}` : key;
      if (IDENTITY_PATHS.has(sub)) {
        if (!isEmptyValue(value)) report.skippedIdentity.push(sub);
        continue;
      }
      if (UPLOAD_KEY.test(key)) {
        if (!isEmptyValue(value)) report.skippedUpload.push(sub);
        continue;
      }
      if (key === "ref" && refTiedToUpload(source, value)) {
        if (!isEmptyValue(value)) report.skippedRef.push(sub);
        continue;
      }
      const merged = mergeEmptyOnly(next[key], value, sub, report);
      if (merged !== undefined) next[key] = merged;
    }
    return isEmptyValue(next) && !isObj(target) ? target : next;
  }
  if (isEmptyValue(source)) return target;
  if (typeof source === "string" && UPLOAD_VALUE.test(source)) {
    report.skippedUpload.push(path);
    return target;
  }
  if (isEmptyValue(target)) {
    report.filled.push({ path, value: source });
    return source;
  }
  if (canonicalJson(target) !== canonicalJson(source)) report.conflicts.push(path);
  return target;
}

export type DraftSource = { raw: string; draft: IntakeDraft };

export function parseDraftSource(raw: string | null): DraftSource | null {
  if (raw == null) return null;
  try {
    const draft = JSON.parse(raw) as IntakeDraft;
    return draft && typeof draft === "object" && draft.answers ? { raw, draft } : null;
  } catch {
    return null;
  }
}

export type CaseAddress = {
  street: string;
  zip: string;
  city: string;
  /** Woher die Anschrift stammt: `fibu`, `goldmail` oder `manfred`. Leer, wenn keine gefunden. */
  source: "" | "fibu" | "goldmail" | "manfred";
  /** Pfad im Entwurf, aus dem die Anschrift stammt. */
  path: string;
};

const EMPTY_ADDRESS: CaseAddress = { street: "", zip: "", city: "", source: "", path: "" };

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** Zerlegt „Straße Nr, PLZ Ort“ bzw. „PLZ Ort“. Was nicht eindeutig ist, bleibt als Ganzes in `street`. */
export function splitAddressLine(line: string): { street: string; zip: string; city: string } {
  const whole = line.trim();
  const parts = whole.split(",").map((part) => part.trim()).filter(Boolean);
  const place = /^(\d{5})\s+(.+)$/;
  if (parts.length === 2) {
    const m = place.exec(parts[1]!);
    if (m) return { street: parts[0]!, zip: m[1]!, city: m[2]!.trim() };
  }
  if (parts.length === 1) {
    const m = place.exec(parts[0]!);
    if (m) return { street: "", zip: m[1]!, city: m[2]!.trim() };
  }
  // Nur ein Ortsname ohne Hausnummer und ohne PLZ/Ort: gehört nach `city`.
  if (parts.length === 1 && isPlaceName(whole)) return { street: "", zip: "", city: whole };
  // Alles andere, was sich nicht eindeutig zerlegen lässt, wird nicht übernommen.
  return { street: "", zip: "", city: "" };
}

/** Ortsname: Buchstaben, Leerzeichen, Bindestrich, Punkt; keine Ziffer, kein Straßenwort. */
export function isPlaceName(value: string): boolean {
  const v = value.trim();
  if (!v || v.length > 80 || /\d/.test(v)) return false;
  if (!/^[\p{L}][\p{L}\s.\-'’()\/]*$/u.test(v)) return false;
  return !/(stra(ss|ß)e|\bstr\.|weg\b|platz\b|allee\b|gasse\b|ring\b|ufer\b|damm\b|chaussee\b|postfach)/i.test(v);
}

/** Anschrift eines Entwurfs: getrennte Felder `street`/`zip`/`city`, sonst die Zeile A01 `standort`. Immer nur aus diesem einen Entwurf. */
function addressInDraft(draft: IntakeDraft | null | undefined): Omit<CaseAddress, "source"> | null {
  if (!draft) return null;
  const answers = draft.answers as unknown as Record<string, unknown>;
  const direct = { street: text(answers.street), zip: text(answers.zip), city: text(answers.city) };
  if (direct.street || direct.zip || direct.city) {
    if (direct.street && !direct.zip && !direct.city && isPlaceName(direct.street)) {
      return { street: "", zip: "", city: direct.street, path: "answers.street/zip/city" };
    }
    if (direct.street && !direct.zip && !direct.city) return null;
    return { ...direct, path: "answers.street/zip/city" };
  }
  const katalog = answers.katalog as { A01?: { values?: Record<string, unknown> } } | undefined;
  const line = text(katalog?.A01?.values?.standort) || text(answers.standort);
  if (!line) return null;
  const path = text(katalog?.A01?.values?.standort) ? "answers.katalog.A01.values.standort" : "answers.standort";
  const split = splitAddressLine(line);
  if (!split.street && !split.zip && !split.city) return null;
  return { ...split, path };
}

/** Reihenfolge: Inhaber, dann goldmail, dann manfred. Die erste gefundene Anschrift gilt vollständig. */
export function pickCaseAddress(sources: { owner: DraftSource | null; source: DraftSource | null; manfred: DraftSource | null }): CaseAddress {
  const order: [CaseAddress["source"], DraftSource | null][] = [
    ["fibu", sources.owner],
    ["goldmail", sources.source],
    ["manfred", sources.manfred],
  ];
  for (const [label, src] of order) {
    const found = addressInDraft(src?.draft);
    if (found) return { ...found, source: label };
  }
  return { ...EMPTY_ADDRESS };
}

export function draftCompany(draft: IntakeDraft | null | undefined): string {
  const value = (draft?.answers as { katalog?: { A01?: { values?: { company?: unknown } } } } | undefined)
    ?.katalog?.A01?.values?.company;
  return typeof value === "string" ? value.trim() : "";
}

function leafCount(value: unknown): number {
  if (isObj(value)) return Object.values(value).reduce<number>((n, v) => n + leafCount(v), 0);
  return isEmptyValue(value) ? 0 : 1;
}

export type CasePlan = {
  ok: boolean;
  problems: string[];
  entityId: string;
  oldKey: string;
  newKey: string;
  company: string;
  address: CaseAddress;
  newDraft: IntakeDraft | null;
  report: MergeReport;
  memberships: Membership[];
  planHash: string;
  manfred: { present: boolean; revision: number; updatedAt: string; filledFields: number };
  /** `new`: Firmenzeile wird angelegt. `existing`: eine vorhandene Firma des Inhabers wird verwendet. */
  entityMode: "new" | "existing";
  /** Vorhandene Firmen des Inhabers (Anzahl). */
  ownerEntityCount: number;
};

export type CaseTarget = {
  /** Firmen-IDs, deren Inhaber fibu@ ist. */
  ownerEntityIds: string[];
  /** Schlüssel des Inhaber-Entwurfs, der als Quelle dient. */
  ownerDraftKey?: string;
  /** Ziel-Entwurf unter dem neuen Schlüssel existiert schon (vor dem Apply). */
  targetDraftExists?: boolean;
};

/**
 * Plan aus den drei Quell-Entwürfen. `now` fließt nur in Zeitstempel,
 * nicht in den planHash. Der Hash deckt Quellstände, IDs, Feldänderungen
 * und Mitgliedschaftszeilen ab.
 */
export function buildCasePlan(
  sources: { owner: DraftSource | null; source: DraftSource | null; manfred: DraftSource | null },
  now: string,
  target: CaseTarget = { ownerEntityIds: [] },
): CasePlan {
  const problems: string[] = [];
  const owned = [...new Set(target.ownerEntityIds.map((id) => id.trim()).filter(Boolean))];
  const planned = stableId("entity");
  // Hat der Inhaber genau eine andere Firma, wird sie verwendet statt eine zweite anzulegen.
  const reuse = owned.length === 1 && owned[0] !== planned;
  const entityId = reuse ? owned[0]! : planned;
  const entityMode: "new" | "existing" = reuse || owned.includes(planned) ? "existing" : "new";
  if (owned.length > 1) problems.push("owner_has_multiple_entities");
  if (target.targetDraftExists) problems.push("target_draft_exists");
  const newKey = entityDraftKey(entityId);
  const oldKey = target.ownerDraftKey ?? defaultDraftKey(CASE_OWNER);
  const owner = sources.owner;
  const company = draftCompany(owner?.draft);
  const address = pickCaseAddress(sources);
  if (!owner) problems.push("owner_draft_missing");
  if (owner && owner.draft.draftKey !== oldKey) problems.push("owner_draft_key");
  if (owner && !company) problems.push("owner_company_missing");
  if (!sources.source) problems.push("source_draft_missing");

  const report: MergeReport = { filled: [], skippedUpload: [], skippedIdentity: [], conflicts: [], skippedStatus: [], skippedRef: [] };
  let newDraft: IntakeDraft | null = null;
  if (owner) {
    const answers = sources.source
      ? mergeEmptyOnly(owner.draft.answers, sources.source.draft.answers ?? {}, "answers", report)
      : owner.draft.answers;
    const change = sources.source
      ? mergeEmptyOnly(owner.draft.change ?? {}, sources.source.draft.change ?? {}, "change", report)
      : owner.draft.change;
    dropUnbackedStatus(answers, "answers", report);
    dropUnbackedStatus(change, "change", report);
    newDraft = {
      ...owner.draft,
      draftKey: newKey,
      entityId,
      answers: answers as IntakeDraft["answers"],
      ...(change !== undefined && !isEmptyValue(change) ? { change: change as IntakeDraft["change"] } : {}),
      revision: (Number(owner.draft.revision) || 0) + 1,
      updatedAt: now,
    };
  }

  const memberships: Membership[] = CASE_MEMBERS.map((memberEmail) => ({
    membershipId: stableId(`membership:${memberEmail}`),
    ownerEmail: CASE_OWNER,
    memberEmail,
    entityId,
    status: "active",
    moduleIds: "",
    tokenHash: "",
    invitedAt: now,
    acceptedAt: now,
    revokedAt: "",
    invitedBy: CASE_OWNER,
    updatedAt: now,
  }));

  const manfredDraft = sources.manfred?.draft;
  const manfred = {
    present: Boolean(manfredDraft),
    revision: Number(manfredDraft?.revision) || 0,
    updatedAt: manfredDraft?.updatedAt ?? "",
    filledFields: leafCount(manfredDraft?.answers),
  };

  const planHash = sha256(
    canonicalJson({
      v: 1,
      entityId,
      entityMode,
      newKey,
      owner: owner ? { sha: sha256(owner.raw), revision: Number(owner.draft.revision) || 0 } : null,
      source: sources.source
        ? { sha: sha256(sources.source.raw), revision: Number(sources.source.draft.revision) || 0 }
        : null,
      address: { street: address.street, zip: address.zip, city: address.city, source: address.source },
      fills: report.filled.map((f) => ({ path: f.path, sha: sha256(canonicalJson(f.value)) })),
      skippedUpload: report.skippedUpload,
      memberships: memberships.map(({ invitedAt, acceptedAt, updatedAt, ...rest }) => rest),
    }),
  );
  return {
    ok: problems.length === 0,
    problems,
    entityId,
    oldKey,
    newKey,
    company,
    address,
    newDraft,
    report,
    memberships,
    planHash,
    manfred,
    entityMode,
    ownerEntityCount: owned.length,
  };
}

/** Diff für die Antwort: Pfade und maskierte Werte, keine Klartext-Inhalte. */
export function planDiff(plan: CasePlan) {
  return {
    entity: { entityId: plan.entityId, mode: plan.entityMode, ownerEntityCount: plan.ownerEntityCount, userEmail: CASE_OWNER, name: maskValue(plan.company), checkoutPrefill: "done",
      address: plan.address.source
        ? { source: plan.address.source, path: plan.address.path, street: maskValue(plan.address.street), zip: maskValue(plan.address.zip), city: maskValue(plan.address.city) }
        : { source: "keine", path: "", note: "keine Anschrift in den drei Entwürfen, bleibt leer" } },
    draft: { oldKey: plan.oldKey, newKey: plan.newKey, revisionAfter: plan.newDraft?.revision ?? null },
    filled: plan.report.filled.map((f) => ({ path: f.path, value: maskValue(f.value) })),
    skippedUpload: plan.report.skippedUpload,
    skippedIdentity: plan.report.skippedIdentity,
    skippedStatus: plan.report.skippedStatus,
    skippedRef: plan.report.skippedRef,
    conflicts: plan.report.conflicts,
    memberships: plan.memberships.map((m) => ({
      membershipId: m.membershipId,
      memberEmail: m.memberEmail,
      status: m.status,
      moduleIds: m.moduleIds || "(alle aktiven Module)",
      tokenHash: "",
    })),
    manfred: plan.manfred,
  };
}

/** Spaltenbuchstabe (0 = A) für A1-Adressen bis AZ. */
export function columnLetter(index: number): string {
  let n = index;
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}
