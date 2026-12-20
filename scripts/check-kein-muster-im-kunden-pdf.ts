/**
 * Kein Muster im Kunden-PDF.
 * (a) Statisch: Nur app/muster/** und scripts/** dürfen lib/module-muster-dense importieren oder
 *     getGesamtMuster, getModulMuster, buildDenseGesamtAnswers, MUSTER_FIRMEN aus lib/module-muster verwenden.
 *     lib/branchen.ts und lib/schnellversion-events.ts dürfen nur isMusterVorlage, MUSTER_VORLAGEN und Typen nutzen.
 *     lib/schnellversion-answers.ts darf nur den Typ MusterVorlageId importieren.
 *     app/sitemap.ts darf nur MUSTER_VORLAGEN und Pfad-Helfer nutzen (der Dateiname lib/module-muster-dense.ts steht dort nur als Text für lastmod).
 * (b) Laufzeit: Kunden-PDFs (variant "kunde") aus Antworten ohne Musterwerte, für alle fünf Vorlagen.
 *     Kein Sitz/Ort aus MUSTER_FIRMEN, kein Musterfirmenname, kein MUSTER_WATERMARK.
 * Isoliert: Sheets-Stub, kein Blob, kein Netzwerk. Erfundene Testdaten.
 *
 *   npm run check:kein-muster-im-kunden-pdf
 */
import assert from "node:assert/strict";
import PdfkitDocument from "pdfkit";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

