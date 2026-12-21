import { randomUUID } from "node:crypto";
import { clearEntityOwnerCache } from "@/lib/entity-owner-cache";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { writeDocumentIndex, readDocumentIndex, peekDocumentIndex } from "@/lib/document-index";
import { IntakeHeaderError, intakeHeaderProblem } from "@/lib/intake-header";
import { createSheetsClient } from "@/lib/sheets-client";
import { readCachedGrid, sheetsBatchGet, sheetsValuesGet } from "@/lib/sheets-grid";
import { undocumentedPaidSessionId } from "@/lib/account-paid-intake";
import {
  parseDocumentVersion,
  pickStoredDocument,
  recoverStoredDocumentId,
  rowHasStoredDocument,
  rowsInFamily,
} from "@/lib/documents";
import {
  coerceEntity,
  DEFAULT_ENTITY_NAME,
  entitiesForEmail,
  ENTITY_SHEET_COLUMNS,
  entityFieldForHeader,
  entityOwnedByEmail,
  entitySheetValues,
  latestEntities,
  normalizeCheckoutPrefill,
  parseEntity,
  toEntity,
  type CheckoutPrefillState,
  type Entity,
  type EntityInput,
} from "@/lib/entities";
import {
  getEntitiesSheetsTab,
  getProfilesSheetsTab,
  getReadinessSheetsTab,
  getSheetsTab,
  isSheetsConfigured,
  isStripeSecretConfigured,
} from "@/lib/env";
import {
  coerceAccountProfile,
  normalizeProfileName,
  parseAccountProfile,
  profileFieldForHeader,
  profileSheetValues,
  PROFILE_SHEET_COLUMNS,
  type AccountProfile,
} from "@/lib/profile";
import { SHEETS_CELL_SAFE_CHARS } from "@/lib/document-content";
import { DurableStoreError, intakePayloadLocator } from "@/lib/intake-payload";
import {
  createTtlSingleflight,
  INTAKE_READ_TTL_MS,
  isSheetsOutage,
  SHEETS_HEADER_TTL_MS,
  currentSheetsRoute,
  logSheetsFailure,
  retrySheetsCall,
  SheetsUnavailableError,
  sheetsStatusCode,
} from "@/lib/sheets-outage";
import { normalizeQueryId, queryIdsEqual } from "@/lib/query";
import {
  lookupStripeCustomerIdByEmail,
  verifyStripeCustomerId,
} from "@/lib/stripe";
import {
  coerceReadinessLead,
  emptyReadinessLead,
  parseReadinessLead,
  readinessSheetValues,
  READINESS_SHEET_COLUMNS,
  type ReadinessLead,
} from "@/lib/readiness";
import {
  SHEET_COLUMNS,
  coerceSheetRow,
  emailsEqual,
  emptySheetRow,
  sheetFieldForHeader,
  sheetRowFromValues,
  sheetRowValues,
  toSheetRow,
  type SheetRow,
} from "@/lib/types";
import type { BlobIo } from "@/lib/blob";
import { logError } from "@/lib/log-error";

export type IntakeStoreOverrides = {
  appendSheet?: (row: SheetRow) => Promise<void>;
  readSheets?: () => Promise<SheetRow[]>;
  blob?: BlobIo;
};

const FILE_NAME = "intakes.json";
const READINESS_FILE_NAME = "readiness-leads.json";
const ENTITIES_FILE_NAME = "entities.json";
const PROFILES_FILE_NAME = "profiles.json";

const SHEETS_GET_OPTS = {
  headers: {
    "Cache-Control": "no-cache, no-store",
    Pragma: "no-cache",
  },
} as const;

/** Used only when the grid width cannot be read. AZ is 52 columns. */
const SHEET_FALLBACK_COLUMN_COUNT = 52;

/** Every column of the intakes grid. A fixed `A2:AZ` window drops later cells. */
export function intakeValuesRange(columnCount: number): string {
  const count = Number.isFinite(columnCount) ? Math.max(1, Math.floor(columnCount)) : 1;
  return `A2:${columnA1(count - 1)}`;
}

export function intakeHeaderRange(columnCount: number): string {
  const count = Number.isFinite(columnCount) ? Math.max(1, Math.floor(columnCount)) : 1;
  return `A1:${columnA1(count - 1)}1`;
}

const SESSION_LOOKUP_BACKOFF_MS = [300, 500, 800, 800];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type StoreResult = {
  backend: "sheets" | "file";
  row: SheetRow;
  filePath?: string;
};

function isVercelRuntime(): boolean {
  return process.env.VERCEL === "1" || process.env.VERCEL === "true";
}

/**
 * The preview build smoke strips Sheets credentials so it cannot write
 * production rows. It still has to read and write the local file store.
 * Production never takes this path.
 */
function previewSmokeUsesFiles(): boolean {
  return (
    process.env.GOBD_BLOB_SMOKE === "1" && process.env.VERCEL_ENV !== "production"
  );
}

/** On Vercel a Sheets miss is a 503. The tmp file is not a second database. */
function rethrowSheetsOnVercel(error: unknown, op: string): void {
  if (!isVercelRuntime()) return;
  if (isSheetsOutage(error)) throw error;
  const status = sheetsStatusCode(error);
  logSheetsFailure(op, status);
  throw new SheetsUnavailableError(status);
}

/**
 * Local dev may keep the file fallback. On Vercel a file under /tmp is not a
 * successful save. The preview smoke is the only exception, and only for
 * @example.com while GOBD_BLOB_SMOKE=1 is set — never in production.
 */
export function fileFallbackCountsAsSuccess(row: SheetRow): boolean {
  if (!isVercelRuntime()) return true;
  if (process.env.VERCEL_ENV === "production") return false;
  if (process.env.GOBD_BLOB_SMOKE !== "1") return false;
  return row.email.trim().toLowerCase().endsWith("@example.com");
}

function isFsUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) {
    return false;
  }
  const code = (error as { code?: string }).code;
  return code === "EROFS" || code === "EACCES" || code === "EPERM";
}

/**
 * Locally: `process.cwd()/.data`. On Vercel the app filesystem is read-only
 * except `/tmp`, so we write under `os.tmpdir()` when `VERCEL=1`.
 */
export function getFileFallbackDir(): string {
  if (isVercelRuntime()) {
    return path.join(tmpdir(), "gobd-data");
  }
  return path.join(process.cwd(), ".data");
}

export function getFileFallbackPath(): string {
  return path.join(getFileFallbackDir(), FILE_NAME);
}

function tmpFallbackPath(): string {
  return path.join(tmpdir(), "gobd-data", FILE_NAME);
}

function readinessFilePath(dir: string): string {
  return path.join(dir, READINESS_FILE_NAME);
}

function tmpReadinessFallbackPath(): string {
  return path.join(tmpdir(), "gobd-data", READINESS_FILE_NAME);
}

function spreadsheetId(): string {
  const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  if (!id) {
    throw new Error("GOOGLE_SHEETS_SPREADSHEET_ID fehlt");
  }
  return id;
}

async function ensureSpreadsheetTab(tab: string): Promise<void> {
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  const meta = await sheets.spreadsheets.get({ spreadsheetId: id });
  const exists = meta.data.sheets?.some((sheet) => sheet.properties?.title === tab);
  if (exists) return;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: id,
    requestBody: {
      requests: [{ addSheet: { properties: { title: tab } } }],
    },
  });
}

const columnCountCache = createTtlSingleflight<number>(SHEETS_HEADER_TTL_MS);
const headerCache = createTtlSingleflight<string[]>(SHEETS_HEADER_TTL_MS);
const intakeValuesCache = createTtlSingleflight<string[][]>(INTAKE_READ_TTL_MS);
/** Header and rows for the sentence count. Never the header the write path extends. */
const fristHeaderCache = createTtlSingleflight<string[]>(SHEETS_HEADER_TTL_MS);
const fristValuesCache = createTtlSingleflight<string[][]>(INTAKE_READ_TTL_MS);
const entityHeaderCache = createTtlSingleflight<string[]>(SHEETS_HEADER_TTL_MS);
const entityValuesCache = createTtlSingleflight<string[][]>(INTAKE_READ_TTL_MS);
const readinessHeaderCache = createTtlSingleflight<string[]>(SHEETS_HEADER_TTL_MS);
const readinessValuesCache = createTtlSingleflight<string[][]>(INTAKE_READ_TTL_MS);
const profileHeaderCache = createTtlSingleflight<string[]>(SHEETS_HEADER_TTL_MS);
const profileValuesCache = createTtlSingleflight<string[][]>(INTAKE_READ_TTL_MS);
const rowsCache = createTtlSingleflight<{ backend: "sheets" | "file"; rows: SheetRow[] }>(
  INTAKE_READ_TTL_MS,
);

/**
 * Tests reset every intake cache. A production write does not: the header
 * stays, and the new row is written through the row cache.
 */
export function clearIntakeSheetCache(): void {
  columnCountCache.clear();
  headerCache.clear();
  intakeValuesCache.clear();
  fristHeaderCache.clear();
  fristValuesCache.clear();
  rowsCache.clear();
}

export function clearAllSheetReadCaches(): void {
  clearIntakeSheetCache();
  entityHeaderCache.clear();
  entityValuesCache.clear();
  readinessHeaderCache.clear();
  readinessValuesCache.clear();
  profileHeaderCache.clear();
  profileValuesCache.clear();
}

/** Forget only the row snapshot so the next read still uses the cached header. */
export function expireIntakeRowsCache(): void {
  intakeValuesCache.clear();
  fristValuesCache.clear();
  rowsCache.clear();
}

async function writeThroughIntakeRow(row: SheetRow): Promise<void> {
  await writeDocumentIndex(row);
  const cached = rowsCache.peek();
  if (!cached) return;
  const id = row.documentId.trim();
  const rows = [...cached.rows];
  if (!id) {
    rows.push(row);
  } else {
    const index = rows.findIndex((item) => item.documentId.trim() === id);
    if (index >= 0) rows[index] = row;
    else rows.push(row);
  }
  rowsCache.remember({ backend: cached.backend, rows });
  intakeValuesCache.clear();
  fristValuesCache.clear();
}

