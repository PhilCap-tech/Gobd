/**
 * Platzhalter und Feldhilfe für Freitextfelder im Fragebogen.
 * Nur UI-Metadaten. Generator und Antwortwerte dürfen diese Texte nicht übernehmen.
 */
import { CATALOG_STEPS, setCatalogValue, type CatalogField } from "@/lib/intake-catalog";
import { type IntakeAnswers } from "@/lib/types";
import { columnLabel, fieldLabel, FIELD_PLACEHOLDERS, ACTIVITY_FOLLOWUPS } from "@/lib/intake-present";
import { modulOfCatalogQuestion, modulQuestion } from "@/lib/module/katalog";
import { berlinTodayIso } from "@/lib/versioning";
import { INTAKE_FIELD_COPY, type IntakeFieldCopy } from "@/lib/intake-field-copy-data";

export type { IntakeFieldCopy };

/** Datumsfelder der Art „ab wann / seit wann / gültig ab“ (Anzeige heute, ohne Schreiben beim Öffnen). */
export const DATE_SINCE_FIELDS = [
  { questionId: "A04", fieldKey: "gueltigAb", label: "Seit wann läuft der beschriebene Ablauf so?" },
  { questionId: "I05", fieldKey: "gueltigAb", label: "Ab wann gilt diese Fassung?" },
] as const;

/** Nur echte Gültigkeitsdaten: beim Abschluss auf das Abschlussdatum, wenn unberührt. Nicht A04. */
export const DATE_SINCE_COMPLETION_FIELDS = [
  { questionId: "I05", fieldKey: "gueltigAb", label: "Ab wann gilt diese Fassung?" },
] as const;

const DROPDOWN_FIELD_KEYS = new Set(["rechtsform", "mitarbeitende", "branchen"]);

export type QuestionnaireFreeTextField = {
  questionId: string;
  fieldKey: string;
  type: string;
  label: string;
  modul: string;
  prompt: string;
};

