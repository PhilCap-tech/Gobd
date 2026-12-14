/**
 * E1: /api/account/export liest die Sitzung auch aus dem Cookie-Header der Anfrage;
 * /account zeigt „ZIP aller PDF-Versionen herunterladen“ nur mit mindestens einer Version.
 * Isoliert: Sheets-Stub, kein Blob, kein Netzwerk.
 *
 *   npm run check:e1-zip-export
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const key of ["RESEND_API_KEY", "BLOB_READ_WRITE_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) delete process.env[key];
process.env.VERCEL = "1";
process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "stub";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "stub@example.com";
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "stub";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

async function main() {
  const { installSheetsHandler } = await import("../lib/sheets-client");
  installSheetsHandler(async ({ op, args }: any) => {
    const ranges: string[] = args?.ranges ?? (args?.range ? [args.range] : []);
    if (op === "spreadsheets.get") return { data: { sheets: [] } };
    if (op === "values.batchGet") return { data: { valueRanges: ranges.map((r) => ({ range: r, values: [] })) } };
    return { data: { values: [] } };
  });
  const { createSessionToken, SESSION_COOKIE } = await import("../lib/auth");
  const { GET } = await import("../app/api/account/export/route");
  const token = createSessionToken("gobd-test+e1@example.com");
  const call = (cookie?: string) =>
    GET(new Request("http://localhost/api/account/export", { headers: cookie ? { cookie } : {} }));

  const ohne = await call();
  ok(ohne.status === 401, "E1: ohne Sitzung weiter 401 (war " + ohne.status + ")");
  const angemeldet = await call(`${SESSION_COOKIE}=${token}`);
  ok(angemeldet.status !== 401, "E1: angemeldet mit gültigem Sitzungs-Cookie kein 401 (war " + angemeldet.status + ")");
  const ungueltig = await call(`${SESSION_COOKIE}=kaputt`);
  ok(ungueltig.status === 401, "E1: ungültiges Cookie weiter 401 (war " + ungueltig.status + ")");

  const abo = readFileSync("components/account-abo.tsx", "utf8");
  const links = abo.split("/api/account/export").length - 1;
  ok(links === 3, "E1: drei ZIP-Links in account-abo.tsx (gefunden " + links + ")");
  ok((abo.match(/hatVersion/g) ?? []).length >= 5, "E1: alle ZIP-Links hängen an hatVersion");
  ok(!/downloadsOpen \? \(|downloadsOpen && stripeBound && \(/.test(abo), "E1: kein ZIP-Link mehr ohne Versionsprüfung");
  // N2: ZIP-Link nur, wenn der Export wirklich ein PDF aufnimmt (keine Testfirma, nur Zeilen mit PDF).
  const { hatPdfVersionFuerZip } = await import("../lib/kuendigung-zip");
  const { TEST_ENTITY_IDS } = await import("../lib/test-entities");
  const ICH = "inhaber@example.com";
  const zeile = (o: Record<string, string>) => ({ email: ICH, documentId: "doc1", pdfUrl: "blob:pdf", entityId: "ent_kunde", ...o });
  ok(hatPdfVersionFuerZip(ICH, [zeile({})] as never), "N2: eigene Zeile mit PDF zählt als Version");
  ok(!hatPdfVersionFuerZip(ICH, [] as never), "N2: ohne Dokumente keine Version");
  ok(!hatPdfVersionFuerZip(ICH, [zeile({ pdfUrl: "" })] as never), "N2: Zeile ohne PDF zählt nicht");
  ok(!hatPdfVersionFuerZip(ICH, [zeile({ entityId: TEST_ENTITY_IDS[0] })] as never), "N2: Testfirma zählt nicht");
  ok(!hatPdfVersionFuerZip(ICH, [zeile({ documentId: "" })] as never), "N2: Zeile ohne Dokument-ID zählt nicht");
  ok(!hatPdfVersionFuerZip(ICH, [zeile({ email: "fremd@example.com" })] as never), "N2: fremde Zeile zählt nicht");
  ok(hatPdfVersionFuerZip(ICH, [zeile({ entityId: TEST_ENTITY_IDS[0] }), zeile({ documentId: "doc2" })] as never), "N2: Testfirma plus echte Version zählt");
  const kontoSeite = readFileSync("app/account/page.tsx", "utf8");
  ok(kontoSeite.includes("hatVersion={hatPdfVersionFuerZip(email, docs)}"), "N2: /account nutzt die gemeinsame Funktion");
  const route = readFileSync("app/api/account/export/route.ts", "utf8");
  ok(route.includes("isTestEntity(row.entityId)") && route.includes("if (row.pdfUrl)"), "N2: Export-Route lässt Testfirmen aus und nimmt nur Zeilen mit PDF");
  console.log("check-e1-zip-export: alles ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
