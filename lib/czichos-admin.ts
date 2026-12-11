/**
 * Admin-Endpunkt für die einmalige Datenkorrektur einer Firma (Dezember 2026).
 * POST /api/admin/czichos, Bearer ADMIN_TOKEN (wie die übrigen Admin-Routen).
 * Modi: dryrun, apply, preview-link, set-offer-flag.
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
  defaultDraftKey,
  OFFER_FLAG_COLUMN,
  parseDraftSource,
  planDiff,
  sha256,
  type CasePlan,
  type DraftSource,
} from "@/lib/czichos-case";
import { intakeDraftBlobPath, intakeDraftHash } from "@/lib/draft-path";
import type { Entity } from "@/lib/entities";
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import { logError } from "@/lib/log-error";
import type { Membership } from "@/lib/memberships";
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
  createEntity(entityId: string, name: string): Promise<void>;
  saveDraft(draft: IntakeDraft): Promise<void>;
  rememberDraft(draft: IntakeDraft): Promise<boolean>;
  forgetDraft(email: string, draftKey: string): Promise<void>;
  insertMembership(row: Membership): Promise<void>;
  audit(row: Membership): Promise<void>;
  readEntityRow(entityId: string): Promise<EntityRowRaw | null>;
  /** Eine Zelle der Firmen-Tabelle, A1-Adresse ohne Tabellenname. */
  writeCell(cell: string, value: string): Promise<void>;
};

const NO_STORE = { "Cache-Control": "private, no-store" } as const;
export const CZICHOS_ADMIN_HEADERS = NO_STORE;
const MODES = new Set(["dryrun", "apply", "preview-link", "set-offer-flag"]);
const BODY_KEYS = new Set(["mode", "planHash", "value", "linkMinutes", "sessionMinutes"]);

const indexPath = (email: string) => `gobd/draft-index/${intakeDraftHash(email.trim().toLowerCase())}.json`;
const reply = (status: number, body: Record<string, unknown>): CaseResult => ({ status, body });
const stamp = (now: Date) => now.toISOString().replace(/[:.]/g, "-");

type Sources = {
  owner: DraftSource | null;
  source: DraftSource | null;
  manfred: DraftSource | null;
  raw: { path: string; body: string }[];
};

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
  return { owner, source, manfred, raw };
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
  const manifest = files.map((file) => ({ path: file.path, sha256: sha256(file.body), bytes: Buffer.byteLength(file.body) }));
  for (const file of files) await io.writeBlob(`${dir}/${file.path}`, file.body);
  await io.writeBlob(`${dir}/manifest.json`, JSON.stringify(manifest, null, 2));
  return { dir, files: manifest };
}

async function dryrun(io: CaseIo, now: Date): Promise<CaseResult> {
  const sources = await readSources(io);
  const plan = buildCasePlan(sources, now.toISOString());
  const state = await readState(io, plan);
  const backup = await writeBackup(io, now, "dryrun", sources, state);
  return reply(200, {
    ok: plan.ok,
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
  const sources = await readSources(io);
  const plan = buildCasePlan(sources, now.toISOString());
  if (!plan.ok || !plan.newDraft) return reply(409, { ok: false, error: "plan_not_ok", problems: plan.problems });
  if (!/^[0-9a-f]{64}$/.test(planHash) || planHash !== plan.planHash) {
    return reply(409, { ok: false, error: "plan_hash_mismatch" });
  }
  const state = await readState(io, plan);
  if (state.otherEntity) return reply(409, { ok: false, error: "owner_has_other_entity" });
  if (applied(state)) return reply(409, { ok: false, error: "already_applied" });

  const backup = await writeBackup(io, now, "apply", sources, state);
  const done: string[] = [];
  try {
    if (!state.entityExists) {
      await io.createEntity(plan.entityId, plan.company);
      done.push("entity");
    }
    if (!state.draftExists) {
      await io.saveDraft(plan.newDraft);
      const back = await io.readBlob(intakeDraftBlobPath(plan.newKey));
      if (!back || canonicalJson(JSON.parse(back)) !== canonicalJson(plan.newDraft)) throw new Error("draft_readback");
      done.push("draft");
    }
    if (!(await io.rememberDraft(plan.newDraft))) throw new Error("index_remember");
    await io.forgetDraft(CASE_OWNER, plan.oldKey);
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

async function setOfferFlag(io: CaseIo, now: Date, value: unknown): Promise<CaseResult> {
  if (value !== "1" && value !== "") return reply(400, { ok: false, error: "value_must_be_1_or_empty" });
  const sources = await readSources(io);
  const plan = buildCasePlan(sources, now.toISOString());
  const state = await readState(io, plan);
  if (!applied(state)) return reply(409, { ok: false, error: "not_applied" });
  const entityRow = await io.readEntityRow(plan.entityId);
  if (!entityRow) return reply(409, { ok: false, error: "entity_row_missing" });
  const backup = await writeBackup(io, now, "offer-flag", sources, state, [
    { path: "entity-row-before-offer-flag.json", body: JSON.stringify(entityRow, null, 2) },
  ]);
  let index = entityRow.header.findIndex((c) => c.trim().toLowerCase() === OFFER_FLAG_COLUMN);
  let headerAdded = false;
  if (index < 0) {
    index = entityRow.header.length;
    if (index > 51) return reply(409, { ok: false, error: "no_free_column" });
    await io.writeCell(`${columnLetter(index)}1`, OFFER_FLAG_COLUMN);
    headerAdded = true;
  }
  await io.writeCell(`${columnLetter(index)}${entityRow.rowNumber}`, value);
  return reply(200, { ok: true, mode: "set-offer-flag", column: OFFER_FLAG_COLUMN, value, headerAdded, backup: backup.dir });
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
    if (text.length > 2_000) return reply(400, { error: "bad_request" });
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply(400, { error: "bad_request" });
    body = parsed as Record<string, unknown>;
  } catch {
    return reply(400, { error: "bad_request" });
  }
  // Der Fall ist fest verdrahtet. Jede Adress- oder Firmenangabe im Body wird abgelehnt.
  if (Object.keys(body).some((key) => !BODY_KEYS.has(key))) return reply(400, { error: "unknown_field" });
  const mode = typeof body.mode === "string" ? body.mode : "";
  if (!MODES.has(mode)) return reply(400, { error: "unknown_mode" });

  const now = deps.now ?? new Date();
  if (mode === "preview-link") {
    const link = createPreviewLink({ linkMinutes: body.linkMinutes, sessionMinutes: body.sessionMinutes }, now.getTime());
    logError("[czichos] Vorschau-Link ausgestellt", "preview.link", { level: "info", extra: { sessionMinutes: link.sessionMinutes } });
    return reply(200, { ok: true, mode, ...link });
  }
  try {
    const io = deps.io ?? (await import("@/lib/czichos-io")).realCaseIo();
    if (mode === "dryrun") return await dryrun(io, now);
    if (mode === "apply") return await apply(io, now, typeof body.planHash === "string" ? body.planHash : "");
    return await setOfferFlag(io, now, body.value);
  } catch (error) {
    logError("[czichos] Anfrage fehlgeschlagen", error);
    return reply(503, { ok: false, error: "storage_unavailable" });
  }
}
