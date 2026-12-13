import type { ReactNode } from "react";
import { LEGAL_OPERATOR } from "@/lib/legal";

const OTHER_EMAILS =
  /\b[\w.+-]+@(?:deutsche-erben\.de|mysugardaddy\.eu|gmx\.de)\b/gi;

const INTERNAL_LINKS: Record<string, string> = {
  "Cookie-/Tracking-Hinweis": "/cookies",
  "Cookie-Hinweise": "/cookies",
  Datenschutzerklärung: "/datenschutz",
  "AGB / Nutzungsbedingungen": "/agb",
  AGB: "/agb",
  "Abschnitt 6": "/datenschutz#messung",
};

export function cleanLegalMarkdown(source: string): string {
  return source
    .replace(/^(?:>.*\n)+/m, "")
    .replace(/^\s*---\s*\n/, "")
    .replace(OTHER_EMAILS, LEGAL_OPERATOR.email)
    .trim();
}

function extractTitle(markdown: string): { title: string; body: string } {
  const match = markdown.match(/^#\s+(.+)\n+([\s\S]*)$/);
  if (!match) return { title: "", body: markdown };
  return { title: match[1].trim(), body: match[2].trim() };
}

/** Punctuation that closes a sentence stays visible, but not inside the href. */
function linkTarget(raw: string): { href: string; trailing: string } {
  const split = raw.match(/^(.*?)([),.;:!?]+)$/);
  if (!split?.[1]) return { href: raw, trailing: "" };
  return { href: split[1], trailing: split[2] };
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const token =
    /(`[^`]+`|\*\*[^*]+?\*\*|\*[^*]+?\*|https?:\/\/[^\s<]+|\b[\w.+-]+@gobd-doku-erstellen\.de\b)/g;
  let last = 0;
  let part = 0;
  let match: RegExpExecArray | null;
  while ((match = token.exec(text))) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    const raw = match[0];
    const key = `${keyPrefix}-${part++}`;
    if (raw.startsWith("`") && raw.endsWith("`")) {
      nodes.push(
        <code key={key} className="legal-code">
          {raw.slice(1, -1)}
        </code>,
      );
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      const inner = raw.slice(2, -2);
      const href = INTERNAL_LINKS[inner];
      nodes.push(
        href ? (
          <a key={key} href={href}>
            {inner}
          </a>
        ) : (
          <strong key={key}>{inner}</strong>
        ),
      );
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      nodes.push(<em key={key}>{raw.slice(1, -1)}</em>);
    } else if (raw.includes("@")) {
      nodes.push(
        <a key={key} href={`mailto:${raw}`}>
          {raw}
        </a>,
      );
    } else {
      const { href, trailing } = linkTarget(raw);
      nodes.push(
        <a key={key} href={href} rel="noreferrer">
          {href}
        </a>,
      );
      if (trailing) nodes.push(trailing);
    }
    last = match.index + raw.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderLinesWithBreaks(text: string, key: string): ReactNode[] {
  const lines = text.split(/\n/);
  const nodes: ReactNode[] = [];
  lines.forEach((line, index) => {
    const cleaned = line.replace(/ {2}$/, "");
    nodes.push(...renderInline(cleaned, `${key}-${index}`));
    if (index < lines.length - 1) {
      nodes.push(<br key={`${key}-br-${index}`} />);
    }
  });
  return nodes;
}

function isTableBlock(block: string): boolean {
  return block.split("\n").every((line) => line.trim().startsWith("|"));
}

function isListBlock(block: string): boolean {
  return block.split("\n").every((line) => /^-\s+/.test(line));
}

function isOrderedListBlock(block: string): boolean {
  return block.split("\n").every((line) => /^\d+\.\s+/.test(line));
}

function renderTable(block: string, key: string): ReactNode {
  const rows = block
    .split("\n")
    .map((line) =>
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim()),
    )
    .filter((cells) => !cells.every((cell) => /^:?-+:?$/.test(cell)));
  if (rows.length === 0) return null;
  const [header, ...body] = rows;
  return (
    <div key={key} className="legal-table-wrap">
      <table>
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th key={`${key}-h-${i}`}>{renderInline(cell, `${key}-h-${i}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, r) => (
            <tr key={`${key}-r-${r}`}>
              {row.map((cell, c) => (
                <td key={`${key}-r-${r}-c-${c}`}>
                  {renderInline(cell, `${key}-r-${r}-c-${c}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderList(lines: string[], key: string, ordered = false): ReactNode {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag key={key} className="prose-list">
      {lines.map((line, i) => (
        <li key={`${key}-${i}`}>
          {renderInline(
            line.replace(ordered ? /^\d+\.\s+/ : /^-\s+/, ""),
            `${key}-${i}`,
          )}
        </li>
      ))}
    </Tag>
  );
}

function renderMixedBlock(block: string, key: string): ReactNode[] {
  const lines = block.split("\n");
  const nodes: ReactNode[] = [];
  let buffer: string[] = [];
  let list: string[] = [];
  let part = 0;

  const flushParagraph = () => {
    if (!buffer.length) return;
    nodes.push(
      <p key={`${key}-p-${part++}`} className="prose">
        {renderLinesWithBreaks(buffer.join("\n"), `${key}-p-${part}`)}
      </p>,
    );
    buffer = [];
  };
  const flushList = () => {
    if (!list.length) return;
    nodes.push(renderList(list, `${key}-ul-${part++}`));
    list = [];
  };

  for (const line of lines) {
    if (/^-\s+/.test(line)) {
      flushParagraph();
      list.push(line);
    } else {
      flushList();
      buffer.push(line);
    }
  }
  flushParagraph();
  flushList();
  return nodes;
}

/** Anchor for the live FAQ refund section. No separate policy page. */
export const FAQ_V2_ANCHORS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^7\. Was bietet die Mitgliedschaft\?$/, "mitgliedschaft"],
  [/^8\. Was passiert ohne Mitgliedschaft\?$/, "loeschung"],
  [/^9\. Ihr PDF und die Aufbewahrung$/, "aufbewahrung"],
  [/^10\. Wie kündige ich die Mitgliedschaft\?$/, "kuendigung"],
  [/^11\. Ich habe mehrere Firmen – was kostet das\?$/, "mehrere-firmen"],
];

export function headingId(text: string): string | undefined {
  if (/geld[- ]zurück|zufriedenheitsgarantie/i.test(text)) return "erstattung";
  if (text === "6. Reichweitenmessung und eigene Nutzungsstatistik") return "messung";
  // FAQ Preismodell v2 (Legal 26.10.): feste Anker für Verweise aus Konto, Checkout und Mails.
  const faqAnchor = FAQ_V2_ANCHORS.find(([pattern]) => pattern.test(text));
  if (faqAnchor) return faqAnchor[1];
  return undefined;
}

/**
 * Eine Überschrift ohne Leerzeile davor und danach („## Frage\nAntwort“) bleibt
 * eine Überschrift; der Rest des Blocks wird als eigener Absatz bzw. eigene Liste
 * gesetzt. Sonst stünde die ganze Antwort fett in der Überschrift (FAQ, S7).
 */
function splitHeadingBlocks(body: string): string[] {
  return body.split(/\n{2,}/).flatMap((block) => {
    const trimmed = block.trim();
    const newline = trimmed.indexOf("\n");
    if (newline === -1 || !/^#{2,3}\s/.test(trimmed)) return [block];
    return [trimmed.slice(0, newline), trimmed.slice(newline + 1)];
  });
}

function renderBlocks(body: string): ReactNode[] {
  return splitHeadingBlocks(body).flatMap((block, index): ReactNode[] => {
    const key = `b-${index}`;
    const trimmed = block.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("### ")) {
      const text = trimmed.slice(4).trim();
      return [
        <h3 key={key} id={headingId(text)}>
          {text}
        </h3>,
      ];
    }
    if (trimmed.startsWith("## ")) {
      const text = trimmed.slice(3).trim();
      return [
        <h2 key={key} id={headingId(text)}>
          {text}
        </h2>,
      ];
    }
    if (/^[-*]{3,}$/.test(trimmed)) {
      return [<hr key={key} />];
    }
    if (isTableBlock(trimmed)) {
      return [renderTable(trimmed, key)];
    }
    if (isOrderedListBlock(trimmed)) {
      return [renderList(trimmed.split("\n"), key, true)];
    }
    if (isListBlock(trimmed)) {
      return [renderList(trimmed.split("\n"), key)];
    }
    if (trimmed.split("\n").some((line) => /^-\s+/.test(line))) {
      return renderMixedBlock(trimmed, key);
    }
    return [
      <p key={key} className="prose">
        {renderLinesWithBreaks(trimmed, key)}
      </p>,
    ];
  });
}

export function LegalMarkdown({
  source,
  includeTitle = false,
}: {
  source: string;
  includeTitle?: boolean;
}) {
  const cleaned = cleanLegalMarkdown(source);
  const { title, body } = extractTitle(cleaned);
  return (
    <>
      {includeTitle && title ? <h1>{title}</h1> : null}
      {renderBlocks(body)}
    </>
  );
}

export function legalTitle(source: string): string {
  return extractTitle(cleanLegalMarkdown(source)).title;
}