async function readIntakeColumnCount(tab: string): Promise<number> {
  try {
    return await retrySheetsCall("intakes.columnCount", async () => {
      const sheets = createSheetsClient();
      const meta = await sheets.spreadsheets.get({
        spreadsheetId: spreadsheetId(),
        fields: "sheets(properties(title,gridProperties(columnCount)))",
      });
      const sheet = meta.data.sheets?.find((item) => item.properties?.title === tab);
      const count = sheet?.properties?.gridProperties?.columnCount ?? 0;
      if (count > 0) return count;
      return SHEET_FALLBACK_COLUMN_COUNT;
    });
  } catch (error) {
    if (isSheetsOutage(error)) throw error;
    const status = sheetsStatusCode(error);
    if (isVercelRuntime()) {
      logSheetsFailure("intakes.columnCount", status);
      throw new SheetsUnavailableError(status);
    }
    console.error(
      "[store] Tabellenbreite nicht gelesen",
      JSON.stringify({ route: currentSheetsRoute(), op: "intakes.columnCount", status }),
    );
    return SHEET_FALLBACK_COLUMN_COUNT;
  }
}

async function intakeColumnCount(tab: string): Promise<number> {
  return columnCountCache.read(() => readIntakeColumnCount(tab));
}

async function materializeIntakeHeader(tab: string, header: string[]): Promise<string[]> {
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  if (header.length === 0) {
    await retrySheetsCall("intakes.header", () =>
      sheets.spreadsheets.values.append({
        spreadsheetId: id,
        range: `${tab}!A1`,
        valueInputOption: "RAW",
        requestBody: { values: [SHEET_COLUMNS as unknown as string[]] },
      }),
    );
    columnCountCache.remember(SHEET_COLUMNS.length);
    return [...SHEET_COLUMNS];
  }

  const missing = SHEET_COLUMNS.filter((col) => {
    const field = sheetFieldForHeader(col);
    if (!field) return true;
    return !header.some((cell) => sheetFieldForHeader(cell) === field);
  });
  if (missing.length === 0) return header;

  const next = [...header, ...missing];
  await retrySheetsCall("intakes.header", () =>
    sheets.spreadsheets.values.update({
      spreadsheetId: id,
      range: `${tab}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [next] },
    }),
  );
  columnCountCache.remember(next.length);
  return next;
}

async function ensureSheetHeader(): Promise<string[]> {
  const cached = headerCache.peek();
  if (cached) return cached;
  const tab = getSheetsTab();
  const knownWidth = columnCountCache.peek();
  const range = knownWidth
    ? `${tab}!${intakeHeaderRange(knownWidth)}`
    : `${tab}!1:1`;
  const [headerRows] = await sheetsBatchGet([range], "intakes.header");
  const header = await materializeIntakeHeader(tab, headerRows[0] ?? []);
  headerCache.remember(header);
  if (!knownWidth) columnCountCache.remember(Math.max(header.length, 1));
  return header;
}

async function appendSheetRow(row: SheetRow): Promise<void> {
  const header = await ensureSheetHeader();
  const sheets = createSheetsClient();
  await retrySheetsCall("intakes.append", () =>
    sheets.spreadsheets.values.append({
      spreadsheetId: spreadsheetId(),
      range: `${getSheetsTab()}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [sheetRowValues(row, header)] },
    }),
  );
}

async function readSheetValues(tab: string): Promise<string[][]> {
  const count = await intakeColumnCount(tab);
  const grid = await readCachedGrid({
    tab,
    op: "intakes",
    headerRange: intakeHeaderRange(count),
    valuesRange: intakeValuesRange(count),
    headerCache,
    valuesCache: intakeValuesCache,
    materializeHeader: (header) => materializeIntakeHeader(tab, header),
  });
  return grid.values;
}

/**
 * `fresh` re-reads the values (one values.get with a cached header). Without it
 * a fresh row snapshot was rebuilt from the 45 s values snapshot and still
 * missed a version appended on another instance.
 */
async function readSheetRows(fresh = false): Promise<SheetRow[]> {
  const tab = getSheetsTab();
  const count = await intakeColumnCount(tab);
  const grid = await readCachedGrid({
    tab,
    op: "intakes",
    headerRange: intakeHeaderRange(count),
    valuesRange: intakeValuesRange(count),
    headerCache,
    valuesCache: intakeValuesCache,
    materializeHeader: (header) => materializeIntakeHeader(tab, header),
    refreshValues: fresh,
  });
  return grid.values
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => recoverStoredDocumentId(sheetRowFromValues(grid.header, row)));
}

async function readRows(file: string): Promise<SheetRow[]> {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => coerceSheetRow(item))
      .filter((row): row is SheetRow => Boolean(row));
  } catch {
    return [];
  }
}

async function writeRows(dir: string, file: string, rows: SheetRow[]): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify(rows, null, 2), "utf8");
}

async function appendFileRow(row: SheetRow): Promise<string> {
  const primaryDir = getFileFallbackDir();
  const primaryFile = path.join(primaryDir, FILE_NAME);

  try {
    const rows = await readRows(primaryFile);
    rows.push(row);
    await writeRows(primaryDir, primaryFile, rows);
    return primaryFile;
  } catch (error) {
    const tmpFile = tmpFallbackPath();
    if (isFsUnavailable(error) && primaryFile !== tmpFile) {
      logError("[store] Datei-Fallback nicht beschreibbar — weiche auf tmpdir aus", error, { level: "warn" });
      const tmpDir = path.dirname(tmpFile);
      const rows = await readRows(tmpFile);
      rows.push(row);
      await writeRows(tmpDir, tmpFile, rows);
      return tmpFile;
    }
    throw error;
  }
}

function rowIdentity(row: SheetRow): string {
  return row.documentId || `${row.stripeSessionId}:${row.timestamp}`;
}

function mergeRows(primary: SheetRow[], extra: SheetRow[]): SheetRow[] {
  if (extra.length === 0) return primary;
  if (primary.length === 0) return extra;
  const seen = new Set(primary.map(rowIdentity));
  const merged = [...primary];
  for (const row of extra) {
    const key = rowIdentity(row);
    if (!seen.has(key)) {
      merged.push(row);
      seen.add(key);
    }
  }
  return merged;
}

async function readAllFileRows(): Promise<SheetRow[]> {
  const primary = await readRows(getFileFallbackPath());
  const tmpFile = tmpFallbackPath();
  if (tmpFile === getFileFallbackPath()) {
    return primary;
  }
  return mergeRows(primary, await readRows(tmpFile));
}

async function prepareDurableRow(
  row: SheetRow,
  blob?: BlobIo,
): Promise<SheetRow> {
  if (row.fragen.length <= SHEETS_CELL_SAFE_CHARS) return row;
  const { persistIntakePayload } = await import("@/lib/blob");
  const familyId = (row.parentDocumentId || row.documentId).trim();
  const documentId = row.documentId.trim() || familyId;
  const version = Number.parseInt(row.version, 10) || 1;
  const fragen = await persistIntakePayload(
    { familyId, documentId, version, json: row.fragen },
    blob,
  );
  return { ...row, fragen };
}

/** Shrink an oversized answer JSON before PDF generation or the sheet append. */
export async function prepareDurableIntakeRow(
  row: SheetRow,
  blob?: BlobIo,
): Promise<SheetRow> {
  const complete = { ...emptySheetRow(), ...row };
  if (!isSheetsConfigured() && !fileFallbackCountsAsSuccess(complete)) {
    throw new DurableStoreError();
  }
  return prepareDurableRow(complete, blob);
}

function isDurableReadError(error: unknown): boolean {
  if (error instanceof DurableStoreError) return true;
  return Boolean(
    error &&
      typeof error === "object" &&
      (error as { name?: string }).name === "BlobStorageError",
  );
}

async function hydrateRows(rows: SheetRow[], blob?: BlobIo): Promise<SheetRow[]> {
  if (!rows.some((row) => intakePayloadLocator(row.fragen))) return rows;
  const { resolveIntakePayload } = await import("@/lib/blob");
  return Promise.all(
    rows.map(async (row) => {
      if (!intakePayloadLocator(row.fragen)) return row;
      const fragen = await resolveIntakePayload(row.fragen, blob);
      return { ...row, fragen };
    }),
  );
}

async function writePreparedRecord(
  prepared: SheetRow,
  overrides?: IntakeStoreOverrides,
): Promise<StoreResult> {
  const sheetsOn = Boolean(overrides?.appendSheet) || isSheetsConfigured();
  if (sheetsOn) {
    try {
      if (overrides?.appendSheet) await overrides.appendSheet(prepared);
      else await appendSheetRow(prepared);
      await writeThroughIntakeRow(prepared);
      return { backend: "sheets", row: prepared };
    } catch (error) {
      if (isSheetsOutage(error)) throw error;
      const status = sheetsStatusCode(error);
      logSheetsFailure("intakes.append", status);
      if (!fileFallbackCountsAsSuccess(prepared)) {
        throw new SheetsUnavailableError(status);
      }
      console.error(
        "[store] Google Sheets append fehlgeschlagen — falle auf Datei zurück",
        JSON.stringify({ route: currentSheetsRoute(), op: "intakes.append", status }),
      );
    }
  } else if (!fileFallbackCountsAsSuccess(prepared)) {
    console.error("[store] dauerhafte Speicherung nicht verfügbar");
    throw new DurableStoreError();
  } else {
    console.warn(
      "[store] Google Sheets nicht konfiguriert — schreibe nach",
      getFileFallbackPath(),
    );
  }

  const filePath = await appendFileRow(prepared);
  await writeThroughIntakeRow(prepared);
  return { backend: "file", row: prepared, filePath };
}

export async function appendRecord(
  row: SheetRow,
  overrides?: IntakeStoreOverrides,
): Promise<StoreResult> {
  const prepared = await prepareDurableIntakeRow(row, overrides?.blob);
  return writePreparedRecord(prepared, overrides);
}

