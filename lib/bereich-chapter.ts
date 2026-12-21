import {
  lohnFristSatz,
  bereichById,
  bereichChapterId,
  bereichIdOf,
  bereichMatrixChapterId,
  isBelegfluss,
  type Bereich,
  type BereichField,
  type BereichQuestion,
} from "@/lib/bereiche";
import { M01_OFFEN_SATZ } from "@/lib/intake-m01";
import { isMusterSample, storedEntfaelltStatus, unconfirmedSuggestionKeys, valueContainsFiktiv } from "@/lib/modul-verstaendnis";
import { columnLabel, optionLabel } from "@/lib/intake-present";
import { FREITEXT_MAX_CHARS } from "@/lib/intake-payload";
import { isControlQuestionId, isKeineKontrolleValues, KEINE_KONTROLLE_SATZ } from "@/lib/keine-angaben";
import type { IntakeAnswers } from "@/lib/types";
import { formatIsoDateDe, isIsoDate } from "@/lib/versioning";

type Entry = NonNullable<IntakeAnswers["katalog"]>[string];
type State = NonNullable<IntakeAnswers["katalog"]>;

function clean(value: string): string {
  return value.replaceAll("**", "").replaceAll("→", "->").replace(/\s+/g, " ").trim();
}

/** Value inside a sentence: no trailing period, the sentence adds its own. */
function inline(value: string): string {
  return value.replace(/[.\s]+$/, "");
}

function cell(value: string): string {
  return clean(value).replaceAll("|", "/");
}

const GENERIC_OPTION: Record<string, string> = { ja: "Ja", nein: "Nein", unbekannt: "Unbekannt" };

function legacyChoice(text: string): string | null {
  if (text === "ja") return "ja";
  if (text === "nein") return "nein";
  if (text === "unbekannt") return "noch zu klären";
  return null;
}

/** Option key from the field's list, shown as the label the form already uses. */
function optionText(field: BereichField, raw: string): string {
  const text = clean(raw);
  if (!text) return "";
  if (field.options?.includes(text)) {
    const mapped = optionLabel(field.key, text);
    if (mapped !== text && mapped !== GENERIC_OPTION[text]) return mapped;
    return legacyChoice(text) ?? text;
  }
  if (field.type === "enum" || field.type === "multi") return legacyChoice(text) ?? text;
  return text;
}

function shown(field: BereichField, value: unknown): string {
  if (Array.isArray(value)) {
    return clean(
      value
        .map((item) => (typeof item === "string" ? optionText(field, item) : clean(String(item))))
        .filter(Boolean)
        .join(", "),
    );
  }
  if (typeof value !== "string") return "";
  if (field.type === "date" || isIsoDate(value)) {
    const formatted = isIsoDate(value.trim()) ? formatIsoDateDe(value.trim()) : value;
    return optionText(field, formatted);
  }
  return optionText(field, value);
}

export type PhraseField = {
  key: string;
  type: string;
  label: string;
  options?: string[];
};

function asField(field: PhraseField): BereichField {
  const type =
    field.type === "enum" || field.type === "multi" || field.type === "textarea" || field.type === "date"
      ? field.type
      : "text";
  return {
    key: field.key,
    type,
    label: field.label,
    options: field.options,
  };
}

/** Same spelling, including case. „DATEV“ and „datev“ are both confirmed content. */
function sameText(left: string, right: string): boolean {
  return left.trim() === right.trim();
}

function sentenceLabel(label: string): string {
  return label.trim().replace(/\?+$/u, "").trim();
}

function lastLabelWord(label: string): string {
  return sentenceLabel(label).split(/\s+/u).filter(Boolean).at(-1) ?? "";
}

/** Der Text beginnt schon mit dem Label oder mit dessen letztem Wort plus Doppelpunkt. */
export function textStartsWithLabel(label: string, text: string): boolean {
  const clean = sentenceLabel(label);
  const start = text.trim();
  if (!clean || !start) return false;
  if (start === clean || start.startsWith(`${clean}:`)) return true;
  const last = lastLabelWord(clean);
  if (!last || last === clean) return false;
  return start === last || start.startsWith(`${last}:`);
}

/**
 * Feldlabel nur weglassen, wenn der Wert selbst damit beginnt.
 * Die Überschrift zählt nur, wenn sie dem Label genau entspricht.
 */
export function prefixFieldLabel(label: string, value: string, heading = ""): string {
  const text = value.trim();
  if (!text) return "";
  const name = sentenceLabel(label);
  if (!name) return text;
  if (textStartsWithLabel(name, text)) return text;
  const head = sentenceLabel(heading);
  if (head && head === name) return text;
  return `${name}: ${text}`;
}

