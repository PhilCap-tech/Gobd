/**
 * GB-74: Textkorrekturen im alten Branchen-Leitfaden (content/readiness).
 * - kein „≠“ (die PDF-Schrift gibt es falsch wieder)
 * - kein nicht verneintes „reicht“ („reicht nicht“ und „reicht ein“ bleiben erlaubt)
 * - kein „in der {{Branche}}“ in der Quelle und kein „in der Handel“ / „in der Handwerk“ im gerenderten Text
 * Rendert die Leitfaden-PDFs aller Branchen mit generateReadinessPdf und liest den Text
 * aus den pdfkit-Content-Streams (scripts/pdf-text.ts), nicht mit pdftotext.
 * Isoliert: kein Netz, kein Blob.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { generateReadinessPdf } from "../lib/readiness";
import { pageTexts } from "./pdf-text";

for (const key of ["RESEND_API_KEY", "BLOB_READ_WRITE_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) delete process.env[key];

const hits: string[] = [];
const nichtVerneintesReicht = (text: string): boolean =>
  /\breicht\b(?!\s+(nicht|ein)\b)/i.test(text);

const dir = path.join(process.cwd(), "content", "readiness");
for (const name of readdirSync(dir)) {
  if (!name.endsWith(".md") || name === "README.md") continue;
  readFileSync(path.join(dir, name), "utf8").split("\n").forEach((line, i) => {
    const where = "content/readiness/" + name + ":" + (i + 1);
    if (line.includes("≠")) hits.push(where + ": „≠“");
    if (nichtVerneintesReicht(line)) hits.push(where + ": nicht verneintes „reicht“");
    if (/in der \{\{\s*Branche\s*\}\}/.test(line)) hits.push(where + ": „in der {{Branche}}“");
  });
}

const erwartet: Record<string, string[]> = {
  dienstleistung: ["Es genügt der Beleg- und Systembezug."],
  gastronomie: [
    "Ein kurzes Übergabeprotokoll (digital oder Papier) genügt oft.",
    "Der Leitfaden ist nicht dasselbe wie eine fertige Verfahrensdokumentation",
  ],
  handel: ["Für diese Kurzrichtlinie genügt die Praxis-Perspektive", "in der Branche Handel"],
  handwerk: ["in der Branche Handwerk"],
  praxis: ["genügt die klare Haltung", "Die medizinische Akte ist nicht dasselbe wie das Buchhaltungsarchiv", "in der Branche Praxis"],
  allgemein: [],
};

async function main(): Promise<void> {
  for (const [branche, saetze] of Object.entries(erwartet)) {
    const { buffer } = await generateReadinessPdf({ branche, company: "Testfirma", leadId: "check-leitfaden-textfixes" });
    const text = pageTexts(buffer).join("\n").replace(/\s+/g, " ");
    if (text.includes("≠")) hits.push("PDF " + branche + ": „≠“");
    if (nichtVerneintesReicht(text)) hits.push("PDF " + branche + ": nicht verneintes „reicht“");
    if (/in der (Handel|Handwerk)\b/.test(text)) hits.push("PDF " + branche + ": „in der Handel/Handwerk“");
    for (const satz of saetze) {
      if (!text.includes(satz)) hits.push("PDF " + branche + ": fehlt „" + satz + "“");
    }
  }
  assert.equal(hits.length, 0, "Leitfaden-Textkorrekturen:\n" + hits.join("\n"));
  console.log("check-leitfaden-textfixes ok");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