for (const key of ["RESEND_API_KEY", "BLOB_READ_WRITE_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) delete process.env[key];
process.env.VERCEL = "1";
process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "stub";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "stub@example.com";
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = "stub";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

function dateien(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...dateien(p));
    else if (/\.(ts|tsx|mts|js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

const MUSTER_INHALT = new Set(["getGesamtMuster", "getModulMuster", "buildDenseGesamtAnswers", "MUSTER_FIRMEN"]);
const IMPORT_RE = /(?:import|export)\s+(type\s+)?([^;]*?)\s+from\s+["']([^"']*module-muster(?:-dense)?)["']|(?:import|require)\(\s*["']([^"']*module-muster(?:-dense)?)["']\s*\)/g;

function importe(src: string): Array<{ modul: string; namen: string[]; nurTyp: boolean; ganz: boolean }> {
  const out: Array<{ modul: string; namen: string[]; nurTyp: boolean; ganz: boolean }> = [];
  for (const m of src.matchAll(IMPORT_RE)) {
    const modul = m[3] ?? m[4] ?? "";
    const klausel = (m[2] ?? "").trim();
    const nurTyp = Boolean(m[1]);
    const klammer = klausel.match(/\{([^}]*)\}/);
    const ganz = !m[3] || (!klammer && klausel !== "") || /\*\s+as/.test(klausel);
    const namen = klammer
      ? klammer[1].split(",").map((s) => s.trim()).filter(Boolean).map((s) => (s.startsWith("type ") ? "type " + s.slice(5).trim().split(/\s+as\s+/)[0] : s.split(/\s+as\s+/)[0]))
      : [];
    out.push({ modul, namen, nurTyp, ganz });
  }
  return out;
}

function statisch(): void {
  const alle = [...dateien("app"), ...dateien("lib"), ...dateien("components")].map((p) => p.split(path.sep).join("/"));
  const fehler: string[] = [];
  let geprueft = 0;
  for (const datei of alle) {
    if (datei === "lib/module-muster.ts" || datei === "lib/module-muster-dense.ts") continue;
    const erlaubt = datei.startsWith("app/muster/");
    for (const imp of importe(readFileSync(datei, "utf8"))) {
      geprueft++;
      if (erlaubt) continue;
      const dense = imp.modul.endsWith("module-muster-dense");
      if (dense) {
        fehler.push(datei + ": importiert lib/module-muster-dense");
        continue;
      }
      if (imp.ganz) {
        fehler.push(datei + ": importiert lib/module-muster ganz oder dynamisch");
        continue;
      }
      const werte = imp.namen.filter((n) => !imp.nurTyp && !n.startsWith("type "));
      const inhalt = werte.filter((n) => MUSTER_INHALT.has(n));
      if (inhalt.length) fehler.push(datei + ": nutzt " + inhalt.join(", "));
      if (datei === "lib/branchen.ts" || datei === "lib/schnellversion-events.ts") {
        const rest = werte.filter((n) => n !== "isMusterVorlage" && n !== "MUSTER_VORLAGEN");
        if (rest.length) fehler.push(datei + ": nutzt " + rest.join(", ") + " (nur isMusterVorlage, MUSTER_VORLAGEN und Typen erlaubt)");
      } else if (datei === "lib/schnellversion-answers.ts") {
        if (werte.length) fehler.push(datei + ": nutzt " + werte.join(", ") + " (nur Typen erlaubt)");
      } else if (datei === "app/sitemap.ts") {
        const rest = werte.filter((n) => !["MUSTER_VORLAGEN", "gesamtMusterPath", "gesamtMusterPdfPath", "gesamtMusterFragebogenPath", "modulMusterFragebogenPath"].includes(n));
        if (rest.length) fehler.push(datei + ": nutzt " + rest.join(", "));
      } else {
        fehler.push(datei + ": importiert lib/module-muster außerhalb von app/muster/** (" + imp.namen.join(", ") + ")");
      }
    }
  }
  for (const f of fehler) console.error("FEHLER:", f);
  ok(fehler.length === 0, "statisch: Muster-Inhalte nur in app/muster/** (" + geprueft + " Importe geprüft)");
}

function ersetze(v: any, paare: Array<[string, string]>): any {
  if (typeof v === "string") {
    let s = v;
    for (const [a, b] of paare) s = s.split(a).join(b);
    return s;
  }
  if (Array.isArray(v)) return v.map((x) => ersetze(x, paare));
  if (v && typeof v === "object") {
    const o: any = {};
    for (const [k, x] of Object.entries(v)) o[k] = ersetze(x, paare);
    return o;
  }
  return v;
}

const OWNER = "kunde-muster-check@example.com";
const HEADER = ["entity_id", "user_email", "name", "street", "zip", "city", "stnr", "ust_id", "created_at", "updated_at"];
const FIRMA = ["ent_muster_check", OWNER, "TEST Kundenfirma GmbH", "Kundenweg 3", "50667", "Köln", "", "", "2026-12-01", "2026-12-01"];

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

async function laufzeit(): Promise<void> {
  const { installSheetsHandler } = await import("../lib/sheets-client");
  installSheetsHandler(async ({ op, args }: any) => {
    const ranges: string[] = args?.ranges ?? (args?.range ? [args.range] : []);
    const rows = [HEADER, FIRMA];
    if (op === "spreadsheets.get") return { data: { sheets: [] } };
    if (op === "values.batchGet") return { data: { valueRanges: ranges.map((r) => ({ range: r, values: ranges.some((x) => /entities/i.test(x)) ? rows : [] })) } };
    if (op === "values.get") return { data: { values: /entities/i.test(args.range ?? "") ? rows : [] } };
    return { data: {} };
  });
  const { generatePdf, MUSTER_WATERMARK } = await import("../lib/delivery");
  const { getGesamtMuster, MUSTER_VORLAGEN } = await import("../lib/module-muster");
  const { MUSTER_FIRMEN } = await import("../lib/module-muster-dense");
  const firmen = Object.values(MUSTER_FIRMEN);
  const orte = [...new Set(firmen.map((f) => f.standort))];
  const namen = firmen.map((f) => f.company);
  const kernnamen = namen.map((n) => n.replace(/\s*\(Muster, fiktiv\)\s*$/, ""));
  for (const vorlage of MUSTER_VORLAGEN) {
    const m = getGesamtMuster(vorlage)!;
    const paare: Array<[string, string]> = [];
    for (const n of namen) paare.push([n, "TEST Kundenfirma GmbH"]);
    for (const n of kernnamen) paare.push([n, "TEST Kundenfirma GmbH"]);
    for (const o of orte) paare.push([o, "Köln"]);
    paare.push(["(Muster, fiktiv)", ""]);
    const answers = ersetze(structuredClone(m.answers), paare);
    const roh = JSON.stringify(answers);
    ok(!orte.some((o) => roh.includes(o)) && !namen.some((n) => roh.includes(n)), "Laufzeit " + vorlage + ": Eingabe enthält keine Musterorte und keine Musterfirmen");
    const { ergebnis: g, text } = await mitPdfkitText(() =>
      generatePdf({
        answers,
        identity: { ...m.identity, company: "TEST Kundenfirma GmbH", email: OWNER, entityId: "ent_muster_check" },
        documentId: "doc-muster-check",
        version: 1,
        variant: "kunde",
      }),
    );
    ok(Buffer.from(g.buffer).subarray(0, 5).toString() === "%PDF-" && text.length > 1000, "Laufzeit " + vorlage + ": Kunden-PDF gerendert, pdfkit-Text abgefangen");
    if (vorlage === MUSTER_VORLAGEN[0]) {
      // Gegenprobe: dieselbe Abfangung sieht das Wasserzeichen in der Musterfassung.
      const muster = await mitPdfkitText(() =>
        generatePdf({
          answers,
          identity: { ...m.identity, company: "TEST Kundenfirma GmbH", email: OWNER, entityId: "ent_muster_check" },
          documentId: "doc-muster-check",
          version: 1,
          variant: "muster",
        }),
      );
      ok(muster.text.includes(MUSTER_WATERMARK), "Gegenprobe: Musterfassung enthält MUSTER_WATERMARK im abgefangenen pdfkit-Text");
    }
    ok(text.includes("TEST Kundenfirma GmbH"), "Laufzeit " + vorlage + ": Kunden-PDF gerendert");
    const ortTreffer = orte.filter((o) => new RegExp("\\b" + o + "\\b").test(text));
    ok(ortTreffer.length === 0, "Laufzeit " + vorlage + ": kein Sitz/Ort aus MUSTER_FIRMEN im Kunden-PDF" + (ortTreffer.length ? " (" + ortTreffer.join(", ") + ")" : ""));
    const namensTreffer = [...namen, ...kernnamen, "(Muster, fiktiv)"].filter((n) => text.includes(n));
    ok(namensTreffer.length === 0, "Laufzeit " + vorlage + ": kein Musterfirmenname im Kunden-PDF" + (namensTreffer.length ? " (" + namensTreffer.join(", ") + ")" : ""));
    ok(!text.includes(MUSTER_WATERMARK) && !/MUSTER\s*[–-]\s*fiktive Firma/.test(text), "Laufzeit " + vorlage + ": kein MUSTER_WATERMARK im Kunden-PDF");
  }
}

async function main() {
  statisch();
  await laufzeit();
  console.log("check-kein-muster-im-kunden-pdf: alles ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
