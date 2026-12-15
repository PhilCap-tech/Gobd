/**
 * Muster im Browser (Mockup v1, CoS 15.12.): Wasserzeichen als CSS-Overlay, kein Download-Element,
 * Muster-Datei-Adressen leiten auf /muster, keine PDF-Links auf /muster und der Startseite.
 * Kein Netz, kein Blob.
 *
 *   npm run check:muster-viewer
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as copy from "../lib/muster-viewer-copy";
import { renderDeliveryDocument } from "../lib/delivery-templates";
import { getGesamtMuster, MUSTER_VORLAGEN } from "../lib/module-muster";

const read = (rel: string) => readFileSync(rel, "utf8");
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

// 1) Wortregel, Sie-Form.
const FORBIDDEN =
  /(^|[^a-zäöüß])(fertig\w*|reicht\w*|garantiert|garantie\w*|rechtssicher\w*|prüfsicher\w*|prüfungssicher\w*|gobd-konform\w*|intake\w*|zertifiziert\w*|bestseller|zeitversprechen)/i;
const strings: string[] = [];
(function collect(value: unknown): void {
  if (typeof value === "string") strings.push(value);
  else if (value && typeof value === "object") Object.values(value).forEach(collect);
})(copy);
for (const text of strings) {
  assert.ok(!FORBIDDEN.test(text), "verbotenes Wort: " + text.slice(0, 80));
  assert.ok(!/\b(du|dein\w*|dir)\b/i.test(text), "Sie-Form: " + text.slice(0, 80));
}
ok(strings.length >= 20, "Viewer-Texte ohne verbotene Wörter, Sie-Form (" + strings.length + ")");

// 2) Wasserzeichen als CSS-Overlay mit genau dem Text.
ok(copy.MUSTER_WATERMARK === "MUSTER · gobd-doku-erstellen.de", "Wasserzeichen-Text wie im Mockup");
const css = read("app/home.module.css");
const mark = css.slice(css.indexOf(".mvMark {"), css.indexOf("}", css.indexOf(".mvMark {")));
ok(mark.includes(copy.MUSTER_WATERMARK) && mark.includes("pointer-events: none") && mark.includes("position: absolute"), "CSS-Overlay .mvMark trägt den Text und fängt keine Klicks");
const viewer = read("components/muster-viewer.tsx");
ok(viewer.includes("home.mvMark") && viewer.includes('aria-hidden="true"'), "Viewer legt das Overlay über den Seitenbereich");
ok(read("components/muster-vorschau-home.tsx").includes("home.mvMark"), "Vorschau auf der Startseite trägt ebenfalls das Overlay");

// 3) Kein Download-Element, keine PDF-Erzeugung, kein PDF-Link in den Muster-Ansichten.
const files = [
  "components/muster-viewer.tsx",
  "components/muster-ansicht.tsx",
  "components/muster-vorschau-home.tsx",
  "app/muster/page.tsx",
  "app/muster/gesamt/[vorlage]/page.tsx",
  "lib/muster-viewer-copy.ts",
];
for (const file of files) {
  const src = read(file);
  const code = src.split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join("\n");
  ok(!/\bdownload\b|href=\{?["'`][^"'`]*\.pdf|\/pdf\b|generatePdf|generateMarkdownPdf|application\/pdf|Muster-PDF|gesamtMusterPdfPath|gesamtMusterFragebogenPath|PARTNER_MUSTER_PDF/i.test(code.replace(/kein(en)? Download(,| und)? (und )?kein PDF/gi, "").replace(/kein Download/gi, "")), file + ": kein Download, kein PDF-Link");
}

async function main(): Promise<void> {
// 4) Datei-Adressen leiten auf /muster (308).
const routes = [
  "app/muster/gesamt/[vorlage]/pdf/route",
  "app/muster/gesamt/[vorlage]/fragebogen/route",
  "app/muster/[bereich]/pdf/route",
  "app/muster/[bereich]/fragebogen/route",
  "app/muster/modul/[modul]/fragebogen/route",
];
for (const route of routes) {
  const mod = (await import("../" + route)) as { GET: (request: Request) => Response };
  const response = mod.GET(new Request("https://www.example.invalid/" + route.replace(/\/route$/, "")));
  ok(response.status === 308 && new URL(response.headers.get("location") ?? "").pathname === "/muster", route + " leitet mit 308 auf /muster");
}

// 5) Startseite: V2-Muster-Abschnitt ist die Vorschau mit Button auf /muster; Sitemap ohne Datei-Adressen.
const home = read("app/page.tsx");
ok(home.includes("<MusterVorschauHome />"), "Startseite zeigt die Muster-Vorschau");
ok(read("components/muster-vorschau-home.tsx").includes('href="/muster"'), "Button der Vorschau führt auf /muster");
const sitemap = read("app/sitemap.ts");
ok(!sitemap.includes("modulMusterFragebogenPath"), "Sitemap listet keine Muster-Datei-Adressen");

// 6) Inhalt: jede Vorlage liefert Kapitel für die Ansicht.
for (const vorlage of MUSTER_VORLAGEN) {
  const muster = getGesamtMuster(vorlage)!;
  const doc = renderDeliveryDocument({ identity: muster.identity, answers: muster.answers, documentId: muster.documentId, version: muster.version, versionMeta: muster.versionMeta, versionHistory: muster.versionHistory });
  ok(doc.chapters.length >= 15 && doc.chapters.every((chapter) => chapter.title && chapter.body), vorlage + ": " + doc.chapters.length + " Seiten für die Ansicht");
}

console.log("check-muster-viewer ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