/** Drop a repeated software name inside one card (`lexoffice, lexoffice`). */
function uniqueBits(bits: string[]): string[] {
  const out: string[] = [];
  for (const bit of bits) {
    if (!bit || out.some((kept) => sameText(kept, bit))) continue;
    out.push(bit);
  }
  return out;
}

function formatIntakeValue(field: PhraseField, value: unknown): string {
  if (Array.isArray(value)) {
    if (value.some((item) => item && typeof item === "object")) {
      return clean(uniqueBits(value.map((item) => formatIntakeValue(field, item)).filter(Boolean)).join(", "));
    }
    return shown(asField(field), value);
  }
  if (value && typeof value === "object") {
    const bits: string[] = [];
    for (const [key, part] of Object.entries(value as Record<string, unknown>)) {
      if (part && typeof part === "object") continue;
      const text = formatIntakeValue({ key, type: "text", label: "" }, part);
      if (!text) continue;
      const keyLabel = sentenceLabel(columnLabel(field.key, key));
      const prefix = `${keyLabel}:`;
      bits.push(
        !keyLabel || keyLabel === "Angabe" || sameText(text, keyLabel) || text.startsWith(prefix)
          ? text
          : `${keyLabel}: ${text}`,
      );
    }
    return uniqueBits(bits).join(", ");
  }
  return shown(asField(field), value);
}

/**
 * One confirmed answer as the sentence the form already shows:
 * field label, then the value. A label that is the value itself is not
 * written twice (`lexoffice: lexoffice`).
 */
export function confirmedFieldSentence(fields: PhraseField[], values: Record<string, unknown> | undefined): string {
  const parts: string[] = [];
  for (const field of fields) {
    const value = inline(formatIntakeValue(field, values?.[field.key]));
    if (!value) continue;
    const phrase = prefixFieldLabel(field.label, value);
    if (parts.some((kept) => sameText(kept, phrase))) continue;
    parts.push(phrase);
  }
  return parts.join(". ");
}

/** Label der Freitext-Notiz im PDF. Neutrale dritte Person. */
export const KLAER_NOTIZ_LABEL = "Notiz:";

type NoteColumn = string | { type?: string; options?: string[] };

export type KlaerNotizField = {
  key: string;
  type: string;
  item?: Record<string, NoteColumn>;
};

function isFreeTextType(type: string): boolean {
  return type === "text" || type === "textarea" || type === "multi_or_text";
}

function columnType(spec: NoteColumn | undefined): string {
  if (!spec) return "text";
  if (typeof spec === "string") return spec;
  return spec.type ?? "text";
}

function capFreitext(value: string): string {
  return value.length > FREITEXT_MAX_CHARS ? value.slice(0, FREITEXT_MAX_CHARS) : value;
}

/** Wie andere Freitexte im PDF: Markdown-Sternchen weg, Pfeil als ASCII, Leerzeichen zusammen, Pipe wie in Tabellenzellen. */
function pdfFreitext(value: string): string {
  return clean(capFreitext(value)).replaceAll("|", "/");
}

function pushFreitext(bits: string[], raw: string) {
  const text = pdfFreitext(raw);
  if (!text || bits.some((kept) => sameText(kept, text))) return;
  bits.push(text);
}

function freitextOf(value: unknown, bits: string[]) {
  if (typeof value === "string") {
    pushFreitext(bits, value);
    return;
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) return;
  const parts = value.map((item) => pdfFreitext(item)).filter(Boolean);
  if (parts.length) pushFreitext(bits, parts.join(", "));
}

/** Freitext einer Katalogfrage. Leer bei fehlender oder reiner Whitespace-Angabe. */
export function klaerNotizText(
  fields: readonly KlaerNotizField[],
  values: Record<string, unknown> | undefined,
): string {
  if (!values) return "";
  const bits: string[] = [];
  for (const field of fields) {
    const raw = values[field.key];
    if (isFreeTextType(field.type)) {
      freitextOf(raw, bits);
      continue;
    }
    if (field.type !== "repeat" || !Array.isArray(raw) || !field.item) continue;
    const keys = Object.entries(field.item)
      .filter(([, spec]) => isFreeTextType(columnType(spec)))
      .map(([key]) => key);
    for (const row of raw) {
      if (!row || typeof row !== "object") continue;
      const record = row as Record<string, unknown>;
      for (const key of keys) freitextOf(record[key], bits);
    }
  }
  return bits.join(" · ");
}

