/**
 * Fixture: Die Antworten stammen aus dem Gastro-Muster (getGesamtMuster("gastro"), lib/module-muster-dense.ts).
 * Musterwerte wie „Standort Bremen“ auf Deckblatt, in 1.2 „Geltungsbereich und Abgrenzung“, WW06 und WW90
 * sind Teil dieser Fixture und keine Kundenangabe. Die Muster speisen nur die öffentlichen /muster-Seiten
 * (scripts/check-kein-muster-im-kunden-pdf.ts).
 *
 * Rendert Kunden-PDFs aus Testdaten über generatePdf (echter Render-Pfad, Firmen-Stammdaten zur Renderzeit).
 * Isoliert: Sheets-Stub für die Testfirma, kein Blob, kein Netzwerk.
 *
 *   npx tsx scripts/render-test-pdf.ts <Zielordner>
 */
process.env.VERCEL = "1";
process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "stub";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "stub@example.com";
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "stub";
delete process.env.BLOB_READ_WRITE_TOKEN;

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { installSheetsHandler } from "../lib/sheets-client";

const OWNER = "kunde-test@example.com";
const HEADER = ["entity_id", "user_email", "name", "street", "zip", "city", "stnr", "ust_id", "created_at", "updated_at"];
const FIRMA = ["ent_test_1", OWNER, "TEST Gastro Firma GmbH", "Musterstraße 1", "12345", "Teststadt", "", "", "2026-12-01", "2026-12-01"];
installSheetsHandler(async ({ op, args }: any) => {
  const ranges: string[] = args?.ranges ?? (args?.range ? [args.range] : []);
  if (op === "spreadsheets.get") return { data: { sheets: [] } };
  if (op === "values.batchGet") return { data: { valueRanges: ranges.map((r) => ({ range: r, values: [HEADER, FIRMA] })) } };
  if (op === "values.get") return { data: { values: /Entities|Firmen/i.test(args.range ?? "") ? [HEADER, FIRMA] : [FIRMA] } };
  return { data: {} };
});

async function main() {
  const out = process.argv[2];
  if (!out) throw new Error("Zielordner fehlt");
  mkdirSync(out, { recursive: true });
  const { generatePdf } = await import("../lib/delivery");
  const { getGesamtMuster } = await import("../lib/module-muster");
  const { setModulEintrag } = await import("../lib/module/status");
  const m = getGesamtMuster("gastro")!;
  const ident = { ...m.identity, company: "Alter Name GmbH", email: OWNER, entityId: "ent_test_1" };
  const bau = (standort: string, uo?: string) => {
    const a: any = structuredClone(m.answers);
    a.katalog.A01.values.standort = standort;
    a.katalog.A01.values.company = "Alter Name GmbH";
    if (a.katalog.UO01?.values) a.katalog.UO01.values.standorte = uo ?? standort;
    return setModulEintrag(a, "m03", { status: "nicht_relevant", reason: "Kein Einkauf [Stand 2026]", vorher: { status: "tool" } } as never);
  };
  const faelle: Array<[string, string, string?]> = [
    ["abweichend", "Sonnenscheinweg 5, 10115 Berlin"],
    ["gleich", "Musterstr. 1 12345 teststadt"],
    ["teilangabe", "12345 Teststadt"],
    ["uo01-eigener-text", "Sonnenscheinweg 5, 10115 Berlin", "Hauptsitz Bremen und Filiale Hamburg"],
  ];
  for (const [name, standort, uo] of faelle) {
    const g = await generatePdf({
      answers: bau(standort, uo),
      identity: ident,
      documentId: m.documentId,
      version: m.version,
      versionMeta: m.versionMeta,
      versionHistory: m.versionHistory,
      variant: "kunde",
    });
    const file = path.join(out, `kunde-${name}.pdf`);
    writeFileSync(file, Buffer.from(g.buffer));
    console.log(file, g.buffer.length);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
