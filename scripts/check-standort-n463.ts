/**
 * N-463-1, N-463-2, N-463-3 (Folge zu #463).
 * N-463-1: Der D3-Fallback auf die Rechnungsadresse gilt auch im PDF, über generatePdf (zentral) und beim Absenden.
 * N-463-2: Nennt der eigene UO01-Text den Sitz schon, steht kein „Sitz: …“ davor.
 * N-463-3: Eine pdfUrl nur aus Leerzeichen zählt nicht als Version (ZIP-Link und Export-Route).
 * Isoliert: Sheets-Stub, kein Blob, kein Netzwerk. Erfundene Testdaten.
 *
 *   npm run check:standort-n463
 */
import assert from "node:assert/strict";
import PdfkitDocument from "pdfkit";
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

const OWNER = "kunde-n463@example.com";
const HEADER = ["entity_id", "user_email", "name", "street", "zip", "city", "stnr", "ust_id", "created_at", "updated_at"];
let firmaZeile = ["ent_n463", OWNER, "TEST N463 GmbH", "", "", "", "", "", "2026-12-01", "2026-12-01"];

/**
 * Text, den der Renderer an pdfkit übergibt: fängt doc.text während generatePdf ab.
 * Ohne Systembinary (pdftotext fehlt auf dem Vercel-Builder) und ohne neue Abhängigkeit.
 */
async function mitPdfkitText<T>(lauf: () => Promise<T>): Promise<{ ergebnis: T; text: string }> {
  // Statischer Import: dieselbe Modul-Instanz wie in lib/delivery.ts (dynamischer Import liefert eine zweite Instanz).
  const PDFDocument = PdfkitDocument as any;
  const proto = PDFDocument.prototype;
  const original = proto.text;
  const teile: string[] = [];
  proto.text = function (text: unknown, ...rest: unknown[]) {
    if (text !== undefined && text !== null) teile.push(String(text));
    return original.call(this, text, ...rest);
  };
  try {
    const ergebnis = await lauf();
    return { ergebnis, text: teile.join(" ").replace(/\s+/g, " ") };
  } finally {
    proto.text = original;
  }
}