export function klaerNotizSuffix(note: string): string {
  const text = note.trim();
  if (!text) return "";
  return ` ${KLAER_NOTIZ_LABEL} ${text}`;
}

/** Frage kann eine Notiz tragen, sobald ein Freitextfeld vorhanden ist. */
export function catalogQuestionCanCarryKlaerNotiz(fields: readonly KlaerNotizField[]): boolean {
  return fields.some((field) => {
    if (isFreeTextType(field.type)) return true;
    if (field.type !== "repeat" || !field.item) return false;
    return Object.values(field.item).some((spec) => isFreeTextType(columnType(spec)));
  });
}

/** One question as PDF lines. Only `bestaetigt` is written as present-tense practice. */
export function bereichQuestionLines(
  question: BereichQuestion,
  entry: Entry | undefined,
  options: { skip?: string[]; title?: string; keepFiktiv?: boolean } = {},
): string[] {
  const pending = new Set(unconfirmedSuggestionKeys(entry));
  const rawValues = { ...(entry?.values ?? {}) };
  const values = { ...rawValues };
  let suppressed = false;
  for (const field of question.fields) {
    if (pending.has(field.key) || (!options.keepFiktiv && valueContainsFiktiv(values[field.key]))) {
      if (values[field.key] != null && values[field.key] !== "") suppressed = true;
      delete values[field.key];
    }
  }
  const printable: Entry | undefined = entry ? { ...entry, values } : entry;
  const status = printable?.status;
  if (isControlQuestionId(question.id) && isKeineKontrolleValues(printable?.values)) {
    const head = `**${question.title}:**`;
    if (status === "bestaetigt") return [`${head} ${KEINE_KONTROLLE_SATZ}`];
    if (status === "geplant") {
      return [`${head} vorgesehen, aber noch nicht gelebte Praxis. Siehe offene Punkte.`];
    }
  }
  const title = options.title ?? question.title;
  const head = `**${title}:**`;
  const visible = question.fields.filter((field) => !options.skip?.includes(field.key));
  const collectParts = (source: Record<string, unknown> | undefined) =>
    visible
      .map((field) => {
        const raw = source?.[field.key];
        if (!options.keepFiktiv && valueContainsFiktiv(raw)) return "";
        const value = inline(shown(field, raw));
        if (!value) return "";
        const name = sentenceLabel(field.label);
        const h = sentenceLabel(title);
        if (visible.length === 1 && name && h.endsWith(` ${name}`)) return value;
        return prefixFieldLabel(field.label, value, title);
      })
      .filter(Boolean);

  if (status === "bestaetigt") {
    const parts = collectParts(printable?.values);
    if (!parts.length) {
      if (suppressed) return [`${head} noch zu klären. Siehe offene Punkte.`];
      return [`${head} ${question.id.startsWith("UO") ? M01_OFFEN_SATZ : "bestätigt, ohne nähere Angabe."}`];
    }
    return [`${head} ${parts.join(". ")}.`];
  }
  if (status === "geplant") {
    return [`${head} vorgesehen, aber noch nicht gelebte Praxis. Siehe offene Punkte.`];
  }
  if (storedEntfaelltStatus(status)) {
    const reason = clean(printable?.reason ?? "").replace(/\.+$/u, "");
    return [`${head} entfällt${reason ? `. Grund: ${reason}` : ""}.`];
  }
  if (!status) {
    const unconfirmedParts = collectParts(printable?.values);
    if (unconfirmedParts.length) {
      return [`${head} bereits angegeben, noch nicht bestätigt (${unconfirmedParts.join(". ")}). Siehe offene Punkte.`];
    }
  }
  const note = status === "unbekannt" ? klaerNotizSuffix(klaerNotizText(question.fields, printable?.values)) : "";
  return [`${head} noch zu klären. Siehe offene Punkte.${note}`];
}

function statusLabel(entry: Entry | undefined): string {
  switch (entry?.status) {
    case "bestaetigt":
      return "bestätigt";
    case "geplant":
      return "vorgesehen";
    case "nicht_zutreffend":
      return "entfällt";
    default:
      return "zu klären";
  }
}

/** Confirmed string value of `QID.key`, empty otherwise. */
function confirmedValue(state: State, ref: string | undefined): string {
  if (!ref) return "";
  const [id, key] = ref.split(".");
  const entry = state[id];
  if (entry?.status !== "bestaetigt") return "";
  const value = entry.values?.[key];
  return typeof value === "string" ? clean(value) : "";
}

