/**
 * Fewer Google Sheets reads for the draft routes.
 *  1. One read of the memberships tab per request.
 *  2. A found active membership is kept for 30 s (draft GET only); none/revoked never.
 *     Every membership write clears it; saves and uploads keep reading fresh.
 *  3. The draft GET retries a 429 five times (4 waits, under 8 s, Retry-After honoured).
 * Synthetic data, stubbed Sheets, file store for the write paths. No network, no mail.
 *
 *   npm run check:sheets-weniger
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { putIntakeDraft, readIntakeDraft, type DraftWriteIo } from "../app/api/intake/draft/route";
import { setAuditStoreTestHooks } from "../lib/audit-store";
import { AUDIT_SHEET_COLUMNS } from "../lib/audit-log";
import { SESSION_COOKIE, createInviteToken, createSessionToken } from "../lib/auth";
import type { Entity } from "../lib/entities";
import { ENTITY_SHEET_COLUMNS } from "../lib/entities";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { normalizeDraftKey } from "../lib/intake-draft-shared";
import {
  acceptInvite,
  changeMitwirkendeModules,
  revokeMitwirkende,
} from "../lib/membership-invite";
import {
  MEMBERSHIP_POSITIVE_TTL_MS,
  activeMembershipCacheSize,
  clearMembershipReadCache,
  findActiveMembership,
  getMembership,
  insertMembership,
  listMembershipsByEntity,
  listMembershipsByMember,
  replaceMembership,
  setMembershipStoreTestHooks,
} from "../lib/membership-store";
import {
  MEMBERSHIP_SHEET_COLUMNS,
  hashInviteJti,
  membershipSheetValues,
  type Membership,
} from "../lib/memberships";
import { installSheetsHandler } from "../lib/sheets-client";
import {
  SHEETS_PATIENT_BACKOFF_MS,
  SHEETS_RETRY_BUDGET_MS,
  runWithSheetsRoute,
} from "../lib/sheets-outage";
import {
  clearAllSheetReadCaches,
  findDocumentById,
  listDocumentFamily,
  findLatestDocumentByStripeSessionId,
} from "../lib/store";
import { emptyAnswers } from "../lib/types";

for (const key of ["RESEND_API_KEY", "BLOB_READ_WRITE_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) {
  delete process.env[key];
}
const lifecycle = process.env.npm_lifecycle_event ?? "";
if (!lifecycle.startsWith("check:") && lifecycle !== "prebuild" && lifecycle !== "build") {
  process.env.npm_lifecycle_event = "check:sheets-weniger";
}
if (!process.env.MAGIC_LINK_SECRET?.trim()) process.env.MAGIC_LINK_SECRET = "check-sheets-weniger-offline";
process.env.VERCEL = "1";
process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "stub";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "stub@example.com";
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "stub";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const OWNER = "inhaber-sw@example.com";
const MEMBER = "mitwirkende-sw@example.com";
const OTHER = "fremd-sw@example.com";
const ENT = "ent-sw-1";
const KEY = normalizeDraftKey({ email: OWNER, entityId: ENT, modus: "gesamt" });

function membership(status: Membership["status"], moduleIds = "m03"): Membership {
  const at = "2026-12-13T09:00:00.000Z";
  return {
    membershipId: "mem-sw-1",
    ownerEmail: OWNER,
    memberEmail: MEMBER,
    entityId: ENT,
    status,
    moduleIds,
    tokenHash: "",
    invitedAt: at,
    acceptedAt: status === "active" ? at : "",
    revokedAt: status === "revoked" ? at : "",
    invitedBy: OWNER,
    updatedAt: at,
  };
}

// ---- Sheets stub ---------------------------------------------------------------------
const grids = new Map<string, string[][]>();
let failures: { left: number; status: number; retryAfter?: string } = { left: 0, status: 429 };
let rowsReads = 0;
const allCalls: string[] = [];

function setRows(rows: Membership[]): void {
  grids.set("memberships", [[...MEMBERSHIP_SHEET_COLUMNS], ...rows.map((row) => membershipSheetValues(row))]);
}

function sliceRange(range: string): string[][] {
  const grid = grids.get(range.split("!")[0] ?? "") ?? [];
  if (/!A1:/.test(range) && !/!A2/.test(range)) return grid.slice(0, 1);
  return grid.slice(1);
}

installSheetsHandler(async ({ op, args }) => {
  const range = typeof args.range === "string" ? args.range : Array.isArray(args.ranges) ? (args.ranges as string[]).join("|") : "";
  allCalls.push(op + " " + range);
  const isRows = op === "values.get" && range.startsWith("memberships!A2");
  if (isRows) {
    rowsReads += 1;
    if (failures.left > 0) {
      failures.left -= 1;
      const error = new Error("quota") as Error & { response?: unknown };
      error.response = {
        status: failures.status,
        headers: failures.retryAfter ? { "retry-after": failures.retryAfter } : {},
      };
      throw error;
    }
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

function resetStub(rows: Membership[]): void {
  grids.set("audit_log", [[...AUDIT_SHEET_COLUMNS]]);
  grids.set("entities", [[...ENTITY_SHEET_COLUMNS]]);
  setRows(rows);
  failures = { left: 0, status: 429 };
  clearMembershipReadCache();
  clearAllSheetReadCaches();
}

function draftIo(findActive: DraftWriteIo["findActiveMembership"] = findActiveMembership): DraftWriteIo {
  const drafts = new Map<string, IntakeDraft>();
  return {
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
    findActiveMembership: findActive,
  };
}

const cookie = (email: string) => SESSION_COOKIE + "=" + createSessionToken(email);

function getReq(email: string): Request {
  return new Request("http://localhost/api/intake/draft?draftKey=" + encodeURIComponent(KEY) + "&entityId=" + ENT, {
    headers: { cookie: cookie(email) },
  });
}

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

function putReq(email: string, revision: number): Request {
  return new Request("http://localhost/api/intake/draft", {
    method: "PUT",
    headers: { "content-type": "application/json", cookie: cookie(email) },
    body: JSON.stringify({ draftKey: KEY, email: OWNER, entityId: ENT, modus: "gesamt", step: 1, revision, answers: storedAnswers(), formId: "fsw1" }),
  });
}

/** Reads of the memberships rows while fn runs. */
async function reads(fn: () => Promise<unknown>): Promise<number> {
  const before = rowsReads;
  await fn();
  return rowsReads - before;
}