/** Weitere Freitextfelder außerhalb der Katalog-Feldliste (P1-Karten, Schnellversion, Fassung). */
export const EXTRA_FREE_TEXT_FIELDS: QuestionnaireFreeTextField[] = [
  { questionId: "C02", fieldKey: "ort", type: "text", label: "Ort der Sichtung", modul: "Modul 3: Einkauf und Rechnungseingang", prompt: "" },
  { questionId: "C02", fieldKey: "wer", type: "text", label: "Welche Person?", modul: "Modul 3: Einkauf und Rechnungseingang", prompt: "" },
  { questionId: "C02", fieldKey: "turnusFrei", type: "text", label: "Welcher Turnus?", modul: "Modul 3: Einkauf und Rechnungseingang", prompt: "" },
  { questionId: "C02", fieldKey: "uebergabe", type: "text", label: "Wohin wird übergeben?", modul: "Modul 3: Einkauf und Rechnungseingang", prompt: "" },
  { questionId: "C02", fieldKey: "ausnahmen", type: "text", label: "Welche Ausnahmen gibt es?", modul: "Modul 3: Einkauf und Rechnungseingang", prompt: "" },
  { questionId: "B01", fieldKey: "systeme.nutzer", type: "text", label: "Wer nutzt es?", modul: "Modul 17: Systeme und Datenübertragung", prompt: "" },
  { questionId: "B01", fieldKey: "systeme.uebergabe", type: "text", label: "Wohin wird übergeben?", modul: "Modul 17: Systeme und Datenübertragung", prompt: "" },
  { questionId: "B01", fieldKey: "systeme.originalOrt", type: "text", label: "Wo liegt das Original?", modul: "Modul 17: Systeme und Datenübertragung", prompt: "" },
  { questionId: "B04", fieldKey: "originalBeschreibung", type: "text", label: "Was gilt als Original?", modul: "Modul 5: Elektronische Belege und E-Rechnungen", prompt: "" },
  { questionId: "D01", fieldKey: "eingang", type: "text", label: "Wo kommt das Papier an?", modul: "Modul 6: Papierbelege und Digitalisierung", prompt: "" },
  { questionId: "D01", fieldKey: "scanZeitpunkt", type: "text", label: "Wann wird gescannt?", modul: "Modul 6: Papierbelege und Digitalisierung", prompt: "" },
  { questionId: "D01", fieldKey: "vollstaendigkeit", type: "text", label: "Wie wird die Vollständigkeit geprüft?", modul: "Modul 6: Papierbelege und Digitalisierung", prompt: "" },
  { questionId: "D01", fieldKey: "originalVerbleib", type: "text", label: "Wo bleibt das Papieroriginal?", modul: "Modul 6: Papierbelege und Digitalisierung", prompt: "" },
  { questionId: "D01", fieldKey: "verantwortlich", type: "text", label: "Wer ist dafür zuständig?", modul: "Modul 6: Papierbelege und Digitalisierung", prompt: "" },
  { questionId: "E02", fieldKey: "empfang", type: "text", label: "Wie kommt sie an?", modul: "Modul 5: Elektronische Belege und E-Rechnungen", prompt: "" },
  { questionId: "E02", fieldKey: "lesbar", type: "text", label: "Wie wird sie lesbar gemacht?", modul: "Modul 5: Elektronische Belege und E-Rechnungen", prompt: "" },
  { questionId: "E02", fieldKey: "pruefung", type: "text", label: "Wie wird sie geprüft?", modul: "Modul 5: Elektronische Belege und E-Rechnungen", prompt: "" },
  { questionId: "E02", fieldKey: "aufbewahrung", type: "text", label: "Wie wird das Originalformat aufbewahrt?", modul: "Modul 5: Elektronische Belege und E-Rechnungen", prompt: "" },
  { questionId: "E03", fieldKey: "kriterienFrei", type: "text", label: "Weitere Prüfkriterien", modul: "Modul 5: Elektronische Belege und E-Rechnungen", prompt: "" },
  { questionId: "E05", fieldKey: "freigabe", type: "text", label: "Wer gibt frei?", modul: "Modul 4: Ausgangsrechnungen und Korrekturen", prompt: "" },
  { questionId: "E05", fieldKey: "versand", type: "text", label: "Wie werden sie versendet?", modul: "Modul 4: Ausgangsrechnungen und Korrekturen", prompt: "" },
  { questionId: "E05", fieldKey: "storno", type: "text", label: "Wie laufen Korrektur und Storno?", modul: "Modul 4: Ausgangsrechnungen und Korrekturen", prompt: "" },
  { questionId: "F01", fieldKey: "schrittSystem", type: "text", label: "System je Schritt", modul: "Modul 9: Buchführung und Abschlüsse", prompt: "" },
  { questionId: "F01", fieldKey: "schrittNachweis", type: "text", label: "Nachweis je Schritt", modul: "Modul 9: Buchführung und Abschlüsse", prompt: "" },
  { questionId: "F05", fieldKey: "aufgabenFrei", type: "text", label: "Welche weitere Aufgabe?", modul: "Modul 21: Ausgelagerte Aufgaben", prompt: "" },
  { questionId: "G01", fieldKey: "art", type: "text", label: "Belegart oder Belegweg", modul: "Modul 15: Archivierung und Wiederauffindbarkeit", prompt: "" },
  { questionId: "G01", fieldKey: "suche", type: "text", label: "Woran findet man den Beleg?", modul: "Modul 15: Archivierung und Wiederauffindbarkeit", prompt: "" },
  { questionId: "H01", fieldKey: "kontrollen.turnusFrei", type: "text", label: "Welcher Turnus?", modul: "Modul 20: Kontrollen und Fehlerbehandlung", prompt: "" },
  { questionId: "I01", fieldKey: "ausloeserFrei", type: "text", label: "Welcher weitere Anlass?", modul: "Modul 24: Pflege der Verfahrensdokumentation", prompt: "" },
  { questionId: "meta", fieldKey: "responsible", type: "text", label: "Verantwortung", modul: "Fragebogen (Statusangabe)", prompt: "" },
  { questionId: "meta", fieldKey: "reason", type: "textarea", label: "Begründung", modul: "Fragebogen (Statusangabe)", prompt: "" },
  { questionId: "SV", fieldKey: "firma", type: "text", label: "Firmenname", modul: "Schnellversion", prompt: "Wie lautet der Name Ihres Unternehmens?" },
  { questionId: "SV", fieldKey: "softwareFrei", type: "text", label: "Name des Programms", modul: "Schnellversion", prompt: "Mit welchem Programm wird Ihre Buchhaltung geführt?" },
  { questionId: "version", fieldKey: "changeSummary", type: "textarea", label: "Kurz-Changelog", modul: "Fragebogen (Gültigkeit der Fassung)", prompt: "" },
  { questionId: "version", fieldKey: "changedBy", type: "text", label: "Wer", modul: "Fragebogen (Gültigkeit der Fassung)", prompt: "" },
];

function modulLabelFor(questionId: string, fallback: string): string {
  const fromGroup = modulQuestion(questionId);
  if (fromGroup) return `Modul ${fromGroup.modul.nr}: ${fromGroup.modul.titel}`;
  const fromCatalog = modulOfCatalogQuestion(questionId);
  if (fromCatalog) return `Modul ${fromCatalog.nr}: ${fromCatalog.titel}`;
  return fallback;
}