async function loadRowsUncached(
  overrides?: IntakeStoreOverrides,
  hydrate = true,
  fresh = false,
): Promise<{ backend: "sheets" | "file"; rows: SheetRow[] }> {
  const finish = async (rows: SheetRow[]) => {
    const ready = hydrate ? await hydrateRows(rows, overrides?.blob) : rows;
    return ready.map(recoverStoredDocumentId);
  };
  if (overrides?.readSheets || isSheetsConfigured()) {
    try {
      const sheetRows = overrides?.readSheets
        ? await overrides.readSheets()
        : await readSheetRows(fresh);
      const fileRows =
        overrides?.readSheets || isVercelRuntime() ? [] : await readAllFileRows();
      return { backend: "sheets", rows: await finish(mergeRows(sheetRows, fileRows)) };
    } catch (error) {
      if (overrides?.readSheets || isDurableReadError(error) || isSheetsOutage(error)) {
        throw error;
      }
      const status = sheetsStatusCode(error);
      if (isVercelRuntime()) {
        logSheetsFailure("intakes.read", status);
        throw new SheetsUnavailableError(status);
      }
      console.error(
        "[store] Google Sheets lesen fehlgeschlagen — falle auf Datei zurück",
        JSON.stringify({ route: currentSheetsRoute(), op: "intakes.read", status }),
      );
    }
  }
  return { backend: "file", rows: await finish(await readAllFileRows()) };
}

/**
 * The sheet snapshot stays without Blob bodies. A checkout return only needs
 * ids and the owner address; downloading every answer payload here is what
 * held the buyer on Stripe. Callers that read `fragen` hydrate after the cache.
 */
async function loadRows(
  overrides?: IntakeStoreOverrides,
  options?: { fresh?: boolean; hydrate?: boolean },
): Promise<{ backend: "sheets" | "file"; rows: SheetRow[] }> {
  const hydrate = options?.hydrate !== false;
  if (overrides?.readSheets || !isSheetsConfigured()) {
    return loadRowsUncached(overrides, hydrate);
  }
  const loaded = await rowsCache.read(
    () => loadRowsUncached(undefined, false, options?.fresh === true),
    options?.fresh,
  );
  if (!hydrate || !loaded.rows.some((row) => intakePayloadLocator(row.fragen))) return loaded;
  const rows = (await hydrateRows(loaded.rows)).map(recoverStoredDocumentId);
  const next = { backend: loaded.backend, rows };
  rowsCache.remember(next);
  return next;
}

async function rowWithPayload(row: SheetRow): Promise<SheetRow> {
  if (!intakePayloadLocator(row.fragen)) return row;
  const [full] = await hydrateRows([row]);
  return full ?? row;
}

/** Same read path as Konto, Bearbeitung and PDF, with optional test doubles. */
export async function readStoredIntakeRows(
  overrides?: IntakeStoreOverrides,
): Promise<SheetRow[]> {
  const loaded = await loadRows(overrides);
  return loaded.rows;
}

async function readDocumentRowById(documentId: string): Promise<SheetRow | null> {
  const tab = getSheetsTab();
  const header = await ensureSheetHeader();
  const column = header.findIndex((cell) => sheetFieldForHeader(cell) === "documentId");
  if (column < 0) return null;
  const letter = columnA1(column);
  const ids = await sheetsValuesGet(`${tab}!${letter}2:${letter}`, "intakes.documentId");
  let hit = -1;
  ids.forEach((row, index) => {
    if (queryIdsEqual(String(row[0] ?? ""), documentId)) hit = index;
  });
  if (hit < 0) return null;
  const sheetRow = hit + 2;
  const last = columnA1(Math.max(header.length - 1, 0));
  const line = await sheetsValuesGet(
    `${tab}!A${sheetRow}:${last}${sheetRow}`,
    "intakes.row",
  );
  return recoverStoredDocumentId(sheetRowFromValues(header, line[0] ?? []));
}

export async function findDocumentById(documentId: string): Promise<SheetRow | null> {
  const id = normalizeQueryId(documentId);
  if (!id) return null;
  const remembered = peekDocumentIndex(id) ?? (await readDocumentIndex(id));
  if (remembered) return remembered;
  const warm = rowsCache.peek();
  if (warm) {
    const row = pickStoredDocument(warm.rows, id);
    if (row) {
      await writeDocumentIndex(row);
      return row;
    }
    return null;
  }
  if (!isSheetsConfigured()) {
    const { rows } = await loadRows();
    return pickStoredDocument(rows, id);
  }
  try {
    const row = await readDocumentRowById(id);
    if (row?.documentId.trim()) await writeDocumentIndex(row);
    return row;
  } catch (error) {
    if (isSheetsOutage(error)) throw error;
    const status = sheetsStatusCode(error);
    if (isVercelRuntime()) {
      logSheetsFailure("intakes.documentId", status);
      throw new SheetsUnavailableError(status);
    }
    console.error(
      "[store] Dokumentzeile nicht gelesen",
      JSON.stringify({ route: currentSheetsRoute(), op: "intakes.documentId", status }),
    );
    const { rows } = await loadRows();
    return pickStoredDocument(rows, id);
  }
}

/** Submitted documents for this mailbox. A shared entity id is not access. */
export function documentsOwnedByEmail(
  rows: readonly SheetRow[],
  email: string,
): SheetRow[] {
  if (!email.trim()) return [];
  return rows
    .map(recoverStoredDocumentId)
    .filter((row) => rowHasStoredDocument(row) && emailsEqual(row.email, email))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export async function listDocumentsByEmail(email: string): Promise<SheetRow[]> {
  const { rows } = await loadRows();
  return documentsOwnedByEmail(rows, email);
}

/**
 * Intake rows for the sentence count. Uses the header as it is stored.
 * Answer blobs stay put; callers that need one payload load it themselves.
 */
export async function readIntakeRowsSnapshot(): Promise<SheetRow[]> {
  if (!isSheetsConfigured()) return readAllFileRows();
  const tab = getSheetsTab();
  const count = await intakeColumnCount(tab);
  const grid = await readCachedGrid({
    tab,
    op: "intakes-readonly",
    headerRange: intakeHeaderRange(count),
    valuesRange: intakeValuesRange(count),
    headerCache: fristHeaderCache,
    valuesCache: fristValuesCache,
    missingHeader: "return",
  });
  const hasRows = grid.values.some((row) => row.some((cell) => cell.trim()));
  const problem = hasRows ? intakeHeaderProblem(grid.header) : null;
  if (problem) throw new IntakeHeaderError(problem.kind, problem.columns);
  return grid.values
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => recoverStoredDocumentId(sheetRowFromValues(grid.header, row)));
}

export async function listDocumentFamily(documentId: string): Promise<SheetRow[]> {
  if (!documentId) return [];
  const { backend, rows } = await loadRows();
  const family = rowsInFamily(rows, documentId);
  if (family.length > 0 || backend !== "sheets") return family;
  // A new version written on another instance is not in this snapshot yet.
  const fresh = await loadRows(undefined, { fresh: true });
  return rowsInFamily(fresh.rows, documentId);
}

/**
 * Newest paid checkout for this e-mail, including the webhook row that exists
 * before a document id. Lets /intake resume the Betriebs-Check after login.
 */
export async function findLatestPaidCheckoutByEmail(
  email: string,
): Promise<SheetRow | null> {
  if (!email.trim()) return null;
  const { rows } = await loadRows();
  const matches = rows
    .filter(
      (row) =>
        emailsEqual(row.email, email) &&
        Boolean(row.stripeSessionId.trim()) &&
        isPaidLikeStatus(row.status),
    )
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return matches[0] ?? null;
}

/**
 * Paid checkout for this mailbox that has no submitted document yet.
 * Used so /account can open that intake. Another mailbox's rows are ignored.
 */
export async function findUndocumentedPaidSessionId(email: string): Promise<string> {
  if (!email.trim()) return "";
  const { rows } = await loadRows();
  return undocumentedPaidSessionId(rows, email);
}

export async function findRowByStripeSessionId(
  sessionId: string,
): Promise<SheetRow | null> {
  const normalized = normalizeQueryId(sessionId);
  if (!normalized) return null;
  const { rows } = await loadRows(undefined, { hydrate: false });
  const match =
    rows.filter((row) => queryIdsEqual(row.stripeSessionId, normalized)).at(-1) ?? null;
  return match ? rowWithPayload(match) : null;
}

function stripeCustomerIdFromRow(row: SheetRow): string {
  return row.stripeCustomerId.trim();
}

/** Paid webhook rows and completed (non-stub) intake rows. */
function isPaidLikeStatus(status: string): boolean {
  const s = status.trim().toLowerCase();
  return (
    s === "paid" ||
    s.startsWith("paid") ||
    s === "intake_submitted" ||
    s === "intake_resubmitted"
  );
}

function candidateCustomerIdsFromRows(
  rows: SheetRow[],
  email: string,
): string[] {
  const forEmail = rows.filter((row) => emailsEqual(row.email, email));
  const byTime = (a: SheetRow, b: SheetRow) =>
    b.timestamp.localeCompare(a.timestamp);
  const ids: string[] = [];
  const seen = new Set<string>();
  const push = (id: string) => {
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    ids.push(trimmed);
  };

  for (const row of forEmail
    .filter((row) => isPaidLikeStatus(row.status) && stripeCustomerIdFromRow(row))
    .sort(byTime)) {
    push(stripeCustomerIdFromRow(row));
  }
  for (const row of forEmail
    .filter((row) => stripeCustomerIdFromRow(row))
    .sort(byTime)) {
    push(stripeCustomerIdFromRow(row));
  }
  return ids;
}

export async function persistLinkedStripeCustomerId(
  email: string,
  customerId: string,
): Promise<void> {
  try {
    await appendRecord(
      toSheetRow({
        identity: {
          email,
          company: "",
          stripeSessionId: "",
          stripeCustomerId: customerId,
          stub: false,
        },
        status: "stripe_customer_linked",
        deliveryStatus: "",
      }),
    );
  } catch (error) {
    logError("[store] stripe_customer_id aus Stripe-Lookup konnte nicht gespeichert werden", error);
  }
}

