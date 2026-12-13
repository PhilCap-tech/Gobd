/**
 * Admin-Endpunkt für die einmalige Datenkorrektur einer Firma (Dezember 2026).
 * POST /api/admin/czichos, Bearer ADMIN_TOKEN (wie die übrigen Admin-Routen).
 * Modi: dryrun, apply, prefill-import (nur leere Felder, dryRun möglich), owner-preview-link, owner-login-link, set-offer-flag (target czichos|testfirma),
 * test-company-setup, test-company-teardown (genau eine Testfirma der Tester).
 *
 * Fest auf drei Adressen aus `czichos-case.ts` begrenzt. Keine Mails, kein
 * Plan, kein Entitlement, kein Löschen. Wird in einem Folge-PR entfernt.
 */
import { adminTokensMatch, bearerTokenFromHeader } from "@/lib/admin-wipe";
import {
  buildCasePlan,
  canonicalJson,
  CASE_BACKUP_PREFIX,
  CASE_EMAILS,
  CASE_MEMBERS,
  CASE_OWNER,
  columnLetter,
  TEST_COMPANY_NAME,
  TEST_MEMBERS,
  TEST_OWNER,
  testEntityId,
  testMembershipId,
  defaultDraftKey,
  stableId,
  entityDraftKey,
  OFFER_FLAG_COLUMN,
  PREFILL_ENTITY_ID,
  parseDraftSource,
  planDiff,
  sha256,
  type CasePlan,
  type DraftSource,
} from "@/lib/czichos-case";
import {
  PREVIOUS_APPLY_BACKUP,
  VISIBILITY_MARKER,
  buildVisibilityPlan,
  moduleStatusOf,
  visibilityDiff,
  M08_MARKER,
  buildM08Plan,
  m08Diff,
  ALL_MARKER,
  allDiff,
  buildAllPlan,
  uploadBlobPath,
  type AllSource,
  type BlobProbe,
  type LocationCheck,
} from "@/lib/czichos-visibility";
import { intakeDraftBlobPath, intakeDraftHash } from "@/lib/draft-path";
import type { Entity } from "@/lib/entities";
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import { logError } from "@/lib/log-error";
import { PREFILL_MAX_EINTRAEGE, planPrefillImport } from "@/lib/vorschlag-import";
import { PREFILL_SICHTBAR_MODE, planPrefillModuleSichtbar } from "@/lib/prefill-module-sichtbar";
import { buildDashboard } from "@/lib/account-dashboard";
import { offeneVorschlaegeAnzahl } from "@/lib/vorschlag-status";
import type { Membership } from "@/lib/memberships";
import { createOwnerLoginLink } from "@/lib/owner-login";
import { createPreviewLink } from "@/lib/preview-session";

export type CaseResult = { status: number; body: Record<string, unknown> };

export type EntityRowRaw = { header: string[]; row: string[]; rowNumber: number };

/** Alles, was der Endpunkt anfasst. Im Test durch Fixtures ersetzt. */
export type CaseIo = {
  readBlob(path: string): Promise<string | null>;
  /** Backup. Legt nur neue Pfade an. */
  writeBlob(path: string, body: string): Promise<void>;
  listEntities(email: string): Promise<Entity[]>;
  listMemberships(): Promise<Membership[]>;
  createEntity(entityId: string, name: string, ownerEmail?: string, address?: { street: string; zip: string; city: string }): Promise<void>;
  saveDraft(draft: IntakeDraft): Promise<void>;
  rememberDraft(draft: IntakeDraft): Promise<boolean>;
  forgetDraft(email: string, draftKey: string): Promise<void>;
  insertMembership(row: Membership): Promise<void>;
  replaceMembership(row: Membership): Promise<void>;
  audit(row: Membership): Promise<void>;
  readEntityRow(entityId: string): Promise<EntityRowRaw | null>;
  /** Eine Zelle der Firmen-Tabelle, A1-Adresse ohne Tabellenname. */
  writeCell(cell: string, value: string): Promise<void>;
  /** Lesend: gibt es die Datei, wie groß. Nur unter gobd/uploads/. */
  blobInfo(path: string): Promise<{ size: number; contentType: string } | null>;
  /** Kopiert eine Upload-Datei auf einen neuen Pfad. Überschreibt nichts, löscht nichts. */
  copyBlob(from: string, to: string): Promise<void>;
};

const NO_STORE = { "Cache-Control": "private, no-store" } as const;
export const CZICHOS_ADMIN_HEADERS = NO_STORE;
const MODES = new Set(["dryrun", "apply", "module-visibility-dryrun", "module-visibility-apply", "module-visibility-m08-dryrun", "module-visibility-m08-apply", "visibility-all-dryrun", "visibility-all-apply", "owner-preview-link", "owner-login-link", "set-offer-flag", "test-company-setup", "test-company-teardown", "prefill-import", PREFILL_SICHTBAR_MODE]);
const BODY_KEYS = new Set(["mode", "planHash", "value", "target", "linkMinutes", "sessionMinutes", "eintraege", "dryRun"]);
const PREFILL_BODY_MAX = 200_000;

const indexPath = (email: string) => `gobd/draft-index/${intakeDraftHash(email.trim().toLowerCase())}.json`;
const reply = (status: number, body: Record<string, unknown>): CaseResult => ({ status, body });
const stamp = (now: Date) => now.toISOString().replace(/[:.]/g, "-");

type Sources = {
  owner: DraftSource | null;
  source: DraftSource | null;
  manfred: DraftSource | null;
  raw: { path: string; body: string }[];
  /** Index-Einträge des Inhabers (draftKeys). */
  ownerIndexKeys: string[];
  /** Alle Entwürfe des Inhabers, die gefunden wurden, nach Schlüssel. */
  ownerDrafts: Record<string, DraftSource>;
};

function indexKeys(body: string | null): string[] {
  if (body == null) return [];
  try {
    const entries = (JSON.parse(body) as { entries?: { draftKey?: unknown }[] }).entries ?? [];
    return entries.map((e) => (typeof e.draftKey === "string" ? e.draftKey : "")).filter(Boolean);
  } catch {
    return [];
  }
}