function itemColumns(field: CatalogField): Array<{ key: string; type: string; options?: string[] }> {
  const item = field.item;
  if (!item || typeof item !== "object") return [];
  return Object.entries(item).map(([key, value]) => {
    if (value && typeof value === "object" && "type" in value) {
      const typed = value as { type: string; options?: string[] };
      return { key, type: typed.type, options: typed.options };
    }
    return { key, type: String(value) };
  });
}

export function isFreeTextFieldType(type: string, options?: string[], fieldKey?: string): boolean {
  if (fieldKey && DROPDOWN_FIELD_KEYS.has(fieldKey)) return false;
  const base = type.startsWith("repeat:") ? type.slice("repeat:".length) : type;
  if (base === "text" || base === "textarea") return true;
  if (base === "multi_or_text" && !options?.length) return true;
  return false;
}

export function fieldCopyKey(questionId: string, fieldKey: string): string {
  return `${questionId}.${fieldKey}`;
}

export function fieldHelpId(questionId: string, fieldKey: string, suffix?: string | number): string {
  const base = `hilfe-${questionId}-${fieldKey}`.replace(/\./g, "-");
  if (suffix === undefined || suffix === "") return base;
  return `${base}-${suffix}`;
}

export function fieldCopy(
  questionId: string,
  fieldKey: string,
  field?: Pick<CatalogField, "placeholder" | "label"> & { help?: string },
): IntakeFieldCopy {
  const stored = INTAKE_FIELD_COPY[fieldCopyKey(questionId, fieldKey)];
  // Curated copy wins so a catalog fallback without „z. B.“ cannot appear in the UI.
  const placeholder = (stored?.placeholder || field?.placeholder || FIELD_PLACEHOLDERS[fieldKey] || "").trim();
  const help = (stored?.help || field?.help || "").trim();
  return {
    placeholder,
    help,
    aligned: stored?.aligned,
  };
}

export function listQuestionnaireFreeTextFields(): QuestionnaireFreeTextField[] {
  const out: QuestionnaireFreeTextField[] = [];
  const seen = new Set<string>();
  const add = (row: QuestionnaireFreeTextField) => {
    const id = fieldCopyKey(row.questionId, row.fieldKey);
    if (seen.has(id)) return;
    if (!isFreeTextFieldType(row.type, undefined, row.fieldKey.split(".").pop())) return;
    seen.add(id);
    out.push({ ...row, modul: modulLabelFor(row.questionId, row.modul) });
  };

  for (const step of CATALOG_STEPS) {
    for (const question of step.questions) {
      const modul = modulLabelFor(question.id, step.title);
      for (const field of question.fields) {
        if (isFreeTextFieldType(field.type, field.options, field.key)) {
          add({
            questionId: question.id,
            fieldKey: field.key,
            type: field.type,
            label: fieldLabel(question.id, field.key, field.label),
            modul,
            prompt: question.prompt,
          });
        }
        if (field.type === "repeat") {
          for (const column of itemColumns(field)) {
            if (column.type === "enum") continue;
            if (!isFreeTextFieldType(column.type, column.options, column.key)) continue;
            add({
              questionId: question.id,
              fieldKey: `${field.key}.${column.key}`,
              type: `repeat:${column.type}`,
              label: columnLabel(field.key, column.key),
              modul,
              prompt: question.prompt,
            });
          }
        }
      }
    }
  }

  add({
    questionId: "A01",
    fieldKey: "branchenFreitext",
    type: "text",
    label: "Welche sonstige Tätigkeit?",
    modul: "Modul 1: Unternehmen und Organisation",
    prompt: "",
  });
  add({
    questionId: "A01",
    fieldKey: "rechtsformFreitext",
    type: "text",
    label: "Welche Rechtsform genau?",
    modul: "Modul 1: Unternehmen und Organisation",
    prompt: "",
  });
  add({
    questionId: "A02",
    fieldKey: "ausgeschlossenWo",
    type: "text",
    label: "Wo sind diese Vorgänge dokumentiert?",
    modul: "Modul 1: Unternehmen und Organisation",
    prompt: "",
  });
  for (const [activity, fields] of Object.entries(ACTIVITY_FOLLOWUPS)) {
    for (const field of fields) {
      add({
        questionId: "A01",
        fieldKey: field.key,
        type: "text",
        label: field.label,
        modul: "Modul 1: Unternehmen und Organisation",
        prompt: `Folgefrage ${activity}`,
      });
    }
  }
  for (const extra of EXTRA_FREE_TEXT_FIELDS) add(extra);
  return out;
}

