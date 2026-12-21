import { deflateRawSync } from "node:zlib";
import { MODULE, TEIL_KURZ, TEIL_TITEL } from "@/lib/module/katalog";
import type { ModulDef, ModulTeil } from "@/lib/module/typen";
import { SV_ENTRY_LABEL } from "@/lib/pricing";

export type GliederungTeil = {
  teil: ModulTeil;
  titel: string;
  kurz: string;
  module: ModulDef[];
};

const TEIL_ORDER: readonly ModulTeil[] = [1, 2, 3, 4];

/** Gruppiert den echten 24-Module-Katalog nach den vier GoBD-Teilen (Rz. 153). */
export function getGliederungSections(): GliederungTeil[] {
  return TEIL_ORDER.map((teil) => ({
    teil,
    titel: TEIL_TITEL[teil],
    kurz: TEIL_KURZ[teil],
    module: MODULE.filter((modul) => modul.teil === teil),
  }));
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function p(
  text: string,
  style?: string,
  opts?: { bold?: boolean; italic?: boolean; color?: string },
): string {
  const pPr = style ? '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' : "";
  const rPrParts: string[] = [];
  if (opts?.bold) rPrParts.push("<w:b/>");
  if (opts?.italic) rPrParts.push("<w:i/>");
  if (opts?.color) rPrParts.push('<w:color w:val="' + opts.color + '"/>');
  const rPr = rPrParts.length > 0 ? "<w:rPr>" + rPrParts.join("") + "</w:rPr>" : "";
  return (
    "<w:p>" +
    pPr +
    "<w:r>" +
    rPr +
    '<w:t xml:space="preserve">' +
    escapeXml(text) +
    "</w:t></w:r></w:p>"
  );
}

function bullet(text: string): string {
  return p("•  " + text, "ListItem");
}

/** Erzeugt den XML-Inhalt von word/document.xml deterministisch aus dem 24-Module-Katalog. */
export function buildMusterGliederungDocumentXml(): string {
  const parts: string[] = [];

  parts.push(p("GoBD-Verfahrensdokumentation — Muster-Gliederung", "DocTitle"));
  parts.push(
    p(
      "Kostenlose Struktur-Vorlage in 4 Teilen und 24 Modulen (Gliederung nach GoBD Rz. 153)",
      "DocSubtitle",
    ),
  );

  parts.push(p("Stammdaten dieser Fassung (bitte ausfüllen)", "Heading2"));
  parts.push(p("Unternehmen und Rechtsform: [Name, Rechtsform, Anschrift eintragen]", "Normal"));
  parts.push(p("Verantwortliche Person / Geschäftsleitung: [Name und Funktion eintragen]", "Normal"));
  parts.push(p("Geltungsbereich: [z. B. gesamte Buchführung und vorgelagerte Systeme]", "Normal"));
  parts.push(p("Version und Stand: [z. B. Version 1.0 · Datum eintragen]", "Normal"));

  parts.push(p("Hinweise zur Verwendung dieser Vorlage", "Heading2"));
  parts.push(
    p(
      "Diese Word-Vorlage dient als strukturierter Leitfaden für den Aufbau Ihrer betrieblichen Verfahrensdokumentation. Passen Sie die Kapitel an Ihre tatsächlichen Abläufe an und streichen oder kennzeichnen Sie Module, die in Ihrem Betrieb nicht vorkommen (zum Beispiel Bargeldkasse, Warenwirtschaft oder Onlineshop).",
      "Normal",
    ),
  );

  for (const section of getGliederungSections()) {
    parts.push(p(section.titel, "Heading1"));
    parts.push(p(section.kurz, "PartIntro"));

    for (const modul of section.module) {
      parts.push(p("Kapitel " + modul.nr + ": " + modul.titel, "Heading2"));
      parts.push(p(modul.kurz, "Normal", { italic: true, color: "475569" }));
      for (const punkt of modul.inhalt) {
        parts.push(bullet(punkt + ": [betriebliche Beschreibung ergänzen]"));
      }
      parts.push(
        p(
          "Zuständigkeit und Vertretung: [Rolle oder Person eintragen] · Eingesetzte Systeme / Ablage: [Systeme und Orte eintragen]",
          "MetaNote",
        ),
      );
    }
  }

  parts.push(p("Hinweis zur Herkunft dieser Vorlage", "Heading2"));
  parts.push(
    p(
      "Unentgeltliche Struktur-Vorlage von gobd-doku-erstellen.de (IKAT GmbH). Diese Vorlage ist eine redaktionelle Arbeitshilfe und ersetzt keine individuelle Steuer-, Rechts- oder Prüfungsberatung.",
      "MetaNote",
    ),
  );
  parts.push(
    p(
      "Wenn Sie Ihre Verfahrensdokumentation strukturiert im Browser statt von Hand ausfüllen möchten: https://www.gobd-doku-erstellen.de/fragebogen (ab " +
        SV_ENTRY_LABEL +
        " € netto).",
      "MetaNote",
    ),
  );

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
    "<w:body>",
    ...parts,
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>',
    "</w:body>",
    "</w:document>",
  ].join("");
}

const CONTENT_TYPES_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
  '<Default Extension="xml" ContentType="application/xml"/>',
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>',
  "</Types>",
].join("");

const ROOT_RELS_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>',
  "</Relationships>",
].join("");

const DOCUMENT_RELS_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
  "</Relationships>",
].join("");

const STYLES_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:color w:val="1E293B"/></w:rPr></w:rPrDefault></w:docDefaults>',
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="100" w:line="260" w:lineRule="auto"/></w:pPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="DocTitle"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="0" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="0F172A"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="DocSubtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="0" w:after="240"/></w:pPr><w:rPr><w:sz w:val="22"/><w:color w:val="475569"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="0F172A"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="PartIntro"><w:name w:val="PartIntro"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="0" w:after="160"/></w:pPr><w:rPr><w:color w:val="334155"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="1E3A5F"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="ListItem"><w:name w:val="ListItem"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="360"/><w:spacing w:before="20" w:after="60"/></w:pPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="MetaNote"><w:name w:val="MetaNote"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="40" w:after="140"/></w:pPr><w:rPr><w:sz w:val="18"/><w:color w:val="64748B"/></w:rPr></w:style>',
  "</w:styles>",
].join("");

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

type ZipEntryInput = { name: string; data: Buffer };

/** Minimaler, deterministischer ZIP-Writer (Deflate, UTF-8-Dateinamen, OOXML-kompatibel). */
function buildZip(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  // Fester DOS-Zeitstempel (2026-01-01 00:00:00) für deterministische Ausgaben.
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const uncompressed = entry.data;
    const compressed = deflateRawSync(uncompressed);
    const crc = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt16LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

let cachedDocx: Buffer | null = null;

/** Erzeugt die kostenlose GoBD-Muster-Gliederung als gültiges OOXML-.docx-Archiv. */
export function buildMusterGliederungDocx(): Buffer {
  if (cachedDocx) return cachedDocx;
  const documentXml = buildMusterGliederungDocumentXml();
  cachedDocx = buildZip([
    { name: "[Content_Types].xml", data: Buffer.from(CONTENT_TYPES_XML, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(ROOT_RELS_XML, "utf8") },
    { name: "word/_rels/document.xml.rels", data: Buffer.from(DOCUMENT_RELS_XML, "utf8") },
    { name: "word/styles.xml", data: Buffer.from(STYLES_XML, "utf8") },
    { name: "word/document.xml", data: Buffer.from(documentXml, "utf8") },
  ]);
  return cachedDocx;
}