async function readSources(io: CaseIo): Promise<Sources> {
  const raw: Sources["raw"] = [];
  const draftFor = async (email: string): Promise<DraftSource | null> => {
    const body = await io.readBlob(intakeDraftBlobPath(defaultDraftKey(email)));
    if (body != null) raw.push({ path: `drafts/${intakeDraftHash(defaultDraftKey(email))}.json`, body });
    return parseDraftSource(body);
  };
  const owner = await draftFor(CASE_OWNER);
  const source = await draftFor(CASE_MEMBERS[1]);
  const manfred = await draftFor(CASE_MEMBERS[0]);
  for (const email of CASE_EMAILS) {
    const body = await io.readBlob(indexPath(email));
    if (body == null) continue;
    raw.push({ path: `draft-index/${intakeDraftHash(email)}.json`, body });
    try {
      const entries = (JSON.parse(body) as { entries?: { draftKey?: unknown }[] }).entries ?? [];
      for (const entry of entries) {
        const key = typeof entry.draftKey === "string" ? entry.draftKey : "";
        if (!key.startsWith(`email:${email}:`) || key === defaultDraftKey(email)) continue;
        const extra = await io.readBlob(intakeDraftBlobPath(key));
        if (extra != null) raw.push({ path: `drafts/${intakeDraftHash(key)}.json`, body: extra });
      }
    } catch {
      // Index nicht lesbar: der Rohtext steht trotzdem im Backup.
    }
  }
  const ownerIndexKeys = indexKeys(await io.readBlob(indexPath(CASE_OWNER)));
  const ownerDrafts: Record<string, DraftSource> = {};
  if (owner) ownerDrafts[defaultDraftKey(CASE_OWNER)] = owner;
  for (const key of ownerIndexKeys) {
    if (!key.startsWith(`email:${CASE_OWNER}:`) || ownerDrafts[key]) continue;
    const parsed = parseDraftSource(await io.readBlob(intakeDraftBlobPath(key)));
    if (parsed) ownerDrafts[key] = parsed;
  }
  return { owner, source, manfred, raw, ownerIndexKeys, ownerDrafts };
}

type Prepared = {
  sources: Sources;
  plan: CasePlan;
  state: State;
  /** Schlüssel des Inhaber-Entwurfs, der als Quelle dient. */
  ownerKey: string;
  ownedIds: string[];
};

/**
 * Ziel bestimmen und Plan bauen. Wird von dryrun und apply gleich benutzt,
 * damit beide dieselben Probleme sehen.
 */
async function prepare(io: CaseIo, now: Date): Promise<Prepared> {
  const sources = await readSources(io);
  const entities = (await Promise.all(CASE_EMAILS.map((email) => io.listEntities(email)))).flat();
  const ownedIds = [...new Set(entities.filter((e) => e.userEmail === CASE_OWNER).map((e) => e.entityId))];

  // Quelle des Inhabers: der default-Entwurf, sonst sein Entwurf an der vorhandenen Firma.
  let ownerKey = defaultDraftKey(CASE_OWNER);
  let ownerSource = sources.owner;
  const extraProblems: string[] = [];
  if (ownedIds.length === 1) {
    const boundKey = entityDraftKey(ownedIds[0]!);
    const bound = sources.ownerDrafts[boundKey] ?? null;
    if (bound && sources.owner) extraProblems.push("owner_has_two_drafts");
    else if (bound) {
      ownerKey = boundKey;
      ownerSource = bound;
    }
  }
  const targetId = ownedIds.length === 1 ? ownedIds[0]! : stableId("entity");
  const targetKey = entityDraftKey(targetId);
  const targetDraftExists = ownerKey !== targetKey && (await io.readBlob(intakeDraftBlobPath(targetKey))) != null;

  const plan = buildCasePlan({ ...sources, owner: ownerSource }, now.toISOString(), {
    ownerEntityIds: ownedIds,
    ownerDraftKey: ownerKey,
    targetDraftExists,
  });
  plan.problems.push(...extraProblems);
  plan.ok = plan.problems.length === 0;
  const state = await readState(io, plan);
  return { sources, plan, state, ownerKey, ownedIds };
}

type State = {
  entities: Entity[];
  memberships: Membership[];
  entityExists: boolean;
  otherEntity: boolean;
  draftExists: boolean;
  membersPresent: number;
};

async function readState(io: CaseIo, plan: CasePlan): Promise<State> {
  const entities = (await Promise.all(CASE_EMAILS.map((email) => io.listEntities(email)))).flat();
  const memberships = (await io.listMemberships()).filter(
    (row) => CASE_EMAILS.includes(row.ownerEmail) || CASE_EMAILS.includes(row.memberEmail),
  );
  const ownerEntities = entities.filter((e) => e.userEmail === CASE_OWNER);
  const draftBody = await io.readBlob(intakeDraftBlobPath(plan.newKey));
  const present = CASE_MEMBERS.filter((member) =>
    memberships.some(
      (row) =>
        row.ownerEmail === CASE_OWNER &&
        row.memberEmail === member &&
        row.entityId === plan.entityId &&
        (row.status === "active" || row.status === "pending"),
    ),
  );
  return {
    entities,
    memberships,
    entityExists: ownerEntities.some((e) => e.entityId === plan.entityId),
    otherEntity: ownerEntities.some((e) => e.entityId !== plan.entityId),
    draftExists: draftBody != null,
    membersPresent: present.length,
  };
}

const applied = (state: State) => state.entityExists && state.draftExists && state.membersPresent === CASE_MEMBERS.length;

async function writeBackup(
  io: CaseIo,
  now: Date,
  label: string,
  sources: Sources,
  state: State,
  extra: { path: string; body: string }[] = [],
) {
  const dir = `${CASE_BACKUP_PREFIX}/${stamp(now)}-${label}`;
  const files = [
    ...sources.raw,
    {
      path: "sheet-entities-rows.json",
      body: JSON.stringify(state.entities, null, 2),
    },
    {
      path: "sheet-memberships-rows.json",
      body: JSON.stringify(state.memberships, null, 2),
    },
    ...extra,
  ];
  return writeFiles(io, dir, files);
}