export type ResolvedStripeCustomer = {
  customerId: string | null;
  lookupFailed: boolean;
  forbidden?: boolean;
};

/**
 * Resolve a Stripe customer that exists under the current STRIPE_SECRET_KEY.
 * Sheet/cache ids are verified (`customers.retrieve`). Missing, deleted, or
 * wrong-mode ids are skipped — then `customers.list` by e-mail. A recovered
 * Live id is persisted so later lookups do not keep serving the stale id.
 *
 * Bisherige Wahl per E-Mail. Weiter genutzt von findLatestStripeCustomerIdByEmail
 * (Checkout, Intake, Konto-Bindung).
 */
export async function resolveLegacyStripeCustomerForEmail(
  email: string,
): Promise<ResolvedStripeCustomer> {
  if (!email.trim()) return { customerId: null, lookupFailed: false };

  const { rows } = await loadRows();
  const candidates = candidateCustomerIdsFromRows(rows, email);

  if (!isStripeSecretConfigured()) {
    return { customerId: candidates[0] ?? null, lookupFailed: false };
  }

  for (const id of candidates) {
    const verified = await verifyStripeCustomerId(id);
    if (verified === "valid") {
      return { customerId: id, lookupFailed: false };
    }
  }

  const listed = await lookupStripeCustomerIdByEmail(email);
  if (listed.lookupFailed) {
    return { customerId: null, lookupFailed: true };
  }
  if (listed.id) {
    if (!candidates.includes(listed.id)) {
      await persistLinkedStripeCustomerId(email, listed.id);
    }
    return { customerId: listed.id, lookupFailed: false };
  }
  return { customerId: null, lookupFailed: false };
}

export type CustomerFirmAccessIo = {
  listEntitiesByEmail: (email: string) => Promise<Entity[]>;
  getEntity: (entityId: string) => Promise<Entity | null>;
  findActiveMembership: (email: string, entityId: string) => Promise<{ ownerEmail: string } | null>;
};

/**
 * B/C zu #455: Welche Regel gilt? Firmenregel mit Firma und Owner, oder die
 * bisherige Auswahl per E-Mail (legacy). Bei ownerOnly (Default, für Portal,
 * Billing und Kündigung) erhalten Mitwirkende keinen Zugriff auf den Customer
 * des Inhabers (kind: "forbidden"). Eine fremde oder unbekannte Firmenangabe
 * wird ignoriert.
 */
export async function customerFirmForRequest(
  email: string,
  requestedEntityId: string,
  io: CustomerFirmAccessIo,
  options: { ownerOnly?: boolean } = {},
): Promise<
  | { kind: "firm"; entityId: string; ownerEmail: string; count: number }
  | { kind: "legacy" }
  | { kind: "forbidden" }
> {
  const ownerOnly = options.ownerOnly ?? true;
  const owned = await io.listEntitiesByEmail(email);
  const requested = requestedEntityId.trim();
  if (requested) {
    const own = owned.find((item) => item.entityId === requested);
    if (own) return { kind: "firm", entityId: own.entityId, ownerEmail: email, count: owned.length };
    try {
      const membership = await io.findActiveMembership(email, requested);
      const entity = membership ? await io.getEntity(requested) : null;
      if (membership && entity && emailsEqual(entity.userEmail, membership.ownerEmail)) {
        if (ownerOnly) {
          return { kind: "forbidden" };
        }
        // Nur für Lese-Prüfungen (ownerOnly: false): Customer genau dieser Firma, kein Alt-Fallback.
        return { kind: "firm", entityId: entity.entityId, ownerEmail: entity.userEmail, count: 2 };
      }
    } catch {
      // Mitwirkung nicht lesbar: wie fremd behandeln
    }
  }
  if (owned.length === 1 && (owned[0]?.entityId ?? "").trim()) {
    return { kind: "firm", entityId: owned[0]!.entityId.trim(), ownerEmail: email, count: 1 };
  }
  return { kind: "legacy" };
}

/**
 * Serverseitige Inhaber-Prüfung für Portal, Billing und Kündigung:
 * true, wenn der angemeldete Nutzer bei dieser Firma nur Mitwirkender ist.
 */
export async function isContributorBillingForbidden(
  email: string,
  requestedEntityId: string,
): Promise<boolean> {
  const requested = requestedEntityId.trim();
  if (!email.trim() || !requested) return false;
  try {
    const choice = await customerFirmForRequest(
      email,
      requested,
      {
        listEntitiesByEmail,
        getEntity,
        findActiveMembership: async (memberEmail, entityId) =>
          (await import("@/lib/membership-store")).findActiveMembership(memberEmail, entityId),
      },
      { ownerOnly: true },
    );
    return choice.kind === "forbidden";
  } catch (error) {
    logError("[store] Inhaber-Prüfung für Abrechnung nicht lesbar", error, { level: "warn" });
    return false;
  }
}

/**
 * Portal, Billing, Kündigung, Abo-Prüfung: Customer pro Firma über
 * metadata.entityId (Option A zu #455, lib/stripe-customer-choice.ts).
 * Standardmäßig nur für den Inhaber (ownerOnly: true); Mitwirkende erhalten
 * keinen Stripe-Customer des Inhabers. Ohne Stripe bleibt die Sheet-ID wie bisher.
 */
export async function resolveStripeCustomerForEmail(
  email: string,
  options: { entityId?: string; ownerOnly?: boolean } = {},
): Promise<ResolvedStripeCustomer> {
  if (!email.trim()) return { customerId: null, lookupFailed: false };
  const ownerOnly = options.ownerOnly ?? true;
  if (ownerOnly && (options.entityId ?? "").trim()) {
    if (await isContributorBillingForbidden(email, options.entityId ?? "")) {
      return { customerId: null, lookupFailed: false, forbidden: true };
    }
  }
  if (!isStripeSecretConfigured()) {
    const { rows } = await loadRows();
    return { customerId: candidateCustomerIdsFromRows(rows, email)[0] ?? null, lookupFailed: false };
  }

  const { rows } = await loadRows();
  const valid: string[] = [];
  for (const id of candidateCustomerIdsFromRows(rows, email)) {
    if ((await verifyStripeCustomerId(id)) === "valid") valid.push(id);
  }

  let choice: Awaited<ReturnType<typeof customerFirmForRequest>>;
  try {
    choice = await customerFirmForRequest(
      email,
      options.entityId ?? "",
      {
        listEntitiesByEmail,
        getEntity,
        findActiveMembership: async (memberEmail, entityId) =>
          (await import("@/lib/membership-store")).findActiveMembership(memberEmail, entityId),
      },
      { ownerOnly },
    );
  } catch (error) {
    logError("[store] Firmen für Customer-Auswahl nicht lesbar", error, { level: "warn" });
    return { customerId: null, lookupFailed: true };
  }
  if (choice.kind === "forbidden") return { customerId: null, lookupFailed: false, forbidden: true };
  if (choice.kind === "legacy") return resolveLegacyStripeCustomerForEmail(email);

  const sheetIds = valid;

  const { chooseStripeCustomerForEmail, stripeCustomerChoiceIo } = await import("@/lib/stripe-customer-choice");
  const { getStripe } = await import("@/lib/stripe");
  return chooseStripeCustomerForEmail(
    {
      email: choice.ownerEmail,
      sheetIds,
      firms: { entityId: choice.entityId, count: choice.count },
      legacyCustomerId: null,
    },
    stripeCustomerChoiceIo(getStripe()),
  );
}

/**
 * Latest Stripe customer id for this e-mail that is valid in the current
 * Stripe mode. Prefers paid/intake rows, then any stored id, then Stripe list.
 */
export async function findLatestStripeCustomerIdByEmail(
  email: string,
): Promise<string | null> {
  const resolved = await resolveLegacyStripeCustomerForEmail(email);
  return resolved.customerId;
}

function latestRowForSession(
  rows: SheetRow[],
  sessionId: string,
): SheetRow | null {
  const matches = rows.filter(
    (row) =>
      rowHasStoredDocument(row) &&
      row.stripeSessionId &&
      queryIdsEqual(row.stripeSessionId, sessionId),
  );
  if (matches.length === 0) return null;
  const sorted = [...matches].sort((a, b) => {
    const versionDiff = parseDocumentVersion(b) - parseDocumentVersion(a);
    if (versionDiff !== 0) return versionDiff;
    return b.timestamp.localeCompare(a.timestamp);
  });
  return sorted[0] ?? null;
}

/**
 * Latest PDF row for a Stripe (or stub) checkout session.
 * Pass `attempts` > 1 to retry load+lookup across Sheets read-after-write lag.
 */
export async function findLatestDocumentByStripeSessionId(
  sessionId: string,
  options?: { attempts?: number; backoffMs?: readonly number[] },
): Promise<SheetRow | null> {
  const normalized = normalizeQueryId(sessionId);
  if (!normalized) return null;
  const attempts = Math.max(1, options?.attempts ?? 1);
  const backoff = options?.backoffMs ?? SESSION_LOOKUP_BACKOFF_MS;

  for (let i = 0; i < attempts; i++) {
    if (i > 0) {
      const wait = backoff[Math.min(i - 1, backoff.length - 1)] ?? 500;
      await sleep(wait);
    }
    const { backend, rows } = await loadRows(undefined, { fresh: i > 0, hydrate: false });
    const match = latestRowForSession(rows, normalized);
    if (match) return rowWithPayload(match);
    if (backend !== "sheets") break;
  }
  return null;
}

/**
 * Instance snapshot first, then one fresh values read. The append finishes
 * before POST /api/intake answers, so one re-read sees the new version; more
 * retries only cost quota (the pending page polls on its own).
 */
const SUCCESS_LOOKUP_ATTEMPTS = 2;

/**
 * Row for /success from one snapshot. A requested document_id wins. The
 * session's latest row is only a fallback once the fresh retries also missed the
 * id: a stale snapshot without a new version must not show the older one.
 */