/** Lived responsibility of the area (xx00), only when bestätigt. */
export function bereichVerantwortung(answers: IntakeAnswers): { verantwortlich: string; vertretung: string } {
  const bereich = bereichById(bereichIdOf(answers));
  const lead = bereich.questions[0];
  const entry = lead ? answers.katalog?.[lead.id] : undefined;
  if (!lead || entry?.status !== "bestaetigt") return { verantwortlich: "", vertretung: "" };
  const values = entry.values ?? {};
  return {
    verantwortlich: typeof values.verantwortlich === "string" ? clean(values.verantwortlich) : "",
    vertretung: typeof values.vertretung === "string" ? clean(values.vertretung) : "",
  };
}

function rahmen(bereich: Bereich, suffix: string): BereichQuestion | undefined {
  return bereich.questions.find((question) => question.rahmen && question.id.endsWith(suffix));
}

function hinweis(text: string): string {
  return `*Allgemeiner Hinweis: ${text.replaceAll("*", "")}*`;
}

function roleRows(bereich: Bereich, state: State, lead: { verantwortlich: string; vertretung: string }): string[] {
  const rows: Array<[string, string]> = [
    ["Verantwortung für den Bereich", lead.verantwortlich || "zu benennen"],
    ["Vertretung", lead.vertretung || "zu benennen"],
  ];
  const seen = new Set(rows.map(([task]) => task));
  for (const step of bereich.prozess) {
    if (!step.rolle || seen.has(step.schritt)) continue;
    seen.add(step.schritt);
    rows.push([step.schritt, confirmedValue(state, step.rolle) || "zu benennen"]);
  }
  const aenderung = rahmen(bereich, "94");
  if (aenderung) {
    rows.push(["Freigabe von Änderungen", confirmedValue(state, `${aenderung.id}.freigabe`) || "zu benennen"]);
  }
  const archiv = rahmen(bereich, "96");
  if (archiv) {
    rows.push(["Freigabe von Löschungen", confirmedValue(state, `${archiv.id}.loeschung`) || "zu benennen"]);
  }
  return [
    "| Aufgabe | Person oder Rolle |",
    "| --- | --- |",
    ...rows.map(([task, who]) => `| ${cell(task)} | ${cell(who)} |`),
  ];
}