async function writeFiles(io: CaseIo, dir: string, files: { path: string; body: string }[]) {
  const manifest = files.map((file) => ({ path: file.path, sha256: sha256(file.body), bytes: Buffer.byteLength(file.body) }));
  for (const file of files) await io.writeBlob(`${dir}/${file.path}`, file.body);
  await io.writeBlob(`${dir}/manifest.json`, JSON.stringify(manifest, null, 2));
  return { dir, files: manifest };
}

async function dryrun(io: CaseIo, now: Date): Promise<CaseResult> {
  const { sources, plan, state, ownerKey, ownedIds } = await prepare(io, now);
  const backup = await writeBackup(io, now, "dryrun", sources, state);
  return reply(200, {
    ok: plan.ok,
    ownerDraft: ownerKey === defaultDraftKey(CASE_OWNER) ? "default" : "entity-bound",
    ownedEntities: ownedIds.length,
    mode: "dryrun",
    problems: plan.problems,
    applied: applied(state),
    state: { entityExists: state.entityExists, otherEntityForOwner: state.otherEntity, newDraftExists: state.draftExists, membershipsPresent: state.membersPresent },
    planHash: plan.planHash,
    backup,
    diff: planDiff(plan),
  });
}

async function apply(io: CaseIo, now: Date, planHash: string): Promise<CaseResult> {
  const { sources, plan, state, ownerKey } = await prepare(io, now);
  if (!plan.ok || !plan.newDraft) return reply(409, { ok: false, error: "plan_not_ok", problems: plan.problems });
  if (!/^[0-9a-f]{64}$/.test(planHash) || planHash !== plan.planHash) {
    return reply(409, { ok: false, error: "plan_hash_mismatch" });
  }
  if (applied(state)) return reply(409, { ok: false, error: "already_applied" });

  const backup = await writeBackup(io, now, "apply", sources, state);
  const done: string[] = [];
  try {
    if (!state.entityExists && plan.entityMode === "new") {
      await io.createEntity(plan.entityId, plan.company, undefined, plan.address);
      done.push("entity");
    }
    // Quelle ist der Entwurf am Ziel selbst: er wird mit dem Merge überschrieben (vorher gesichert).
    if (!state.draftExists || ownerKey === plan.newKey) {
      await io.saveDraft(plan.newDraft);
      const back = await io.readBlob(intakeDraftBlobPath(plan.newKey));
      if (!back || canonicalJson(JSON.parse(back)) !== canonicalJson(plan.newDraft)) throw new Error("draft_readback");
      done.push("draft");
    }
    if (!(await io.rememberDraft(plan.newDraft))) throw new Error("index_remember");
    if (ownerKey !== plan.newKey) await io.forgetDraft(CASE_OWNER, ownerKey);
    done.push("index");
    for (const row of plan.memberships) {
      const exists = state.memberships.some(
        (m) => m.ownerEmail === CASE_OWNER && m.memberEmail === row.memberEmail && m.entityId === plan.entityId && (m.status === "active" || m.status === "pending"),
      );
      if (exists) continue;
      await io.insertMembership(row);
      await io.audit(row);
      done.push(`membership:${row.memberEmail === CASE_MEMBERS[0] ? "manfred" : "source"}`);
    }
  } catch (error) {
    logError("[czichos] apply abgebrochen", error);
    return reply(500, { ok: false, error: "apply_failed", done, backup: backup.dir, hint: "Erneut dryrun, dann apply: erledigte Schritte werden übersprungen." });
  }
  return reply(200, { ok: true, mode: "apply", done, entityId: plan.entityId, newDraftKey: plan.newKey, backup });
}

async function writeFlagCell(io: CaseIo, row: EntityRowRaw, value: string) {
  let index = row.header.findIndex((c) => c.trim().toLowerCase() === OFFER_FLAG_COLUMN);
  let headerAdded = false;
  if (index < 0) {
    index = row.header.length;
    if (index > 51) return null;
    await io.writeCell(`${columnLetter(index)}1`, OFFER_FLAG_COLUMN);
    headerAdded = true;
  }
  await io.writeCell(`${columnLetter(index)}${row.rowNumber}`, value);
  return { headerAdded };
}

async function setOfferFlag(io: CaseIo, now: Date, value: unknown, target: unknown): Promise<CaseResult> {
  if (value !== "1" && value !== "") return reply(400, { ok: false, error: "value_must_be_1_or_empty" });
  if (target !== undefined && target !== "czichos" && target !== "testfirma") return reply(400, { ok: false, error: "unknown_target" });
  const row0 = (entityId: string) => io.readEntityRow(entityId);
  if (target === "testfirma") {
    const state = await readTestState(io);
    if (!testReady(state)) return reply(409, { ok: false, error: "not_set_up" });
    const entityRow = await row0(testEntityId());
    if (!entityRow) return reply(409, { ok: false, error: "entity_row_missing" });
    const backup = await writeFiles(io, `${CASE_BACKUP_PREFIX}/${stamp(now)}-testfirma-offer-flag`, [
      { path: "entity-row-before-offer-flag.json", body: JSON.stringify(entityRow, null, 2) },
    ]);
    const written = await writeFlagCell(io, entityRow, value);
    if (!written) return reply(409, { ok: false, error: "no_free_column" });
    return reply(200, { ok: true, mode: "set-offer-flag", target, column: OFFER_FLAG_COLUMN, value, ...written, backup: backup.dir });
  }
  // Ziel wie bei dryrun/apply: die vorhandene Firma des Inhabers, sonst die feste ID.
  const { sources, plan, state } = await prepare(io, now);
  if (!applied(state)) return reply(409, { ok: false, error: "not_applied" });
  const entityRow = await row0(plan.entityId);
  if (!entityRow) return reply(409, { ok: false, error: "entity_row_missing" });
  const backup = await writeBackup(io, now, "offer-flag", sources, state, [
    { path: "entity-row-before-offer-flag.json", body: JSON.stringify(entityRow, null, 2) },
  ]);
  const written = await writeFlagCell(io, entityRow, value);
  if (!written) return reply(409, { ok: false, error: "no_free_column" });
  return reply(200, { ok: true, mode: "set-offer-flag", target: "czichos", column: OFFER_FLAG_COLUMN, value, ...written, backup: backup.dir });
}

type TestState = { entityExists: boolean; otherEntity: boolean; rows: Membership[] };

