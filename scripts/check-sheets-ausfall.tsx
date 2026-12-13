/**
 * Sheets-Ausfall (429) im Fragebogen, 13.12.2026:
 * 1. /fragebogen zeigt bei SheetsUnavailableError den Hinweis mit „Erneut versuchen“ statt der Fehlerseite.
 * 2. error.tsx fängt andere Fehler ab und bietet „Erneut versuchen“ (reset).
 * 3. Firmen lesen: bei 429 den letzten Stand verwenden, ohne Stand weiter werfen.
 * 4. Audit draft.saved: bei 429 erneut versuchen, danach schreiben.
 * Synthetische Daten, kein Netz.
 *
 *   node --require ./scripts/sheets-check-als.cjs --import tsx scripts/check-sheets-ausfall.tsx
 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import FragebogenPage from "../app/fragebogen/page";
import FragebogenError from "../app/fragebogen/error";
import { SESSION_COOKIE, createSessionToken } from "../lib/auth";
import { noteDraftSaved } from "../lib/audit-record";
import { ENTITY_SHEET_COLUMNS } from "../lib/entities";
import { AUDIT_SHEET_COLUMNS } from "../lib/audit-log";
import { installSheetsHandler } from "../lib/sheets-client";
import { SHEETS_RETRY_MESSAGE } from "../lib/sheets-unavailable";
import { clearAllSheetReadCaches, listEntitiesByEmail } from "../lib/store";

const req = createRequire(import.meta.url);
const dist = (file: string) => req(path.join(process.cwd(), "node_modules/next/dist/server", file));
const { workAsyncStorage } = dist("app-render/work-async-storage.external.js");
const { workUnitAsyncStorage } = dist("app-render/work-unit-async-storage.external.js");
const requestStore = dist("async-storage/request-store.js");

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const EMAIL = "sheets-ausfall@example.com";

function quota429(): Error {
  const error = new Error("quota") as Error & { response?: { status: number } };
  error.response = { status: 429 };
  return error;
}

type Mode = { fail: boolean; entityReads: number; auditAppends: number; auditFailsLeft: number };
const mode: Mode = { fail: false, entityReads: 0, auditAppends: 0, auditFailsLeft: 0 };
const auditRows: string[][] = [];

function slice(range: string): string[][] {
  const [tab, cells] = range.split("!");
  const header = (cells ?? "").startsWith("A1:");
  if (tab === "entities") {
    return header ? [[...ENTITY_SHEET_COLUMNS]] : [["ent-ausfall", EMAIL, "Beispiel GmbH"]];
  }
  if (tab === "audit_log") {
    return header ? [[...AUDIT_SHEET_COLUMNS]] : auditRows;
  }
  return header ? [[]] : [];
}

installSheetsHandler(async ({ op, args }) => {
  const range = typeof args.range === "string" ? args.range : "";
  const ranges = Array.isArray(args.ranges) ? (args.ranges as string[]) : [];
  const touchesEntities = [range, ...ranges].some((item) => item.startsWith("entities!"));
  const touchesAudit = [range, ...ranges].some((item) => item.startsWith("audit_log!"));
  if (touchesEntities) mode.entityReads += 1;
  
  if (mode.fail && (op === "values.get" || op === "values.batchGet" || op === "spreadsheets.get")) throw quota429();
  if (touchesAudit && (op === "values.append" || op === "values.update") && mode.auditFailsLeft > 0) {
    mode.auditFailsLeft -= 1;
    throw quota429();
  }
  if (mode.fail && touchesAudit) throw quota429();
  if (op === "spreadsheets.get") {
    return { data: { sheets: ["entities", "audit", "memberships", "intakes"].map((title) => ({ properties: { title, gridProperties: { columnCount: 40 } } })) } };
  }
  if (op === "values.batchGet") return { data: { valueRanges: ranges.map((item) => ({ values: slice(item) })) } };
  if (op === "values.get") return { data: { values: slice(range) } };
  if (op === "values.append") {
    if (range.startsWith("audit_log!")) {
      mode.auditAppends += 1;
      const body = args.requestBody as { values?: string[][] } | undefined;
      auditRows.push(...(body?.values ?? []));
    }
    return { data: {} };
  }
  if (op === "values.update" || op === "values.batchUpdate" || op === "spreadsheets.batchUpdate") return { data: {} };
  throw new Error(`unexpected sheets op ${op}`);
});

async function renderFragebogen(): Promise<string> {
  process.env.MAGIC_LINK_SECRET ||= "check-only-secret-check-only-secret";
  const token = createSessionToken(EMAIL);
  const headers = new Headers({ cookie: `${SESSION_COOKIE}=${token}` });
  const store = requestStore.createRequestStoreForAPI({ headers }, new URL("http://localhost/fragebogen"), undefined);
  return workAsyncStorage.run({ route: "/fragebogen", forceStatic: false }, () =>
    workUnitAsyncStorage.run({ ...store, type: "request" }, async () =>
      renderToStaticMarkup(await FragebogenPage({ searchParams: Promise.resolve({}) })),
    ),
  );
}

async function main() {
  process.env.VERCEL = "1";
  process.env.PRICING_MODEL = "v2";
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "sheet-ausfall-test";
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "ausfall@example.com";
  process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "check-only";

  // 3. stale-on-error ----------------------------------------------------------------
  clearAllSheetReadCaches();
  mode.fail = false;
  const first = await listEntitiesByEmail(EMAIL);
  ok(first.some((row) => row.entityId === "ent-ausfall"), "Firmen: erster Lesevorgang liefert die Firma");
  mode.fail = true;
  const stale = await listEntitiesByEmail(EMAIL);
  ok(stale.some((row) => row.entityId === "ent-ausfall"), "Firmen: bei 429 kommt der letzte Stand aus dem Cache");

  clearAllSheetReadCaches();
  await assert.rejects(
    () => listEntitiesByEmail(EMAIL),
    (error: unknown) => (error as { name?: string }).name === "SheetsUnavailableError",
    "Firmen: bei 429 ohne letzten Stand wird weiter geworfen",
  );
  console.log("ok: Firmen: bei 429 ohne letzten Stand wird weiter geworfen");

  // 1. /fragebogen -------------------------------------------------------------------
  const outageHtml = await renderFragebogen();
  ok(outageHtml.includes(SHEETS_RETRY_MESSAGE), "/fragebogen: bei Sheets-Ausfall erscheint der Hinweis zum erneuten Versuch");
  ok(/<button[^>]*>Erneut versuchen<\/button>/.test(outageHtml), "/fragebogen: Button „Erneut versuchen“ ist da");
  ok(!outageHtml.includes("A server error occurred"), "/fragebogen: keine Next-Fehlerseite");

  mode.fail = false;
  clearAllSheetReadCaches();
  // 2. error.tsx ---------------------------------------------------------------------
  let resets = 0;
  const errorHtml = renderToStaticMarkup(
    FragebogenError({ error: new Error("x"), reset: () => { resets += 1; } }),
  );
  ok(/<button[^>]*>Erneut versuchen<\/button>/.test(errorHtml), "error.tsx: Button „Erneut versuchen“ ist da");
  ok(errorHtml.includes("Ihre gespeicherten Angaben bleiben erhalten"), "error.tsx: Hinweis, dass Angaben erhalten bleiben");
  ok(resets === 0, "error.tsx: reset wird erst beim Klick aufgerufen");

  // 4. Audit-Retry -------------------------------------------------------------------
  mode.auditAppends = 0;
  mode.auditFailsLeft = 0;
  const started = Date.now();
  // Erst scheitern die drei internen Versuche plus Backoff? Einfacher: Schreibfehler nur beim Append.
  mode.auditFailsLeft = 3;
  await noteDraftSaved({
    actorEmail: EMAIL,
    actorRole: "owner",
    ownerEmail: EMAIL,
    entityId: "ent-ausfall",
    moduleIds: ["m01"],
    draftRevision: 2,
  });
  ok(mode.auditAppends >= 1, "Audit: draft.saved wird nach 429 beim Schreiben doch geschrieben");
  ok(Date.now() - started < 15000, "Audit: Wiederholung bleibt zeitlich begrenzt");

  console.log("check:sheets-ausfall ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
