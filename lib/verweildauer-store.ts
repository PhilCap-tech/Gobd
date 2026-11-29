import { getVerweildauerSheetsTab, isSheetsConfigured } from "@/lib/env";
import { automatedRunForbidsLiveWrites } from "@/lib/live-write-guard";
import { liveMeasureWriteAllowed, type MeasureSheetClient } from "@/lib/measure-store";
import { isProductionMeasureEnv, measureVercelEnv } from "@/lib/measure-test";
import { createSheetsClient } from "@/lib/sheets-client";
import {
  VERWEILDAUER_COLUMNS,
  verweildauerCells,
  verweildauerRowsFromValues,
  type VerweildauerRow,
} from "@/lib/verweildauer";

class VerweildauerHeaderError extends Error {
  constructor() {
    super("verweildauer-header");
    this.name = "VerweildauerHeaderError";
  }
}

let prepared: { key: string; ready: Promise<void> } | null = null;
let installed: { client: MeasureSheetClient; configured: boolean } | null = null;

export function installVerweildauerSheetClientForTest(
  next: { client: MeasureSheetClient; configured: boolean } | null,
): void {
  installed = next;
  prepared = null;
}

export function clearVerweildauerSheetCache(): void {
  prepared = null;
}

function logVerweildauerError(error: unknown): void {
  const name = error instanceof Error && error.name ? error.name : "Error";
  console.error("[verweildauer]", name);
}

function spreadsheetId(): string {
  const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  if (id) return id;
  if (installed) return "verweildauer-test";
  throw new Error("GOOGLE_SHEETS_SPREADSHEET_ID fehlt");
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

function sheetAlreadyExists(error: unknown): boolean {
  return /already exists/i.test(errorText(error));
}

function sheetIdOf(
  sheets: Array<{ properties?: { title?: string | null; sheetId?: number | null } | null } | null> | null | undefined,
  tab: string,
): number | null {
  const id = sheets?.find((sheet) => sheet?.properties?.title === tab)?.properties?.sheetId;
  return typeof id === "number" ? id : null;
}

function headerCells(values: unknown[][] | null | undefined): string[] {
  const row = values?.[0];
  if (!Array.isArray(row)) return [];
  return row.map((cell) => String(cell ?? "").trim());
}

function headerMatches(cells: string[]): boolean {
  if (cells.length === 0 || cells.every((cell) => cell === "")) return false;
  return (
    VERWEILDAUER_COLUMNS.every((column, index) => cells[index] === column) &&
    cells.slice(VERWEILDAUER_COLUMNS.length).every((cell) => cell === "")
  );
}

function liveClient(): MeasureSheetClient {
  const sheets = createSheetsClient();
  return {
    get: (args) => sheets.spreadsheets.get(args),
    batchUpdate: (args) => sheets.spreadsheets.batchUpdate(args),
    valuesGet: (args) =>
      sheets.spreadsheets.values.get(args, {
        headers: {
          "Cache-Control": "no-cache, no-store",
          Pragma: "no-cache",
        },
      }),
    valuesAppend: (args) => sheets.spreadsheets.values.append(args),
  } as MeasureSheetClient;
}

async function ensureSheet(client: MeasureSheetClient, id: string, tab: string): Promise<void> {
  const meta = await client.get({ spreadsheetId: id });
  let sheetId = sheetIdOf(meta.data.sheets, tab);
  if (sheetId == null) {
    try {
      const created = await client.batchUpdate({
        spreadsheetId: id,
        requestBody: { requests: [{ addSheet: { properties: { title: tab } } }] },
      });
      sheetId = created.data.replies?.[0]?.addSheet?.properties?.sheetId ?? null;
    } catch (error) {
      if (!sheetAlreadyExists(error)) throw error;
    }
  }
  if (sheetId == null) {
    const again = await client.get({ spreadsheetId: id });
    sheetId = sheetIdOf(again.data.sheets, tab);
  }
  if (sheetId == null) throw new Error("verweildauer-sheet");
  const header = await client.valuesGet({ spreadsheetId: id, range: `${tab}!A1:E1` });
  const cells = headerCells(header.data?.values);
  if (cells.length === 0 || cells.every((cell) => cell === "")) {
    await client.valuesAppend({
      spreadsheetId: id,
      range: `${tab}!A1`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [[...VERWEILDAUER_COLUMNS]] },
    });
    return;
  }
  if (!headerMatches(cells)) throw new VerweildauerHeaderError();
}

function ensureReady(client: MeasureSheetClient, id: string, tab: string): Promise<void> {
  const key = `${id}:${tab}`;
  if (prepared?.key === key) return prepared.ready;
  const pending = ensureSheet(client, id, tab).catch((error: unknown) => {
    if (prepared?.ready === pending) prepared = null;
    throw error;
  });
  prepared = { key, ready: pending };
  return pending;
}

async function appendRow(client: MeasureSheetClient, row: VerweildauerRow): Promise<void> {
  const id = spreadsheetId();
  const tab = getVerweildauerSheetsTab();
  await ensureReady(client, id, tab);
  await client.valuesAppend({
    spreadsheetId: id,
    range: `${tab}!A1`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [verweildauerCells(row)] },
  });
}

/** Live sheet writes happen only in production, same rule as the other counters. */
export async function recordVerweildauerRow(row: VerweildauerRow): Promise<void> {
  const configured = installed ? installed.configured : isSheetsConfigured();
  if (
    !liveMeasureWriteAllowed({
      installed: installed != null,
      automated: automatedRunForbidsLiveWrites(),
      vercelEnv: measureVercelEnv(),
      configured,
    })
  ) {
    return;
  }
  const client = installed?.client ?? liveClient();
  try {
    await appendRow(client, row);
  } catch (error) {
    logVerweildauerError(error);
  }
}

function sheetValues(values: unknown): string[][] {
  if (!Array.isArray(values)) return [];
  return values.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "")) : []));
}

export async function readVerweildauerRows(): Promise<{ configured: boolean; rows: VerweildauerRow[] }> {
  const configured = installed ? installed.configured : isSheetsConfigured();
  if (!configured) return { configured: false, rows: [] };
  if (!installed && automatedRunForbidsLiveWrites()) return { configured: true, rows: [] };
  const tab = getVerweildauerSheetsTab();
  const id = spreadsheetId();
  try {
    const client = installed?.client ?? liveClient();
    const meta = await client.get({ spreadsheetId: id });
    if (sheetIdOf(meta.data.sheets, tab) == null) return { configured: true, rows: [] };
    const result = await client.valuesGet({ spreadsheetId: id, range: `${tab}!A:E` });
    const values = sheetValues(result.data?.values);
    if (values.length > 0) {
      const header = values[0].map((cell) => cell.trim());
      const headerOk =
        VERWEILDAUER_COLUMNS.every((column, index) => header[index] === column) &&
        header.slice(VERWEILDAUER_COLUMNS.length).every((cell) => cell === "");
      if (!headerOk) throw new VerweildauerHeaderError();
    }
    return { configured: true, rows: verweildauerRowsFromValues(values) };
  } catch (error) {
    logVerweildauerError(error);
    throw error;
  }
}