async function readTestState(io: CaseIo): Promise<TestState> {
  const entities = await io.listEntities(TEST_OWNER);
  const rows = (await io.listMemberships()).filter(
    (row) => row.ownerEmail === TEST_OWNER && row.entityId === testEntityId(),
  );
  return {
    entityExists: entities.some((e) => e.entityId === testEntityId()),
    otherEntity: entities.some((e) => e.entityId !== testEntityId()),
    rows,
  };
}

const activeTestRow = (state: TestState, email: string) =>
  state.rows.find((row) => row.memberEmail === email && row.status === "active");

const testReady = (state: TestState) =>
  state.entityExists && TEST_MEMBERS.every((email) => Boolean(activeTestRow(state, email)));

/** Legt die Testfirma und ihre zwei aktiven Mitwirkenden an. Mehrfach aufrufbar. Keine Mail, kein Plan. */
async function testCompanySetup(io: CaseIo, now: Date): Promise<CaseResult> {
  const state = await readTestState(io);
  if (state.otherEntity) return reply(409, { ok: false, error: "test_owner_has_other_entity" });
  const at = now.toISOString();
  const done: string[] = [];
  try {
    if (!state.entityExists) {
      await io.createEntity(testEntityId(), TEST_COMPANY_NAME, TEST_OWNER);
      done.push("entity");
    }
    for (const memberEmail of TEST_MEMBERS) {
      const existing = state.rows.find((row) => row.memberEmail === memberEmail);
      if (existing?.status === "active") continue;
      if (existing) {
        await io.replaceMembership({ ...existing, status: "active", tokenHash: "", moduleIds: "", acceptedAt: at, revokedAt: "", updatedAt: at });
        done.push("membership-reactivated");
        continue;
      }
      await io.insertMembership({
        membershipId: testMembershipId(memberEmail),
        ownerEmail: TEST_OWNER,
        memberEmail,
        entityId: testEntityId(),
        status: "active",
        moduleIds: "",
        tokenHash: "",
        invitedAt: at,
        acceptedAt: at,
        revokedAt: "",
        invitedBy: TEST_OWNER,
        updatedAt: at,
      });
      done.push("membership");
    }
  } catch (error) {
    logError("[czichos] Testfirma anlegen abgebrochen", error);
    return reply(500, { ok: false, error: "setup_failed", done });
  }
  return reply(200, { ok: true, mode: "test-company-setup", entityId: testEntityId(), owner: TEST_OWNER, members: [...TEST_MEMBERS], done });
}

/** Merkmal weg, beide Testmitgliedschaften auf `revoked`. Zeilen und Firma bleiben. */
async function testCompanyTeardown(io: CaseIo, now: Date): Promise<CaseResult> {
  const state = await readTestState(io);
  if (!state.entityExists) return reply(409, { ok: false, error: "not_set_up" });
  const at = now.toISOString();
  const done: string[] = [];
  try {
    const entityRow = await io.readEntityRow(testEntityId());
    if (entityRow) {
      const index = entityRow.header.findIndex((c) => c.trim().toLowerCase() === OFFER_FLAG_COLUMN);
      if (index >= 0 && (entityRow.row[index] ?? "") !== "") {
        await writeFiles(io, `${CASE_BACKUP_PREFIX}/${stamp(now)}-testfirma-teardown`, [
          { path: "entity-row-before-teardown.json", body: JSON.stringify(entityRow, null, 2) },
        ]);
        await io.writeCell(`${columnLetter(index)}${entityRow.rowNumber}`, "");
        done.push("flag-cleared");
      }
    }
    for (const row of state.rows) {
      if (row.status === "revoked") continue;
      await io.replaceMembership({ ...row, status: "revoked", tokenHash: "", revokedAt: at, updatedAt: at });
      done.push("membership-revoked");
    }
  } catch (error) {
    logError("[czichos] Testfirma abbauen abgebrochen", error);
    return reply(500, { ok: false, error: "teardown_failed", done });
  }
  return reply(200, { ok: true, mode: "test-company-teardown", done });
}

const visibilityMarkerPath = `${CASE_BACKUP_PREFIX}/${VISIBILITY_MARKER}`;

/** Ziel und Plan der Modulsichtbarkeit. Von Probelauf und Apply gemeinsam benutzt. */
async function prepareVisibility(io: CaseIo) {
  const { entityIds, targetKey, targetRaw, target } = await readVisibilityTarget(io);
  const ownerBeforeRaw = await io.readBlob(`${PREVIOUS_APPLY_BACKUP}/drafts/${intakeDraftHash(defaultDraftKey(CASE_OWNER))}.json`);
  const goldmailRaw = await io.readBlob(`${PREVIOUS_APPLY_BACKUP}/drafts/${intakeDraftHash(defaultDraftKey(CASE_MEMBERS[1]))}.json`);
  const ownerBefore = parseDraftSource(ownerBeforeRaw)?.draft ?? null;
  const goldmail = parseDraftSource(goldmailRaw)?.draft ?? null;
  const alreadyApplied = (await io.readBlob(visibilityMarkerPath)) != null;
  const plan = buildVisibilityPlan({ target, targetKey, entityIds, ownerBefore, goldmail, alreadyApplied });
  return { plan, target, targetRaw, targetKey, ownerBeforeRaw, goldmailRaw, beforeMerge: moduleStatusOf(ownerBefore) };
}

async function backupVisibility(io: CaseIo, now: Date, label: string, p: Awaited<ReturnType<typeof prepareVisibility>>) {
  const files: { path: string; body: string }[] = [];
  if (p.targetRaw != null) files.push({ path: `drafts/${intakeDraftHash(p.targetKey)}.json`, body: p.targetRaw });
  if (p.ownerBeforeRaw != null) files.push({ path: "previous-apply/owner-before.json", body: p.ownerBeforeRaw });
  if (p.goldmailRaw != null) files.push({ path: "previous-apply/goldmail.json", body: p.goldmailRaw });
  return writeFiles(io, `${CASE_BACKUP_PREFIX}/${stamp(now)}-${label}`, files);
}

async function visibilityDryrun(io: CaseIo, now: Date): Promise<CaseResult> {
  const p = await prepareVisibility(io);
  const backup = await backupVisibility(io, now, "module-visibility-dryrun", p);
  return reply(200, {
    ok: p.plan.ok,
    mode: "module-visibility-dryrun",
    problems: p.plan.problems,
    planHash: p.plan.planHash,
    backup,
    diff: visibilityDiff(p.plan, p.target, p.beforeMerge),
  });
}