/** Markdown for the area chapter. Empty for Belegfluss. */
export function renderBereichChapterMarkdown(answers: IntakeAnswers, number: number): string {
  if (isBelegfluss(answers)) return "";
  const bereich = bereichById(bereichIdOf(answers));
  const state: State = answers.katalog ?? {};
  const byId = new Map(bereich.questions.map((question) => [question.id, question]));
  const lead = bereichVerantwortung(answers);
  const ablage = number + 1;
  const iks = number + 3;
  const versionspflege = number + 4;
  const offen = number + 6;
  const lines: string[] = [];
  let sub = 1;
  const heading = (title: string) => {
    lines.push(`## ${number}.${sub} ${title}`, "");
    sub += 1;
  };
  const question = (q: BereichQuestion | undefined, options?: { skip?: string[]; title?: string }) => {
    if (q) lines.push(...bereichQuestionLines(q, state[q.id], { ...options, keepFiktiv: isMusterSample(answers) }), "");
  };

  lines.push(`# ${number} ${bereich.titel}: Abläufe`, "");
  lines.push(
    `Dieses Kapitel beschreibt den Bereich ${bereich.label}: ${bereich.kurz} Aussagen im Präsens stehen nur dort, wo die Angabe im Fragebogen als heutige Praxis bestätigt ist. Vorgesehene oder ungeklärte Angaben sind als solche gekennzeichnet und stehen zusätzlich in Kapitel ${offen}. Allgemeine Hinweise beschreiben die Rechtslage und bestätigen nicht die betriebliche Umsetzung.`,
    "",
  );

  heading("Umfang und Abgrenzung");
  if (bereich.abgrenzung) lines.push(hinweis(bereich.abgrenzung), "");
  question(rahmen(bereich, "90"));

  heading("Verantwortung und Rollen");
  question(bereich.questions[0]);
  lines.push(
    "Die folgende Übersicht nennt die Personen oder Rollen je Prozessschritt. „zu benennen“ bedeutet, dass die Angabe im Fragebogen nicht als heutige Praxis bestätigt ist.",
    "",
    ...roleRows(bereich, state, lead),
    "",
  );

  heading("Systeme und Schnittstellen");
  lines.push(
    hinweis(
      "Für jedes DV-System, in dem steuerrelevante Daten entstehen oder verarbeitet werden, ist eine übersichtlich gegliederte Verfahrensdokumentation vorzuhalten (GoBD Rz. 151). Schnittstellen werden mit Richtung, Format und Turnus beschrieben, damit der Weg der Daten vom Entstehen bis zur Buchung nachvollziehbar bleibt.",
    ),
    "",
  );
  question(rahmen(bereich, "91"));

  if (bereich.prozess.length) {
    heading("Prozessübersicht");
    lines.push(
      "Gliederung des Bereichs in Prozessschritte. Ob ein Schritt so gelebt wird, ergibt sich aus den folgenden Abschnitten und aus Anhang A.",
      "",
      "| Nr. | Schritt | Beschreibung |",
      "| --- | --- | --- |",
      ...bereich.prozess.map((step, index) => `| ${index + 1} | ${cell(step.schritt)} | ${cell(step.beschreibung)} |`),
      "",
    );
  }

  for (const section of bereich.sections) {
    heading(section.title);
    if (section.hinweis) lines.push(hinweis(section.hinweis), "");
    for (const id of section.questions) question(byId.get(id));
  }

  const kontrollFrage = rahmen(bereich, "92");
  const kontrollEntry = kontrollFrage ? state[kontrollFrage.id] : undefined;
  const keineKontrolle = isKeineKontrolleValues(kontrollEntry?.values);
  heading("Kontrollen im Bereich");
  lines.push(
    hinweis(
      keineKontrolle
        ? `Das interne Kontrollsystem soll Vollständigkeit, Richtigkeit und Zeitgerechtheit der Aufzeichnungen sichern. Das übergreifende Kontrollsystem beschreibt Kapitel ${iks}.`
        : `Das interne Kontrollsystem soll Vollständigkeit, Richtigkeit und Zeitgerechtheit der Aufzeichnungen sichern. Die Tabelle nennt typische Kontrollen dieses Bereichs. Als durchgeführt gilt eine Kontrolle nur, wenn sie im Fragebogen als heutige Praxis bestätigt ist. Das übergreifende Kontrollsystem beschreibt Kapitel ${iks}.`,
    ),
    "",
  );
  if (bereich.kontrollen.length && !keineKontrolle) {
    const entry = kontrollEntry;
    const raw = entry?.values?.kontrollen;
    const chosen = new Set(
      Array.isArray(raw)
        ? raw.map((item) => (typeof item === "string" ? item : "")).filter(Boolean)
        : [],
    );
    const stand = (name: string) => {
      if (!chosen.has(name)) return "nicht angegeben";
      if (entry?.status === "bestaetigt") return "durchgeführt";
      if (entry?.status === "geplant") return "vorgesehen";
      return "zu klären";
    };
    lines.push(
      "| Kontrolle | Zweck | Stand im Fragebogen |",
      "| --- | --- | --- |",
      ...bereich.kontrollen.map((item) => `| ${cell(item.name)} | ${cell(item.zweck)} | ${stand(item.name)} |`),
      "",
    );
  }
  question(
    kontrollFrage,
    keineKontrolle ? undefined : { skip: ["kontrollen"], title: "Turnus, Person und Nachweis" },
  );

  heading("Datenzugriff der Finanzverwaltung");
  lines.push(
    hinweis(
      "Bei einer Außenprüfung kann die Finanzverwaltung Einsicht in die gespeicherten Daten nehmen und das System dazu nutzen (Z1, unmittelbarer Zugriff), die Daten nach ihren Vorgaben maschinell auswerten lassen (Z2, mittelbarer Zugriff) oder die Überlassung der Daten in einem maschinell auswertbaren Format verlangen (Z3, Datenträgerüberlassung) (§ 147 Abs. 6 AO). Die Daten müssen während der Aufbewahrungsfrist verfügbar, unverzüglich lesbar und maschinell auswertbar sein.",
    ),
    "",
  );
  question(rahmen(bereich, "93"));

  heading("Änderungsmanagement");
  lines.push(
    hinweis(
      `Änderungen an Systemen, Einstellungen, Schnittstellen und Stammdaten können die Ordnungsmäßigkeit berühren. Sie werden vor dem Einsatz freigegeben und mit Datum dokumentiert. Wesentliche Änderungen lösen eine neue Fassung dieser Verfahrensdokumentation aus (Kapitel ${versionspflege}).`,
    ),
    "",
  );
  question(rahmen(bereich, "94"));

  heading("Ausfall und Notbetrieb");
  lines.push(
    hinweis(
      "Auch während eines Systemausfalls sind Geschäftsvorfälle vollständig und nachvollziehbar festzuhalten. Ersatzaufzeichnungen werden aufbewahrt und nach dem Wiederanlauf nacherfasst oder zugeordnet.",
    ),
    "",
  );
  question(rahmen(bereich, "95"));

  heading("Aufbewahrung und Archiv");
  lines.push(
    `Allgemeine Hinweise zu den typischen Unterlagen dieses Bereichs. Die Frist richtet sich nach der Unterlagenart und beginnt mit dem Schluss des Kalenderjahres, in dem die Unterlage entstanden ist (§ 147 Abs. 4 AO). Vor einer Löschung werden Ablaufhemmungen geprüft (§ 147 Abs. 3 AO). Übergreifende Regeln zu Ablage, Fristen und Löschung stehen in Kapitel ${ablage}.`,
    "",
    "| Unterlage | Frist | Grundlage |",
    "| --- | --- | --- |",
    ...bereich.aufbewahrung.map((item) => `| ${cell(item.unterlage)} | ${cell(item.frist)} | ${cell(item.grundlage)} |`),
    "",
  );
  const fristSatz = lohnFristSatz(bereich.aufbewahrung.map((item) => item.unterlage));
  if (fristSatz) lines.push(fristSatz, "");
  question(rahmen(bereich, "96"));

  if (bereich.begriffe.length) {
    heading("Begriffe im Bereich");
    lines.push(
      "| Begriff | Bedeutung |",
      "| --- | --- |",
      ...bereich.begriffe.map(([term, meaning]) => `| ${cell(term)} | ${cell(meaning)} |`),
      "",
    );
  }
  return lines.join("\n").trim();
}