export function successRowFromRows(
  rows: SheetRow[],
  input: { documentId: string; sessionId: string; sessionFallback: boolean },
): SheetRow | null {
  if (input.documentId) {
    const byId = pickStoredDocument(rows, input.documentId);
    if (byId) return byId;
    if (!input.sessionFallback) return null;
  }
  return input.sessionId ? latestRowForSession(rows, input.sessionId) : null;
}

/** Prefer document_id, then session_id, with retries for Sheets lag. */
export async function findSuccessDocument(input: {
  documentId?: string;
  sessionId?: string;
}): Promise<SheetRow | null> {
  const documentId = normalizeQueryId(input.documentId);
  const sessionId = normalizeQueryId(input.sessionId);
  if (!documentId && !sessionId) return null;

  const attempts = SUCCESS_LOOKUP_ATTEMPTS;
  let found: SheetRow | null = null;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) {
      const wait =
        SESSION_LOOKUP_BACKOFF_MS[
          Math.min(i - 1, SESSION_LOOKUP_BACKOFF_MS.length - 1)
        ] ?? 500;
      await sleep(wait);
    }
    const { backend, rows } = await loadRows(undefined, { fresh: i > 0, hydrate: false });
    const last = i === attempts - 1 || backend !== "sheets";
    found = successRowFromRows(rows, {
      documentId,
      sessionId,
      sessionFallback: last,
    });
    if (found || last) break;
  }
  return found ? rowWithPayload(found) : null;
}

export type ReadinessStoreResult = {
  backend: "sheets" | "file";
  lead: ReadinessLead;
  filePath?: string;
};

async function ensureReadinessSheetHeader(): Promise<string[]> {
  const tab = getReadinessSheetsTab();
  await ensureSpreadsheetTab(tab);
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  const existing = await sheets.spreadsheets.values.get(
    {
      spreadsheetId: id,
      range: `${tab}!A1:AZ1`,
    },
    SHEETS_GET_OPTS,
  );
  const header = (existing.data.values?.[0] ?? []).map((cell) => String(cell));

  if (header.length === 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: id,
      range: `${tab}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [READINESS_SHEET_COLUMNS as unknown as string[]] },
    });
    return [...READINESS_SHEET_COLUMNS];
  }

  const missing = READINESS_SHEET_COLUMNS.filter((col) => !header.includes(col));
  if (missing.length === 0) {
    return header;
  }

  const next = [...header, ...missing];
  await sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${tab}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [next] },
  });
  return next;
}

async function appendReadinessSheetRow(lead: ReadinessLead): Promise<void> {
  const header = await ensureReadinessSheetHeader();
  const sheets = createSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: spreadsheetId(),
    range: `${getReadinessSheetsTab()}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [readinessSheetValues(lead, header)] },
  });
  readinessValuesCache.clear();
}

async function upsertReadinessSheetRow(lead: ReadinessLead): Promise<void> {
  const header = await ensureReadinessSheetHeader();
  const tab = getReadinessSheetsTab();
  const values = await sheetsValuesGet(`${tab}!A2:AZ`, "readiness.upsertRead");
  const idIndex = header.indexOf("lead_id");
  let rowNumber = -1;
  if (idIndex >= 0) {
    for (let index = 0; index < values.length; index += 1) {
      if (queryIdsEqual(values[index]?.[idIndex] ?? "", lead.leadId)) rowNumber = index + 2;
    }
  }
  const row = readinessSheetValues(lead, header);
  if (rowNumber < 2) {
    await appendReadinessSheetRow(lead);
    return;
  }
  const sheets = createSheetsClient();
  await retrySheetsCall("readiness.upsert", () =>
    sheets.spreadsheets.values.update({
      spreadsheetId: spreadsheetId(),
      range: `${tab}!A${rowNumber}`,
      valueInputOption: "RAW",
      requestBody: { values: [row] },
    }),
  );
  readinessValuesCache.clear();
}

async function readReadinessSheetRows(fresh = false): Promise<ReadinessLead[]> {
  const tab = getReadinessSheetsTab();
  const grid = await readCachedGrid({
    tab,
    op: "readiness",
    headerRange: "A1:AZ1",
    valuesRange: "A2:AZ",
    headerCache: readinessHeaderCache,
    valuesCache: readinessValuesCache,
    materializeHeader: async (header) => header,
    reuseValues: !fresh,
  });
  return grid.values
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => parseReadinessLead(grid.header, row));
}

async function readReadinessFileRows(file: string): Promise<ReadinessLead[]> {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => coerceReadinessLead(item))
      .filter((row): row is ReadinessLead => Boolean(row));
  } catch {
    return [];
  }
}

async function writeReadinessFileRows(
  dir: string,
  file: string,
  rows: ReadinessLead[],
): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify(rows, null, 2), "utf8");
}

async function appendReadinessFileRow(lead: ReadinessLead): Promise<string> {
  const primaryDir = getFileFallbackDir();
  const primaryFile = readinessFilePath(primaryDir);

  try {
    const rows = await readReadinessFileRows(primaryFile);
    rows.push(lead);
    await writeReadinessFileRows(primaryDir, primaryFile, rows);
    return primaryFile;
  } catch (error) {
    const tmpFile = tmpReadinessFallbackPath();
    if (isFsUnavailable(error) && primaryFile !== tmpFile) {
      logError("[store] Readiness-Datei-Fallback nicht beschreibbar — weiche auf tmpdir aus", error, { level: "warn" });
      const tmpDir = path.dirname(tmpFile);
      const rows = await readReadinessFileRows(tmpFile);
      rows.push(lead);
      await writeReadinessFileRows(tmpDir, tmpFile, rows);
      return tmpFile;
    }
    throw error;
  }
}

function mergeReadinessLeads(
  primary: ReadinessLead[],
  extra: ReadinessLead[],
): ReadinessLead[] {
  if (extra.length === 0) return primary;
  if (primary.length === 0) return extra;
  const seen = new Set(primary.map((row) => row.leadId || `${row.email}:${row.timestamp}`));
  const merged = [...primary];
  for (const row of extra) {
    const key = row.leadId || `${row.email}:${row.timestamp}`;
    if (!seen.has(key)) {
      merged.push(row);
      seen.add(key);
    }
  }
  return merged;
}

async function readAllReadinessFileRows(): Promise<ReadinessLead[]> {
  const primary = await readReadinessFileRows(readinessFilePath(getFileFallbackDir()));
  const tmpFile = tmpReadinessFallbackPath();
  if (tmpFile === readinessFilePath(getFileFallbackDir())) {
    return primary;
  }
  return mergeReadinessLeads(primary, await readReadinessFileRows(tmpFile));
}

export function getReadinessFileFallbackPath(): string {
  return readinessFilePath(getFileFallbackDir());
}