export function allFieldCopyStrings(): string[] {
  const out: string[] = [];
  for (const row of Object.values(INTAKE_FIELD_COPY)) {
    if (row.placeholder) out.push(row.placeholder);
    if (row.help) out.push(row.help);
  }
  return out;
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function isDateSinceField(questionId: string, fieldKey: string): boolean {
  return DATE_SINCE_FIELDS.some((field) => field.questionId === questionId && field.fieldKey === fieldKey);
}

export function isDateSinceCompletionField(questionId: string, fieldKey: string): boolean {
  return DATE_SINCE_COMPLETION_FIELDS.some(
    (field) => field.questionId === questionId && field.fieldKey === fieldKey,
  );
}

export function dateSinceHint(questionId: string, fieldKey: string): string {
  return isDateSinceCompletionField(questionId, fieldKey)
    ? DATE_SINCE_COMPLETION_HINT
    : DATE_SINCE_SUGGESTION_HINT;
}

/** Hinweis unter I05 / Gültig ab, wenn das Abschlussdatum greift (Version 1). */
export const DATE_SINCE_COMPLETION_HINT =
  "Wird beim Abschluss auf das Abschlussdatum gesetzt und ist änderbar.";

/** Hinweis unter version.validFrom ab Version 2, wenn das Feld Pflicht ist. */
export const VALID_FROM_VERSION_REQUIRED_HINT =
  "Pflichtangabe ab Version 2: bitte übernehmen oder eintragen.";

export function validFromCompletionHint(summaryRequired: boolean): string {
  return summaryRequired ? VALID_FROM_VERSION_REQUIRED_HINT : DATE_SINCE_COMPLETION_HINT;
}

/** Hinweis unter A04: nur ein Vorschlag, kein automatisches Abschlussdatum. */
export const DATE_SINCE_SUGGESTION_HINT =
  "Vorschlag: heutiges Datum. Es wird nur gespeichert, wenn Sie es übernehmen oder selbst eintragen.";

export function dateSinceIsCleared(answers: IntakeAnswers, questionId: string, fieldKey: string): boolean {
  const cleared = answers.katalog?.[questionId]?.cleared;
  return Array.isArray(cleared) && cleared.includes(fieldKey);
}

/**
 * Hinweis und „Übernehmen“ bleiben sichtbar, solange das Feld leer ist —
 * auch nach bewusstem Leeren und nach einem Reload. Der gelöschte Stand
 * verhindert nur das automatische Speichern, nicht das erneute Angebot.
 */
export function dateSinceOfferVisible(stored: string): boolean {
  return !stored.trim();
}

/**
 * Anzeigewert für „seit wann / gültig ab“. Ein leeres, nicht gelöschtes Feld
 * zeigt das heutige Datum, schreibt es aber nicht in die Antworten.
 * Vor dem Mount bleibt das Feld leer, damit Server und Client übereinstimmen.
 */
export function dateSinceDisplayValue(
  stored: string,
  cleared: boolean,
  mounted: boolean,
  today = berlinTodayIso(),
): string {
  const value = stored.trim();
  if (value) return value;
  if (cleared || !mounted) return "";
  return today;
}

/**
 * Setzt unberührtes I05.gueltigAb auf das Abschlussdatum, aber nur wenn
 * der Status „bestätigt“ ist. Bei „unbekannt“, „geplant“ oder ohne Status
 * wird kein Abschlussdatum gespeichert.
 * A04 („Seit wann …“) bleibt unberührt: das ist eine Tatsachenangabe und
 * wird nur gespeichert, wenn der Kunde das Datum übernimmt oder einträgt.
 * Bewusst geleerte Felder und vorhandene Werte bleiben.
 * Nur beim Abschluss bzw. bei der endgültigen PDF-Erstellung aufrufen.
 */
export function applyDateSinceAtCompletion(answers: IntakeAnswers, today = berlinTodayIso()): IntakeAnswers {
  let next = answers;
  for (const { questionId, fieldKey } of DATE_SINCE_COMPLETION_FIELDS) {
    if (textOf(next.katalog?.[questionId]?.values?.[fieldKey])) continue;
    if (next.katalog?.[questionId]?.cleared?.includes(fieldKey)) continue;
    if (next.katalog?.[questionId]?.status !== "bestaetigt") continue;
    next = setCatalogValue(next, questionId, fieldKey, today);
  }
  return next;
}

export { INTAKE_FIELD_COPY };