async function visibilityApply(io: CaseIo, now: Date, planHash: string): Promise<CaseResult> {
  const p = await prepareVisibility(io);
  if (p.plan.problems.includes("already_applied")) return reply(409, { ok: false, error: "already_applied" });
  if (!p.plan.ok || !p.plan.nextDraft) return reply(409, { ok: false, error: "plan_not_ok", problems: p.plan.problems });
  if (!/^[0-9a-f]{64}$/.test(planHash) || planHash !== p.plan.planHash) {
    return reply(409, { ok: false, error: "plan_hash_mismatch" });
  }
  const backup = await backupVisibility(io, now, "module-visibility-apply", p);
  const done: string[] = [];
  try {
    await io.saveDraft(p.plan.nextDraft);
    const back = await io.readBlob(intakeDraftBlobPath(p.targetKey));
    if (!back || canonicalJson(JSON.parse(back)) !== canonicalJson(p.plan.nextDraft)) throw new Error("draft_readback");
    done.push("draft");
    await io.writeBlob(
      visibilityMarkerPath,
      JSON.stringify({ appliedAt: now.toISOString(), planHash: p.plan.planHash, modulesToTool: p.plan.modulesToTool, copyKassenart: p.plan.copyKassenart, backup: backup.dir }),
    );
    done.push("marker");
  } catch (error) {
    logError("[czichos] module-visibility abgebrochen", error);
    return reply(500, { ok: false, error: "apply_failed", done, backup: backup.dir });
  }
  const after = parseDraftSource(await io.readBlob(intakeDraftBlobPath(p.targetKey)))?.draft ?? null;
  return reply(200, {
    ok: true,
    mode: "module-visibility-apply",
    done,
    backup,
    readback: { moduleStatus: moduleStatusOf(after), revision: after?.revision ?? null },
  });
}

const m08MarkerPath = `${CASE_BACKUP_PREFIX}/${M08_MARKER}`;

/** Ziel wie bei der Modulsichtbarkeit: Entwurf an der einen Firma des Inhabers. */
async function readVisibilityTarget(io: CaseIo) {
  const entities = (await Promise.all(CASE_EMAILS.map((email) => io.listEntities(email)))).flat();
  const entityIds = [...new Set(entities.filter((e) => e.userEmail === CASE_OWNER).map((e) => e.entityId))];
  const targetKey = entityDraftKey(entityIds.length === 1 ? entityIds[0]! : stableId("entity"));
  const targetRaw = entityIds.length === 1 ? await io.readBlob(intakeDraftBlobPath(targetKey)) : null;
  const target = parseDraftSource(targetRaw)?.draft ?? null;
  return { entityIds, targetKey, targetRaw, target };
}

async function prepareM08(io: CaseIo) {
  const t = await readVisibilityTarget(io);
  const alreadyApplied = (await io.readBlob(m08MarkerPath)) != null;
  const plan = buildM08Plan({ target: t.target, targetKey: t.targetKey, entityIds: t.entityIds, alreadyApplied });
  return { ...t, plan };
}

async function backupM08(io: CaseIo, now: Date, label: string, p: Awaited<ReturnType<typeof prepareM08>>) {
  const files = p.targetRaw != null ? [{ path: `drafts/${intakeDraftHash(p.targetKey)}.json`, body: p.targetRaw }] : [];
  return writeFiles(io, `${CASE_BACKUP_PREFIX}/${stamp(now)}-${label}`, files);
}

async function m08Dryrun(io: CaseIo, now: Date): Promise<CaseResult> {
  const p = await prepareM08(io);
  const backup = await backupM08(io, now, "module-visibility-m08-dryrun", p);
  return reply(200, {
    ok: p.plan.ok,
    mode: "module-visibility-m08-dryrun",
    problems: p.plan.problems,
    planHash: p.plan.planHash,
    backup,
    diff: m08Diff(p.plan, p.target),
  });
}

async function m08Apply(io: CaseIo, now: Date, planHash: string): Promise<CaseResult> {
  const p = await prepareM08(io);
  if (p.plan.problems.includes("already_applied")) return reply(409, { ok: false, error: "already_applied" });
  if (!p.plan.ok || !p.plan.nextDraft) return reply(409, { ok: false, error: "plan_not_ok", problems: p.plan.problems });
  if (!/^[0-9a-f]{64}$/.test(planHash) || planHash !== p.plan.planHash) {
    return reply(409, { ok: false, error: "plan_hash_mismatch" });
  }
  const backup = await backupM08(io, now, "module-visibility-m08-apply", p);
  const done: string[] = [];
  try {
    await io.saveDraft(p.plan.nextDraft);
    const back = await io.readBlob(intakeDraftBlobPath(p.targetKey));
    if (!back || canonicalJson(JSON.parse(back)) !== canonicalJson(p.plan.nextDraft)) throw new Error("draft_readback");
    done.push("draft");
    await io.writeBlob(m08MarkerPath, JSON.stringify({ appliedAt: now.toISOString(), planHash: p.plan.planHash, backup: backup.dir }));
    done.push("marker");
  } catch (error) {
    logError("[czichos] module-visibility-m08 abgebrochen", error);
    return reply(500, { ok: false, error: "apply_failed", done, backup: backup.dir });
  }
  const after = parseDraftSource(await io.readBlob(intakeDraftBlobPath(p.targetKey)))?.draft ?? null;
  return reply(200, {
    ok: true,
    mode: "module-visibility-m08-apply",
    done,
    backup,
    readback: { m08: moduleStatusOf(after)?.m08 ?? null, revision: after?.revision ?? null },
  });
}

/**
 * Vorausfüllen der festen Firma (PREFILL_ENTITY_ID): nur leere Felder, nie vorhandene Antworten.
 * dryRun ist Pflicht (true/false). true gibt nur die Diff zurück und schreibt nichts.
 * Apply: Backup des Entwurfs und Audit-Datei unter dem Backup-Präfix, Revision +1. Keine Mail.
 */