export async function appendReadinessLead(
  lead: ReadinessLead,
): Promise<ReadinessStoreResult> {
  const complete = { ...emptyReadinessLead(), ...lead };
  if (isSheetsConfigured()) {
    try {
      await appendReadinessSheetRow(complete);
      return { backend: "sheets", lead: complete };
    } catch (error) {
      rethrowSheetsOnVercel(error, "readiness.append");
      logError("[store] Readiness Google Sheets append fehlgeschlagen — falle auf Datei zurück", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  } else {
    console.warn(
      "[store] Google Sheets nicht konfiguriert — schreibe Readiness nach",
      getReadinessFileFallbackPath(),
    );
  }

  const filePath = await appendReadinessFileRow(complete);
  return { backend: "file", lead: complete, filePath };
}

async function upsertReadinessFileRow(lead: ReadinessLead): Promise<string> {
  const write = async (dir: string, file: string) => {
    const rows = await readReadinessFileRows(file);
    const index = rows.findLastIndex((row) => queryIdsEqual(row.leadId, lead.leadId));
    if (index >= 0) rows[index] = lead;
    else rows.push(lead);
    await writeReadinessFileRows(dir, file, rows);
    return file;
  };
  const primaryDir = getFileFallbackDir();
  const primaryFile = readinessFilePath(primaryDir);
  try {
    return await write(primaryDir, primaryFile);
  } catch (error) {
    const tmpFile = tmpReadinessFallbackPath();
    if (isFsUnavailable(error) && primaryFile !== tmpFile) {
      return write(path.dirname(tmpFile), tmpFile);
    }
    throw error;
  }
}

export async function upsertReadinessLead(
  lead: ReadinessLead,
): Promise<ReadinessStoreResult> {
  const complete = { ...emptyReadinessLead(), ...lead };
  if (isSheetsConfigured()) {
    try {
      await upsertReadinessSheetRow(complete);
      return { backend: "sheets", lead: complete };
    } catch (error) {
      rethrowSheetsOnVercel(error, "readiness.upsert");
      logError("[store] Readiness Google Sheets upsert fehlgeschlagen — falle auf Datei zurück", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }

  const filePath = await upsertReadinessFileRow(complete);
  return { backend: "file", lead: complete, filePath };
}

async function loadReadinessLeads(fresh = false): Promise<{
  backend: "sheets" | "file";
  rows: ReadinessLead[];
}> {
  if (isSheetsConfigured()) {
    try {
      const sheetRows = await readReadinessSheetRows(fresh);
      if (isVercelRuntime()) return { backend: "sheets", rows: sheetRows };
      const fileRows = await readAllReadinessFileRows();
      return { backend: "sheets", rows: mergeReadinessLeads(sheetRows, fileRows) };
    } catch (error) {
      rethrowSheetsOnVercel(error, "readiness.read");
      logError("[store] Readiness Google Sheets lesen fehlgeschlagen — falle auf Datei zurück", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }
  return { backend: "file", rows: await readAllReadinessFileRows() };
}

export async function findReadinessLeadById(
  leadId: string,
  options?: { fresh?: boolean },
): Promise<ReadinessLead | null> {
  const id = normalizeQueryId(leadId);
  if (!id) return null;
  const { rows } = await loadReadinessLeads(options?.fresh === true);
  const matches = rows.filter((row) => queryIdsEqual(row.leadId, id));
  return matches.at(-1) ?? null;
}

/** Latest Ampel row for this address and answer code. Pass `fresh` to skip the sheet cache. */
export async function findLatestAmpelReadinessLead(
  email: string,
  answers: string,
  options?: { fresh?: boolean },
): Promise<ReadinessLead | null> {
  const normalized = email.trim().toLowerCase();
  const code = answers.trim();
  if (!normalized || !code) return null;
  const { rows } = await loadReadinessLeads(options?.fresh === true);
  const matches = rows.filter(
    (row) => row.email.trim().toLowerCase() === normalized && row.ampelAnswers.trim() === code,
  );
  return matches.at(-1) ?? null;
}

/** Ampel rows for one address, including rows kept after a withdrawal. */
export async function listAmpelReadinessLeadsByEmail(
  email: string,
  options?: { fresh?: boolean },
): Promise<ReadinessLead[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const { rows } = await loadReadinessLeads(options?.fresh === true);
  return rows.filter((row) => row.email.trim().toLowerCase() === normalized && row.leadId.startsWith("ampel-"));
}

/** Kanzlei-Merkblatt rows for one address, including rows kept after a withdrawal. */
export async function listKanzleiReadinessLeadsByEmail(
  email: string,
  options?: { fresh?: boolean },
): Promise<ReadinessLead[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const { rows } = await loadReadinessLeads(options?.fresh === true);
  return rows.filter((row) => row.email.trim().toLowerCase() === normalized && row.leadId.startsWith("kanzlei-"));
}

/**
 * Ampel rows for the internal count. A Sheets 429/503 is not replaced with
 * the local file. This read does not change stored rows.
 */
export async function listAmpelLeads(): Promise<ReadinessLead[]> {
  const ampelRows = (rows: ReadinessLead[]) =>
    rows.filter((row) => row.leadId.startsWith("ampel-"));
  if (isSheetsConfigured()) {
    try {
      return ampelRows(await readReadinessSheetRows(true));
    } catch (error) {
      if (isSheetsOutage(error)) throw error;
      throw new SheetsUnavailableError(sheetsStatusCode(error));
    }
  }
  if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }
  return ampelRows(await readAllReadinessFileRows());
}

/**
 * All readiness rows for the Ampel deletion job and one-off cleanup.
 * A Sheets error throws (never falls back to the local file on Vercel).
 */
export async function listAllReadinessLeadsStrict(): Promise<ReadinessLead[]> {
  if (isSheetsConfigured()) {
    try {
      return await readReadinessSheetRows(true);
    } catch (error) {
      if (isSheetsOutage(error)) throw error;
      throw new SheetsUnavailableError(sheetsStatusCode(error));
    }
  }
  if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }
  return readAllReadinessFileRows();
}

export type EntityStoreResult = {
  backend: "sheets" | "file";
  entity: Entity;
  filePath?: string;
};

function entitiesFilePath(dir: string): string {
  return path.join(dir, ENTITIES_FILE_NAME);
}

function tmpEntitiesFallbackPath(): string {
  return path.join(tmpdir(), "gobd-data", ENTITIES_FILE_NAME);
}

export function getEntitiesFileFallbackPath(): string {
  return entitiesFilePath(getFileFallbackDir());
}

async function ensureEntitiesSheetHeader(): Promise<string[]> {
  const tab = getEntitiesSheetsTab();
  await ensureSpreadsheetTab(tab);
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  const existing = await sheets.spreadsheets.values.get(
    {
      spreadsheetId: id,
      range: `${tab}!A1:AZ1`,
    },
    SHEETS_GET_OPTS,
  );
  const header = (existing.data.values?.[0] ?? []).map((cell) => String(cell));

  if (header.length === 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: id,
      range: `${tab}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [ENTITY_SHEET_COLUMNS as unknown as string[]] },
    });
    return [...ENTITY_SHEET_COLUMNS];
  }

  const missing = ENTITY_SHEET_COLUMNS.filter((col) => {
    const field = entityFieldForHeader(col);
    if (!field) return true;
    return !header.some((cell) => entityFieldForHeader(cell) === field);
  });
  if (missing.length === 0) {
    return header;
  }

  const next = [...header, ...missing];
  await sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${tab}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [next] },
  });
  return next;
}

function clearEntityReadCache(): void {
  entityHeaderCache.clear();
  entityValuesCache.clear();
  clearEntityOwnerCache();
}

async function appendEntitySheetRow(entity: Entity): Promise<void> {
  const header = await ensureEntitiesSheetHeader();
  const sheets = createSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: spreadsheetId(),
    range: `${getEntitiesSheetsTab()}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [entitySheetValues(entity, header)] },
  });
  clearEntityReadCache();
}

async function readEntitySheetRows(): Promise<Entity[]> {
  const tab = getEntitiesSheetsTab();
  // Value snapshots are per instance and outlive the redirect to /account.
  // Reusing one hides a company that was just appended on another instance.
  const grid = await readCachedGrid({
    tab,
    op: "entities",
    headerRange: "A1:AZ1",
    valuesRange: "A2:AZ",
    headerCache: entityHeaderCache,
    valuesCache: entityValuesCache,
    materializeHeader: async (header) => header,
    reuseValues: false,
    staleOnError: true,
  });
  return grid.values
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => parseEntity(grid.header, row));
}

async function requireStoredEntity(email: string, entityId: string): Promise<void> {
  const stored = await listEntitiesByEmail(email);
  if (stored.some((row) => row.entityId === entityId)) return;
  throw new Error("Die Firma konnte nicht angelegt werden. Bitte versuchen Sie es erneut.");
}

async function readEntityFileRows(file: string): Promise<Entity[]> {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => coerceEntity(item))
      .filter((row): row is Entity => Boolean(row));
  } catch {
    return [];
  }
}

async function writeEntityFileRows(
  dir: string,
  file: string,
  rows: Entity[],
): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify(rows, null, 2), "utf8");
  clearEntityOwnerCache();
}

function mergeEntities(primary: Entity[], extra: Entity[]): Entity[] {
  if (extra.length === 0) return primary;
  if (primary.length === 0) return extra;
  const map = new Map<string, Entity>();
  for (const row of [...primary, ...extra]) {
    if (!row.entityId) continue;
    const prev = map.get(row.entityId);
    if (!prev || row.updatedAt.localeCompare(prev.updatedAt) >= 0) {
      map.set(row.entityId, row);
    }
  }
  return [...map.values()];
}

async function readAllEntityFileRows(): Promise<Entity[]> {
  const primary = await readEntityFileRows(entitiesFilePath(getFileFallbackDir()));
  const tmpFile = tmpEntitiesFallbackPath();
  if (tmpFile === entitiesFilePath(getFileFallbackDir())) {
    return primary;
  }
  return mergeEntities(primary, await readEntityFileRows(tmpFile));
}

async function appendEntityFileRow(entity: Entity): Promise<string> {
  const primaryDir = getFileFallbackDir();
  const primaryFile = entitiesFilePath(primaryDir);

  try {
    const rows = await readEntityFileRows(primaryFile);
    const next = upsertEntityRow(rows, entity);
    await writeEntityFileRows(primaryDir, primaryFile, next);
    return primaryFile;
  } catch (error) {
    const tmpFile = tmpEntitiesFallbackPath();
    if (isFsUnavailable(error) && primaryFile !== tmpFile) {
      logError("[store] Entities-Datei-Fallback nicht beschreibbar — weiche auf tmpdir aus", error, { level: "warn" });
      const tmpDir = path.dirname(tmpFile);
      const rows = await readEntityFileRows(tmpFile);
      const next = upsertEntityRow(rows, entity);
      await writeEntityFileRows(tmpDir, tmpFile, next);
      return tmpFile;
    }
    throw error;
  }
}

function upsertEntityRow(rows: Entity[], entity: Entity): Entity[] {
  let replaced = false;
  const next = rows.map((row) => {
    if (row.entityId !== entity.entityId) return row;
    replaced = true;
    return entity;
  });
  if (!replaced) next.push(entity);
  return next;
}

async function updateEntitySheetRow(entity: Entity): Promise<boolean> {
  const header = await ensureEntitiesSheetHeader();
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  const tab = getEntitiesSheetsTab();
  const result = await sheets.spreadsheets.values.get(
    {
      spreadsheetId: id,
      range: `${tab}!A2:AZ`,
    },
    SHEETS_GET_OPTS,
  );
  const values = result.data.values ?? [];
  const updates: Array<{ range: string; values: string[][] }> = [];
  for (let i = 0; i < values.length; i++) {
    const row = parseEntity(
      header,
      (values[i] ?? []).map((cell) => String(cell ?? "")),
    );
    if (!row.entityId || row.entityId !== entity.entityId) continue;
    updates.push({
      range: `${tab}!A${i + 2}`,
      values: [entitySheetValues(entity, header)],
    });
  }
  if (updates.length === 0) return false;
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: id,
    requestBody: { valueInputOption: "RAW", data: updates },
  });
  clearEntityReadCache();
  return true;
}

