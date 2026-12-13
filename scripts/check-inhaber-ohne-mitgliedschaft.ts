/**
 * Draft routes: the owner of a company skips the membership read.
 * Owner = the logged-in email equals the owner field of the company row, never the draft key.
 * Only a confirmed owner is remembered, for 30 s; non-owners keep the membership read.
 * Synthetic data, stubbed Sheets. No network, no mail.
 *
 *   npm run check:inhaber-ohne-mitgliedschaft
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { putIntakeDraft, readIntakeDraft, type DraftWriteIo } from "../app/api/intake/draft/route";
import { AUDIT_SHEET_COLUMNS } from "../lib/audit-log";
import { SESSION_COOKIE, createSessionToken } from "../lib/auth";
import { ENTITY_SHEET_COLUMNS, emptyEntity, entitySheetValues } from "../lib/entities";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { normalizeDraftKey } from "../lib/intake-draft-shared";
import {
  ENTITY_OWNER_TTL_MS,
  clearEntityOwnerCache,
  entityOwnerCacheSize,
  sessionOwnsEntity,
} from "../lib/entity-owner-cache";
import { clearMembershipReadCache, findActiveMembership } from "../lib/membership-store";
import { MEMBERSHIP_SHEET_COLUMNS, membershipSheetValues, type Membership } from "../lib/memberships";
import { installSheetsHandler } from "../lib/sheets-client";
import {
  clearAllSheetReadCaches,
  findDocumentById,
  findLatestDocumentByStripeSessionId,
  getEntity,
  listDocumentFamily,
  updateEntity,
} from "../lib/store";
import { emptyAnswers } from "../lib/types";

for (const key of ["RESEND_API_KEY", "BLOB_READ_WRITE_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) {
  delete process.env[key];
}
const lifecycle = process.env.npm_lifecycle_event ?? "";
if (!lifecycle.startsWith("check:") && lifecycle !== "prebuild" && lifecycle !== "build") {
  process.env.npm_lifecycle_event = "check:inhaber-ohne-mitgliedschaft";
}
process.env.VERCEL = "1";
process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "stub";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "stub@example.com";
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "stub";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const OWNER = "inhaber-io@example.com";
const NEW_OWNER = "neu-io@example.com";
const MEMBER = "mitwirkende-io@example.com";
const ENT = "ent-io-1";
const KEY = normalizeDraftKey({ email: OWNER, entityId: ENT, modus: "gesamt" });
const MEMBER_KEY = normalizeDraftKey({ email: MEMBER, entityId: ENT, modus: "gesamt" });

function membership(status: Membership["status"]): Membership {
  const at = "2026-12-13T09:00:00.000Z";
  return {
    membershipId: "mem-io-1", ownerEmail: OWNER, memberEmail: MEMBER, entityId: ENT, status,
    moduleIds: "m03", tokenHash: "", invitedAt: at, acceptedAt: status === "active" ? at : "",
    revokedAt: status === "revoked" ? at : "", invitedBy: OWNER, updatedAt: at,
  };
}

// ---- Sheets stub ---------------------------------------------------------------------
const grids = new Map<string, string[][]>();
const calls: string[] = [];
let entityFailures = 0;

function setEntities(ownerEmail: string | null): void {
  const rows: string[][] = [[...ENTITY_SHEET_COLUMNS]];
  if (ownerEmail) {
    const entity = { ...emptyEntity(), entityId: ENT, userEmail: ownerEmail, name: "Prüf GmbH", updatedAt: "2026-12-13T09:00:00.000Z" };
    rows.push(entitySheetValues(entity, [...ENTITY_SHEET_COLUMNS]));
  }
  grids.set("entities", rows);
}
function setMemberships(rows: Membership[]): void {
  grids.set("memberships", [[...MEMBERSHIP_SHEET_COLUMNS], ...rows.map((row) => membershipSheetValues(row))]);
}
function sliceRange(range: string): string[][] {
  const grid = grids.get(range.split("!")[0] ?? "") ?? [];
  if (/!A1:/.test(range) && !/!A2/.test(range)) return grid.slice(0, 1);
  return grid.slice(1);
}

installSheetsHandler(async ({ op, args }) => {
  const range = typeof args.range === "string" ? args.range : Array.isArray(args.ranges) ? (args.ranges as string[]).join("|") : "";
  calls.push(op + " " + range); if (process.env.DBG) console.log("CALL", op, range);
  if ((op === "values.get" || op === "values.batchGet") && range.startsWith("entities!") && entityFailures > 0) {
    entityFailures -= 1;
    const error = new Error("quota") as Error & { response?: unknown };
    error.response = { status: 429, headers: {} };
    throw error;
  }
  if (op === "spreadsheets.get") {
    return { data: { sheets: [...grids.keys()].map((title) => ({ properties: { title, gridProperties: { columnCount: 40 } } })) } };
  }
  if (op === "values.batchGet") {
    return { data: { valueRanges: (args.ranges as string[]).map((item) => ({ values: sliceRange(item) })) } };
  }
  if (op === "values.get") return { data: { values: sliceRange(range) } };
  if (op === "values.append") {
    const tab = range.split("!")[0] ?? "";
    const body = args.requestBody as { values?: string[][] };
    grids.get(tab)?.push(...(body.values ?? []));
  }
  return { data: {} };
});

const membershipReads = () => calls.filter((c) => c === "values.get memberships!A2:AZ").length;
const entityReads = () => calls.filter((c) => /(values.get entities!A2|values.batchGet entities!A1)/.test(c)).length;

function resetStub(entitiesOwner: string | null = OWNER, members: Membership[] = [membership("active")]): void {
  grids.set("audit_log", [[...AUDIT_SHEET_COLUMNS]]);
  setEntities(entitiesOwner);
  setMemberships(members);
  entityFailures = 0;
  clearMembershipReadCache();
  clearAllSheetReadCaches();
  clearEntityOwnerCache();
}

type OwnerFn = NonNullable<DraftWriteIo["sessionOwnsEntity"]>;

function draftIo(owner?: OwnerFn): DraftWriteIo {
  const drafts = new Map<string, IntakeDraft>();
  const io: DraftWriteIo = {
    loadIntakeDraft: async (key) => drafts.get(key) ?? null,
    saveIntakeDraft: async (draft) => {
      drafts.set(draft.draftKey, draft);
      return { backend: "file" };
    },
    clearIntakeDraft: async (key) => {
      drafts.delete(key);
    },
    rememberOpenDraft: async () => true,
    forgetOpenDraft: async () => {},
    lookup: { findDocumentById, listDocumentFamily, findLatestDocumentByStripeSessionId },
    resolveCheckout: async () => ({ error: "invalid" as const }),
    findActiveMembership,
    sessionOwnsEntity: owner ?? ((entityId, email) => sessionOwnsEntity(entityId, email, getEntity)),
  };
  return io;
}

const cookie = (email: string) => SESSION_COOKIE + "=" + createSessionToken(email);

function storedAnswers() {
  const stored = emptyAnswers();
  stored.katalog = { ...(stored.katalog ?? {}), A01: { status: "bestaetigt", values: { company: "Prüf GmbH" } } };
  return stored;
}

async function seedDraft(target: DraftWriteIo): Promise<void> {
  await target.saveIntakeDraft({
    draftKey: KEY, email: OWNER, stripeSessionId: "", documentId: "", entityId: ENT, step: 1,
    answers: storedAnswers(), revision: 1, updatedAt: "2026-12-13T09:00:00.000Z", updatedBy: OWNER,
  });
}

function getReq(email: string, key = KEY): Request {
  return new Request("http://localhost/api/intake/draft?draftKey=" + encodeURIComponent(key) + "&entityId=" + ENT, {
    headers: { cookie: cookie(email) },
  });
}
function putReq(email: string, revision: number, key = KEY): Request {
  return new Request("http://localhost/api/intake/draft", {
    method: "PUT",
    headers: { "content-type": "application/json", cookie: cookie(email) },
    body: JSON.stringify({ draftKey: key, email: OWNER, entityId: ENT, modus: "gesamt", step: 1, revision, answers: storedAnswers(), formId: "fio1" }),
  });
}

type Counts = { status: number; membership: number; entities: number };
async function counts(fn: () => Promise<Response>): Promise<Counts> {
  calls.length = 0;
  const response = await fn();
  return { status: response.status, membership: membershipReads(), entities: entityReads() };
}

async function withClock<T>(offsetMs: number, fn: () => Promise<T>): Promise<T> {
  const real = Date.now;
  Date.now = () => real() + offsetMs;
  try {
    return await fn();
  } finally {
    Date.now = real;
  }
}

async function main(): Promise<void> {
  // ---- owner GET / PUT ----------------------------------------------------------------
  resetStub();
  const io = draftIo();
  await seedDraft(io);
  const g1 = await counts(() => readIntakeDraft(getReq(OWNER), io));
  const g2 = await counts(() => readIntakeDraft(getReq(OWNER), io));
  console.log("owner GET: membership reads", g1.membership, "then", g2.membership, "| entities reads", g1.entities, "then", g2.entities);
  ok(g1.status === 200 && g1.membership === 0, "owner GET: 0 membership reads (got " + g1.membership + ")");
  ok(g2.status === 200 && g2.membership === 0 && g2.entities === 0, "owner GET again inside 30 s: 0 membership and 0 entities reads");
  ok(entityOwnerCacheSize() === 1, "the confirmed owner is remembered");

  const p1 = await counts(() => putIntakeDraft(putReq(OWNER, 2), io));
  console.log("owner PUT: membership reads", p1.membership, "| entities reads", p1.entities, "| status", p1.status);
  ok(p1.status === 200 && p1.membership === 0, "owner PUT: 0 membership reads (got " + p1.membership + ", status " + p1.status + ")");

  // ---- non-owner keeps the membership read -------------------------------------------
  const m1 = await counts(() => readIntakeDraft(getReq(MEMBER), io));
  console.log("member GET: membership reads", m1.membership, "| status", m1.status);
  ok(m1.status === 200 && m1.membership >= 1, "an active member GET still reads the memberships (got " + m1.membership + ")");
  ok(entityOwnerCacheSize() === 1, "a non-owner answer is not remembered");
  clearMembershipReadCache();
  const m2 = await counts(() => putIntakeDraft(putReq(MEMBER, 3), io));
  ok(m2.status === 200 && m2.membership >= 1, "an active member PUT still reads the memberships (got " + m2.membership + ")");

  // Counter-test: a member whose own email is in the key is mapped to the owner draft, but is not the owner.
  clearMembershipReadCache();
  const mk = await counts(() => readIntakeDraft(getReq(MEMBER, MEMBER_KEY), io));
  ok(mk.status === 200 && mk.membership >= 1, "email:-keyed member with a non-owner email gets no owner path (membership reads " + mk.membership + ")");
  setMemberships([membership("revoked")]);
  clearMembershipReadCache();
  const mkRevoked = await counts(() => readIntakeDraft(getReq(MEMBER, MEMBER_KEY), io));
  // Revoked, the member is no member grant; the key is the member's own email key, so the
  // unchanged owner-of-key rule answers. What matters: no owner path for the firm.
  console.log("revoked member on own key:", mkRevoked.status, "membership reads", mkRevoked.membership);
  ok(mkRevoked.membership >= 1, "a revoked member with own key still goes through the membership read");
  setMemberships([membership("active")]);

  // A stranger: no owner path, membership read decides.
  clearMembershipReadCache();
  const stranger = await counts(() => readIntakeDraft(getReq("fremd-io@example.com"), io));
  ok(stranger.status === 403 && stranger.membership >= 1, "a stranger is 403 after the membership read (got " + stranger.status + ")");

  // ---- owner change: takes effect within the TTL ------------------------------------
  ok(ENTITY_OWNER_TTL_MS === 30_000 && ENTITY_OWNER_TTL_MS <= 60_000, "owner cache TTL is 30 s (at most 60 s)");
  resetStub();
  const ttlIo = draftIo();
  await seedDraft(ttlIo);
  ok((await readIntakeDraft(getReq(OWNER), ttlIo)).status === 200 && entityOwnerCacheSize() === 1, "seed: owner confirmed and remembered");
  setEntities(NEW_OWNER); // another instance transferred the company
  const inside = await withClock(ENTITY_OWNER_TTL_MS - 1000, () => counts(() => readIntakeDraft(getReq(OWNER), ttlIo)));
  ok(inside.membership === 0, "just under the TTL the old owner still takes the owner path (bounded staleness)");
  const after = await withClock(ENTITY_OWNER_TTL_MS + 1000, () => counts(() => readIntakeDraft(getReq(OWNER), ttlIo)));
  // The draft key is the old owner's own email key, so the unchanged key rule may still answer.
  // What must end is the owner path: the membership read runs again.
  console.log("old owner after transfer, TTL over:", after.status, "membership reads", after.membership);
  ok(after.membership === 1, "after the TTL the old owner is no longer treated as owner: the membership read runs (got " + after.membership + ")");
  ok(entityOwnerCacheSize() === 0, "the expired owner entry is gone");
  const newOwner = await counts(() => readIntakeDraft(getReq(NEW_OWNER), ttlIo));
  console.log("new owner on the old owner's key:", newOwner.status, "membership reads", newOwner.membership);
  ok(newOwner.membership === 0, "the new owner takes the owner path at once (membership reads " + newOwner.membership + ")");

  // Company row removed (revoke/delete of the firm) behaves the same way.
  resetStub();
  const goneIo = draftIo();
  await seedDraft(goneIo);
  await readIntakeDraft(getReq(OWNER), goneIo);
  setEntities(null);
  const gone = await withClock(ENTITY_OWNER_TTL_MS + 1000, () => counts(() => readIntakeDraft(getReq(OWNER), goneIo)));
  ok(gone.membership === 1, "after the TTL a missing company row ends the owner path (membership reads " + gone.membership + ")");

  // A company write on this instance clears the cache at once.
  resetStub();
  const writeIo = draftIo();
  await seedDraft(writeIo);
  await readIntakeDraft(getReq(OWNER), writeIo);
  ok(entityOwnerCacheSize() === 1, "seed: owner remembered");
  await updateEntity(ENT, { name: "Prüf GmbH neu" });
  ok(entityOwnerCacheSize() === 0, "a company write on this instance clears the owner cache");

  // ---- 429 on the owner read ----------------------------------------------------------
  resetStub();
  const outageIo = draftIo();
  await seedDraft(outageIo);
  entityFailures = 99;
  const failed = await counts(() => readIntakeDraft(getReq(OWNER), outageIo));
  ok(failed.status === 503, "owner read fails with 429 on a cold instance: 503, not a silent fall-through (got " + failed.status + ")");
  ok(entityOwnerCacheSize() === 0, "a failed owner read remembers nothing");
  entityFailures = 0;
  const recovered = await counts(() => readIntakeDraft(getReq(OWNER), outageIo));
  ok(recovered.status === 200 && recovered.membership === 0, "after recovery the owner GET works with 0 membership reads");
  entityFailures = 99;
  const stale = await counts(() => readIntakeDraft(getReq(OWNER), outageIo));
  ok(stale.status === 200 && stale.membership === 0, "429 with a remembered owner (inside 30 s) or last snapshot: still 200, no membership read (got " + stale.status + ")");
  entityFailures = 0;

  // ---- mutation test: without the ownership condition the check must fail ----------------
  resetStub();
  const mutated = draftIo(async () => true); // every logged-in email treated as owner
  const mutatedMember = await counts(() => readIntakeDraft(getReq(MEMBER), mutated));
  let detected = false;
  try {
    ok(mutatedMember.membership >= 1, "mutation probe");
  } catch {
    detected = true;
  }
  ok(detected, "mutation test: treating everyone as owner is caught (member membership reads " + mutatedMember.membership + ")");
  const source = readFileSync("app/api/intake/draft/route.ts", "utf8");
  ok(/if \(owns\) return \{ kind: "skip" \};/.test(source) && /sessionOwnsEntity\(entityId, input\.sessionEmail\)/.test(source), "the owner path depends on the ownership check of the session email");

  console.log("check:inhaber-ohne-mitgliedschaft OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