export function bereichChapter(
  answers: IntakeAnswers,
  number: number,
): { id: string; title: string; body: string } | null {
  if (isBelegfluss(answers)) return null;
  const bereich = bereichById(bereichIdOf(answers));
  return {
    id: bereichChapterId(bereich.id),
    title: `${number} ${bereich.titel}: Abläufe`,
    body: renderBereichChapterMarkdown(answers, number),
  };
}

/** Anhang A for an area document: process matrix with confirmed responsibilities. */
export function bereichMatrixChapter(answers: IntakeAnswers): { id: string; title: string; body: string } | null {
  if (isBelegfluss(answers)) return null;
  const bereich = bereichById(bereichIdOf(answers));
  if (!bereich.prozess.length) return null;
  const state: State = answers.katalog ?? {};
  const lead = bereichVerantwortung(answers);
  const title = `Anhang A — Prozessmatrix ${bereich.label}`;
  const rows = bereich.prozess.map((step, index) => {
    const who = confirmedValue(state, step.rolle) || (lead.verantwortlich ? `${lead.verantwortlich} (Bereichsverantwortung)` : "zu benennen");
    return `| ${index + 1} | ${cell(step.schritt)} | ${cell(who)} | ${cell(step.nachweis)} | ${statusLabel(state[step.frage])} |`;
  });
  const body = [
    `# ${title}`,
    "",
    "Die Matrix ordnet jedem Prozessschritt die verantwortliche Person oder Rolle und den erwarteten Nachweis zu. „Stand“ zeigt, ob die zugehörige Angabe im Fragebogen als heutige Praxis bestätigt ist. Ohne bestätigte Einzelangabe steht die Bereichsverantwortung.",
    "",
    "| Nr. | Schritt | Verantwortlich | Nachweis | Stand im Fragebogen |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
  return { id: bereichMatrixChapterId(bereich.id), title, body };
}

/**
 * Renumber shared chapters for an area document. Belegfluss chapters 4–8 are
 * omitted, the area chapter becomes 4 and the shared chapters 9–14 follow as 5–10.
 */
export function renumberHeadings(body: string, map: Map<number, number>): string {
  return body
    .replace(/^(#{1,3}\s+)(\d+)((?:\.\d+)*)(\s)/gm, (match, hashes: string, num: string, rest: string, space: string) => {
      const next = map.get(Number(num));
      return next == null ? match : `${hashes}${next}${rest}${space}`;
    })
    .replace(/\b(Kapitel|Kap\.)\s+(\d+)\b/g, (match, word: string, num: string) => {
      const next = map.get(Number(num));
      return next == null ? match : `${word} ${next}`;
    });
}