async function loadEntities(): Promise<{
  backend: "sheets" | "file";
  rows: Entity[];
}> {
  if (isSheetsConfigured()) {
    try {
      const sheetRows = await readEntitySheetRows();
      if (isVercelRuntime()) return { backend: "sheets", rows: sheetRows };
      const fileRows = await readAllEntityFileRows();
      return { backend: "sheets", rows: mergeEntities(sheetRows, fileRows) };
    } catch (error) {
      rethrowSheetsOnVercel(error, "entities.read");
      logError("[store] Entities Google Sheets lesen fehlgeschlagen — falle auf Datei zurück", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }
  return { backend: "file", rows: await readAllEntityFileRows() };
}

export async function listEntitiesByEmail(email: string): Promise<Entity[]> {
  if (!email.trim()) return [];
  const { rows } = await loadEntities();
  return entitiesForEmail(rows, email);
}

export async function getEntity(entityId: string): Promise<Entity | null> {
  const id = entityId.trim();
  if (!id) return null;
  const { rows } = await loadEntities();
  return latestEntities(rows.filter((row) => row.entityId === id))[0] ?? null;
}

export async function getOwnedEntity(
  entityId: string,
  email: string,
): Promise<Entity | null> {
  const entity = await getEntity(entityId);
  if (!entity || !entityOwnedByEmail(entity, email)) return null;
  return entity;
}

export async function createEntity(
  email: string,
  input: EntityInput,
  options?: { checkoutPrefill?: CheckoutPrefillState; entityId?: string },
): Promise<EntityStoreResult> {
  const entity = toEntity(email, input, options?.entityId?.trim() || randomUUID());
  entity.checkoutPrefill = normalizeCheckoutPrefill(options?.checkoutPrefill);
  if (!entity.name) {
    throw new Error("Bitte einen Firmennamen angeben.");
  }

  if (isSheetsConfigured()) {
    try {
      await appendEntitySheetRow(entity);
    } catch (error) {
      rethrowSheetsOnVercel(error, "entities.append");
      logError("[store] Entities Google Sheets append fehlgeschlagen — falle auf Datei zurück", error);
      const filePath = await appendEntityFileRow(entity);
      await requireStoredEntity(email, entity.entityId);
      return { backend: "file", entity, filePath };
    }
    await requireStoredEntity(email, entity.entityId);
    return { backend: "sheets", entity };
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  } else {
    console.warn(
      "[store] Google Sheets nicht konfiguriert — schreibe Entities nach",
      getEntitiesFileFallbackPath(),
    );
  }

  const filePath = await appendEntityFileRow(entity);
  await requireStoredEntity(email, entity.entityId);
  return { backend: "file", entity, filePath };
}

export async function updateEntity(
  entityId: string,
  input: Partial<EntityInput>,
  email?: string,
  options?: { checkoutPrefill?: CheckoutPrefillState },
): Promise<Entity | null> {
  const current = await getEntity(entityId);
  if (!current) return null;
  if (email !== undefined && !entityOwnedByEmail(current, email)) {
    return null;
  }
  const next: Entity = {
    ...current,
    name: input.name !== undefined ? input.name.trim() : current.name,
    street: input.street !== undefined ? input.street.trim() : current.street,
    zip: input.zip !== undefined ? input.zip.trim() : current.zip,
    city: input.city !== undefined ? input.city.trim() : current.city,
    stnr: input.stnr !== undefined ? input.stnr.trim() : current.stnr,
    ustId: input.ustId !== undefined ? input.ustId.trim() : current.ustId,
    checkoutPrefill:
      options?.checkoutPrefill !== undefined
        ? normalizeCheckoutPrefill(options.checkoutPrefill)
        : normalizeCheckoutPrefill(current.checkoutPrefill),
    updatedAt: new Date().toISOString(),
  };
  if (!next.name) {
    throw new Error("Bitte einen Firmennamen angeben.");
  }

  if (isSheetsConfigured()) {
    try {
      const updated = await updateEntitySheetRow(next);
      if (updated) {
        if (!isVercelRuntime()) {
          try {
            await appendEntityFileRow(next);
          } catch (error) {
            logError("[store] Entity-Datei nach Sheets-Update nicht geschrieben", error, { level: "warn" });
          }
        }
        return next;
      }
      await appendEntitySheetRow(next);
      return next;
    } catch (error) {
      rethrowSheetsOnVercel(error, "entities.update");
      logError("[store] Entity-Update in Sheets fehlgeschlagen — falle auf Datei zurück", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }

  await appendEntityFileRow(next);
  return next;
}

function columnA1(index: number): string {
  let n = index + 1;
  let label = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
}

async function updateSheetDocumentEntityIds(
  documentIds: Set<string>,
  entityId: string,
): Promise<number> {
  const header = await ensureSheetHeader();
  const colIndex = header.findIndex((col) => sheetFieldForHeader(col) === "entityId");
  if (colIndex < 0) return 0;
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  const tab = getSheetsTab();
  const values = await readSheetValues(tab);
  const updates: Array<{ range: string; values: string[][] }> = [];
  const changed: SheetRow[] = [];
  const col = columnA1(colIndex);
  for (let i = 0; i < values.length; i++) {
    const row = recoverStoredDocumentId(sheetRowFromValues(header, values[i] ?? []));
    if (!row.documentId || !documentIds.has(row.documentId)) continue;
    if (row.entityId.trim() === entityId) continue;
    updates.push({
      range: `${tab}!${col}${i + 2}`,
      values: [[entityId]],
    });
    changed.push({ ...row, entityId });
  }
  if (updates.length === 0) return 0;
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: id,
    requestBody: { valueInputOption: "RAW", data: updates },
  });
  for (const row of changed) await writeThroughIntakeRow(row);
  return updates.length;
}

/**
 * Löschlauf v3: Dokumentzeilen einer Mailbox schwärzen statt Zeilen zu
 * entfernen (Zeilennummern anderer Läufe bleiben stabil). Behalten werden nur
 * Zeitstempel, Stripe-Verweise (Buchhaltung, Stripe selbst bleibt unberührt),
 * Dokument-/Firmen-IDs, Version und Gültigkeit. Alles andere (auch die Mail)
 * wird vollständig geleert (keine Pseudonyme, Legal 28.10.), `status` =
 * `geloescht`, `changeSummary` = `geloescht:<ISO>` als Löschmarker.
 */
export const RETENTION_DELETED_STATUS = "geloescht";

export function redactedRetentionRow(row: SheetRow, deletedAt: string): SheetRow {
  const blank = Object.fromEntries(Object.keys(row).map((key) => [key, ""])) as SheetRow;
  return {
    ...blank,
    timestamp: row.timestamp,
    stripeSessionId: row.stripeSessionId,
    stripeCustomerId: row.stripeCustomerId,
    documentId: row.documentId,
    parentDocumentId: row.parentDocumentId,
    version: row.version,
    entityId: row.entityId,
    validFrom: row.validFrom,
    validTo: row.validTo,
    email: "",
    status: RETENTION_DELETED_STATUS,
    changeSummary: `${RETENTION_DELETED_STATUS}:${deletedAt}`,
  };
}

export async function redactDocumentRowsForRetention(
  email: string,
  deletedAt: string,
): Promise<number> {
  const owner = email.trim().toLowerCase();
  if (!owner || !Number.isFinite(Date.parse(deletedAt))) return 0;
  let changed = 0;
  if (isSheetsConfigured()) {
    const header = await ensureSheetHeader();
    const tab = getSheetsTab();
    const values = await readSheetValues(tab);
    const updates: Array<{ range: string; values: string[][] }> = [];
    const rows: SheetRow[] = [];
    for (let i = 0; i < values.length; i++) {
      const row = recoverStoredDocumentId(sheetRowFromValues(header, values[i] ?? []));
      if (!emailsEqual(row.email, owner)) continue;
      const next = redactedRetentionRow(row, deletedAt);
      updates.push({ range: `${tab}!A${i + 2}`, values: [sheetRowValues(next, header)] });
      rows.push(next);
    }
    if (updates.length > 0) {
      const sheets = createSheetsClient();
      await retrySheetsCall("intakes.retention", () =>
        sheets.spreadsheets.values.batchUpdate({
          spreadsheetId: spreadsheetId(),
          requestBody: { valueInputOption: "RAW", data: updates },
        }),
      );
      for (const row of rows) await writeThroughIntakeRow(row);
      expireIntakeRowsCache();
    }
    changed += updates.length;
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }
  if (isVercelRuntime() && !previewSmokeUsesFiles()) return changed;
  for (const file of [...new Set([path.join(getFileFallbackDir(), FILE_NAME), tmpFallbackPath()])]) {
    const rows = await readRows(file);
    let local = 0;
    const next = rows.map((row) => {
      if (!emailsEqual(row.email, owner)) return row;
      local += 1;
      return redactedRetentionRow(row, deletedAt);
    });
    if (local > 0) await writeRows(path.dirname(file), file, next);
    changed += local;
  }
  return changed;
}

async function updateFileDocumentEntityIds(
  file: string,
  dir: string,
  documentIds: Set<string>,
  entityId: string,
): Promise<number> {
  const rows = await readRows(file);
  if (rows.length === 0) return 0;
  let changed = 0;
  const next = rows.map((row) => {
    if (!row.documentId || !documentIds.has(row.documentId)) return row;
    if (row.entityId.trim() === entityId) return row;
    changed += 1;
    return { ...row, entityId };
  });
  if (changed === 0) return 0;
  await writeRows(dir, file, next);
  return changed;
}

export async function setDocumentsEntityId(
  documentIds: string[],
  entityId: string,
): Promise<void> {
  const ids = new Set(documentIds.map((id) => id.trim()).filter(Boolean));
  const bound = entityId.trim();
  if (ids.size === 0 || !bound) return;

  if (isSheetsConfigured()) {
    try {
      await updateSheetDocumentEntityIds(ids, bound);
    } catch (error) {
      logError("[store] entity_id-Backfill in Sheets fehlgeschlagen", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }

  if (isVercelRuntime() && !previewSmokeUsesFiles()) return;

  const primaryDir = getFileFallbackDir();
  const primaryFile = path.join(primaryDir, FILE_NAME);
  try {
    await updateFileDocumentEntityIds(primaryFile, primaryDir, ids, bound);
  } catch (error) {
    if (!isFsUnavailable(error)) {
      logError("[store] entity_id-Backfill in Datei fehlgeschlagen", error);
    }
  }
  const tmpFile = tmpFallbackPath();
  if (tmpFile !== primaryFile) {
    try {
      await updateFileDocumentEntityIds(tmpFile, path.dirname(tmpFile), ids, bound);
    } catch {
      // tmp-Datei existiert oft nicht
    }
  }
}

export async function resolveEntityIdForEmail(
  email: string,
  sourceEntityId?: string,
): Promise<string> {
  const requested = sourceEntityId?.trim() ?? "";
  const entities = await listEntitiesByEmail(email);
  if (requested && entities.some((row) => row.entityId === requested)) {
    return requested;
  }
  if (entities.length === 1) return entities[0]?.entityId ?? "";
  return "";
}

export type AccountEntitiesLoad = {
  entities: Entity[];
  documents: SheetRow[];
  createdDefault: boolean;
  backfilled: number;
};

/**
 * Idempotent account-load migration: if this e-mail has documents without
 * `entity_id` and no Firmen yet, create a default Firma (latest `company` or
 * „Meine Firma“) and backfill those rows. If exactly one Firma already exists,
 * unbound docs are attached to it (covers a failed previous backfill).
 */
export async function ensureAccountEntities(
  email: string,
): Promise<AccountEntitiesLoad> {
  if (!email.trim()) {
    return { entities: [], documents: [], createdDefault: false, backfilled: 0 };
  }

  const documents = await listDocumentsByEmail(email);
  let entities = await listEntitiesByEmail(email);
  const unbound = documents.filter(
    (row) => Boolean(row.documentId) && !row.entityId.trim(),
  );
  let createdDefault = false;

  if (entities.length === 0 && unbound.length > 0) {
    const latestCompany =
      documents.find((row) => row.company.trim())?.company.trim() ?? "";
    try {
      const created = await createEntity(email, {
        name: latestCompany || DEFAULT_ENTITY_NAME,
      });
      entities = [created.entity];
      createdDefault = true;
    } catch (error) {
      logError("[store] Standard-Firma konnte nicht angelegt werden", error);
    }
  }

  let backfilled = 0;
  if (unbound.length > 0 && entities.length === 1 && entities[0]) {
    const entityId = entities[0].entityId;
    const ids = unbound.map((row) => row.documentId);
    await setDocumentsEntityId(ids, entityId);
    backfilled = ids.length;
    const refreshed = await listDocumentsByEmail(email);
    const patched = refreshed.map((row) =>
      ids.includes(row.documentId) && !row.entityId.trim()
        ? { ...row, entityId }
        : row,
    );
    return { entities, documents: patched, createdDefault, backfilled };
  }

  return { entities, documents, createdDefault, backfilled };
}

export type ProfileStoreResult = {
  backend: "sheets" | "file";
  profile: AccountProfile;
  filePath?: string;
};

function profilesFilePath(dir: string): string {
  return path.join(dir, PROFILES_FILE_NAME);
}

function tmpProfilesFallbackPath(): string {
  return path.join(tmpdir(), "gobd-data", PROFILES_FILE_NAME);
}

export function getProfilesFileFallbackPath(): string {
  return profilesFilePath(getFileFallbackDir());
}

function mergeProfiles(
  primary: AccountProfile[],
  extra: AccountProfile[],
): AccountProfile[] {
  const map = new Map<string, AccountProfile>();
  for (const row of [...primary, ...extra]) {
    const key = row.email.trim().toLowerCase();
    if (!key) continue;
    const prev = map.get(key);
    if (!prev || row.updatedAt.localeCompare(prev.updatedAt) >= 0) {
      map.set(key, { ...row, email: key });
    }
  }
  return [...map.values()];
}

async function ensureProfilesSheetHeader(): Promise<string[]> {
  const tab = getProfilesSheetsTab();
  await ensureSpreadsheetTab(tab);
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  const existing = await sheets.spreadsheets.values.get(
    {
      spreadsheetId: id,
      range: `${tab}!A1:AZ1`,
    },
    SHEETS_GET_OPTS,
  );
  const header = (existing.data.values?.[0] ?? []).map((cell) => String(cell));

  if (header.length === 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: id,
      range: `${tab}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [PROFILE_SHEET_COLUMNS as unknown as string[]] },
    });
    return [...PROFILE_SHEET_COLUMNS];
  }

  const missing = PROFILE_SHEET_COLUMNS.filter((col) => {
    const field = profileFieldForHeader(col);
    if (!field) return true;
    return !header.some((cell) => profileFieldForHeader(cell) === field);
  });
  if (missing.length === 0) return header;

  const next = [...header, ...missing];
  await sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${tab}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [next] },
  });
  return next;
}

async function appendProfileSheetRow(profile: AccountProfile): Promise<void> {
  const header = await ensureProfilesSheetHeader();
  const sheets = createSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: spreadsheetId(),
    range: `${getProfilesSheetsTab()}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [profileSheetValues(profile, header)] },
  });
}

async function readProfileSheetRows(): Promise<AccountProfile[]> {
  const tab = getProfilesSheetsTab();
  const grid = await readCachedGrid({
    tab,
    op: "profiles",
    headerRange: "A1:AZ1",
    valuesRange: "A2:AZ",
    headerCache: profileHeaderCache,
    valuesCache: profileValuesCache,
    materializeHeader: async (header) => header,
  });
  return grid.values
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => parseAccountProfile(grid.header, row))
    .filter((row) => row.email);
}

async function readProfileFileRows(file: string): Promise<AccountProfile[]> {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => coerceAccountProfile(item))
      .filter((row): row is AccountProfile => Boolean(row));
  } catch {
    return [];
  }
}