async function withClock<T>(offsetMs: () => number, fn: () => Promise<T>): Promise<T> {
  const real = Date.now;
  Date.now = () => real() + offsetMs();
  try {
    return await fn();
  } finally {
    Date.now = real;
  }
}

async function withInstantTimers<T>(delays: number[], fn: () => Promise<T>): Promise<T> {
  const real = globalThis.setTimeout;
  globalThis.setTimeout = ((handler: () => void, ms?: number) => {
    delays.push(Number(ms ?? 0));
    handler();
    return 0;
  }) as unknown as typeof setTimeout;
  try {
    return await fn();
  } finally {
    globalThis.setTimeout = real;
  }
}

async function main(): Promise<void> {
  setMembershipStoreTestHooks(null);

  // ---- 1) one read per request ---------------------------------------------------
  resetStub([membership("active")]);
  await findActiveMembership(MEMBER, ENT); // warms the tab header
  const inRequest = await reads(() =>
    runWithSheetsRoute("GET /api/intake/draft", async () => {
      await findActiveMembership(MEMBER, ENT);
      await findActiveMembership(MEMBER, ENT);
      await listMembershipsByMember(MEMBER, { fresh: true });
      await listMembershipsByEntity(ENT);
      await getMembership("mem-sw-1");
    }),
  );
  ok(inRequest === 1, "five membership lookups in one request read the tab once (got " + inRequest + ")");
  const outside = await reads(async () => {
    await listMembershipsByMember(MEMBER, { fresh: true });
    await listMembershipsByMember(MEMBER, { fresh: true });
  });
  ok(outside === 2, "without a request scope, fresh reads still read every time (got " + outside + ")");
  const afterWrite = await runWithSheetsRoute("PUT test", async () => {
    await listMembershipsByMember(MEMBER, { fresh: true });
    const before = rowsReads;
    await replaceMembership({ ...membership("revoked") });
    const mid = rowsReads;
    await listMembershipsByMember(MEMBER, { fresh: true });
    return { write: mid - before, after: rowsReads - mid };
  });
  ok(afterWrite.after === 1, "a membership write in the request drops the memo: the next read goes to Sheets (got " + afterWrite.after + ")");
  resetStub([membership("active")]);
  failures = { left: 1, status: 400 };
  await runWithSheetsRoute("GET test", async () => {
    const failedOnce = await listMembershipsByMember(MEMBER, { fresh: true }).then(
      () => false,
      () => true,
    );
    failures = { left: 0, status: 429 };
    const retry = await listMembershipsByMember(MEMBER, { fresh: true });
    ok(failedOnce && retry.length === 1, "a failed read is not memoized; the next call reads again");
  });

  // ---- 2) draft GET: positive cache, negative never ------------------------------
  resetStub([membership("active")]);
  const io = draftIo();
  const first = await reads(async () => assert.equal((await readIntakeDraft(getReq(MEMBER), io)).status, 200));
  const second = await reads(async () => assert.equal((await readIntakeDraft(getReq(MEMBER), io)).status, 200));
  const third = await reads(async () => assert.equal((await readIntakeDraft(getReq(MEMBER), io)).status, 200));
  ok(first === 1 && second === 0 && third === 0, "member GET: 1 read, then 0 and 0 inside the TTL (got " + [first, second, third] + ")");
  ok(activeMembershipCacheSize() === 1, "one active membership is cached");

  clearMembershipReadCache();
  const owner1 = await reads(async () => assert.equal((await readIntakeDraft(getReq(OTHER), io)).status, 200));
  const owner2 = await reads(async () => assert.equal((await readIntakeDraft(getReq(OTHER), io)).status, 200));
  ok(owner1 === 1 && owner2 === 1, "no membership found: read every time, nothing cached (got " + [owner1, owner2] + ")");
  ok(activeMembershipCacheSize() === 0, "a negative result is not cached");

  resetStub([membership("revoked")]);
  const rev1 = await reads(async () => assert.equal((await readIntakeDraft(getReq(MEMBER), io)).status, 200));
  const rev2 = await reads(async () => assert.equal((await readIntakeDraft(getReq(MEMBER), io)).status, 200));
  ok(rev1 === 1 && rev2 === 1 && activeMembershipCacheSize() === 0, "a revoked membership is read every time and never cached");

  // TTL: another instance revokes; this instance keeps the row until the TTL ends.
  resetStub([membership("active")]);
  const ttlIo = draftIo();
  await seedDraft(ttlIo);
  ok((await readIntakeDraft(getReq(MEMBER), ttlIo)).status === 200, "member reads the stored draft");
  setRows([membership("revoked")]);
  ok(MEMBERSHIP_POSITIVE_TTL_MS === 30_000 && MEMBERSHIP_POSITIVE_TTL_MS <= 60_000, "positive TTL is 30 s (at most 60 s)");
  const inside = await withClock(
    () => MEMBERSHIP_POSITIVE_TTL_MS - 1000,
    async () => {
      let status = 0;
      const n = await reads(async () => {
        status = (await readIntakeDraft(getReq(MEMBER), ttlIo)).status;
      });
      return { status, n };
    },
  );
  ok(inside.n === 0 && inside.status === 200, "just under the TTL: no read, the cached grant still applies (bounded staleness)");
  const expired = await withClock(
    () => MEMBERSHIP_POSITIVE_TTL_MS + 1000,
    async () => {
      let status = 0;
      const n = await reads(async () => {
        status = (await readIntakeDraft(getReq(MEMBER), ttlIo)).status;
      });
      return { status, n };
    },
  );
  ok(expired.n === 1 && expired.status === 403, "after the TTL the row is read again and the revoked member gets 403");

  // Saves stay fresh: a PUT right after a cached GET still reads, and sees a revoke at once.
  resetStub([membership("active")]);
  const saveIo = draftIo();
  await seedDraft(saveIo);
  await readIntakeDraft(getReq(MEMBER), saveIo);
  const putReads = await reads(async () => assert.equal((await putIntakeDraft(putReq(MEMBER, 2), saveIo)).status, 200));
  ok(putReads === 1, "a draft PUT reads the memberships fresh even with a cached grant (got " + putReads + ")");
  setRows([membership("revoked")]);
  ok((await putIntakeDraft(putReq(MEMBER, 3), saveIo)).status === 403, "a revoked member is 403 on the very next PUT");
  const uploadSource = readFileSync("app/api/module-upload/route.ts", "utf8");
  ok(uploadSource.includes("io.findActiveMembership(sessionEmail, entityId)"), "module upload keeps the fresh read (no cache option)");
  const draftSource = readFileSync("app/api/intake/draft/route.ts", "utf8");
  ok(/\n    true,\n  \);\n  if \(member\.kind === "deny"\)/.test(draftSource), "only the draft GET asks for the cached, patient read");

  // ---- 3) retries on 429 -----------------------------------------------------------
  ok(SHEETS_PATIENT_BACKOFF_MS.join(",") === "400,800,1400,2000", "patient schedule 0.4 / 0.8 / 1.4 / 2 s");
  resetStub([membership("active")]);
  let delays: number[] = [];
  failures = { left: 4, status: 429 };
  let status = 0;
  let n = await reads(async () => {
    delays = [];
    status = await withInstantTimers(delays, async () => (await readIntakeDraft(getReq(MEMBER), draftIo())).status);
  });
  ok(status === 200 && n === 5, "draft GET: 4 failures then success on the 5th read (got status " + status + ", " + n + " reads)");
  ok(delays.join(",") === "400,800,1400,2000", "draft GET waits 0.4 / 0.8 / 1.4 / 2 s (got " + delays + ")");

  clearMembershipReadCache();
  failures = { left: 99, status: 429 };
  n = await reads(async () => {
    delays = [];
    status = await withInstantTimers(delays, async () => (await readIntakeDraft(getReq(MEMBER), draftIo())).status);
  });
  const total = delays.reduce((sum, ms) => sum + ms, 0);
  ok(status === 503 && n === 5, "draft GET: five failures end in 503 (got " + status + ", " + n + " reads)");
  ok(total <= SHEETS_RETRY_BUDGET_MS && total < 8000, "all waits together stay under 8 s (got " + total + " ms)");

  clearMembershipReadCache();
  failures = { left: 99, status: 429, retryAfter: "3" };
  n = await reads(async () => {
    delays = [];
    status = await withInstantTimers(delays, async () => (await readIntakeDraft(getReq(MEMBER), draftIo())).status);
  });
  ok(status === 503 && delays[0] === 3000, "Retry-After 3 s is honoured when longer than the schedule (got " + delays + ")");
  ok(delays.reduce((sum, ms) => sum + ms, 0) <= SHEETS_RETRY_BUDGET_MS, "Retry-After waits are capped by the 7 s budget (got " + delays + ")");

  clearMembershipReadCache();
  failures = { left: 99, status: 429 };
  n = await reads(async () => {
    delays = [];
    status = await withInstantTimers(delays, async () => (await putIntakeDraft(putReq(MEMBER, 5), draftIo())).status);
  });
  ok(status === 503 && n === 3 && delays.join(",") === "250,700", "a draft PUT keeps the short schedule (3 reads, 0.25 / 0.7 s; got " + n + ", " + delays + ")");

  clearMembershipReadCache();
  failures = { left: 99, status: 403 };
  n = await reads(async () => {
    delays = [];
    await withInstantTimers(delays, async () => readIntakeDraft(getReq(MEMBER), draftIo()).catch(() => null));
  });
  ok(n === 1 && delays.length === 0, "a 403 from Google is not retried");
  failures = { left: 0, status: 429 };

  // ---- 4) every membership write clears the cache (file store) -------------------
  const dir = mkdtempSync(path.join(tmpdir(), "sheets-weniger-store-"));
  setMembershipStoreTestHooks({ dir });
  setAuditStoreTestHooks({ dir: mkdtempSync(path.join(tmpdir(), "sheets-weniger-audit-")) });
  const at = "2026-12-13T09:00:00.000Z";
  const entity: Entity = {
    entityId: ENT, userEmail: OWNER, name: "Prüf GmbH", street: "Hafenstraße 4", zip: "20457", city: "Hamburg",
    stnr: "", ustId: "", createdAt: at, updatedAt: at, checkoutPrefill: "",
  };
  const seed = async (): Promise<void> => {
    ok((await findActiveMembership(MEMBER, ENT, { cached: true }))?.status === "active", "seed: the active member is read");
    ok(activeMembershipCacheSize() === 1, "seed: it is cached");
  };

  await insertMembership(membership("active", "m03"));
  ok(activeMembershipCacheSize() === 0, "insertMembership clears the cache");
  await seed();
  const changed = await changeMitwirkendeModules({ ownerEmail: OWNER, entity, membershipId: "mem-sw-1", moduleIds: ["m09", "m10"] });
  ok(changed.ok && activeMembershipCacheSize() === 0, "a module change clears the cache");
  ok((await findActiveMembership(MEMBER, ENT, { cached: true }))?.moduleIds === "m09,m10", "the next cached read already shows the new modules");

  await seed();
  const revoked = await revokeMitwirkende({ ownerEmail: OWNER, entity, membershipId: "mem-sw-1" });
  ok(revoked.ok && activeMembershipCacheSize() === 0, "a revoke clears the cache");
  ok((await findActiveMembership(MEMBER, ENT, { cached: true })) === null, "the next cached read sees the revoke at once");

  // Accepting an invite: another person's cached grant must not survive any membership write.
  const invitee = "eingeladen-sw@example.com";
  const token = await createInviteToken({ membershipId: "mem-sw-2", email: invitee });
  ok(Boolean(token), "invite token for the accept test");
  await insertMembership({ ...membership("pending", ""), membershipId: "mem-sw-2", memberEmail: invitee, tokenHash: hashInviteJti(token!), acceptedAt: "" });
  await replaceMembership(membership("active", "m03"));
  await seed();
  const accepted = await acceptInvite(token!, async () => entity);
  ok(accepted.ok && activeMembershipCacheSize() === 0, "accepting an invite clears the cache");
  ok((await findActiveMembership(invitee, ENT, { cached: true }))?.status === "active", "the new member is found right after accepting");
  setMembershipStoreTestHooks(null);

  console.log("check:sheets-weniger OK (" + allCalls.length + " stubbed Sheets calls)");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