async function main() {
  const { installSheetsHandler } = await import("../lib/sheets-client");
  installSheetsHandler(async ({ op, args }: any) => {
    const ranges: string[] = args?.ranges ?? (args?.range ? [args.range] : []);
    const rows = [HEADER, firmaZeile];
    if (op === "spreadsheets.get") return { data: { sheets: [] } };
    if (op === "values.batchGet") return { data: { valueRanges: ranges.map((r) => ({ range: r, values: ranges.some((x) => /entities/i.test(x)) ? rows : [] })) } };
    if (op === "values.get") return { data: { values: /entities/i.test(args.range ?? "") ? rows : [] } };
    return { data: {} };
  });
  const { generatePdf } = await import("../lib/delivery");
  const { getGesamtMuster } = await import("../lib/module-muster");
  const { firmenStammdatenMitRechnung, mitFirmenStammdaten } = await import("../lib/intake-catalog");
  const m = getGesamtMuster("gastro")!;
  const RECHNUNG = { line1: "Musterstraße 1", postalCode: "12345", city: "Teststadt" };
  const SITZ = "Musterstraße 1, 12345 Teststadt";
  const A01 = "Sonnenscheinweg 5, 10115 Berlin";
  const bau = (uo?: string) => {
    const a: any = structuredClone(m.answers);
    a.katalog.A01.values.standort = A01;
    a.katalog.UO01.values.standorte = uo ?? A01;
    return a;
  };
  const ident = (extra: Record<string, unknown> = {}) => ({ ...m.identity, company: "TEST N463 GmbH", email: OWNER, entityId: "ent_n463", ...extra });

  // N-463-1: Firma ohne Anschrift, Rechnungsadresse in der Checkout-Sitzung.
  firmaZeile = ["ent_n463", OWNER, "TEST N463 GmbH", "", "", "", "", "", "2026-12-01", "2026-12-01"];
  const pruef: any = mitFirmenStammdaten(bau(), firmenStammdatenMitRechnung({ name: "TEST N463 GmbH" }, RECHNUNG));
  ok(pruef.katalog.A01.values.standort === SITZ, "N-463-1: gemeinsame Funktion liefert die Rechnungsadresse wie „Angaben prüfen“");
  const { ergebnis: mitRechnung, text: t_mitRechnung } = await mitPdfkitText(() => generatePdf({ answers: bau(), identity: ident({ billingAddress: RECHNUNG }) as never, documentId: "doc-n463-1", version: 1, variant: "kunde" }));
  const t1 = t_mitRechnung;
  ok(Buffer.from(mitRechnung.buffer).subarray(0, 5).toString() === "%PDF-", "N-463-1: generatePdf liefert ein PDF");
  ok(t1.length > 1000, "N-463-1: pdfkit-Text abgefangen (" + t1.length + " Zeichen)");
  ok(t1.includes("Betriebsstätten: " + SITZ), "N-463-1: PDF zeigt die Rechnungsadresse als Sitz, wenn die Firma keine Anschrift hat");
  ok(t1.includes("Standort/Betriebsstätte: " + A01), "N-463-1: PDF zeigt den abweichenden A01-Wert zusätzlich");
  const { ergebnis: ohneRechnung, text: t_ohneRechnung } = await mitPdfkitText(() => generatePdf({ answers: bau(), identity: ident() as never, documentId: "doc-n463-2", version: 1, variant: "kunde" }));
  const t2 = t_ohneRechnung;
  ok(!t2.includes(SITZ) && t2.includes(A01), "N-463-1: ohne Anschrift und ohne Rechnungsadresse bleibt der gespeicherte Wert");
  // Firmenanschrift gewinnt vor der Rechnungsadresse.
  firmaZeile = ["ent_n463", OWNER, "TEST N463 GmbH", "Firmenweg 2", "28195", "Firmenort", "", "", "2026-12-01", "2026-12-01"];
  const { ergebnis: firmaGewinnt, text: t_firmaGewinnt } = await mitPdfkitText(() => generatePdf({ answers: bau(), identity: ident({ billingAddress: RECHNUNG }) as never, documentId: "doc-n463-3", version: 1, variant: "kunde" }));
  const t3 = t_firmaGewinnt;
  ok(t3.includes("Betriebsstätten: Firmenweg 2, 28195 Firmenort") && !t3.includes(SITZ), "N-463-1: Firmenanschrift geht der Rechnungsadresse vor");
  // Ohne Firma, nur Rechnungsadresse.
  const { ergebnis: nurRechnung, text: t_nurRechnung } = await mitPdfkitText(() => generatePdf({ answers: bau(), identity: ident({ entityId: "", billingAddress: RECHNUNG }) as never, documentId: "doc-n463-4", version: 1, variant: "kunde" }));
  const t4 = t_nurRechnung;
  ok(t4.includes("Betriebsstätten: " + SITZ), "N-463-1: ohne Firma, mit Rechnungsadresse: PDF zeigt die Rechnungsadresse");
  // Aufrufer, die vorher selbst überlagern (Absenden, Modul-Export, Blob), bleiben beim zweiten Durchlauf gleich.
  const doppelt: any = mitFirmenStammdaten(pruef, firmenStammdatenMitRechnung({ name: "TEST N463 GmbH" }, RECHNUNG));
  // Zweimal überlagern: der Zusatz in A01 fällt wie schon vorher weg (D5 leitet ihn neu ab), Kapitel 1.2 (UO01) behält ihn.
  ok(doppelt.katalog.UO01.values.standorte === pruef.katalog.UO01.values.standorte && pruef.katalog.UO01.values.standorte === SITZ + " · Standort/Betriebsstätte: " + A01, "N-463-1: zweimal überlagern behält Sitz und Zusatz in Kapitel 1.2 (" + JSON.stringify(doppelt.katalog.UO01.values.standorte) + ")");
  const firmaF = { name: "TEST N463 GmbH", street: "Musterstraße 1", zip: "12345", city: "Teststadt" };
  const firmaPfad1: any = mitFirmenStammdaten(bau(), firmaF);
  const firmaPfad2: any = mitFirmenStammdaten(firmaPfad1, firmaF);
  ok(!firmaPfad2.katalog.A01.values.standortBetriebsstaetteAnzeige && !doppelt.katalog.A01.values.standortBetriebsstaetteAnzeige && firmaPfad2.katalog.UO01.values.standorte === doppelt.katalog.UO01.values.standorte, "N-463-1: zweites Überlagern verhält sich wie beim bisherigen Pfad mit Firmenanschrift");
  const intake = readFileSync("app/api/intake/route.ts", "utf8");
  ok(intake.includes("firmenStammdatenMitRechnung(entity, identity.billingAddress)"), "N-463-1: Absenden übergibt die Rechnungsadresse");
  const delivery = readFileSync("lib/delivery.ts", "utf8");
  ok(delivery.includes("firmenStammdatenMitRechnung(entity, billing)") && delivery.includes("input.identity.billingAddress"), "N-463-1: generatePdf übergibt die Rechnungsadresse zentral (alle Render-Pfade)");
  for (const datei of ["app/api/document/route.ts", "app/api/docs/[id]/download/route.ts", "lib/blob.ts"]) {
    ok(readFileSync(datei, "utf8").includes("generatePdf("), "N-463-1: " + datei + " rendert über generatePdf");
  }

  // N-463-2
  const firma = { name: "TEST N463 GmbH", street: "Musterstraße 1", zip: "12345", city: "Teststadt" };
  const uo = (text: unknown, f: any = firma) => (mitFirmenStammdaten(bau(text as string) as never, f) as any).katalog.UO01.values.standorte;
  const eigen = "Sitz Musterstraße 1, 12345 Teststadt, Lager in Hamburg";
  ok(uo(eigen) === eigen, "N-463-2: eigener Text nennt den Sitz: kein „Sitz: …“ davor (" + JSON.stringify(uo(eigen)) + ")");
  const ohnePlz = "Hauptsitz Musterstr. 1 in Teststadt, Lager in Hamburg";
  ok(uo(ohnePlz) === ohnePlz, "N-463-2: eigener Text nennt Straße und Ort ohne PLZ: kein „Sitz: …“ davor");
  const anders = "Hauptsitz Bremen und Filiale Hamburg";
  ok(uo(anders) === "Sitz: " + SITZ + " · " + anders, "N-463-2: eigener Text ohne Sitz: „Sitz: …“ steht weiter davor");
  const nurOrt = "Lager in Teststadt";
  ok(uo(nurOrt) === "Sitz: " + SITZ + " · " + nurOrt, "N-463-2: nur der Ort im eigenen Text gilt nicht als genannter Sitz");
  const nurRechnungFirma = { name: "TEST N463 GmbH", billingLine1: "Musterstraße 1", billingPostalCode: "12345", billingCity: "Teststadt" };
  ok(uo(eigen, nurRechnungFirma) === eigen, "N-463-2: auch mit Sitz aus der Rechnungsadresse kein doppelter Sitz");
  ok(uo(anders, nurRechnungFirma) === "Sitz: " + SITZ + " · " + anders, "N-463-2: Rechnungsadresse, eigener Text ohne Sitz: „Sitz: …“ davor");

  // N-463-3
  const { hatPdfVersionFuerZip } = await import("../lib/kuendigung-zip");
  const zeile = (o: Record<string, string>) => ({ email: OWNER, documentId: "doc1", pdfUrl: "blob:pdf", entityId: "ent_n463", ...o });
  ok(!hatPdfVersionFuerZip(OWNER, [zeile({ pdfUrl: "   " })] as never), "N-463-3: pdfUrl nur aus Leerzeichen zählt nicht als Version");
  ok(!hatPdfVersionFuerZip(OWNER, [zeile({ pdfUrl: "\t\n" })] as never), "N-463-3: pdfUrl nur aus Tab/Zeilenumbruch zählt nicht");
  ok(hatPdfVersionFuerZip(OWNER, [zeile({})] as never), "N-463-3: echte pdfUrl zählt weiter");
  ok(readFileSync("app/api/account/export/route.ts", "utf8").includes("if (row.pdfUrl?.trim())"), "N-463-3: Export-Route nimmt eine pdfUrl nur aus Leerzeichen nicht auf");
  console.log("check-standort-n463: alles ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