async function prefillImport(io: CaseIo, now: Date, eintraege: unknown, dryRun: unknown): Promise<CaseResult> {
  if (dryRun !== true && dryRun !== false) return reply(400, { ok: false, error: "dryRun_must_be_boolean" });
  if (!Array.isArray(eintraege) || eintraege.length === 0 || eintraege.length > PREFILL_MAX_EINTRAEGE) {
    return reply(400, { ok: false, error: "eintraege_invalid" });
  }
  const owned = (await io.listEntities(CASE_OWNER)).some((e) => e.entityId === PREFILL_ENTITY_ID);
  if (!owned) return reply(409, { ok: false, error: "entity_not_found" });
  const key = entityDraftKey(PREFILL_ENTITY_ID);
  const raw = await io.readBlob(intakeDraftBlobPath(key));
  const source = parseDraftSource(raw);
  if (!source || raw == null) return reply(409, { ok: false, error: "draft_not_found" });
  const { next, diff } = planPrefillImport(source.draft.answers, eintraege);
  const counts = { gesetzt: diff.gesetzt.length, uebersprungen: diff.uebersprungen.length, unbekannt: diff.unbekannt.length };
  if (dryRun) return reply(200, { ok: true, mode: "prefill-import", dryRun: true, counts, diff, mailSent: false });
  if (diff.gesetzt.length === 0) return reply(200, { ok: true, mode: "prefill-import", dryRun: false, counts, diff, written: false, mailSent: false });
  const nextDraft: IntakeDraft = { ...source.draft, answers: next, revision: (Number(source.draft.revision) || 0) + 1 };
  let backup: Awaited<ReturnType<typeof writeFiles>>;
  try {
    backup = await writeFiles(io, `${CASE_BACKUP_PREFIX}/${stamp(now)}-prefill-import`, [
      { path: `drafts/${intakeDraftHash(key)}.json`, body: raw },
      { path: "audit.json", body: JSON.stringify({ mode: "prefill-import", at: now.toISOString(), counts, gesetzt: diff.gesetzt, mailSent: false }, null, 2) },
    ]);
    await io.saveDraft(nextDraft);
    const back = await io.readBlob(intakeDraftBlobPath(key));
    if (!back || canonicalJson(JSON.parse(back)) !== canonicalJson(nextDraft)) throw new Error("draft_readback");
  } catch (error) {
    logError("[czichos] prefill-import abgebrochen", error);
    return reply(500, { ok: false, error: "apply_failed" });
  }
  return reply(200, { ok: true, mode: "prefill-import", dryRun: false, counts, diff, written: true, revision: nextDraft.revision, backup, mailSent: false });
}

/**
 * Module mit Werten von „Später ausfüllen“ auf „Im Tool beschreiben“.
 * dryRun fehlt oder true: nur Plan, nichts geschrieben. dryRun false: Backup + Audit-Datei, Revision +1.
 * Idempotent: ohne offenes Modul mit Werten wird nichts geschrieben. Keine Mail.
 */
async function prefillModuleSichtbar(io: CaseIo, now: Date, dryRunRaw: unknown): Promise<CaseResult> {
  if (dryRunRaw !== undefined && dryRunRaw !== true && dryRunRaw !== false) return reply(400, { ok: false, error: "dryRun_must_be_boolean" });
  const dryRun = dryRunRaw !== false;
  const owned = (await io.listEntities(CASE_OWNER)).some((e) => e.entityId === PREFILL_ENTITY_ID);
  if (!owned) return reply(409, { ok: false, error: "entity_not_found" });
  const key = entityDraftKey(PREFILL_ENTITY_ID);
  const raw = await io.readBlob(intakeDraftBlobPath(key));
  const source = parseDraftSource(raw);
  if (!source || raw == null) return reply(409, { ok: false, error: "draft_not_found" });
  const plan = planPrefillModuleSichtbar(source.draft);
  const after = plan.nextDraft ?? source.draft;
  const board = (answers: IntakeDraft["answers"]) =>
    buildDashboard(answers, { hrefFor: () => "" }).module.reduce((sum, item) => sum + item.vorschlaege, 0);
  const zaehler = {
    vorher: { dashboard: board(source.draft.answers), alleOffenen: offeneVorschlaegeAnzahl(source.draft.answers) },
    nachher: { dashboard: board(after.answers), alleOffenen: offeneVorschlaegeAnzahl(after.answers) },
  };
  const base = {
    ok: true,
    mode: PREFILL_SICHTBAR_MODE,
    dryRun,
    revision: source.draft.revision ?? null,
    modulesToTool: plan.modulesToTool,
    module: plan.module,
    zaehler,
    mailSent: false,
  };
  if (dryRun) return reply(200, base);
  if (!plan.nextDraft) return reply(200, { ...base, written: false });
  let backup: Awaited<ReturnType<typeof writeFiles>>;
  try {
    backup = await writeFiles(io, CASE_BACKUP_PREFIX + "/" + stamp(now) + "-" + PREFILL_SICHTBAR_MODE, [
      { path: "drafts/" + intakeDraftHash(key) + ".json", body: raw },
      {
        path: "audit.json",
        body: JSON.stringify({ mode: PREFILL_SICHTBAR_MODE, at: now.toISOString(), modulesToTool: plan.modulesToTool, module: plan.module, zaehler, mailSent: false }, null, 2),
      },
    ]);
    await io.saveDraft(plan.nextDraft);
    const back = await io.readBlob(intakeDraftBlobPath(key));
    if (!back || canonicalJson(JSON.parse(back)) !== canonicalJson(plan.nextDraft)) throw new Error("draft_readback");
  } catch (error) {
    logError("[czichos] prefill-module-sichtbar abgebrochen", error);
    return reply(500, { ok: false, error: "apply_failed" });
  }
  const readback = parseDraftSource(await io.readBlob(intakeDraftBlobPath(key)))?.draft ?? null;
  return reply(200, { ...base, written: true, revisionAfter: plan.nextDraft.revision, backup, readback: { moduleStatus: moduleStatusOf(readback) } });
}

const allMarkerPath = `${CASE_BACKUP_PREFIX}/${ALL_MARKER}`;

