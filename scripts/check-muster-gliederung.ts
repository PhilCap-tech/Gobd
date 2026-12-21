/**
 * Wächter für /muster-gliederung und den kostenlosen .docx-Direktabruf ohne E-Mail-Gate.
 * Prüft Route, SEO/Sitemap, gültige ZIP/OOXML-DOCX-Auslieferung, fehlende E-Mail-Hürde,
 * Übergang zu /fragebogen, Verlinkung aus #muster sowie Wortliste & Sie-Form.
 * Kein Netz, kein Blob.
 *
 *   npm run check:muster-gliederung
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import sitemap from "../app/sitemap";
import { GET as getDocx } from "../app/api/muster-gliederung/docx/route";
import * as copy from "../lib/muster-gliederung-copy";
import { buildMusterGliederungDocumentXml } from "../lib/muster-gliederung-docx";
import { MODULE, TEIL_TITEL } from "../lib/module/katalog";
import { canonicalUrl, INDEXABLE_STATIC_PATHS } from "../lib/seo";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

/** Liest alle ZIP-Einträge aus einem Buffer über die Central-Directory-Header. */
function readZipEntries(buf: Buffer): Map<string, Buffer> {
  assert.ok(buf.length >= 22, "ZIP-Buffer zu klein");
  assert.ok(
    buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04,
    "ZIP-Header PK\\x03\\x04 fehlt",
  );
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, "ZIP-EOCD-Signatur PK\\x05\\x06 fehlt");
  const entryCount = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const entries = new Map<string, Buffer>();
  let pos = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    assert.strictEqual(buf.readUInt32LE(pos), 0x02014b50, "Central-Directory-Signatur ungültig");
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");

    assert.strictEqual(buf.readUInt32LE(localOffset), 0x04034b50, "Local-Header-Signatur ungültig");
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const rawData = buf.subarray(dataStart, dataStart + compSize);
    const data = method === 8 ? inflateRawSync(rawData) : rawData;
    entries.set(name, data);

    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const FORBIDDEN =
  /(^|[^a-zäöüß])(fertig\w*|reicht\w*|garantiert|garantie\w*|rechtssicher\w*|prüfsicher\w*|prüfungssicher\w*|gobd-konform\w*|intake\w*|zertifiziert\w*|bestseller|zeitversprechen|minute\w*|readiness|empfohlen)/i;

function assertCleanCopy(label: string, text: string): void {
  const match = text.match(FORBIDDEN);
  assert.ok(!match, label + ": verbotenes Wort gefunden: " + (match?.[0] ?? ""));
  assert.ok(!/\b(du|dein\w*|dir)\b/i.test(text), label + ": informelle Anrede gefunden");
  assert.ok(!text.includes("≠"), label + ": verbotenes Zeichen ≠ gefunden");
}

async function main(): Promise<void> {
  // 1) SEO, Canonical, index/follow und Sitemap.
  const pageSrc = read("app/muster-gliederung/page.tsx");
  ok(
    pageSrc.includes("robots: { index: true, follow: true }"),
    "/muster-gliederung setzt robots index, follow",
  );
  ok(
    pageSrc.includes("canonical: canonicalUrl(MUSTER_GLIEDERUNG_PATH)"),
    "/muster-gliederung setzt Canonical-URL",
  );
  ok(
    (INDEXABLE_STATIC_PATHS as readonly string[]).includes("/muster-gliederung"),
    "INDEXABLE_STATIC_PATHS enthält /muster-gliederung",
  );
  const sitemapEntries = await sitemap();
  ok(
    sitemapEntries.some((entry) => entry.url === canonicalUrl("/muster-gliederung")),
    "app/sitemap.ts listet /muster-gliederung",
  );

  // 2) DOCX-Auslieferung: Status 200, Header, gültiges ZIP/OOXML und alle 4 Teile / 24 Module.
  const res = getDocx();
  ok(res.status === 200, "DOCX-Route liefert HTTP 200");
  ok(
    res.headers.get("content-type") ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "DOCX-Route liefert korrekten OOXML Content-Type",
  );
  ok(
    (res.headers.get("content-disposition") ?? "").includes(copy.MUSTER_GLIEDERUNG_FILENAME),
    "DOCX-Route liefert Content-Disposition mit .docx-Dateinamen",
  );

  const buf = Buffer.from(await res.arrayBuffer());
  const entries = readZipEntries(buf);
  for (const required of [
    "[Content_Types].xml",
    "_rels/.rels",
    "word/_rels/document.xml.rels",
    "word/styles.xml",
    "word/document.xml",
  ]) {
    ok(entries.has(required), "DOCX-Archiv enthält " + required);
  }

  const docXml = entries.get("word/document.xml")!.toString("utf8");
  ok(docXml === buildMusterGliederungDocumentXml(), "DOCX word/document.xml ist deterministisch");
  for (const teil of [1, 2, 3, 4] as const) {
    ok(docXml.includes(TEIL_TITEL[teil]), "DOCX enthält " + TEIL_TITEL[teil]);
  }
  for (const modul of MODULE) {
    ok(
      docXml.includes("Kapitel " + modul.nr + ": " + modul.titel),
      "DOCX enthält Kapitel " + modul.nr + ": " + modul.titel,
    );
  }

  // 3) Kein E-Mail-Gate auf Seite oder Route.
  const routeSrc = read("app/api/muster-gliederung/docx/route.ts");
  for (const [name, src] of [
    ["app/muster-gliederung/page.tsx", pageSrc],
    ["app/api/muster-gliederung/docx/route.ts", routeSrc],
  ] as const) {
    ok(
      !/type=["']email["']|GUEST_LEAD|<form\b|<input\b/i.test(src),
      name + ": kein E-Mail-Gate und kein Formular",
    );
  }

  // 4) Übergang zu /fragebogen und transparente Preisangabe.
  ok(
    pageSrc.includes('href="/fragebogen"') && copy.MG_FRAGEBOGEN_CTA === "Dokumentation kostenlos beginnen",
    "Übergang zu /fragebogen mit CTA „Dokumentation kostenlos beginnen“",
  );
  ok(
    copy.MG_TRANSITION_INTRO.includes("ab 49 € netto"),
    "Transparente Preisangabe „ab 49 € netto“ vorhanden",
  );

  // 5) Dezente Verlinkung aus #muster der Startseite; Hero unberührt.
  const homeMusterSrc = read("components/muster-vorschau-home.tsx");
  ok(
    homeMusterSrc.includes("MUSTER_GLIEDERUNG_PATH") &&
      homeMusterSrc.includes("MUSTER_GLIEDERUNG_HOME_LINK_LABEL"),
    "Startseite #muster verlinkt dezent auf /muster-gliederung",
  );

  // 6) Wortliste und Sie-Form auf allen Copy-Konstanten und im DOCX-Klartext.
  const copyStrings: string[] = [];
  (function collect(value: unknown): void {
    if (typeof value === "string") copyStrings.push(value);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  })(copy);
  for (const text of copyStrings) {
    assertCleanCopy("lib/muster-gliederung-copy.ts", text);
  }
  const plainDocxText = docXml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assertCleanCopy("word/document.xml", plainDocxText);
  ok(true, "Wortliste und Sie-Form auf Seite und im DOCX bestanden");

  console.log("check-muster-gliederung ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