async function writeProfileFileRows(
  dir: string,
  file: string,
  rows: AccountProfile[],
): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify(rows, null, 2), "utf8");
}

async function readAllProfileFileRows(): Promise<AccountProfile[]> {
  const primary = await readProfileFileRows(profilesFilePath(getFileFallbackDir()));
  const tmpFile = tmpProfilesFallbackPath();
  if (tmpFile === profilesFilePath(getFileFallbackDir())) return primary;
  return mergeProfiles(primary, await readProfileFileRows(tmpFile));
}

function upsertProfileRow(
  rows: AccountProfile[],
  profile: AccountProfile,
): AccountProfile[] {
  let replaced = false;
  const next = rows.map((row) => {
    if (!emailsEqual(row.email, profile.email)) return row;
    replaced = true;
    return profile;
  });
  if (!replaced) next.push(profile);
  return next;
}

async function writeProfileFile(profile: AccountProfile): Promise<string> {
  const primaryDir = getFileFallbackDir();
  const primaryFile = profilesFilePath(primaryDir);
  try {
    const rows = await readProfileFileRows(primaryFile);
    await writeProfileFileRows(primaryDir, primaryFile, upsertProfileRow(rows, profile));
    return primaryFile;
  } catch (error) {
    const tmpFile = tmpProfilesFallbackPath();
    if (isFsUnavailable(error) && primaryFile !== tmpFile) {
      logError("[store] Profil-Datei nicht beschreibbar — weiche auf tmpdir aus", error, { level: "warn" });
      const tmpDir = path.dirname(tmpFile);
      const rows = await readProfileFileRows(tmpFile);
      await writeProfileFileRows(tmpDir, tmpFile, upsertProfileRow(rows, profile));
      return tmpFile;
    }
    throw error;
  }
}

async function updateProfileSheetRow(profile: AccountProfile): Promise<boolean> {
  const header = await ensureProfilesSheetHeader();
  const sheets = createSheetsClient();
  const id = spreadsheetId();
  const tab = getProfilesSheetsTab();
  const result = await sheets.spreadsheets.values.get(
    {
      spreadsheetId: id,
      range: `${tab}!A2:AZ`,
    },
    SHEETS_GET_OPTS,
  );
  const values = result.data.values ?? [];
  const updates: Array<{ range: string; values: string[][] }> = [];
  for (let i = 0; i < values.length; i++) {
    const row = parseAccountProfile(
      header,
      (values[i] ?? []).map((cell) => String(cell ?? "")),
    );
    if (!row.email || !emailsEqual(row.email, profile.email)) continue;
    updates.push({
      range: `${tab}!A${i + 2}`,
      values: [profileSheetValues(profile, header)],
    });
  }
  if (updates.length === 0) return false;
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: id,
    requestBody: { valueInputOption: "RAW", data: updates },
  });
  return true;
}

async function loadProfiles(): Promise<{
  backend: "sheets" | "file";
  rows: AccountProfile[];
}> {
  if (isSheetsConfigured()) {
    try {
      const sheetRows = await readProfileSheetRows();
      if (isVercelRuntime()) return { backend: "sheets", rows: sheetRows };
      const fileRows = await readAllProfileFileRows();
      return { backend: "sheets", rows: mergeProfiles(sheetRows, fileRows) };
    } catch (error) {
      rethrowSheetsOnVercel(error, "profiles.read");
      logError("[store] Profil Google Sheets lesen fehlgeschlagen — falle auf Datei zurück", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  }
  return { backend: "file", rows: await readAllProfileFileRows() };
}

export async function getAccountProfile(
  email: string,
): Promise<AccountProfile | null> {
  if (!email.trim()) return null;
  const { rows } = await loadProfiles();
  return rows.find((row) => emailsEqual(row.email, email)) ?? null;
}

/**
 * Saves the hub display name for this e-mail. Does not change the session cookie.
 */
export async function upsertAccountProfile(
  email: string,
  name: string,
): Promise<ProfileStoreResult> {
  const profile: AccountProfile = {
    email: email.trim().toLowerCase(),
    name: normalizeProfileName(name),
    updatedAt: new Date().toISOString(),
  };
  if (!profile.email) {
    throw new Error("E-Mail fehlt.");
  }

  if (isSheetsConfigured()) {
    try {
      const updated = await updateProfileSheetRow(profile);
      if (!updated) await appendProfileSheetRow(profile);
      if (!isVercelRuntime()) {
        try {
          await writeProfileFile(profile);
        } catch (error) {
          logError("[store] Profil-Datei nach Sheets-Update nicht geschrieben", error, { level: "warn" });
        }
      }
      return { backend: "sheets", profile };
    } catch (error) {
      rethrowSheetsOnVercel(error, "profiles.update");
      logError("[store] Profil-Update in Sheets fehlgeschlagen — falle auf Datei zurück", error);
    }
  } else if (isVercelRuntime() && !previewSmokeUsesFiles()) {
    throw new SheetsUnavailableError(0);
  } else {
    console.warn(
      "[store] Google Sheets nicht konfiguriert — schreibe Profil nach",
      getProfilesFileFallbackPath(),
    );
  }

  const filePath = await writeProfileFile(profile);
  return { backend: "file", profile, filePath };
}