/** Quellen und Fundorte. Goldmail aus dem Apply-Backup, manfred aus allen bekannten Orten. */
async function readAllSources(io: CaseIo, entityId: string) {
  const sources: AllSource[] = [];
  const checks: LocationCheck[] = [];
  const seen = new Set<string>();
  const load = async (label: AllSource["label"], location: string, path: string, key = "") => {
    if (key && seen.has(key)) return null;
    if (key) seen.add(key);
    const raw = await io.readBlob(path);
    const draft = parseDraftSource(raw)?.draft ?? null;
    checks.push({ location, found: draft != null, bytes: raw == null ? 0 : Buffer.byteLength(raw) });
    if (raw != null && draft) sources.push({ label, location, raw, draft });
    return draft;
  };
  const goldKey = defaultDraftKey(CASE_MEMBERS[1]);
  const fromBackup = await load("goldmail", "goldmail: Apply-Backup 2026-12-12", `${PREVIOUS_APPLY_BACKUP}/drafts/${intakeDraftHash(goldKey)}.json`);
  if (!fromBackup) await load("goldmail", "goldmail: aktueller default-Schlüssel", intakeDraftBlobPath(goldKey), goldKey);

  const manfred = CASE_MEMBERS[0];
  const manfredKeys: [string, string][] = [
    ["manfred: default-Schlüssel", defaultDraftKey(manfred)],
    ["manfred: Schlüssel an der Firma", `email:${manfred}:${entityId || "none"}:gesamt`],
  ];
  for (const [location, key] of manfredKeys) await load("manfred", location, intakeDraftBlobPath(key), key);
  const indexBody = await io.readBlob(indexPath(manfred));
  checks.push({ location: "manfred: Draft-Index", found: indexBody != null, bytes: indexBody == null ? 0 : Buffer.byteLength(indexBody) });
  const indexed = indexKeys(indexBody).filter((key) => key.startsWith(`email:${manfred}:`));
  let n = 0;
  for (const key of indexed) {
    n += 1;
    await load("manfred", `manfred: Index-Eintrag ${n}`, intakeDraftBlobPath(key), key);
  }
  // Mehrere Entwürfe von manfred: jüngster zuerst, damit er in der Reihenfolge Vorrang hat.
  sources.sort((a, b) => (a.label === b.label ? String(b.draft.updatedAt).localeCompare(String(a.draft.updatedAt)) : 0));
  return { sources, checks };
}

/** Blob-Zustand der Upload-Dateien in den Quellen, nur lesend. */
async function probeUploads(io: CaseIo, sources: AllSource[]): Promise<Record<string, BlobProbe>> {
  const probes: Record<string, BlobProbe> = {};
  for (const src of sources) {
    const module = (src.draft.answers as unknown as { module?: { status?: Record<string, { uploadUrl?: unknown }> } }).module;
    for (const entry of Object.values(module?.status ?? {})) {
      const url = entry && typeof entry.uploadUrl === "string" ? entry.uploadUrl : "";
      const path = url ? uploadBlobPath(url) : null;
      if (!path || probes[path]) continue;
      const info = await io.blobInfo(path);
      probes[path] = { exists: info != null, size: info?.size ?? 0 };
    }
  }
  return probes;
}

async function prepareAll(io: CaseIo) {
  const t = await readVisibilityTarget(io);
  const { sources, checks } = await readAllSources(io, t.entityIds.length === 1 ? t.entityIds[0]! : "");
  const probes = await probeUploads(io, sources);
  const alreadyApplied = (await io.readBlob(allMarkerPath)) != null;
  const plan = buildAllPlan({ target: t.target, targetKey: t.targetKey, entityIds: t.entityIds, sources, probes, alreadyApplied });
  return { ...t, sources, checks, plan };
}

async function backupAll(io: CaseIo, now: Date, label: string, p: Awaited<ReturnType<typeof prepareAll>>) {
  const files: { path: string; body: string }[] = [];
  if (p.targetRaw != null) files.push({ path: `drafts/${intakeDraftHash(p.targetKey)}.json`, body: p.targetRaw });
  p.sources.forEach((src, i) => files.push({ path: `sources/${i + 1}-${src.label}.json`, body: src.raw }));
  return writeFiles(io, `${CASE_BACKUP_PREFIX}/${stamp(now)}-${label}`, files);
}

async function allDryrun(io: CaseIo, now: Date): Promise<CaseResult> {
  const p = await prepareAll(io);
  const backup = await backupAll(io, now, "visibility-all-dryrun", p);
  return reply(200, {
    ok: p.plan.ok,
    mode: "visibility-all-dryrun",
    problems: p.plan.problems,
    planHash: p.plan.planHash,
    backup,
    diff: allDiff(p.plan, p.checks),
  });
}

async function allApply(io: CaseIo, now: Date, planHash: string): Promise<CaseResult> {
  const p = await prepareAll(io);
  if (p.plan.problems.includes("already_applied")) return reply(409, { ok: false, error: "already_applied" });
  if (!p.plan.ok || !p.plan.nextDraft) return reply(409, { ok: false, error: "plan_not_ok", problems: p.plan.problems });
  if (!/^[0-9a-f]{64}$/.test(planHash) || planHash !== p.plan.planHash) {
    return reply(409, { ok: false, error: "plan_hash_mismatch" });
  }
  const backup = await backupAll(io, now, "visibility-all-apply", p);
  const done: string[] = [];
  try {
    for (const copy of p.plan.copies) {
      const source = await io.blobInfo(copy.from);
      if (!source) throw new Error("upload_source_missing");
      const existing = await io.blobInfo(copy.to);
      if (!existing) await io.copyBlob(copy.from, copy.to);
      const check = await io.blobInfo(copy.to);
      if (!check || check.size !== source.size) throw new Error("upload_copy_verify");
      done.push("upload-copy");
    }
    await io.saveDraft(p.plan.nextDraft);
    const back = await io.readBlob(intakeDraftBlobPath(p.targetKey));
    if (!back || canonicalJson(JSON.parse(back)) !== canonicalJson(p.plan.nextDraft)) throw new Error("draft_readback");
    done.push("draft");
    await io.writeBlob(
      allMarkerPath,
      JSON.stringify({ appliedAt: now.toISOString(), planHash: p.plan.planHash, modulesToTool: p.plan.modulesToTool, copies: p.plan.copies.length, backup: backup.dir }),
    );
    done.push("marker");
  } catch (error) {
    logError("[czichos] visibility-all abgebrochen", error);
    return reply(500, { ok: false, error: "apply_failed", done, backup: backup.dir, hint: "Erneut dryrun, dann apply: bereits kopierte Dateien werden nicht erneut geschrieben." });
  }
  const after = parseDraftSource(await io.readBlob(intakeDraftBlobPath(p.targetKey)))?.draft ?? null;
  return reply(200, {
    ok: true,
    mode: "visibility-all-apply",
    done,
    backup,
    readback: { moduleStatus: moduleStatusOf(after), revision: after?.revision ?? null },
  });
}

/**
 * Echter Einmal-Login für das Konto des Inhabers. Der Link steht nur in dieser Antwort.
 * Keine Mail. Protokoll: Audit-Datei unter dem Backup-Präfix (ohne Link) und eine Logzeile ohne Link.
 * Ohne Audit-Eintrag wird der Link nicht herausgegeben.
 */
async function ownerLoginLink(io: CaseIo | undefined, body: Record<string, unknown>, now: Date): Promise<CaseResult> {
  try {
    const link = await createOwnerLoginLink({ linkMinutes: body.linkMinutes, sessionMinutes: body.sessionMinutes }, now.getTime());
    if (!link) return reply(503, { ok: false, error: "link_store_unavailable" });
    const dir = `${CASE_BACKUP_PREFIX}/${stamp(now)}-owner-login-link`;
    const audit = { mode: "owner-login-link", issuedAt: now.toISOString(), linkExpiresAt: link.linkExpiresAt, sessionMinutes: link.sessionMinutes, singleUse: true, mailSent: false };
    await (io ?? (await import("@/lib/czichos-io")).realCaseIo()).writeBlob(`${dir}/audit.json`, JSON.stringify(audit, null, 2));
    logError("[czichos] Inhaber-Login-Link ausgestellt", "owner-login.link", { level: "info", extra: { sessionMinutes: link.sessionMinutes } });
    return reply(200, { ok: true, mode: "owner-login-link", ...link, mailSent: false, audit: dir });
  } catch (error) {
    logError("[czichos] Inhaber-Login-Link fehlgeschlagen", error);
    return reply(503, { ok: false, error: "link_store_unavailable" });
  }
}

export async function handleCzichosAdmin(
  request: Request,
  deps: { io?: CaseIo; token?: string; now?: Date } = {},
): Promise<CaseResult> {
  if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const expected = (deps.token ?? process.env.ADMIN_TOKEN)?.trim() ?? "";
  if (!expected) return reply(404, { error: "not_found" });
  const provided = bearerTokenFromHeader(request.headers.get("authorization"));
  if (!provided || !adminTokensMatch(provided, expected)) return reply(401, { error: "unauthorized" });

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > PREFILL_BODY_MAX) return reply(400, { error: "bad_request" });
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply(400, { error: "bad_request" });
    body = parsed as Record<string, unknown>;
    // Nur der Import nimmt eine große Liste. Alle anderen Modi bleiben bei 2000 Zeichen.
    if (text.length > 2_000 && body.mode !== "prefill-import") return reply(400, { error: "bad_request" });
  } catch {
    return reply(400, { error: "bad_request" });
  }
  // Der Fall ist fest verdrahtet. Jede Adress- oder Firmenangabe im Body wird abgelehnt.
  if (Object.keys(body).some((key) => !BODY_KEYS.has(key))) return reply(400, { error: "unknown_field" });
  const mode = typeof body.mode === "string" ? body.mode : "";
  if (!MODES.has(mode)) return reply(400, { error: "unknown_mode" });
  if (mode !== "prefill-import" && mode !== PREFILL_SICHTBAR_MODE && ("eintraege" in body || "dryRun" in body)) return reply(400, { error: "unknown_field" });
  if (mode === PREFILL_SICHTBAR_MODE && "eintraege" in body) return reply(400, { error: "unknown_field" });

  const now = deps.now ?? new Date();
  if (mode === "owner-preview-link") {
    try {
      const link = await createPreviewLink({ linkMinutes: body.linkMinutes, sessionMinutes: body.sessionMinutes }, now.getTime());
      if (!link) return reply(503, { ok: false, error: "link_store_unavailable" });
      logError("[czichos] Vorschau-Link ausgestellt", "preview.link", { level: "info", extra: { sessionMinutes: link.sessionMinutes } });
      return reply(200, { ok: true, mode, ...link });
    } catch (error) {
      logError("[czichos] Vorschau-Link fehlgeschlagen", error);
      return reply(503, { ok: false, error: "link_store_unavailable" });
    }
  }
  if (mode === "owner-login-link") return ownerLoginLink(deps.io, body, now);
  try {
    const io = deps.io ?? (await import("@/lib/czichos-io")).realCaseIo();
    if (mode === "dryrun") return await dryrun(io, now);
    if (mode === "apply") return await apply(io, now, typeof body.planHash === "string" ? body.planHash : "");
    if (mode === "module-visibility-dryrun") return await visibilityDryrun(io, now);
    if (mode === "module-visibility-apply") return await visibilityApply(io, now, typeof body.planHash === "string" ? body.planHash : "");
    if (mode === "module-visibility-m08-dryrun") return await m08Dryrun(io, now);
    if (mode === "module-visibility-m08-apply") return await m08Apply(io, now, typeof body.planHash === "string" ? body.planHash : "");
    if (mode === "visibility-all-dryrun") return await allDryrun(io, now);
    if (mode === "visibility-all-apply") return await allApply(io, now, typeof body.planHash === "string" ? body.planHash : "");
    if (mode === "prefill-import") return await prefillImport(io, now, body.eintraege, body.dryRun);
    if (mode === PREFILL_SICHTBAR_MODE) return await prefillModuleSichtbar(io, now, body.dryRun);
    if (mode === "test-company-setup") return await testCompanySetup(io, now);
    if (mode === "test-company-teardown") return await testCompanyTeardown(io, now);
    return await setOfferFlag(io, now, body.value, body.target);
  } catch (error) {
    logError("[czichos] Anfrage fehlgeschlagen", error);
    return reply(503, { ok: false, error: "storage_unavailable" });
  }
}
