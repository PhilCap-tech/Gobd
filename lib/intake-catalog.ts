import catalogFile from "@/content/intake-catalog/INTAKE-CATALOG-MVP-v1.json";
import { formatIsoDateDe, isIsoDate } from "@/lib/versioning";
import {
  activityGaps,
  customerPrompt,
  derivedCatalogStatus,
  derivedReason,
  describedActivityLines,
  fieldLabel,
  optionLabel,
  cardQuestionLacksFacts,
  onlyUntouchedSuggestions,
  p1FieldIssue,
  withoutUntouchedSuggestions,
  presentationBits,
  projectedBranchen,
  projectedRechtsform,
  RECHTSFORM_FREITEXT,
  statusChoiceVisible,
  TAETIGKEIT_FREITEXT,
  channelExceptionPhrases,
} from "@/lib/intake-present";
import {
  isControlQuestionId,
  isKeineKontrolleValues,
  KEINE_KONTROLLE_SATZ,
} from "@/lib/keine-angaben";
import {
  BELEGFLUSS,
  BEREICHE,
  bereichById,
  bereichChapterId,
  bereichIdOf,
  bereichQuestion,
  ALLGEMEINER_TEIL_IDS,
} from "@/lib/bereiche";
import { KLAER_NOTIZ_LABEL, klaerNotizSuffix, klaerNotizText } from "@/lib/bereich-chapter";
import { kanzleiAbgelehnt } from "@/lib/module/aussagen";
import {
  MODULE,
  gruppenFragen,
  modulQuestion,
} from "@/lib/module/katalog";
import {
  applyStammdatenPrefill,
  CHECK_FRAGEN,
  setStammdaten,
  effectiveModulStatus,
  isGesamt,
  modulStatusError,
  modulZustand,
  nichtRelevantGrundFehlt,
  STATUS_LABEL as MODUL_STATUS_LABEL,
  toolModules,
} from "@/lib/module/status";
import type { CheckKey, Stammdaten } from "@/lib/module/typen";
import { etappeIndexForStepId, INTAKE_ETAPPEN } from "@/lib/intake-etappen";
import {
  M01_PAGES,
  m01FieldNowOptional,
  m01NeedsOpenPoint,
  m01StatusOptional,
} from "@/lib/intake-m01";
import {
  BEISPIELWERT_OFFEN,
  FIKTIV_FIELD_MESSAGE,
  KANZLEI_WIDERSPRUCH_OFFEN,
  STATUS_MISSING_MESSAGE,
  vorschlagRueckfrageText,
  activitySelected,
  entfaelltChipVisible,
  entfaelltReasonOptional,
  storedEntfaelltStatus,
  isMusterSample,
  kanzleiWiderspruch,
  narrowedModuleTitle,
  questionCheckTeil,
  selectedActivities,
  statusMissingSummary,
  sameSuggestion,
  orderSuggestionKeys,
  suggestionCountsAsAnswered,
  unconfirmedSuggestionKeys,
  valueContainsFiktiv,
  vorschlagOkAfterValueEdit,
} from "@/lib/modul-verstaendnis";
import {
  FREITEXT_LIMIT_MESSAGE,
  freitextOverflows,
} from "@/lib/intake-payload";
import type { IntakeAnswers } from "@/lib/types";
import { emptyAnswers } from "@/lib/types";
import { isAngabenVorschlagTarget } from "@/lib/angaben-vorschlaege";

export const CATALOG_VERSION = catalogFile.version;

export const CATALOG_STATUSES = [
  "bestaetigt",
  "geplant",
  "unbekannt",
  "nicht_zutreffend",
] as const;

/** Chips in the form. „Nicht zutreffend“ is derived from the factual answer. */
export const PROCESS_STATUSES = ["bestaetigt", "geplant", "unbekannt"] as const;

export type CatalogStatus = (typeof CATALOG_STATUSES)[number];

export type CatalogField = {
  key: string;
  type: string;
  label?: string;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  /** Short line under the control, shown only in the form. Never a default answer. */
  help?: string;
  min?: number;
  item?: Record<string, string | { type: string; options?: string[] }>;
};

export type CatalogWhen = {
  "C01.kanaeleContainsAny"?: string[];
  "E01.formateContainsAny"?: string[];
  orC01?: string[];
  /** Only for these areas (Bereiche). Absent means every area. */
  bereichIn?: string[];
  /** Not for these areas. */
  bereichNotIn?: string[];
  /** Gesamt only: at least one listed module has status „tool“. */
  modul?: string[];
  /** Only for 24-Module Gesamtdokumente. */
  gesamtOnly?: true;
  /** Only for legacy Bereich documents (not Gesamt). */
  legacyOnly?: true;
  /** Betriebs-Check key must not be „nein“. */
  teil?: CheckKey;
};

export type CatalogQuestion = {
  id: string;
  prompt: string;
  fields: CatalogField[];
  statusRequired?: boolean;
  /** Modul 1: fehlender Stand blockiert nicht. Die Lücke wird ein offener Punkt. */
  statusOptional?: boolean;
  /** Modul 2+: Pflichtfelder blockieren nur bei „So läuft es heute“. */
  fieldsOnlyWhenToday?: boolean;
  /** Vierter Chip „Gibt es bei uns nicht“. */
  allowEntfaellt?: boolean;
  when?: CatalogWhen;
  note?: string;
  /** Customer-facing hint under the prompt (area questions). `note` stays internal. */
  hint?: string;
  output?: string[];
};

export type CatalogStep = {
  id: string;
  title: string;
  when?: CatalogWhen;
  questions: CatalogQuestion[];
};

export type CatalogQuestionState = {
  status?: CatalogStatus;
  reason?: string;
  responsible?: string;
  date?: string;
  values?: Record<string, unknown>;
  /** Field keys the user emptied on purpose. Prefill must not fill them again. */
  cleared?: string[];
  /** Unveränderte Vorlagenwerte. Gleicher Inhalt zählt erst nach Bestätigung. */
  vorschlag?: Record<string, unknown>;
  /** Felder, deren Vorschlag der Kunde ausdrücklich bestätigt hat. */
  vorschlagOk?: string[];
  /** Felder, deren Vorschlag per Admin-Import kam. Nur diese zählen als offener Vorschlag. */
  vorschlagQuelle?: Record<string, "import">;
  /** Offene Rückfrage je Feld. Wird nicht im Entwurf gespeichert. */
  vorschlagRueckfrage?: string[];
};

export type CatalogState = Record<string, CatalogQuestionState>;

type CatalogFile = {
  version: string;
  answerStatuses: string[];
  steps: CatalogStep[];
};

const catalog = catalogFile as CatalogFile;

/** Steps and questions that only describe the Belegfluss. Other areas skip them. */
const BELEGFLUSS_ONLY_STEPS = new Set(["step-C", "step-D", "step-E", "step-F"]);
const BELEGFLUSS_ONLY_QUESTIONS = new Set(["A02"]);

export const BEREICH_STEP_ID = "step-BR";

function onlyBelegfluss(when: CatalogWhen | undefined): CatalogWhen {
  return { ...(when ?? {}), bereichIn: [BELEGFLUSS] };
}

export const BEREICH_RAHMEN_STEP_ID = "step-BR2";
export const BETRIEBS_CHECK_STEP_ID = "step-BC";
export const MODUL_UEBERSICHT_STEP_ID = "step-MO";

/** Special UI steps (no catalog questions; React renders Betriebs-Check / Übersicht). */
export const SPECIAL_STEP_IDS = new Set([BETRIEBS_CHECK_STEP_ID, MODUL_UEBERSICHT_STEP_ID]);

function areaStep(id: string, title: string, rahmen: boolean): CatalogStep {
  return {
    id,
    title,
    when: { bereichNotIn: [BELEGFLUSS] },
    questions: BEREICHE.flatMap((bereich) =>
      bereich.questions
        .filter((question) => Boolean(question.rahmen) === rahmen)
        .map((question) => ({
          id: question.id,
          prompt: question.prompt,
          hint: question.hint,
          fields: question.fields.map((field) => ({ ...field })),
          when: { bereichIn: [bereich.id] },
        })),
    ),
  };
}

/**
 * Two steps with the questions of every non-Belegfluss area; each question is
 * gated by its area. Step 1: area-specific process. Step 2: frame questions
 * (Abgrenzung, Systeme, IKS, Z1–Z3, Änderungen, Ausfall, Archiv).
 */
const BEREICH_STEP: CatalogStep = areaStep(BEREICH_STEP_ID, "Abläufe im Bereich", false);
const BEREICH_RAHMEN_STEP: CatalogStep = areaStep(
  BEREICH_RAHMEN_STEP_ID,
  "Kontrollen, Zugriff und Archiv im Bereich",
  true,
);

function areaQuestionToCatalog(question: {
  id: string;
  prompt: string;
  hint?: string;
  fields: Array<{ key: string; type: string; label?: string; required?: boolean; options?: string[]; placeholder?: string }>;
}): CatalogQuestion {
  return {
    id: question.id,
    prompt: question.prompt,
    hint: question.hint,
    fields: question.fields.map((field) => ({ ...field })),
  };
}

function relaxM01Question(question: CatalogQuestion): CatalogQuestion {
  if (!m01StatusOptional(question.id)) return question;
  return {
    ...question,
    statusOptional: true,
    fields: question.fields.map((field) =>
      m01FieldNowOptional(question.id, field.key) ? { ...field, required: false } : { ...field },
    ),
  };
}

/**
 * Modul 2+: fehlender Stand ist ein offener Punkt, kein Fehler (wie Modul 1).
 * Pflichtfelder blockieren nur bei „So läuft es heute“.
 */
function withModuleRules(
  modulId: string,
  question: CatalogQuestion,
  priority?: string,
): CatalogQuestion {
  const allowEntfaellt = entfaelltChipVisible(question.id, question.prompt, priority);
  if (modulId === "m01") return allowEntfaellt ? { ...question, allowEntfaellt } : question;
  return {
    ...question,
    statusOptional: true,
    fieldsOnlyWhenToday: true,
    ...(allowEntfaellt ? { allowEntfaellt: true } : {}),
  };
}

function questionForModule(modul: (typeof MODULE)[number], id: string): CatalogQuestion | null {
  if (modul.catalogIds.includes(id)) {
    const source = catalog.steps.flatMap((step) => step.questions).find((question) => question.id === id);
    if (!source) {
      return relaxM01Question({
        id,
        prompt: id,
        fields: [],
        when: { gesamtOnly: true, modul: [modul.id] },
      });
    }
    return relaxM01Question({
      ...source,
      fields: source.fields.map((field) => ({ ...field })),
      when: { ...(source.when ?? {}), gesamtOnly: true, modul: [modul.id] },
    });
  }
  for (const gruppe of modul.gruppen) {
    const question = gruppenFragen(gruppe).find((item) => item.id === id);
    if (!question) continue;
    return relaxM01Question({
      ...areaQuestionToCatalog(question),
      when: {
        gesamtOnly: true,
        modul: [modul.id],
        ...(gruppe.teil ? { teil: gruppe.teil } : {}),
      },
    });
  }
  return null;
}

function moduleSteps(): CatalogStep[] {
  return MODULE.flatMap((modul): CatalogStep[] => {
    if (modul.id === "m01") {
      return M01_PAGES.map((page) => ({
        id: page.id,
        title: page.title,
        when: { gesamtOnly: true as const, modul: [modul.id] },
        questions: page.questionIds.map((id) => {
          const question = questionForModule(modul, id);
          if (!question) throw new Error(`Modul 1: Frage ${id} fehlt`);
          return question;
        }),
      }));
    }
    return [
      {
        id: `step-M${String(modul.nr).padStart(2, "0")}`,
        title: `Modul ${modul.nr}: ${modul.titel}`,
        when: { gesamtOnly: true as const, modul: [modul.id] },
        questions: [
          ...modul.catalogIds.map((id) => {
            const source = catalog.steps.flatMap((step) => step.questions).find((question) => question.id === id);
            if (!source) {
              return withModuleRules(modul.id, {
                id,
                prompt: id,
                fields: [],
                when: { gesamtOnly: true as const, modul: [modul.id] },
              });
            }
            return withModuleRules(modul.id, {
              ...source,
              when: { ...(source.when ?? {}), gesamtOnly: true as const, modul: [modul.id] },
            });
          }),
          ...modul.gruppen.flatMap((gruppe) =>
            gruppenFragen(gruppe).map((question) => {
              const teil = questionCheckTeil(modul.id, question.id, gruppe.teil);
              return withModuleRules(
                modul.id,
                {
                  ...areaQuestionToCatalog(question),
                  when: {
                    gesamtOnly: true as const,
                    modul: [modul.id],
                    ...(teil ? { teil } : {}),
                  },
                },
                question.priority,
              );
            }),
          ),
        ],
      },
    ];
  });
}

function buildSteps(steps: CatalogStep[]): CatalogStep[] {
  const out: CatalogStep[] = [];
  const betriebsCheck: CatalogStep = {
    id: BETRIEBS_CHECK_STEP_ID,
    title: "Betriebs-Check",
    when: { gesamtOnly: true },
    questions: [],
  };
  const modulUebersicht: CatalogStep = {
    id: MODUL_UEBERSICHT_STEP_ID,
    title: "Module und Status",
    when: { gesamtOnly: true },
    questions: [],
  };
  out.push(betriebsCheck, modulUebersicht);
  for (const step of steps) {
    // Original A–I steps stay for legacy Bereich documents. In Gesamt mode the
    // same questions are asked inside the matching modules (no silent drop).
    const baseWhen: CatalogWhen = {
      ...(BELEGFLUSS_ONLY_STEPS.has(step.id) ? onlyBelegfluss(step.when) : (step.when ?? {})),
      legacyOnly: true,
    };
    const gated: CatalogStep = {
      ...step,
      when: baseWhen,
      questions: step.questions.map((question) => {
        let when = question.when;
        if (BELEGFLUSS_ONLY_QUESTIONS.has(question.id)) when = onlyBelegfluss(when);
        if (question.id === "A02" || question.id === "A03") {
          when = { ...(when ?? {}), legacyOnly: true };
        }
        return when ? { ...question, when } : question;
      }),
    };
    out.push(gated);
    if (step.id === "step-B") {
      out.push(
        { ...BEREICH_STEP, when: { ...(BEREICH_STEP.when ?? {}), legacyOnly: true } },
        { ...BEREICH_RAHMEN_STEP, when: { ...(BEREICH_RAHMEN_STEP.when ?? {}), legacyOnly: true } },
        ...moduleSteps(),
      );
    }
  }
  return out;
}

export const CATALOG_STEPS: CatalogStep[] = buildSteps(catalog.steps);

const PAPER_CHANNEL = "Post/Papier";
const EINVOICE_CHANNEL = "E-Rechnung (XRechnung/ZUGFeRD/XML)";

const STATUS_LABEL: Record<CatalogStatus, string> = {
  bestaetigt: "So läuft es heute",
  geplant: "Soll künftig so laufen",
  unbekannt: "Muss ich klären",
  nicht_zutreffend: "Entfällt",
};

const SUPPRESS: Record<string, string[]> = {
  A01: ["op-company", "op-gf", "op-branchen", "op-rechtsform", "op-mitarbeitende"],
  B01: ["op-fibu", "op-weitere-systeme"],
  B05: ["op-hosting"],
  C01: ["op-eingangsbelege"],
  C02: ["op-c02-sichtung"],
  E02: ["op-erechnung-validierung"],
  E05: ["op-ausgangsrechnungen"],
  F01: ["op-buchhaltung"],
  F05: ["op-f05-kanzlei-umfang", "op-steuerberater"],
  G01: ["op-archiv"],
  G02: ["op-zugriff", "op-berechtigungsliste"],
  G05: ["op-loeschfrist"],
  G06: ["op-backup"],
  H01: ["op-kontrollprotokoll", "op-iks-kontrollen"],
  H04: ["op-backup-test"],
};

const OPEN_TEXT: Record<string, { priority: "hoch" | "mittel" | "niedrig"; text: string; chapter: string }> = {
  A01: {
    priority: "hoch",
    text: "Rechtsträger, Standort und Geschäftsführung sind nicht als gelebte Angabe bestätigt.",
    chapter: "00-cover-freigabe",
  },
  A02: {
    priority: "mittel",
    text: "Geltungsbereich (Belegarten und Ausschlüsse) ist nicht angegeben.",
    chapter: "01-zweck-geltung",
  },
  A03: {
    priority: "mittel",
    text: "Kasse, Shop, Lager, Lohn oder weitere Vorsysteme sind nicht angegeben.",
    chapter: "01-zweck-geltung",
  },
  A04: {
    priority: "mittel",
    text: "Seit wann der Ablauf so ausgeführt wird, ist nicht angegeben. Es wird nicht rückdatiert.",
    chapter: "12-versionspflege",
  },
  B01: {
    priority: "hoch",
    text: "Systeme, die Belege erzeugen oder archivieren, sind nicht angegeben.",
    chapter: "03-systeme-datenfluss",
  },
  B04: {
    priority: "mittel",
    text: "Welche Dateien als Original aufbewahrt werden, ist nicht angegeben.",
    chapter: "03-systeme-datenfluss",
  },
  B05: {
    priority: "mittel",
    text: "Unterlagen zu externen Systemen oder Anbietern sind nicht angegeben.",
    chapter: "13-mitgeltende-unterlagen",
  },
  C01: {
    priority: "hoch",
    text: "Eingangswege sind nicht angegeben.",
    chapter: "04-belegarten-kanaele",
  },
  C02: {
    priority: "mittel",
    text: "Sichtungsturnus der Eingangsbelege (Postfach oder Portal, wer, wie oft) ist nicht angegeben.",
    chapter: "05-eingang-erechnung",
  },
  C03: {
    priority: "mittel",
    text: "Wer Papier entgegennimmt und wohin es gelangt, ist nicht angegeben.",
    chapter: "06-papier-digitalisierung",
  },
  D01: {
    priority: "hoch",
    text: "Ob Papier gescannt wird und zu welchem Zweck, ist nicht angegeben.",
    chapter: "06-papier-digitalisierung",
  },
  E01: {
    priority: "mittel",
    text: "Empfangene Rechnungsformate sind nicht angegeben. PDF ist damit keine strukturierte E-Rechnung.",
    chapter: "05-eingang-erechnung",
  },
  E02: {
    priority: "hoch",
    text: "Empfang, Prüfung und Aufbewahrung des strukturierten Teils einer E-Rechnung sind nicht angegeben.",
    chapter: "05-eingang-erechnung",
  },
  E03: {
    priority: "mittel",
    text: "Wer die sachliche Prüfung vor der Freigabe macht, ist nicht angegeben.",
    chapter: "08-freigabe-buchung-status",
  },
  E05: {
    priority: "mittel",
    text: "System und Nummernkreis der Ausgangsrechnungen sind nicht angegeben.",
    chapter: "07-ausgangsrechnungen",
  },
  F01: {
    priority: "hoch",
    text: "Wer prüft, freigibt und bucht, ist nicht angegeben.",
    chapter: "08-freigabe-buchung-status",
  },
  F02: {
    priority: "mittel",
    text: "Welche Beleg-ID Original, Freigabe und Buchung verbindet, ist nicht angegeben.",
    chapter: "08-freigabe-buchung-status",
  },
  F05: {
    priority: "mittel",
    text: "Leistungsumfang der Kanzlei ist nicht angegeben. Eine Verbuchung wird nicht als gelebter Prozess angenommen.",
    chapter: "08-freigabe-buchung-status",
  },
  G01: {
    priority: "hoch",
    text: "Ablageort und Suchmerkmale sind nicht angegeben.",
    chapter: "09-ablage-aufbewahrung",
  },
  G02: {
    priority: "hoch",
    text: "Wer einsehen, ändern oder löschen darf, ist nicht angegeben.",
    chapter: "10-berechtigungen-sicherung",
  },
  G05: {
    priority: "mittel",
    text: "Wer Fristen zuordnet und eine Löschung freigibt, ist nicht als gelebte Praxis bestätigt.",
    chapter: "09-ablage-aufbewahrung",
  },
  G06: {
    priority: "hoch",
    text: "Sicherung ist nicht angegeben.",
    chapter: "10-berechtigungen-sicherung",
  },
  H01: {
    priority: "mittel",
    text: "Welche Kontrollen tatsächlich laufen, von wem und in welchem Turnus, ist nicht angegeben.",
    chapter: "11-iks",
  },
  H04: {
    priority: "hoch",
    text: "Ein dokumentierter Wiederherstellungs- oder Exporttest liegt nicht vor.",
    chapter: "10-berechtigungen-sicherung",
  },
  I01: {
    priority: "mittel",
    text: "Wer die Dokumentation pflegt und wann eine neue Fassung entsteht, ist nicht angegeben.",
    chapter: "12-versionspflege",
  },
  I02: {
    priority: "mittel",
    text: "Die Liste mitgeltender Unterlagen ist nicht angegeben.",
    chapter: "13-mitgeltende-unterlagen",
  },
  I04: {
    priority: "hoch",
    text: "Die betriebliche Bestätigung (Name und Datum) liegt nicht vor. Die Bestätigung wird nicht automatisch eingetragen.",
    chapter: "00-cover-freigabe",
  },
  I05: {
    priority: "niedrig",
    text: "Gültigkeitszeitraum dieser Fassung und der Ablageort älterer Fassungen sind nicht angegeben.",
    chapter: "12-versionspflege",
  },
};

export type CatalogOpenPoint = {
  id: string;
  priority: "hoch" | "mittel" | "niedrig";
  text: string;
  chapter: string;
  suppress: string[];
  /** Rolle aus G05 oder AF03, soweit bestätigt. */
  responsibility?: string;
  source?: "fragebogen" | "pruefhinweis";
};

export function catalogState(answers: IntakeAnswers): CatalogState {
  return answers.katalog ?? {};
}

export function hasCatalogAnswers(answers: IntakeAnswers): boolean {
  return Object.values(catalogState(answers)).some((entry) => Boolean(entry?.status));
}

function valuesOf(state: CatalogState, id: string): Record<string, unknown> {
  return state[id]?.values ?? {};
}

export function asList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

/** Visible text for a list-or-string field. Arrays are joined; a string is kept as typed. */
export function listFieldDisplay(value: unknown): string {
  if (Array.isArray(value)) return asList(value).join(", ");
  if (typeof value === "string") return value;
  return "";
}

/**
 * What the intake field shows for a stored value. List-capable renderers
 * (E05.systeme, textarea, multi / multi_or_text) join arrays; string-only
 * fields (text, date, enum) ignore arrays.
 */
export function catalogFieldVisibleText(
  questionId: string,
  fieldKey: string,
  value: unknown,
  fieldType?: string,
): string {
  if (questionId === "E05" && fieldKey === "systeme") return listFieldDisplay(value);
  if (fieldType === "textarea" || fieldType === "multi" || fieldType === "multi_or_text") {
    return listFieldDisplay(value);
  }
  return typeof value === "string" ? value : "";
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function formatCatalogDate(value: unknown): string {
  const text = asText(value);
  return isIsoDate(text) ? formatIsoDateDe(text) : text;
}

function asRows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === "object") as Record<string, unknown>[];
}

function systemCardDetail(row: Record<string, unknown>): string {
  const belege = asList(row.belegeRein);
  return [
    asText(row.nutzer) && `Nutzer: ${asText(row.nutzer)}`,
    belege.length ? `Belege: ${belege.join(", ")}` : "",
    asText(row.uebergabe) && `Übergabe: ${asText(row.uebergabe)}`,
    asText(row.originalOrt) && `Original: ${asText(row.originalOrt)}`,
    asText(row.hostingArt) && `Hosting: ${asText(row.hostingArt)}`,
  ]
    .filter(Boolean)
    .join("; ");
}

function providerDocLine(row: Record<string, unknown>): string {
  const stand = row.unterlagenStand as Record<string, string> | undefined;
  const named = stand
    ? Object.entries(stand)
        .filter(([, value]) => asText(value))
        .map(([name, value]) => `${name}: ${optionLabel("status", value)}`)
    : [];
  if (named.length) return `${asText(row.name)}: ${named.join(", ")}`;
  return `${asText(row.name)}: ${optionLabel("unterlagenVorhanden", asText(row.unterlagenVorhanden))}`;
}

function kanaeleOf(state: CatalogState): string[] {
  return asList(valuesOf(state, "C01").kanaele);
}

function formateOf(state: CatalogState): string[] {
  return asList(valuesOf(state, "E01").formate);
}

function bereichMatches(when: CatalogWhen | undefined, bereich: string): boolean {
  if (!when) return true;
  if (when.bereichIn && !when.bereichIn.includes(bereich)) return false;
  if (when.bereichNotIn && when.bereichNotIn.includes(bereich)) return false;
  return true;
}

function modeMatches(when: CatalogWhen | undefined, answers: IntakeAnswers): boolean {
  if (!when) return true;
  const gesamt = isGesamt(answers);
  if (when.gesamtOnly && !gesamt) return false;
  if (when.legacyOnly && gesamt) return false;
  return true;
}

function modulMatches(when: CatalogWhen | undefined, answers: IntakeAnswers): boolean {
  if (!when?.modul?.length) return true;
  if (!isGesamt(answers)) return false;
  return when.modul.some((id) => effectiveModulStatus(answers, id).status === "tool");
}

function teilMatches(when: CatalogWhen | undefined, answers: IntakeAnswers): boolean {
  if (!when?.teil) return true;
  if (!isGesamt(answers)) return true;
  if (modulZustand(answers).check[when.teil] !== "nein") return true;
  // Modul 12 besteht nur aus den Teilen Personal und Zeiterfassung. Steht es auf
  // „Im Tool beschreiben“ (ausdrücklich oder nach dem Öffnen), obwohl beide laut
  // Betriebs-Check „Nein“ sind, bliebe keine Frage übrig und der Schritt wäre
  // unsichtbar. Dann gelten die Teile als sichtbar.
  const modulId = when.modul?.[0];
  if (modulId !== "m12" || effectiveModulStatus(answers, "m12").status !== "tool") return false;
  const check = modulZustand(answers).check;
  return check.personal === "nein" && check.zeiterfassung === "nein";
}

function whenMatches(
  when: CatalogWhen | undefined,
  state: CatalogState,
  bereich: string,
  answers?: IntakeAnswers,
): boolean {
  if (!when) return true;
  if (answers && !modeMatches(when, answers)) return false;
  if (answers && !modulMatches(when, answers)) return false;
  if (answers && !teilMatches(when, answers)) return false;
  if (!bereichMatches(when, bereich)) return false;
  const channels = kanaeleOf(state);
  const formats = formateOf(state);
  const channelTokens = when["C01.kanaeleContainsAny"];
  if (channelTokens && !channelTokens.some((token) => channels.includes(token))) return false;
  if (when["E01.formateContainsAny"] || when.orC01) {
    const formatHit = (when["E01.formateContainsAny"] ?? []).some((token) => formats.includes(token));
    const channelHit = (when.orC01 ?? []).some((token) => channels.includes(token));
    if (!formatHit && !channelHit) return false;
  }
  return true;
}

export function catalogQuestionApplies(question: CatalogQuestion, answers: IntakeAnswers): boolean {
  // In Gesamt mode, Belegfluss-only gating is ignored for catalog questions that
  // a module reuses (modules declare their own modul gate).
  const bereich = isGesamt(answers) ? BELEGFLUSS : bereichIdOf(answers);
  return whenMatches(question.when, catalogState(answers), bereich, answers);
}

export function catalogStepApplies(step: CatalogStep, answers: IntakeAnswers): boolean {
  const bereich = isGesamt(answers) ? BELEGFLUSS : bereichIdOf(answers);
  if (!whenMatches(step.when, catalogState(answers), bereich, answers)) return false;
  if (SPECIAL_STEP_IDS.has(step.id)) return true;
  return step.questions.some((question) => catalogQuestionApplies(question, answers));
}

export function visibleCatalogQuestions(stepIndex: number, answers: IntakeAnswers): CatalogQuestion[] {
  const step = CATALOG_STEPS[stepIndex];
  if (!step || !catalogStepApplies(step, answers)) return [];
  return step.questions.filter((question) => catalogQuestionApplies(question, answers));
}

/** Die Modulübersicht bleibt erreichbar, liegt aber nicht mehr auf dem Weg vor Modul 1. */
function inLinearFlow(step: CatalogStep): boolean {
  return step.id !== MODUL_UEBERSICHT_STEP_ID;
}

export function nextApplicableStep(from: number, answers: IntakeAnswers): number {
  for (let index = from + 1; index < CATALOG_STEPS.length; index += 1) {
    const step = CATALOG_STEPS[index];
    if (!inLinearFlow(step)) continue;
    if (catalogStepApplies(step, answers)) return index;
  }
  return CATALOG_STEPS.length;
}

export function previousApplicableStep(from: number, answers: IntakeAnswers): number {
  for (let index = from - 1; index >= 0; index -= 1) {
    const step = CATALOG_STEPS[index];
    if (!inLinearFlow(step)) continue;
    if (catalogStepApplies(step, answers)) return index;
  }
  return 0;
}

export type IntakeEtappeState = "done" | "on" | "";

export type IntakeEtappeView = {
  label: string;
  etappen: Array<{ id: string; label: string; state: IntakeEtappeState; progress: number }>;
  abschnitt: { index: number; total: number } | null;
};

/**
 * Gesamtdokument: fünf Etappen. Bereichs-Dokumentationen behalten „Schritt k von n“
 * und liefern hier null.
 */
export function intakeEtappeView(stepIndex: number, answers: IntakeAnswers): IntakeEtappeView | null {
  if (!isGesamt(answers)) return null;
  const onReview = stepIndex >= CATALOG_STEPS.length;
  const stepId = onReview ? "" : (CATALOG_STEPS[stepIndex]?.id ?? "");
  const overview = stepId === MODUL_UEBERSICHT_STEP_ID;
  const currentEtappe = !stepId || overview ? -1 : etappeIndexForStepId(stepId);
  const applicable = CATALOG_STEPS.filter(
    (step) => catalogStepApplies(step, answers) && etappeIndexForStepId(step.id) >= 0,
  );
  const sectionOf = (etappe: number, id: string) => {
    const pages = applicable.filter((step) => etappeIndexForStepId(step.id) === etappe);
    const index = pages.findIndex((step) => step.id === id);
    if (index < 0 || pages.length === 0) return null;
    return { index: index + 1, total: pages.length };
  };
  const etappen = INTAKE_ETAPPEN.map((etappe, index) => {
    let state: IntakeEtappeState = "";
    let progress = 0;
    if (onReview) {
      state = "done";
      progress = 1;
    } else if (currentEtappe >= 0) {
      if (index < currentEtappe) {
        state = "done";
        progress = 1;
      } else if (index === currentEtappe) {
        state = "on";
        const section = sectionOf(index, stepId);
        progress = section ? section.index / section.total : 0;
      }
    }
    return { id: etappe.id, label: etappe.label, state, progress };
  });
  if (onReview) {
    return {
      label: `Etappe ${INTAKE_ETAPPEN.length} von ${INTAKE_ETAPPEN.length}`,
      etappen,
      abschnitt: null,
    };
  }
  if (overview || currentEtappe < 0) {
    return { label: "Übersicht", etappen, abschnitt: null };
  }
  const section = sectionOf(currentEtappe, stepId);
  const name = INTAKE_ETAPPEN[currentEtappe]?.label ?? "";
  const label = section
    ? `Etappe ${currentEtappe + 1} von ${INTAKE_ETAPPEN.length} · ${name} · Abschnitt ${section.index} von ${section.total}`
    : `Etappe ${currentEtappe + 1} von ${INTAKE_ETAPPEN.length} · ${name}`;
  return { label, etappen, abschnitt: section };
}

/** „Schritt k von n“ counted over the steps of the chosen area (branch steps like Papier stay counted). */
export function catalogStepPosition(stepIndex: number, answers: IntakeAnswers): { index: number; total: number } {
  const applicable = CATALOG_STEPS.map((step, index) => ({ step, index })).filter(({ step }) =>
    catalogStepApplies(step, answers) || SPECIAL_STEP_IDS.has(step.id) && isGesamt(answers) && modeMatches(step.when, answers),
  );
  // Prefer counting steps that can appear for this mode (even if later gated by answers).
  const bereich = isGesamt(answers) ? BELEGFLUSS : bereichIdOf(answers);
  const inMode = CATALOG_STEPS.map((step, index) => ({ step, index })).filter(({ step }) =>
    modeMatches(step.when, answers) && bereichMatches(step.when, bereich) && (!step.when?.modul || isGesamt(answers)),
  );
  const list = isGesamt(answers) ? inMode : inMode.filter(({ step }) => bereichMatches(step.when, bereich));
  const position = list.findIndex(({ index }) => index === stepIndex);
  return { index: position < 0 ? stepIndex : position, total: list.length || applicable.length };
}

/** Same numbering as the „Schritt k von n“ label. Gesamtdokument: Etappenbezeichnung. */
export function intakeStepLabel(stepIndex: number, answers: IntakeAnswers): string {
  const etappe = intakeEtappeView(stepIndex, answers);
  if (etappe) return etappe.label;
  const position = catalogStepPosition(stepIndex, answers);
  return `Schritt ${position.index + 1} von ${position.total}`;
}

/**
 * Progress segments for the current mode. Count and active segment follow
 * intakeStepLabel, including conditional steps that stay in the count.
 * On the review page every counted step is done.
 */
export function intakeProgressSegments(stepIndex: number, answers: IntakeAnswers): Array<"done" | "on" | ""> {
  const etappe = intakeEtappeView(stepIndex, answers);
  if (etappe) return etappe.etappen.map((item) => item.state);
  const onReview = stepIndex >= CATALOG_STEPS.length;
  const position = catalogStepPosition(onReview ? CATALOG_STEPS.length - 1 : stepIndex, answers);
  const active = onReview ? position.total : position.index;
  return Array.from({ length: position.total }, (_, index) =>
    index < active ? "done" : index === active ? "on" : "",
  );
}

/** Area-aware step title. The area step carries the area label. */
export function catalogStepTitle(stepIndex: number, answers: IntakeAnswers): string {
  const step = CATALOG_STEPS[stepIndex];
  if (!step) return "";
  if (step.id === BEREICH_STEP_ID) return `${bereichById(bereichIdOf(answers)).titel}: Abläufe`;
  if (step.id === BEREICH_RAHMEN_STEP_ID) {
    return `${bereichById(bereichIdOf(answers)).label}: Kontrollen, Zugriff und Archiv`;
  }
  if (step.id === BETRIEBS_CHECK_STEP_ID) return "Betriebs-Check: Welche Bereiche gibt es?";
  if (step.id === MODUL_UEBERSICHT_STEP_ID) return "Module und Dokumentationsstatus";
  const narrowed = narrowedModuleTitle(step.when?.modul?.[0] ?? "", modulZustand(answers).check);
  return narrowed ?? step.title;
}

/** True when forward navigation jumped over the paper/scan step because it does not apply. */
export function paperStepSkipped(from: number, to: number, answers: IntakeAnswers): boolean {
  const paper = CATALOG_STEPS.findIndex((step) => step.id === "step-D");
  if (paper < 0 || !(from < paper && to > paper)) return false;
  return !catalogStepApplies(CATALOG_STEPS[paper], answers);
}

function filled(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.length > 0 && value.some((item) => filled(item));
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((item) => filled(item));
  }
  return Boolean(asText(value));
}

function fieldIsRequired(field: CatalogField): boolean {
  if (field.required === false) return false;
  if (field.type === "repeat") return (field.min ?? 1) > 0;
  return true;
}

function repeatReady(field: CatalogField, value: unknown): boolean {
  const min = field.min ?? 1;
  const rows = asRows(value).filter((row) =>
    Object.entries(field.item ?? {}).every(([key, spec]) => {
      const type = typeof spec === "string" ? spec : spec.type;
      if (type === "text") return Boolean(asText(row[key]));
      return filled(row[key]);
    }),
  );
  return rows.length >= min;
}

function fieldReady(field: CatalogField, value: unknown): boolean {
  if (!fieldIsRequired(field)) return true;
  if (field.type === "repeat") return repeatReady(field, value);
  if (field.type === "boolean") return value === true;
  if (field.type === "multi" || field.type === "multi_or_text") return asList(value).length > 0 || Boolean(asText(value));
  return filled(value);
}

/** One missing control on the current intake step. Anchors match the form ids. */
export type CatalogIssue = {
  questionId: string;
  fieldKey: string;
  anchor: string;
  focusId: string;
  message: string;
  /** Leere Pflichtfelder einer Karte. Nur die werden rot, nicht die ganze Karte. */
  missing?: string[];
};

function catalogIssue(
  questionId: string,
  fieldKey: string,
  message: string,
  focusId?: string,
): CatalogIssue {
  const anchor = fieldKey === "block" ? `angabe-${questionId}` : `angabe-${questionId}-${fieldKey}`;
  return { questionId, fieldKey, anchor, focusId: focusId ?? anchor, message };
}

function choiceField(field: CatalogField): boolean {
  if (field.key === "branchen") return true;
  if (field.type === "enum" || field.type === "repeat") return true;
  if ((field.type === "multi" || field.type === "multi_or_text") && field.options?.length) return true;
  return false;
}

function missingFieldMessage(question: CatalogQuestion, field: CatalogField): string {
  const label = fieldLabel(question.id, field.key, field.label);
  if (question.id === "A04" && field.key === "gueltigAb") {
    return "Bitte das Datum ausfüllen: Seit wann läuft der beschriebene Ablauf so?";
  }
  if (question.id === "A04" && field.key === "keineRueckdatierungBestaetigt") {
    return `Bitte die Bestätigung ankreuzen: ${label}`;
  }
  if (field.type === "boolean") return `Bitte die Bestätigung ankreuzen: ${label}`;
  if (field.type === "date") return `Bitte das Datum ausfüllen: ${label}`;
  if (field.type === "enum" || field.type === "multi" || field.type === "multi_or_text") {
    return `Bitte auswählen: ${label}`;
  }
  return `Bitte ausfüllen: ${label}`;
}

function fieldIssue(question: CatalogQuestion, field: CatalogField): CatalogIssue {
  const anchor = `angabe-${question.id}-${field.key}`;
  const focusId = choiceField(field) ? anchor : `${question.id}-${field.key}`;
  return catalogIssue(question.id, field.key, missingFieldMessage(question, field), focusId);
}

function missingStatusMessage(question: CatalogQuestion): string {
  if (question.id === "A03") {
    return "Bitte für Kasse, Shop, Lager, Lohn und Plattformen jeweils angeben, ob es das gibt.";
  }
  if (question.id === "H04") {
    return "Bitte angeben, ob eine Wiederherstellung oder ein Export geprüft wurde.";
  }
  if (question.id === "B05") return "Bitte angeben, ob Systeme bei einem Anbieter liegen.";
  if (question.id === "F05") return "Bitte angeben, ob eine Kanzlei beteiligt ist.";
  if (question.id === "A04") {
    return "Bitte den Stand wählen: ob der Ablauf heute so läuft, künftig so laufen soll oder noch zu klären ist. Datum und die Bestätigung „Verstanden…“ sind erst Pflicht, wenn der Ablauf als heutige oder künftige Praxis gilt.";
  }
  return "Bitte angeben, ob das heute so läuft, künftig so laufen soll oder noch zu klären ist.";
}

function extraFieldIssues(id: string, entry: CatalogQuestionState): CatalogIssue[] {
  const values = entry.values ?? {};
  const issues: CatalogIssue[] = [];
  if (id === "A01" && (entry.status === "bestaetigt" || entry.status === "geplant")) {
    if (asText(values.rechtsform) === RECHTSFORM_FREITEXT && !asText(values.rechtsformFreitext)) {
      issues.push(
        catalogIssue(
          "A01",
          "rechtsformFreitext",
          "Bitte die Rechtsform kurz benennen.",
          "a01-rechtsform-frei",
        ),
      );
    }
    if (asList(values.branchen).includes(TAETIGKEIT_FREITEXT) && !asText(values.branchenFreitext)) {
      issues.push(
        catalogIssue(
          "A01",
          "branchenFreitext",
          "Bitte die sonstige Tätigkeit kurz benennen.",
          "a01-taetigkeit-frei",
        ),
      );
    }
  }
  if (id === "A02" && entry.status && entry.status !== "nicht_zutreffend") {
    const excluded = asList(values.ausgeschlossen);
    const shopOut = excluded.includes("Shop");
    const anyOut = excluded.length > 0 || Boolean(asText(values.ausgeschlossenSonstiges));
    const where = asText(values.ausgeschlossenWo);
    if (shopOut && !where) {
      issues.push(
        catalogIssue(
          "A02",
          "ausgeschlossenWo",
          "Bitte angeben, wo der Shop dokumentiert ist. Ausgeschlossen heißt nicht, dass der Vorgang undokumentiert bleibt.",
          "a02-wo",
        ),
      );
    } else if (anyOut && !where && (entry.status === "bestaetigt" || entry.status === "geplant")) {
      issues.push(
        catalogIssue(
          "A02",
          "ausgeschlossenWo",
          "Bitte angeben, wo die ausgenommenen Vorgänge dokumentiert sind.",
          "a02-wo",
        ),
      );
    }
  }
  return issues;
}

/**
 * A04-Datum ist eine Tatsachenangabe: ohne Übernahme bleibt der offene Punkt,
 * die Lückenprüfung blockiert nicht. I05 wird beim Abschluss gesetzt, solange
 * das Feld nicht bewusst geleert wurde.
 */
function dateIssueSkipped(
  question: CatalogQuestion,
  field: CatalogField,
  entry: CatalogQuestionState,
): boolean {
  if (question.id === "A04" && field.key === "gueltigAb") return true;
  if (question.id === "I05" && field.key === "gueltigAb") {
    return !entry.cleared?.includes(field.key);
  }
  return false;
}

function questionIssues(
  question: CatalogQuestion,
  entry: CatalogQuestionState | undefined,
  answers: IntakeAnswers,
): CatalogIssue[] {
  const values = entry?.values ?? {};
  if (!entry?.status) {
    if (question.statusOptional) return [];
    if (question.id === "A03") {
      const missing = question.fields
        .filter((field) => !fieldReady(field, values[field.key]))
        .map((field) => fieldIssue(question, field));
      if (missing.length) return missing;
    }
    const showChips = statusChoiceVisible(question.id, values);
    return [
      catalogIssue(
        question.id,
        "status",
        missingStatusMessage(question),
        showChips ? `${question.id}-status` : `angabe-${question.id}`,
      ),
    ];
  }
  if (
    storedEntfaelltStatus(entry.status) &&
    !asText(entry.reason) &&
    !entfaelltReasonOptional(question.id, question.allowEntfaellt)
  ) {
    return [catalogIssue(question.id, "block", "Bitte kurz sagen, warum das entfällt.")];
  }
  const issues: CatalogIssue[] = [];
  const requireFields =
    entry.status === "bestaetigt" || (entry.status === "geplant" && !question.fieldsOnlyWhenToday);
  if (entry.status === "bestaetigt" || entry.status === "geplant") {
    for (const field of question.fields) {
      if (!valueContainsFiktiv(values[field.key])) continue;
      issues.push(
        catalogIssue(question.id, field.key, FIKTIV_FIELD_MESSAGE, `${question.id}-${field.key}`),
      );
    }
  }
  const pendingSuggestions =
    entry.status === "bestaetigt"
      ? orderSuggestionKeys(
          question.fields.map((field) => field.key),
          unconfirmedSuggestionKeys(
            entry,
            question.fields.map((field) => field.key),
          ),
        )
      : [];
  if (pendingSuggestions.length) {
    const labels = pendingSuggestions.map((key) => {
      const field = question.fields.find((item) => item.key === key);
      return fieldLabel(question.id, key, field?.label);
    });
    const first = pendingSuggestions[0] ?? "vorschlag";
    issues.push(
      catalogIssue(question.id, first, vorschlagRueckfrageText(labels), `${question.id}-${first}`),
    );
  }
  if (requireFields) {
    const state = catalogState(answers);
    const channels = asList(valuesOf(state, "C01").kanaele);
    const scope = asList(valuesOf(state, "A02").belegartenScope);
    const p1 = p1FieldIssue(question.id, entry.status, values, channels, scope);
    const keineKontrolle = isControlQuestionId(question.id) && isKeineKontrolleValues(values);
    if (p1.cards.length) {
      for (const card of p1.cards) {
        const anchor = `card-${question.id}-${card.cardIndex}`;
        issues.push({
          ...catalogIssue(question.id, `card-${card.cardIndex}`, card.message, anchor),
          anchor,
          missing: card.missing,
        });
      }
    } else if (p1.message) {
      issues.push(catalogIssue(question.id, "block", p1.message));
    } else if (!keineKontrolle && !onlyUntouchedSuggestions(question.id, values, channels, scope)) {
      for (const field of question.fields) {
        if (pendingSuggestions.includes(field.key)) continue;
        if (dateIssueSkipped(question, field, entry)) continue;
        if (!fieldReady(field, values[field.key])) issues.push(fieldIssue(question, field));
      }
    }
  }
  issues.push(...extraFieldIssues(question.id, entry));
  return issues;
}

function betriebsCheckIssues(answers: IntakeAnswers): CatalogIssue[] {
  const check = modulZustand(answers).check;
  return CHECK_FRAGEN.filter((frage) => {
    const value = check[frage.key];
    return value !== "ja" && value !== "nein" && value !== "unbekannt";
  }).map((frage) => {
    const anchor = `check-${frage.key}`;
    return { ...catalogIssue("betriebs-check", frage.key, `Bitte für „${frage.label}“ ja, nein oder weiß ich nicht angeben.`, anchor), anchor };
  });
}

function modulUebersichtIssues(answers: IntakeAnswers): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  for (const modul of MODULE) {
    const message = modulStatusError(answers, modul.id);
    if (!message) continue;
    const anchor = `modul-${modul.id}`;
    issues.push({
      ...catalogIssue(modul.id, "status", message, `modul-${modul.id}-status`),
      anchor,
    });
  }
  if (!issues.length && !toolModules(answers).length) {
    const anchor = "modul-uebersicht";
    issues.push({
      ...catalogIssue(
        "module",
        "block",
        "Mindestens ein Modul muss den Status „Im Tool beschreiben“ haben (Kernmodule sind immer aktiv).",
        anchor,
      ),
      anchor,
    });
  }
  return issues;
}

function dedupeCatalogIssues(issues: CatalogIssue[]): CatalogIssue[] {
  const seen = new Set<string>();
  const out: CatalogIssue[] = [];
  for (const issue of issues) {
    const key = `${issue.questionId}:${issue.fieldKey}:${issue.anchor}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(issue);
  }
  return out;
}

/** Free-text overflows on this step. Empty when the step does not apply. */
export function freitextIssuesForStep(
  stepIndex: number,
  answers: IntakeAnswers,
): CatalogIssue[] {
  const step = CATALOG_STEPS[stepIndex];
  if (!step || !catalogStepApplies(step, answers)) return [];
  const questionIds = new Set(step.questions.map((question) => question.id));
  const seen = new Set<string>();
  const issues: CatalogIssue[] = [];
  for (const hit of freitextOverflows(answers)) {
    const onQuestion = questionIds.has(hit.questionId);
    const onStamm = step.id === BETRIEBS_CHECK_STEP_ID && hit.questionId === "stammdaten";
    const onModul =
      step.id === MODUL_UEBERSICHT_STEP_ID && /^m\d{2}$/.test(hit.questionId);
    if (!onQuestion && !onStamm && !onModul) continue;
    const key = `${hit.questionId}:${hit.fieldKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const anchor = onStamm
      ? `stamm-${hit.fieldKey}`
      : onModul
        ? `modul-${hit.questionId}-${hit.fieldKey}`
        : `angabe-${hit.questionId}-${hit.fieldKey}`;
    const focusId = onStamm
      ? `stamm-${hit.fieldKey}`
      : onModul
        ? `modul-${hit.questionId}-${hit.fieldKey}`
        : `${hit.questionId}-${hit.fieldKey}`;
    issues.push({
      ...catalogIssue(hit.questionId, hit.fieldKey, hit.message, focusId),
      anchor,
    });
  }
  return issues;
}

/** First step that still has a free-text overflow, for the submit guard. */
export function firstFreitextIssue(
  answers: IntakeAnswers,
): { step: number; issue: CatalogIssue } | null {
  for (let index = 0; index < CATALOG_STEPS.length; index += 1) {
    const issue = freitextIssuesForStep(index, answers)[0];
    if (issue) return { step: index, issue };
  }
  const leftover = freitextOverflows(answers)[0];
  if (!leftover) return null;
  return {
    step: 0,
    issue: catalogIssue(leftover.questionId, leftover.fieldKey, leftover.message),
  };
}

/**
 * Length messages stay visible while typing. Other gaps appear after Weiter.
 */
export function intakeFormIssues(
  stepIndex: number,
  answers: IntakeAnswers,
  showGaps: boolean,
): CatalogIssue[] {
  const lengthIssues = freitextIssuesForStep(stepIndex, answers);
  if (!showGaps) return lengthIssues;
  const rest = catalogStepIssues(stepIndex, answers).filter(
    (issue) => issue.message !== FREITEXT_LIMIT_MESSAGE,
  );
  return dedupeCatalogIssues([...lengthIssues, ...rest]);
}

/** Every open control on this step, in page order. Empty when the step can continue. */
export function catalogStepIssues(stepIndex: number, answers: IntakeAnswers): CatalogIssue[] {
  const step = CATALOG_STEPS[stepIndex];
  if (!step || !catalogStepApplies(step, answers)) return [];
  const lengthIssues = freitextIssuesForStep(stepIndex, answers);
  if (step.id === BETRIEBS_CHECK_STEP_ID) {
    return dedupeCatalogIssues([...lengthIssues, ...betriebsCheckIssues(answers)]);
  }
  if (step.id === MODUL_UEBERSICHT_STEP_ID) {
    return dedupeCatalogIssues([...lengthIssues, ...modulUebersichtIssues(answers)]);
  }
  const state = catalogState(answers);
  const issues: CatalogIssue[] = [];
  for (const question of visibleCatalogQuestions(stepIndex, answers)) {
    issues.push(...questionIssues(question, state[question.id], answers));
  }
  return summariseRepeatedStatusIssues(dedupeCatalogIssues([...lengthIssues, ...issues]));
}

function summariseRepeatedStatusIssues(issues: CatalogIssue[]): CatalogIssue[] {
  const hits = issues.filter(
    (issue) => issue.message === STATUS_MISSING_MESSAGE && issue.fieldKey === "status",
  );
  if (hits.length < 2) return issues;
  const rest = issues.filter(
    (issue) => !(issue.message === STATUS_MISSING_MESSAGE && issue.fieldKey === "status"),
  );
  const first = hits[0];
  if (!first) return issues;
  return [
    ...rest,
    {
      questionId: "modul",
      fieldKey: "status",
      anchor: first.anchor,
      focusId: first.focusId,
      message: statusMissingSummary(hits.length),
    },
  ];
}

export function catalogStepError(stepIndex: number, answers: IntakeAnswers): string {
  return catalogStepIssues(stepIndex, answers)[0]?.message ?? "";
}

function touch(
  answers: IntakeAnswers,
  id: string,
  patch: CatalogQuestionState,
): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  return {
    ...answers,
    katalog: {
      ...catalogState(answers),
      [id]: {
        ...current,
        ...patch,
        values: patch.values ?? current.values ?? {},
      },
    },
  };
}

export function setCatalogStatus(
  answers: IntakeAnswers,
  id: string,
  status: CatalogStatus,
): IntakeAnswers {
  return touch(answers, id, { status });
}

export function setCatalogReason(answers: IntakeAnswers, id: string, reason: string): IntakeAnswers {
  return touch(answers, id, { reason });
}

export function setCatalogMeta(
  answers: IntakeAnswers,
  id: string,
  meta: { responsible?: string; date?: string },
): IntakeAnswers {
  return touch(answers, id, meta);
}

/**
 * Emptying a field that held a value is a deliberate clear. The key is stored
 * on the catalog entry and survives the draft. A later non-empty value lifts it.
 * A frozen one- or two-character prefix is not a clear.
 */
function clearedAfterEdit(
  existing: string[] | undefined,
  edits: Array<{ key: string; previous: unknown; nextValue: unknown }>,
): string[] | undefined {
  const cleared = new Set(existing ?? []);
  for (const edit of edits) {
    if (valueEmpty(edit.nextValue)) {
      if (!valueEmpty(edit.previous)) cleared.add(edit.key);
    } else {
      cleared.delete(edit.key);
    }
  }
  return cleared.size ? [...cleared] : undefined;
}

function withClearedPatch(
  current: CatalogQuestionState,
  cleared: string[] | undefined,
  values: Record<string, unknown>,
): CatalogQuestionState {
  const patch: CatalogQuestionState = { values };
  if ((current.cleared?.length ?? 0) > 0 || (cleared?.length ?? 0) > 0) patch.cleared = cleared;
  return patch;
}

export function setCatalogValue(
  answers: IntakeAnswers,
  id: string,
  key: string,
  value: unknown,
): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const cleared = clearedAfterEdit(current.cleared, [
    { key, previous: current.values?.[key], nextValue: value },
  ]);
  return touch(answers, id, {
    ...withClearedPatch(current, cleared, { ...(current.values ?? {}), [key]: value }),
    vorschlagOk: vorschlagOkAfterValueEdit(current, key, value),
    vorschlagRueckfrage: rueckfrageWithout(current.vorschlagRueckfrage, key),
  });
}

/** Marks a field as deliberately emptied, even if it never held a stored value. */
export function markCatalogFieldCleared(
  answers: IntakeAnswers,
  id: string,
  key: string,
): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const values = { ...(current.values ?? {}), [key]: "" };
  const cleared = [...new Set([...(current.cleared ?? []), key])];
  return touch(answers, id, {
    ...withClearedPatch(current, cleared, values),
    vorschlagOk: vorschlagOkAfterValueEdit(current, key, ""),
    vorschlagRueckfrage: rueckfrageWithout(current.vorschlagRueckfrage, key),
  });
}

function rueckfrageWithout(current: string[] | undefined, key: string): string[] | undefined {
  if (!Array.isArray(current)) return undefined;
  const next = current.filter((item) => item !== key);
  return next.length ? next : undefined;
}

export function confirmVorschlag(answers: IntakeAnswers, id: string): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const keys = Object.keys(current.vorschlag ?? {}).filter((key) =>
    sameSuggestion(current.vorschlag?.[key], current.values?.[key]),
  );
  return touch(setCatalogStatus(answers, id, "bestaetigt"), id, {
    vorschlagOk: keys,
    vorschlagRueckfrage: undefined,
  });
}

export function askVorschlag(
  answers: IntakeAnswers,
  id: string,
  fieldKeys?: readonly string[],
): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const keys = unconfirmedSuggestionKeys(current, fieldKeys);
  if (!keys.length) return answers;
  return touch(answers, id, { vorschlagRueckfrage: keys });
}

export function dismissVorschlag(answers: IntakeAnswers, id: string): IntakeAnswers {
  return touch(answers, id, { vorschlagRueckfrage: undefined });
}

export function setVorschlagFieldOk(
  answers: IntakeAnswers,
  id: string,
  key: string,
  confirmed: boolean,
): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const keys = new Set(current.vorschlagOk ?? []);
  if (confirmed) keys.add(key);
  else keys.delete(key);
  const vorschlagOk = [...keys];
  return touch(answers, id, {
    vorschlagOk: vorschlagOk.length ? vorschlagOk : undefined,
    vorschlagRueckfrage: rueckfrageWithout(current.vorschlagRueckfrage, key),
  });
}

export function setVorschlagOk(answers: IntakeAnswers, id: string, confirmed: boolean): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const keys = confirmed
    ? Object.keys(current.vorschlag ?? {}).filter((key) => sameSuggestion(current.vorschlag?.[key], current.values?.[key]))
    : [];
  return touch(answers, id, { vorschlagOk: keys.length ? keys : undefined, vorschlagRueckfrage: undefined });
}

/** Steuerkanzlei aus Stammdaten, F05 und der Zeile in UO03 nehmen. */
export function removeKanzleiEintrag(answers: IntakeAnswers): IntakeAnswers {
  let next: IntakeAnswers = { ...answers, steuerberater: "" };
  next = setStammdaten(next, { kanzlei: "" });
  next = setCatalogValue(next, "F05", "kanzleiName", "");
  const duties = asText(next.katalog?.UO03?.values?.zustaendigkeiten);
  if (!duties) return next;
  const kept = duties
    .split("\n")
    .filter((line) => !/^Steuerkanzlei:\s*\S/.test(line.trim()))
    .join("\n")
    .trim();
  return setCatalogValue(next, "UO03", "zustaendigkeiten", kept);
}

export function setCatalogValues(
  answers: IntakeAnswers,
  id: string,
  values: Record<string, unknown>,
): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const cleared = clearedAfterEdit(
    current.cleared,
    Object.entries(values).map(([key, nextValue]) => ({
      key,
      previous: current.values?.[key],
      nextValue,
    })),
  );
  return touch(answers, id, withClearedPatch(current, cleared, { ...(current.values ?? {}), ...values }));
}

export function clearCatalogStatus(answers: IntakeAnswers, id: string): IntakeAnswers {
  const current = catalogState(answers)[id] ?? {};
  const nextEntry: CatalogQuestionState = { values: current.values ?? {} };
  if (current.responsible) nextEntry.responsible = current.responsible;
  if (current.date) nextEntry.date = current.date;
  if (current.cleared?.length) nextEntry.cleared = current.cleared;
  if (current.vorschlag) nextEntry.vorschlag = current.vorschlag;
  if (current.vorschlagOk?.length) nextEntry.vorschlagOk = current.vorschlagOk;
  if (current.vorschlagQuelle) nextEntry.vorschlagQuelle = current.vorschlagQuelle;
  return {
    ...answers,
    katalog: { ...catalogState(answers), [id]: nextEntry },
  };
}

/** Writes a status that follows from the factual answer. Leaves chosen process statuses untouched. */
export function applyDerivedStatus(answers: IntakeAnswers, id: string): IntakeAnswers {
  const values = catalogState(answers)[id]?.values ?? {};
  const derived = derivedCatalogStatus(id, values);
  if (!derived) return answers;
  let next = setCatalogStatus(answers, id, derived);
  next = setCatalogReason(next, id, derived === "nicht_zutreffend" ? derivedReason(id) : "");
  return next;
}

function live(state: CatalogState, id: string): boolean {
  return state[id]?.status === "bestaetigt";
}

function completeControls(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.filter(
    (row) => asText(row.name) && asText(row.turnus) && asText(row.wer) && asText(row.nachweis),
  );
}

/**
 * Catalog statuses win. Only `bestaetigt` becomes a lived generator field.
 * `geplant`, `unbekannt` and `nicht_zutreffend` do not. A04/I05 dates never
 * become the document's Gültig-ab. I04 never confirms the cover.
 */
export function projectCatalogAnswers(answers: IntakeAnswers): IntakeAnswers {
  const state = catalogState(answers);
  const next = emptyAnswers();
  if (answers.bereich) next.bereich = answers.bereich;
  if (answers.module) next.module = answers.module;
  if (live(state, "A01")) {
    const values = valuesOf(state, "A01");
    next.branchen = projectedBranchen(values);
    next.rechtsform = projectedRechtsform(values);
    next.mitarbeitende = asText(values.mitarbeitende);
    next.gf = asText(values.gf);
    next.standort = asText(values.standort);
  }
  if (live(state, "A02")) {
    const values = valuesOf(state, "A02");
    const scope = asList(values.belegartenScope);
    const excluded = [...asList(values.ausgeschlossen), asText(values.ausgeschlossenSonstiges)].filter(Boolean);
    const where = asText(values.ausgeschlossenWo);
    next.geltungBelegarten = scope.join(", ");
    next.geltungAusschluss = excluded.length
      ? `${excluded.join(", ")}${where ? ` (dokumentiert in: ${where})` : ""}`
      : "";
    next.geltung = [
      scope.length ? `Belegarten: ${scope.join(", ")}` : "",
      excluded.length
        ? `Ausschlüsse: ${excluded.join(", ")}${where ? ` (dokumentiert in: ${where})` : ""}`
        : "",
    ]
      .filter(Boolean)
      .join(". ");
  }
  if (live(state, "A03")) {
    const values = valuesOf(state, "A03");
    const labels: Record<string, string> = {
      kasse: "Kasse",
      shop: "Shop",
      lager: "Lager",
      lohn: "Lohn",
      plattformen: "Plattformen",
    };
    const ja = Object.keys(labels).filter((key) => values[key] === "ja").map((key) => labels[key]);
    const allNein = Object.keys(labels).every((key) => values[key] === "nein");
    next.vorsysteme = ja.length ? ja.join(", ") : allNein ? "Keine weiteren" : "";
    const hint = asText(values.hinweis);
    if (hint && next.vorsysteme) next.vorsysteme = `${next.vorsysteme}. ${hint}`;
  }
  if (live(state, "A01")) {
    const lines = describedActivityLines(valuesOf(state, "A01"));
    if (lines.length) {
      const base = next.vorsysteme === "Keine weiteren" ? "" : next.vorsysteme;
      next.vorsysteme = [base, ...lines].filter(Boolean).join(". ");
    }
  }
  if (live(state, "A04") && valuesOf(state, "A04").keineRueckdatierungBestaetigt === true) {
    next.seitWann = formatCatalogDate(valuesOf(state, "A04").gueltigAb);
  }
  if (live(state, "B01")) {
    const values = valuesOf(state, "B01");
    const systems = asRows(values.systeme);
    next.fibu = systems
      .filter((row) => asText(row.typ) === "fibu")
      .map((row) => asText(row.name))
      .filter(Boolean);
    const rest = systems
      .filter((row) => asText(row.typ) !== "fibu")
      .map((row) => [asText(row.name), asText(row.funktion)].filter(Boolean).join(" — "))
      .filter(Boolean);
    next.weitereSysteme = [...rest, asText(values.weitereFreitext)].filter(Boolean).join("; ");
    next.hosting = asText(values.hosting);
    next.it = asText(values.it);
    next.systeme = systems.map((row) => ({
      name: asText(row.name),
      funktion: [asText(row.funktion), systemCardDetail(row)].filter(Boolean).join(" — "),
    }));
  }
  if (live(state, "B04")) {
    const rows = asRows(valuesOf(state, "B04").originalJeWeg).filter(
      (row) => asText(row.belegweg) && asText(row.originalBeschreibung),
    );
    next.originalErhalt = rows
      .map((row) => `${asText(row.belegweg)}: ${asText(row.originalBeschreibung)}`)
      .join("; ");
    next.originalJeWeg = rows.map((row) => ({
      weg: asText(row.belegweg),
      original: asText(row.originalBeschreibung),
    }));
  }
  if (live(state, "B05")) {
    next.anbieterUnterlagen = asRows(valuesOf(state, "B05").externeSysteme)
      .filter((row) => asText(row.name))
      .map((row) => providerDocLine(row))
      .join("; ");
  }
  if (live(state, "C01")) {
    next.eingangsbelege = kanaeleOf(state);
  }
  if (live(state, "C02")) {
    const values = valuesOf(state, "C02");
    next.postfach = asText(values.postfachOderPortal);
    next.sichtungWer = asText(values.wer);
    next.sichtungTurnus = asText(values.turnus);
    next.sichtung = [next.postfach, next.sichtungWer, next.sichtungTurnus].filter(Boolean).join(", ");
    const ausnahmen = channelExceptionPhrases(values);
    if (ausnahmen.length) next.sichtung = [next.sichtung, ...ausnahmen].filter(Boolean).join(". ");
  }
  if (live(state, "C03")) {
    next.papierannahme = asText(valuesOf(state, "C03").schritte);
  }
  if (live(state, "D01")) {
    const values = valuesOf(state, "D01");
    const zweck = asText(values.scanZweck);
    next.scanZweck =
      zweck === "nein" ? "nein, kein Scan" : zweck === "ersetzend" ? "ersetzendes Scannen" : zweck;
    const eingang = asText(values.eingang);
    if (eingang) next.papierannahme = [next.papierannahme, eingang].filter(Boolean).join(". ");
    const original = asText(values.originalVerbleib);
    if (original) next.papierlager = original;
    const scanDetail = [asText(values.scanZeitpunkt), asText(values.vollstaendigkeit), asText(values.verantwortlich)]
      .filter(Boolean)
      .join(". ");
    if (scanDetail) next.scanAufbewahrung = scanDetail;
  }
  if (live(state, "E01")) {
    next.formate = formateOf(state);
  }
  if (live(state, "E02")) {
    const values = valuesOf(state, "E02");
    const validierung = asText(values.validierung);
    const ablauf = asText(values.ablauf);
    if (validierung === "ja_bestaetigt") {
      next.validierung = "ja";
      next.erechnungVerfahren = [ablauf, "Technische Validierung: ja."].filter(Boolean).join(" ");
    } else if (validierung === "nein") {
      next.validierung = "nein";
      next.erechnungVerfahren = [ablauf, "Technische Validierung: nein."].filter(Boolean).join(" ");
    }
  }
  if (live(state, "E03")) {
    const values = valuesOf(state, "E03");
    next.pruefrolle = asText(values.pruefer);
    next.pruefkriterien = asText(values.kriterien);
    next.sachlichePruefung = [next.pruefkriterien, next.pruefrolle].filter(Boolean).join(" — ");
  }
  if (live(state, "E05")) {
    const values = valuesOf(state, "E05");
    next.ausgangsrechnungen = asList(values.systeme);
    const who = asText(values.wer);
    const numbers = asText(values.nummernvergabe);
    const outgoing = [
      who,
      numbers,
      asText(values.freigabe) && `Freigabe: ${asText(values.freigabe)}`,
      asText(values.versand) && `Versand: ${asText(values.versand)}`,
      asText(values.storno) && `Korrektur: ${asText(values.storno)}`,
    ].filter(Boolean);
    if (outgoing.length) {
      next.fassungsrahmen = [next.fassungsrahmen, ...outgoing].filter(Boolean).join(". ");
    }
  }
  if (live(state, "F01")) {
    const values = valuesOf(state, "F01");
    next.rollePruefen = asText(values.sachlich);
    next.rolleFreigeben = asText(values.freigabe);
    next.rolleBuchen = asText(values.buchung);
    next.buchhaltung = asText(values.buchhaltung) || next.rolleBuchen;
    if (next.rollePruefen || next.rolleFreigeben || next.rolleBuchen) {
      next.rollen = `Prüfen: ${next.rollePruefen}. Freigeben: ${next.rolleFreigeben}. Buchen: ${next.rolleBuchen}.`;
    }
  }
  if (live(state, "F02")) {
    next.belegId = asText(valuesOf(state, "F02").belegIdBeschreibung);
  }
  if (live(state, "F05")) {
    const values = valuesOf(state, "F05");
    if (asText(values.nachweisVorhanden) === "ja" && asText(values.kanzleiName) && asText(values.leistungsumfang)) {
      next.steuerberater = `${asText(values.kanzleiName)}: ${asText(values.leistungsumfang)}`;
    }
  }
  if (live(state, "G01")) {
    const channels = asList(valuesOf(state, "C01").kanaele);
    const scope = asList(valuesOf(state, "A02").belegartenScope);
    const values = withoutUntouchedSuggestions("G01", valuesOf(state, "G01"), channels, scope);
    const rows = asRows(values.ablageJeArt).filter((row) => asText(row.art) || asText(row.ort));
    next.archiv = rows.length
      ? rows
          .map((row) =>
            [asText(row.art), asText(row.ort), asText(row.suche) && `Suche: ${asText(row.suche)}`]
              .filter(Boolean)
              .join(", "),
          )
          .join("; ")
      : [asText(values.ablage), asText(values.ordnung)].filter(Boolean).join(" — ");
  }
  if (live(state, "G02")) {
    const values = valuesOf(state, "G02");
    const rows = asRows(values.zugriffRollen).filter((row) => asList(row.rechte).length);
    next.zugriff = rows.length
      ? rows.map((row) => `${asText(row.rolle)}: ${asList(row.rechte).join(", ")}`).join(". ")
      : asText(values.zugriffKurz);
  }
  if (live(state, "G05")) {
    const values = valuesOf(state, "G05");
    next.loeschfreigabe = [asText(values.rolleFristen), asText(values.verfahren)].filter(Boolean).join(". ");
  }
  if (live(state, "G06")) {
    const values = valuesOf(state, "G06");
    next.backup = asList(values.backupArten).length ? asList(values.backupArten) : asText(values.backupArten) ? [asText(values.backupArten)] : [];
    const tested = asText(values.wiederherstellungGetestet);
    if (tested === "ja" || tested === "nein" || tested === "unbekannt") next.backupGetestet = tested;
    if (tested === "ja") next.wiederherstellungstest = asText(values.letztesTestdatum);
  }
  if (live(state, "H01")) {
    const values = valuesOf(state, "H01");
    if (isKeineKontrolleValues(values)) {
      next.kontrollen = KEINE_KONTROLLE_SATZ;
      next.kontrollenListe = [];
    } else {
      const rows = completeControls(asRows(values.kontrollen));
      next.kontrollen = rows
        .map((row) => `| ${asText(row.name)} | ${asText(row.turnus)} | ${asText(row.wer)} | ${asText(row.nachweis)} |`)
        .join("\n");
      next.kontrollenListe = rows.map((row) => ({
        was: asText(row.name),
        turnus: asText(row.turnus),
        wer: asText(row.wer),
        nachweis: asText(row.nachweis),
      }));
    }
  }
  if (live(state, "H04") && asText(valuesOf(state, "H04").status) === "bestaetigt") {
    const values = valuesOf(state, "H04");
    const line = [asText(values.datum), asText(values.ergebnis)].filter(Boolean).join(": ");
    if (line) {
      next.wiederherstellungstest = [next.wiederherstellungstest, line].filter(Boolean).join(". ");
    }
  }
  if (live(state, "I01")) {
    const values = valuesOf(state, "I01");
    next.dokumentenpflege = [asText(values.pfleger), asText(values.ausloeser)].filter(Boolean).join(". ");
  }
  if (live(state, "I02")) {
    next.anlagenliste = asRows(valuesOf(state, "I02").anlagen)
      .filter((row) => asText(row.name))
      .map((row) => `${asText(row.name)} (${optionLabel("status", asText(row.status))})`)
      .join("; ");
  }
  if (live(state, "I04")) {
    next.bestaetigungName = asText(valuesOf(state, "I04").name);
    next.bestaetigungDatum = formatCatalogDate(valuesOf(state, "I04").datum);
  }
  if (live(state, "I05")) {
    const values = valuesOf(state, "I05");
    const frame = [formatCatalogDate(values.gueltigAb), asText(values.speicherortHistorie)].filter(Boolean).join(" — ");
    next.fassungsrahmen = [frame, next.fassungsrahmen].filter(Boolean).join(". ");
  }
  return next;
}

function bereichOpenText(id: string): { priority: "hoch" | "mittel" | "niedrig"; text: string; chapter: string } | undefined {
  const hit = bereichQuestion(id);
  if (!hit) return undefined;
  return {
    priority: hit.question.priority ?? "mittel",
    text: hit.question.open,
    chapter: bereichChapterId(hit.bereich.id),
  };
}

function modulOpenText(id: string): { priority: "hoch" | "mittel" | "niedrig"; text: string; chapter: string } | undefined {
  const hit = modulQuestion(id);
  if (!hit) return undefined;
  return {
    priority: hit.question.priority ?? "mittel",
    text: hit.question.open,
    chapter: `modul-${hit.modul.id}`,
  };
}

/** Fristenliste fehlt oder ist verneint: offener Punkt, Rolle aus G05, sonst AF03. */
function fristenlistePunkt(state: CatalogState): CatalogOpenPoint | null {
  if (state.AF01?.status !== "bestaetigt") return null;
  const liste = asText(valuesOf(state, "AF01").liste).trim().toLowerCase();
  if (liste === "ja") return null;
  const g05 =
    state.G05?.status === "bestaetigt" ? asText(valuesOf(state, "G05").rolleFristen).trim() : "";
  const af03 = state.AF03?.status === "bestaetigt" ? asText(valuesOf(state, "AF03").wer).trim() : "";
  return {
    id: "op-af01-liste",
    priority: "mittel",
    text: "Fristenliste je Unterlagenart anlegen und im Archiv kennzeichnen (Modul 16).",
    chapter: "modul-m16",
    suppress: [],
    responsibility: g05 || af03 || undefined,
  };
}

function withKlaerNotiz(point: CatalogOpenPoint, note: string): CatalogOpenPoint {
  const suffix = klaerNotizSuffix(note);
  if (!suffix || point.text.includes(suffix)) return point;
  return { ...point, text: `${point.text}${suffix}` };
}

function noteBase(text: string): string {
  const mark = ` ${KLAER_NOTIZ_LABEL} `;
  const at = text.indexOf(mark);
  return at < 0 ? text : text.slice(0, at);
}

/** Gleicher Punkt (gleiche Id, gleicher Satz) nur einmal, die Fassung mit Notiz bleibt. */
function mergeCatalogPoints(points: CatalogOpenPoint[]): CatalogOpenPoint[] {
  const out: CatalogOpenPoint[] = [];
  const at = new Map<string, number>();
  const mark = ` ${KLAER_NOTIZ_LABEL} `;
  for (const point of points) {
    const index = at.get(point.id);
    if (index == null) {
      at.set(point.id, out.length);
      out.push(point);
      continue;
    }
    const prev = out[index];
    if (!prev || noteBase(prev.text) !== noteBase(point.text)) {
      out.push(point);
      continue;
    }
    if (!prev.text.includes(mark) && point.text.includes(mark)) out[index] = point;
  }
  return out;
}

function pointFor(id: string): CatalogOpenPoint {
  const meta = OPEN_TEXT[id] ?? modulOpenText(id) ?? bereichOpenText(id) ?? {
    priority: "mittel" as const,
    text: `${id} ist nicht angegeben.`,
    chapter: "14-offene-punkte",
  };
  return {
    id: id === "C02" ? "op-c02-sichtung" : id === "F05" ? "op-f05-kanzlei-umfang" : `op-${id.toLowerCase()}`,
    priority: meta.priority,
    text: meta.text,
    chapter: meta.chapter,
    suppress: SUPPRESS[id] ?? [],
  };
}

function unconfirmedValuePreview(
  question: CatalogQuestion,
  entry: CatalogState[string] | undefined,
  answers: IntakeAnswers,
): string {
  if (!entry?.values) return "";
  const bits = summaryBits(question, entry, answers);
  if (!bits.length) return "";
  const joined = bits.join(", ").replace(/\s+/g, " ").trim();
  if (!joined) return "";
  return joined.length > 110 ? `${joined.slice(0, 107).trimEnd()} …` : joined;
}

function withUnconfirmedValues(point: CatalogOpenPoint, preview: string): CatalogOpenPoint {
  if (!preview) return point;
  const base = point.text.trim();
  const replacement = `bereits angegeben (${preview}), noch nicht bestätigt.`;
  if (/,?\s+(ist|sind)\s+nicht\s+angegeben\.$/i.test(base)) {
    return {
      ...point,
      text: base.replace(/,?\s+(ist|sind)\s+nicht\s+angegeben\.$/i, `: ${replacement}`),
    };
  }
  if (/,?\s+(ist|sind)\s+nicht\s+als\s+gelebte\s+(?:Angabe|Praxis)\s+bestätigt\.$/i.test(base)) {
    return {
      ...point,
      text: base.replace(
        /,?\s+(ist|sind)\s+nicht\s+als\s+gelebte\s+(?:Angabe|Praxis)\s+bestätigt\.$/i,
        `: ${replacement}`,
      ),
    };
  }
  return {
    ...point,
    text: `${base} Bereits angegeben (${preview}), noch nicht bestätigt.`,
  };
}

function usesCatalogPoints(answers: IntakeAnswers): boolean {
  return hasCatalogAnswers(answers) || (isGesamt(answers) && Object.keys(answers.katalog ?? {}).length > 0);
}

export function catalogOpenPoints(answers: IntakeAnswers): CatalogOpenPoint[] {
  const points: CatalogOpenPoint[] = [];
  if (kanzleiWiderspruch(answers)) {
    points.push({
      id: "op-kanzlei-widerspruch",
      priority: "hoch",
      text: KANZLEI_WIDERSPRUCH_OFFEN,
      chapter: "modul-m01",
      suppress: [],
      source: "pruefhinweis",
    });
  }
  if (!usesCatalogPoints(answers)) return points;
  const state = catalogState(answers);
  const gesamt = isGesamt(answers);
  const suggestionChannels = asList(valuesOf(state, "C01").kanaele);
  const suggestionScope = asList(valuesOf(state, "A02").belegartenScope);
  const seenFragebogen = new Set<string>();

  for (const step of CATALOG_STEPS) {
    if (step.id === BETRIEBS_CHECK_STEP_ID || step.id === MODUL_UEBERSICHT_STEP_ID) continue;
    if (!catalogStepApplies(step, answers)) continue;
    for (const question of step.questions) {
      if (!catalogQuestionApplies(question, answers)) continue;
      if (question.id === "BU07" && kanzleiAbgelehnt(answers)) continue;
      const entry = state[question.id];
      const status = entry?.status;
      const fieldKeys = question.fields.map((field) => field.key);
      const alreadySeen = seenFragebogen.has(question.id);
      seenFragebogen.add(question.id);

      // 1. Questionnaire open items (1-to-1 with Web reviewOpenItems)
      if (!alreadySeen) {
        if (status === "unbekannt") {
          const base: CatalogOpenPoint = { ...pointFor(question.id), source: "fragebogen" };
          const hasSelectedSystems =
            question.id === "B01" && asRows(entry?.values?.systeme).length > 0;
          const preview = unconfirmedValuePreview(question, entry, answers);
          const note = klaerNotizText(question.fields, entry?.values);
          const point =
            hasSelectedSystems && preview
              ? withUnconfirmedValues(base, preview)
              : note
                ? withKlaerNotiz(base, note)
                : withUnconfirmedValues(base, preview);
          const existing = points.findIndex((item) => item.id === point.id);
          if (existing === -1) points.push(point);
          else if (points[existing].text !== point.text && points[existing].text === base.text) points[existing] = point;
        } else if (status === "geplant") {
          const point: CatalogOpenPoint = { ...pointFor(question.id), source: "fragebogen" };
          if (!points.some((item) => item.id === point.id)) points.push(point);
        } else {
          const answered = suggestionCountsAsAnswered(entry, fieldKeys);
          const unconfirmedOpen =
            !answered &&
            (gesamt ||
              status === "bestaetigt" ||
              (question.statusOptional &&
                (m01StatusOptional(question.id) ? m01NeedsOpenPoint(question.id, entry) : true)));
          const m01Gap =
            !unconfirmedOpen &&
            Boolean(question.statusOptional) &&
            m01NeedsOpenPoint(question.id, entry);
          if (unconfirmedOpen || m01Gap) {
            const preview = unconfirmedValuePreview(question, entry, answers);
            const point: CatalogOpenPoint = {
              ...withUnconfirmedValues(pointFor(question.id), preview),
              source: unconfirmedOpen ? "fragebogen" : "pruefhinweis",
            };
            if (!points.some((item) => item.id === point.id)) points.push(point);
          }
        }
      }

      // 2. Automated PDF cross-check / consistency notices (Prüfhinweise)
      if (status === "bestaetigt" && !isMusterSample(answers) && valueContainsFiktiv(entry?.values)) {
        const base = pointFor(question.id);
        if (!points.some((item) => item.id === `op-beispielwert-${question.id.toLowerCase()}`)) {
          points.push({
            id: `op-beispielwert-${question.id.toLowerCase()}`,
            priority: "hoch",
            text: BEISPIELWERT_OFFEN,
            chapter: base.chapter,
            suppress: [],
            source: "pruefhinweis",
          });
        }
      }
      if (question.id === "H01" && status !== "bestaetigt") {
        if (!points.some((point) => point.id === "op-h01")) {
          points.push({ ...pointFor("H01"), source: "pruefhinweis" });
        }
      }
      if (
        question.id === "H01" &&
        status === "bestaetigt" &&
        !isKeineKontrolleValues(valuesOf(state, "H01"))
      ) {
        const rows = completeControls(asRows(valuesOf(state, "H01").kontrollen));
        if (!rows.length) points.push({ ...pointFor("H01"), source: "pruefhinweis" });
      }
      if (
        status === "bestaetigt" &&
        isControlQuestionId(question.id) &&
        isKeineKontrolleValues(valuesOf(state, question.id))
      ) {
        const base = pointFor(question.id);
        points.push({
          ...base,
          id: `${base.id}-keine`,
          priority: "mittel",
          text: KEINE_KONTROLLE_SATZ,
          source: "pruefhinweis",
        });
      }
      if (
        question.id === "A03" &&
        status === "bestaetigt" &&
        ["kasse", "shop", "lager", "lohn", "plattformen"].some(
          (key) => valuesOf(state, "A03")[key] === "unbekannt",
        )
      ) {
        points.push({ ...pointFor("A03"), source: "pruefhinweis" });
      }
      if (question.id === "E02" && status === "bestaetigt" && asText(valuesOf(state, "E02").validierung) !== "ja_bestaetigt") {
        points.push({ ...pointFor("E02"), source: "pruefhinweis" });
      }
      if (
        question.id === "G06" &&
        status === "bestaetigt" &&
        asText(valuesOf(state, "G06").wiederherstellungGetestet) !== "ja" &&
        state.H04?.status !== "unbekannt" &&
        state.H04?.status !== "geplant"
      ) {
        points.push({
          id: "op-g06-test",
          priority: "hoch",
          text: "Ein Wiederherstellungstest ist nicht angegeben.",
          chapter: "10-berechtigungen-sicherung",
          suppress: ["op-backup-test"],
          source: "pruefhinweis",
        });
      }
      if (question.id === "H04" && status === "bestaetigt" && asText(valuesOf(state, "H04").status) !== "bestaetigt") {
        points.push({ ...pointFor("H04"), source: "pruefhinweis" });
      }
      if (question.id === "F05" && status === "bestaetigt" && asText(valuesOf(state, "F05").nachweisVorhanden) !== "ja") {
        points.push({ ...pointFor("F05"), source: "pruefhinweis" });
      }
      if (
        question.id === "A01" &&
        status &&
        status !== "nicht_zutreffend"
      ) {
        for (const gap of activityGaps(valuesOf(state, "A01"))) {
          points.push({
            id: gap.id,
            priority: "hoch",
            text: gap.text,
            chapter: "03-systeme-datenfluss",
            suppress: [],
            source: "pruefhinweis",
          });
        }
      }
      if (question.id === "I02" && status === "bestaetigt") {
        const missing = asRows(valuesOf(state, "I02").anlagen).some((row) => asText(row.status) === "offen");
        if (missing) {
          points.push({
            id: "op-i02-anlage",
            priority: "mittel",
            text: "Mindestens eine mitgeltende Unterlage muss noch ergänzt werden.",
            chapter: "13-mitgeltende-unterlagen",
            suppress: [],
            source: "pruefhinweis",
          });
        }
      }
      if (
        (question.id === "B04" || question.id === "G01") &&
        status === "bestaetigt" &&
        cardQuestionLacksFacts(question.id, valuesOf(state, question.id), suggestionChannels, suggestionScope)
      ) {
        points.push({ ...pointFor(question.id), source: "pruefhinweis" });
      }
      if (question.id === "AF01" && !points.some((point) => point.id === "op-af01-liste")) {
        const liste = fristenlistePunkt(state);
        if (liste) points.push({ ...liste, source: "pruefhinweis" });
      }
      if (question.id === "G02" && status === "bestaetigt" && asText(valuesOf(state, "G02").berechtigungslisteVorhanden) !== "ja") {
        points.push({
          id: "op-berechtigungsliste",
          priority: "mittel",
          text: "Eine Berechtigungsliste ist nicht angegeben.",
          chapter: "10-berechtigungen-sicherung",
          suppress: [],
          source: "pruefhinweis",
        });
      }
    }
  }
  if (gesamt) {
    for (const modul of MODULE) {
      const eintrag = effectiveModulStatus(answers, modul.id);
      if (eintrag.status === "offen") {
        points.push({
          id: `op-modul-${modul.id}`,
          priority: "hoch",
          text: nichtRelevantGrundFehlt(answers, modul.id)
            ? `Modul ${modul.nr} „${modul.titel}“ ist als „Nicht relevant“ markiert, aber ohne Grund. Bitte Begründung ergänzen.`
            : `Modul ${modul.nr} „${modul.titel}“ hat den Status „${MODUL_STATUS_LABEL.offen}“.`,
          chapter: `modul-${modul.id}`,
          suppress: [],
          source: "fragebogen",
        });
      }
      if (eintrag.status === "extern" && !eintrag.ref?.trim()) {
        points.push({
          id: `op-modul-ref-${modul.id}`,
          priority: "hoch",
          text: `Für Modul ${modul.nr} „${modul.titel}“ fehlt der Verweis auf die bestehende Dokumentation.`,
          chapter: `modul-${modul.id}`,
          suppress: [],
          source: "pruefhinweis",
        });
      }
    }
  }
  return mergeCatalogPoints(points);
}

export function catalogSuppressesRule(ruleId: string, answers: IntakeAnswers): boolean {
  if (!usesCatalogPoints(answers)) return false;
  const state = catalogState(answers);
  const gesamt = isGesamt(answers);
  for (const step of CATALOG_STEPS) {
    if (!catalogStepApplies(step, answers)) continue;
    for (const question of step.questions) {
      if (!catalogQuestionApplies(question, answers)) continue;
      const status = state[question.id]?.status;
      if (!status && !gesamt) continue;
      const point = pointFor(question.id);
      if (point.id === ruleId) return true;
      const suppress = [...(SUPPRESS[question.id] ?? [])];
      if (
        question.id === "G02" &&
        status === "bestaetigt" &&
        asText(valuesOf(state, "G02").berechtigungslisteVorhanden) !== "ja"
      ) {
        const index = suppress.indexOf("op-berechtigungsliste");
        if (index >= 0) suppress.splice(index, 1);
      }
      if (suppress.includes(ruleId)) return true;
    }
  }
  if (ruleId === "op-g06-test") {
    return catalogOpenPoints(answers).some((point) => point.id === "op-g06-test");
  }
  return false;
}

function mapChannels(channels: string[]): string[] {
  const mapped = new Set<string>();
  for (const channel of channels) {
    const value = channel.toLowerCase();
    if (value.includes("papier") || value.includes("post")) mapped.add(PAPER_CHANNEL);
    else if (value.includes("xrechnung") || value.includes("zugferd") || value.includes("e-rechnung") || value.includes("erechnung")) {
      mapped.add(EINVOICE_CHANNEL);
    } else if (value.includes("portal")) mapped.add("Portal");
    else if (value.includes("schnitt")) mapped.add("Schnittstelle");
    else if (value.includes("app") || value.includes("scan")) mapped.add("App");
    else if (value.includes("mail") || value.includes("pdf")) mapped.add("E-Mail-PDF");
  }
  return [...mapped];
}

/** Prefill catalog values from an old short intake. Does not mark them bestätigt. */
export function draftCatalogFromLegacy(answers: IntakeAnswers, company = ""): CatalogState {
  const systems = answers.fibu.map((name) => ({ name, funktion: "FiBu", typ: "fibu" }));
  return {
    A01: {
      values: {
        company,
        standort: answers.standort ?? "",
        branchen: answers.branchen,
        rechtsform: answers.rechtsform,
        mitarbeitende: answers.mitarbeitende,
        gf: answers.gf,
      },
    },
    B01: {
      values: {
        systeme: systems,
        weitereFreitext: answers.weitereSysteme,
        hosting: answers.hosting,
        it: answers.it === "nicht angegeben" ? "" : answers.it,
      },
    },
    C01: { values: { kanaele: mapChannels(answers.eingangsbelege) } },
    E01: { values: { formate: answers.formate ?? [] } },
    E05: { values: { systeme: asList(answers.ausgangsrechnungen) } },
    F01: { values: { buchhaltung: answers.buchhaltung } },
    F05: { values: { kanzleiName: answers.steuerberater } },
    G01: { values: { ablage: answers.archiv } },
    G02: { values: { zugriffKurz: answers.zugriff } },
    G06: { values: { backupArten: answers.backup.join(", ") } },
  };
}

export function withCatalogDraft(answers: IntakeAnswers, company = ""): IntakeAnswers {
  if (hasCatalogAnswers(answers) || Object.keys(catalogState(answers)).length > 0) return answers;
  return { ...answers, katalog: draftCatalogFromLegacy(answers, company) };
}

/** Firm master data already stored on the account. Only facts the user entered. */
export type FirmFacts = {
  name?: string;
  street?: string;
  zip?: string;
  city?: string;
  stnr?: string;
  ustId?: string;
  /**
   * Stripe Checkout billing address (`customer_details.address`).
   * Used for Standort only when street/zip/city are empty.
   */
  billingLine1?: string;
  billingPostalCode?: string;
  billingCity?: string;
};

export function firmAddressLine(firm?: FirmFacts): string {
  if (!firm) return "";
  const street = firm.street?.trim() ?? "";
  const place = [firm.zip?.trim(), firm.city?.trim()].filter(Boolean).join(" ");
  return [street, place].filter(Boolean).join(", ");
}

/** Raw billing parts. Formatting decides which pieces fit the Standort field. */
export type BillingAddressParts = {
  line1?: string | null;
  postalCode?: string | null;
  city?: string | null;
};

function billingSingleLine(value: string | null | undefined): string {
  if (value == null) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/[\r\n\u2028\u2029\u0000-\u001F\u007F]/.test(trimmed)) return "";
  return trimmed.replace(/\s+/g, " ");
}

/** Postal codes in the existing „PLZ Ort“ shape: one line, with a digit. */
function billingPostalFits(value: string): boolean {
  if (value.length < 3 || value.length > 12) return false;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(value)) return false;
  return /\d/.test(value);
}

/** Street lines in the existing „Straße Hausnummer, PLZ Ort“ shape. */
function billingStreetFits(value: string, city: string): boolean {
  if (!value || value.length > 80) return false;
  if (value.toLocaleLowerCase("de-DE") === city.toLocaleLowerCase("de-DE")) return false;
  return /\d/.test(value);
}

const CARE_OF_SEGMENT = /^(?:c\s*\/\s*o|care\s+of|z\.?\s*hd\.?|zu händen)\b/i;
const CARE_OF_TAIL = /\s+(?:c\s*\/\s*o|care\s+of|z\.?\s*hd\.?|zu händen)\b.*$/i;
const FLOOR_SEGMENT =
  /^(?:\d+\.?\s*)?(?:og|eg|ug|dg|stock|etage|geschoss|obergeschoss|erdgeschoss|untergeschoss|dachgeschoss|hinterhaus|vorderhaus)\b/i;
/** „Whg. 12“, „Wohnung 3“, „App. 3“, „Apartment 4“ — not a street. */
const APARTMENT_SEGMENT = /^(?:whg\.?|wohnung|app\.?|apartment|apt\.?)\s*(?:nr\.?\s*)?\d+\b/i;
const APARTMENT_TAIL = /\s+(?:whg\.?|wohnung|app\.?|apartment|apt\.?)\s*(?:nr\.?\s*)?\d+\b.*$/i;
/** „Postfach 1234“, „Postf. 12“, „PF 9“ — a box number is not a house number. */
const POSTFACH_SEGMENT = /^(?:postfach|postf\.?|pf\.?)(?=$|[\s.,\d-]|nr\b)/i;
const POSTFACH_TAIL = /\s+(?:postfach|postf\.?|pf\.?)(?=$|[\s.,\d-]|nr\b).*$/i;

function isCareOfSegment(value: string): boolean {
  return CARE_OF_SEGMENT.test(value.trim());
}

/** „3. OG“ is a floor note, not a street, even though it contains a digit. */
function isFloorSegment(value: string): boolean {
  const text = value.trim();
  if (!text || text.length > 40) return false;
  return FLOOR_SEGMENT.test(text);
}

/** Apartment notes contain a number, but they are not the house number. */
function isApartmentSegment(value: string): boolean {
  return APARTMENT_SEGMENT.test(value.trim());
}

/** A post-office box is not a street, even when the box number looks like one. */
function isPostfachSegment(value: string): boolean {
  return POSTFACH_SEGMENT.test(value.trim());
}

/**
 * Keep real street segments. Drop c/o lines, person names, floor notes,
 * apartment notes, and post-office boxes so „c/o Max Test, 3. OG“ and
 * „Teststraße 5, Whg. 12“ do not become extra Standort streets.
 */
function billingStreetLine(value: string | null | undefined, city: string): string {
  const line = billingSingleLine(value);
  if (!line) return "";
  const kept: string[] = [];
  for (const part of line.split(",")) {
    const segment = part.replace(CARE_OF_TAIL, "").replace(APARTMENT_TAIL, "").replace(POSTFACH_TAIL, "").trim();
    if (
      !segment ||
      isCareOfSegment(segment) ||
      isFloorSegment(segment) ||
      isApartmentSegment(segment) ||
      isPostfachSegment(segment)
    ) {
      continue;
    }
    if (!billingStreetFits(segment, city)) continue;
    if (!/[\p{L}]{3,}/u.test(segment)) continue;
    kept.push(segment);
  }
  return kept.join(", ");
}

/**
 * Standort from a Checkout billing address.
 * City is required. A street is added only when a segment is a street with
 * a house number. c/o lines, person names, floor notes, apartment notes,
 * and post-office boxes are left out. Without a street, the result is
 * postal code and city. Otherwise empty.
 */
export function standortFromBillingAddress(address: BillingAddressParts | null | undefined): string {
  if (!address) return "";
  const city = billingSingleLine(address.city);
  if (!city || city.length > 80) return "";
  const postalRaw = billingSingleLine(address.postalCode);
  const postal = postalRaw && billingPostalFits(postalRaw) ? postalRaw : "";
  const street = billingStreetLine(address.line1, city);
  const place = [postal, city].filter(Boolean).join(" ");
  return [street, place].filter(Boolean).join(", ");
}

/** Entity address wins. Billing address fills Standort only when that is empty. */
export function standortPrefillLine(firm?: FirmFacts): string {
  return (
    firmAddressLine(firm) ||
    standortFromBillingAddress({
      line1: firm?.billingLine1,
      postalCode: firm?.billingPostalCode,
      city: firm?.billingCity,
    })
  );
}

const PREFILL_SKIP_KEYS = new Set([
  "gueltigAb",
  "datum",
  "letztesTestdatum",
  "keineRueckdatierungBestaetigt",
  "bestaetigungDatum",
  "bestaetigungName",
]);

function valueEmpty(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (typeof value === "boolean" || typeof value === "number") return false;
  if (Array.isArray(value)) return value.length === 0 || value.every((item) => valueEmpty(item));
  if (typeof value === "object") {
    const entries = Object.values(value as Record<string, unknown>);
    return entries.length === 0 || entries.every((item) => valueEmpty(item));
  }
  return false;
}

function isProtected(protect: Array<[string, string]> | undefined, id: string, key: string): boolean {
  return Boolean(protect?.some(([pid, pkey]) => pid === id && pkey === key));
}

/**
 * Every catalog field whose prefill source is a name from
 * „Namen der Verantwortlichen“. Modul lead questions (…00 verantwortlich)
 * are not in this list: nothing copies a Verantwortliche name into them.
 */
export const VERANTWORTLICHE_NAME_FIELDS = [
  {
    modulId: "m01",
    modulNr: 1,
    modulTitel: "Unternehmen und Organisation",
    questionId: "A01",
    key: "gf",
    source: "gf",
    label: "Geschäftsleitung (Name)",
  },
  {
    modulId: "m01",
    modulNr: 1,
    modulTitel: "Unternehmen und Organisation",
    questionId: "UO03",
    key: "zustaendigkeiten",
    source: "rollen",
    label: "Aufgabe und zuständige Person oder Rolle",
  },
  {
    modulId: "m09",
    modulNr: 9,
    modulTitel: "Buchführung und Abschlüsse",
    questionId: "F01",
    key: "buchhaltung",
    source: "buchhaltung",
    label: "Buchhaltung (Name oder Rolle)",
  },
  {
    modulId: "m17",
    modulNr: 17,
    modulTitel: "Systeme und Datenübertragung",
    questionId: "B01",
    key: "it",
    source: "it",
    label: "IT-Verantwortung",
  },
  {
    modulId: "m21",
    modulNr: 21,
    modulTitel: "Ausgelagerte Aufgaben",
    questionId: "F05",
    key: "kanzleiName",
    source: "kanzlei",
    label: "Kanzlei",
  },
] as const;

export type VerantwortlicheNameSource = (typeof VERANTWORTLICHE_NAME_FIELDS)[number]["source"];

const ROLE_LABELS = ["Geschäftsleitung", "Buchhaltung", "IT", "Steuerkanzlei"];

/**
 * A one- or two-character strict prefix is the frozen first keystroke of an
 * automatic name prefill. A longer prefix, or any other text, is user input.
 */
function isKeystrokeArtifact(stored: string, source: string): boolean {
  const current = stored.trim();
  const full = source.trim();
  if (!current || !full || current === full) return false;
  if (!full.startsWith(current)) return false;
  const length = Array.from(current).length;
  return length >= 1 && length <= 2;
}

function parseRoleBlock(text: string): Map<string, string> | null {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return null;
  const map = new Map<string, string>();
  for (const line of lines) {
    const splitAt = line.indexOf(": ");
    if (splitAt <= 0) return null;
    const label = line.slice(0, splitAt);
    if (!ROLE_LABELS.includes(label) || map.has(label)) return null;
    map.set(label, line.slice(splitAt + 2).trim());
  }
  return map;
}

/** The Zuständigkeiten block is an artifact only when every differing line is one. */
function roleTextIsArtifact(stored: string, source: string): boolean {
  const current = parseRoleBlock(stored);
  const next = parseRoleBlock(source);
  if (!current || !next) return false;
  let artifact = false;
  for (const [label, value] of current) {
    const full = next.get(label);
    if (full == null) return false;
    if (value === full) continue;
    if (!isKeystrokeArtifact(value, full)) return false;
    artifact = true;
  }
  return artifact;
}

function storedIsNameArtifact(id: string, key: string, stored: string, source: string): boolean {
  const field = VERANTWORTLICHE_NAME_FIELDS.find((item) => item.questionId === id && item.key === key);
  if (!field) return false;
  if (field.source === "rollen") return roleTextIsArtifact(stored, source);
  return isKeystrokeArtifact(stored, source);
}

function clearMirroredText(
  katalog: CatalogState,
  id: string,
  key: string,
  automatic: string | undefined,
  previous: string | undefined,
): void {
  const entry = katalog[id];
  const current = asText(entry?.values?.[key]);
  if (!current) return;
  const auto = automatic?.trim() ?? "";
  const prior = previous?.trim() ?? "";
  if (current !== auto && current !== prior) return;
  const values = { ...(entry?.values ?? {}) };
  delete values[key];
  katalog[id] = { ...entry, values };
}

function fillText(
  katalog: CatalogState,
  id: string,
  key: string,
  value: string | undefined,
  protect?: Array<[string, string]>,
  previous?: string,
): void {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || PREFILL_SKIP_KEYS.has(key)) return;
  if (isAngabenVorschlagTarget(id, key)) return;
  const protectedField = isProtected(protect, id, key);
  const entry = katalog[id] ?? {};
  const values = { ...(entry.values ?? {}) };
  const current = values[key];
  // The user emptied this field on purpose. Keep it empty, also after a reload.
  if (valueEmpty(current) && entry.cleared?.includes(key)) return;
  // The field the user is editing right now stays, including a first letter or a clear.
  if (protectedField) return;
  if (!protectedField && !valueEmpty(current)) {
    const prior = previous?.trim() ?? "";
    const stored = asText(current);
    if (stored === trimmed) return;
    const followsPrevious = Boolean(prior) && stored === prior;
    if (!followsPrevious && !storedIsNameArtifact(id, key, stored, trimmed)) return;
  }
  if (asText(current) === trimmed) return;
  values[key] = trimmed;
  katalog[id] = { ...entry, values };
}


function uo01StoredText(value: unknown): string {
  return listFieldDisplay(value).trim();
}

function uo01FormLine(a01: Record<string, unknown> | undefined): string {
  const rechtsform = asText(a01?.rechtsform);
  const rechtsformFrei = asText(a01?.rechtsformFreitext);
  return rechtsform === RECHTSFORM_FREITEXT ? rechtsformFrei : rechtsform;
}

function uo01GesellschaftenMirror(a01: Record<string, unknown> | undefined, firm?: FirmFacts): string {
  const formLine = uo01FormLine(a01);
  return [
    asText(a01?.company),
    formLine ? `Rechtsform: ${formLine}` : "",
    firm?.stnr?.trim() ? `Steuernummer: ${firm.stnr.trim()}` : "",
    firm?.ustId?.trim() ? `USt-IdNr.: ${firm.ustId.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function uo01GesellschaftenWithoutName(a01: Record<string, unknown> | undefined, firm?: FirmFacts): string {
  const formLine = uo01FormLine(a01);
  return [
    formLine ? `Rechtsform: ${formLine}` : "",
    firm?.stnr?.trim() ? `Steuernummer: ${firm.stnr.trim()}` : "",
    firm?.ustId?.trim() ? `USt-IdNr.: ${firm.ustId.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function uo01StandorteMirror(a01: Record<string, unknown> | undefined): string {
  return listFieldDisplay(a01?.standort).trim() || asText(a01?.standort);
}

/** Load repair: only 1–3 character prefixes of the current mirror or of its name/location part. */
function isShortUo01Artifact(stored: string, mirror: string, part?: string): boolean {
  const current = stored.trim();
  const full = mirror.trim();
  if (!current || !full || current === full) return false;
  const length = Array.from(current).length;
  if (length < 1 || length > 3) return false;
  if (full.startsWith(current)) return true;
  const piece = (part ?? "").trim();
  return Boolean(piece) && piece !== current && piece.startsWith(current) && Array.from(piece).length > length;
}

function fillUo01Mirror(
  katalog: CatalogState,
  key: "gesellschaften" | "standorte",
  nextValue: string,
  previousValue: string | undefined,
  parts?: { nameOrLocation?: string; nameless?: string; companyPresent?: boolean },
): void {
  const entry = katalog.UO01 ?? {};
  const current = entry.values?.[key];
  if (valueEmpty(current) && entry.cleared?.includes(key)) return;
  const stored = uo01StoredText(current);
  const next = nextValue.trim();
  const prior = previousValue?.trim() ?? "";
  const followsPrevious = Boolean(prior) && stored === prior;
  const shortArtifact = Boolean(next) && isShortUo01Artifact(stored, next, parts?.nameOrLocation);
  const nameless =
    key === "gesellschaften" &&
    Boolean(parts?.companyPresent) &&
    Boolean(parts?.nameless?.trim()) &&
    stored === parts?.nameless?.trim();
  if (!valueEmpty(current) && !followsPrevious && !shortArtifact && !nameless) return;
  if (!next && !followsPrevious) return;
  if (stored === next) return;
  const values = { ...(entry.values ?? {}) };
  if (!next) delete values[key];
  else values[key] = next;
  katalog.UO01 = { ...entry, values };
}

function fillRaw(
  katalog: CatalogState,
  id: string,
  key: string,
  value: unknown,
  protect?: Array<[string, string]>,
): void {
  if (PREFILL_SKIP_KEYS.has(key) || valueEmpty(value) || isProtected(protect, id, key)) return;
  const entry = katalog[id] ?? {};
  const values = { ...(entry.values ?? {}) };
  if (!valueEmpty(values[key])) return;
  values[key] = value;
  katalog[id] = { ...entry, values };
}

function ensureSystem(katalog: CatalogState, name: string, funktion: string, typ: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const entry = katalog.B01 ?? {};
  const values = { ...(entry.values ?? {}) };
  const systems = asRows(values.systeme);
  if (systems.some((row) => asText(row.name) === trimmed)) return;
  values.systeme = [...systems.filter((row) => asText(row.name)), { name: trimmed, funktion, typ }];
  katalog.B01 = { ...entry, values };
}

function roleLines(pairs: Array<[string, string]>): string {
  return pairs
    .map(([label, value]) => (value.trim() ? `${label}: ${value.trim()}` : ""))
    .filter(Boolean)
    .join("\n");
}

function textOr(primary: string | undefined, fallback: string | undefined): string {
  const first = primary?.trim() ?? "";
  return first || (fallback?.trim() ?? "");
}

/**
 * Legacy answer and Stammdaten can both hold a name. A one- or two-character
 * prefix of the other value is the frozen keystroke, so the full name wins.
 */
function preferName(primary: string | undefined, fallback: string | undefined): string {
  const first = primary?.trim() ?? "";
  const second = fallback?.trim() ?? "";
  const usable = (value: string) => (value && value !== "nicht angegeben" ? value : "");
  const left = usable(first);
  const right = usable(second);
  if (!left) return right;
  if (!right) return left;
  if (isKeystrokeArtifact(left, right)) return right;
  if (isKeystrokeArtifact(right, left)) return left;
  return left;
}

function verantwortlicheRoleText(answers: IntakeAnswers): string {
  const stamm = modulZustand(answers).stammdaten ?? {};
  return roleLines([
    ["Geschäftsleitung", asText(answers.katalog?.A01?.values?.gf) || preferName(answers.gf, stamm.gf)],
    [
      "Buchhaltung",
      asText(answers.katalog?.F01?.values?.buchhaltung) || preferName(answers.buchhaltung, stamm.buchhaltung),
    ],
    ["IT", asText(answers.katalog?.B01?.values?.it) || preferName(answers.it, stamm.it)],
    [
      "Steuerkanzlei",
      asText(answers.katalog?.F05?.values?.kanzleiName) || preferName(answers.steuerberater, stamm.kanzlei),
    ],
  ]);
}

/**
 * Copy facts the user already gave into catalog fields that are still empty.
 * A field that still holds the previous automatic value follows the source,
 * so typing a name does not freeze the first character. A stored name of one
 * or two characters that is a strict prefix of the current Verantwortliche
 * name is that same freeze and is replaced. That covers every field in
 * VERANTWORTLICHE_NAME_FIELDS, including Modul 17 „IT-Verantwortung“.
 * A field the user emptied on purpose stays empty, in the same step and
 * after a reload. The decision is stored on the catalog entry (`cleared`).
 * Untouched empty fields are still filled. Any other stored value stays.
 * Never sets a process status, a date, or the no-backdating confirmation.
 */
export function prefillKnownFacts(
  answers: IntakeAnswers,
  firm?: FirmFacts,
  options?: { protect?: Array<[string, string]>; previous?: IntakeAnswers },
): IntakeAnswers {
  const protect = options?.protect;
  const previousAnswers = options?.previous;
  const previousStamm = previousAnswers ? modulZustand(previousAnswers).stammdaten ?? {} : undefined;
  const next = applyStammdatenPrefill(answers, previousStamm);
  const katalog: CatalogState = { ...(next.katalog ?? {}) };
  for (const [id, key] of protect ?? []) {
    const entry = katalog[id] ?? {};
    const values = { ...(entry.values ?? {}) };
    const edited = answers.katalog?.[id]?.values?.[key];
    if (valueEmpty(edited)) delete values[key];
    else values[key] = edited;
    katalog[id] = { ...entry, values };
  }
  const stamm = modulZustand(next).stammdaten ?? {};
  const a01 = () => katalog.A01?.values ?? {};

  const prior = (value: string) => (previousAnswers ? value : undefined);
  fillText(katalog, "A01", "company", firm?.name, protect);
  fillText(katalog, "A01", "standort", standortPrefillLine(firm) || answers.standort, protect);
  fillRaw(katalog, "A01", "branchen", answers.branchen, protect);
  fillText(katalog, "A01", "rechtsform", answers.rechtsform, protect);
  fillText(katalog, "A01", "mitarbeitende", answers.mitarbeitende, protect);
  fillText(
    katalog,
    "A01",
    "gf",
    preferName(answers.gf, stamm.gf),
    protect,
    prior(preferName(previousAnswers?.gf, previousStamm?.gf)),
  );
  fillText(katalog, "B01", "weitereFreitext", answers.weitereSysteme);
  fillText(katalog, "B01", "hosting", answers.hosting);
  fillText(
    katalog,
    "B01",
    "it",
    preferName(answers.it, stamm.it),
    protect,
    prior(preferName(previousAnswers?.it, previousStamm?.it)),
  );
  for (const name of answers.fibu ?? []) ensureSystem(katalog, name, "FiBu", "fibu");
  if (stamm.fibu) ensureSystem(katalog, stamm.fibu, "Finanzbuchhaltung", "fibu");
  fillRaw(katalog, "C01", "kanaele", mapChannels(answers.eingangsbelege ?? []));
  fillRaw(katalog, "E01", "formate", answers.formate);
  fillRaw(katalog, "E05", "systeme", answers.ausgangsrechnungen);
  fillText(
    katalog,
    "F01",
    "buchhaltung",
    preferName(answers.buchhaltung, stamm.buchhaltung),
    undefined,
    prior(preferName(previousAnswers?.buchhaltung, previousStamm?.buchhaltung)),
  );
  fillText(
    katalog,
    "F05",
    "kanzleiName",
    preferName(answers.steuerberater, stamm.kanzlei),
    undefined,
    prior(preferName(previousAnswers?.steuerberater, previousStamm?.kanzlei)),
  );
  fillText(
    katalog,
    "G01",
    "ablage",
    textOr(answers.archiv, stamm.archiv),
    undefined,
    prior(textOr(previousAnswers?.archiv, previousStamm?.archiv)),
  );
  fillText(katalog, "G02", "zugriffKurz", answers.zugriff);
  if ((answers.backup ?? []).length) fillText(katalog, "G06", "backupArten", (answers.backup ?? []).join(", "));

  fillText(katalog, "KA01", "system", stamm.kasse, undefined, previousStamm?.kasse);
  const mirrorActivities = selectedActivities(next, katalog.A01?.values?.branchen);
  if (activitySelected(mirrorActivities, "Gastronomie")) {
    fillText(katalog, "A01", "gastroKasse", stamm.kasse, undefined, previousStamm?.kasse);
  } else {
    clearMirroredText(katalog, "A01", "gastroKasse", stamm.kasse, previousStamm?.kasse);
  }
  fillText(katalog, "EC02", "system", stamm.shop, undefined, previousStamm?.shop);
  if (activitySelected(mirrorActivities, "Onlinehandel")) {
    fillText(katalog, "A01", "onlineShop", stamm.shop, undefined, previousStamm?.shop);
  } else {
    clearMirroredText(katalog, "A01", "onlineShop", stamm.shop, previousStamm?.shop);
  }
  fillText(katalog, "LO01", "system", stamm.lohn, undefined, previousStamm?.lohn);
  fillText(katalog, "WW01", "system", stamm.warenwirtschaft, undefined, previousStamm?.warenwirtschaft);
  if (activitySelected(mirrorActivities, "Onlinehandel")) {
    fillText(katalog, "A01", "onlineWawi", stamm.warenwirtschaft, undefined, previousStamm?.warenwirtschaft);
  } else {
    clearMirroredText(katalog, "A01", "onlineWawi", stamm.warenwirtschaft, previousStamm?.warenwirtschaft);
  }
  fillText(katalog, "BA01", "konten", stamm.bank, undefined, previousStamm?.bank);

  const prevA01 = previousAnswers?.katalog?.A01?.values;
  const gesellschaften = uo01GesellschaftenMirror(a01(), firm);
  const standorte = uo01StandorteMirror(a01());
  fillUo01Mirror(katalog, "gesellschaften", gesellschaften, previousAnswers ? uo01GesellschaftenMirror(prevA01, firm) : undefined, {
    nameOrLocation: asText(a01().company),
    nameless: uo01GesellschaftenWithoutName(a01(), firm),
    companyPresent: Boolean(asText(a01().company)),
  });
  fillUo01Mirror(katalog, "standorte", standorte, previousAnswers ? uo01StandorteMirror(prevA01) : undefined, {
    nameOrLocation: standorte,
  });

  const activities = asList(a01().branchen).filter((item) => item !== TAETIGKEIT_FREITEXT);
  const activityFree = asText(a01().branchenFreitext);
  if (activityFree) activities.push(activityFree);
  fillText(katalog, "UO02", "taetigkeiten", activities.join(", "));

  fillText(
    katalog,
    "UO03",
    "zustaendigkeiten",
    roleLines([
      ["Geschäftsleitung", asText(a01().gf) || stamm.gf || ""],
      ["Buchhaltung", asText(katalog.F01?.values?.buchhaltung) || stamm.buchhaltung || ""],
      ["IT", asText(katalog.B01?.values?.it) || stamm.it || ""],
      ["Steuerkanzlei", asText(katalog.F05?.values?.kanzleiName) || stamm.kanzlei || ""],
    ]),
    protect,
    previousAnswers ? verantwortlicheRoleText(previousAnswers) : undefined,
  );

  const e05 = katalog.E05;
  if (e05?.values && typeof e05.values.systeme === "string") {
    katalog.E05 = { ...e05, values: { ...e05.values, systeme: asList(e05.values.systeme) } };
  }

  const filled =
    JSON.stringify(katalog) === JSON.stringify(next.katalog ?? {}) ? next : { ...next, katalog };
  return filled;
}

/** One keystroke in „Namen der Verantwortlichen“: keep untouched name fields in sync. */
export function prefillStammdatenInput(
  answers: IntakeAnswers,
  patch: Partial<Stammdaten>,
  firm?: FirmFacts,
): IntakeAnswers {
  return prefillKnownFacts(setStammdaten(answers, patch), firm, { previous: answers });
}

export function statusLabel(status: CatalogStatus): string {
  return STATUS_LABEL[status];
}

/** Status im PDF. Der Fragebogen behält STATUS_LABEL, einschließlich „Muss ich klären“. */
export const PDF_STATUS_LABEL: Record<CatalogStatus, string> = {
  bestaetigt: "Gelebte Praxis",
  geplant: "Geplant, noch nicht umgesetzt",
  unbekannt: "Noch festzulegen",
  nicht_zutreffend: "Entfällt",
};

/** Beispiel GmbH: only facts already in the short partner fixture are bestätigt. */
export function beispielGmbHKatalog(answers: IntakeAnswers, company: string): CatalogState {
  const draft = draftCatalogFromLegacy(answers, company);
  const mark = (id: string, status: CatalogStatus, values?: Record<string, unknown>): CatalogQuestionState => ({
    status,
    reason: status === "nicht_zutreffend" ? "entfällt" : "",
    values: { ...(draft[id]?.values ?? {}), ...(values ?? {}) },
  });
  const unknown = (id: string, values?: Record<string, unknown>) => mark(id, "unbekannt", values);
  return {
    A01: unknown("A01"),
    A02: unknown("A02"),
    A03: unknown("A03"),
    A04: unknown("A04"),
    B01: mark("B01", "bestaetigt"),
    B04: unknown("B04"),
    B05: unknown("B05"),
    C01: mark("C01", "bestaetigt", { kanaele: ["E-Mail-PDF"] }),
    C02: unknown("C02"),
    E01: unknown("E01"),
    E03: unknown("E03"),
    E05: unknown("E05"),
    F01: unknown("F01"),
    F02: unknown("F02"),
    F05: unknown("F05"),
    G01: unknown("G01"),
    G02: mark("G02", "bestaetigt", { berechtigungslisteVorhanden: "unbekannt" }),
    G05: unknown("G05"),
    G06: mark("G06", "bestaetigt", { wiederherstellungGetestet: "unbekannt" }),
    H01: unknown("H01"),
    H04: unknown("H04"),
    I01: unknown("I01"),
    I02: unknown("I02"),
    I04: unknown("I04"),
    I05: unknown("I05"),
  };
}

function displayFieldValue(fieldKey: string, value: unknown): string {
  if (Array.isArray(value)) {
    if (value.every((item) => item && typeof item === "object")) {
      return value
        .map((item) =>
          Object.values(item as Record<string, unknown>)
            .map((part) => optionLabel(fieldKey, asText(part)))
            .filter(Boolean)
            .join(" "),
        )
        .filter(Boolean)
        .join("; ");
    }
    return value
      .map((item) => optionLabel(fieldKey, asText(item)))
      .filter(Boolean)
      .join(", ");
  }
  if (typeof value === "boolean") return value ? "ja" : "";
  const text = asText(value);
  if (isIsoDate(text)) return formatIsoDateDe(text);
  return optionLabel(fieldKey, text);
}

function summaryBits(
  question: CatalogQuestion,
  entry: CatalogState[string] | undefined,
  answers: IntakeAnswers,
  options: { includeUnconfirmed?: boolean } = {},
): string[] {
  if (isControlQuestionId(question.id) && isKeineKontrolleValues(entry?.values)) {
    return [KEINE_KONTROLLE_SATZ];
  }
  const state = catalogState(answers);
  const shownValues = withoutUntouchedSuggestions(
    question.id,
    entry?.values ?? {},
    asList(valuesOf(state, "C01").kanaele),
    asList(valuesOf(state, "A02").belegartenScope),
  );
  const pending = new Set(
    unconfirmedSuggestionKeys(
      entry,
      question.fields.map((field) => field.key),
    ),
  );
  const keepFiktiv = isMusterSample(answers);
  const bits = question.fields.map((field) => {
    // Systemkarten stehen einmal, strukturiert, über presentationBits.
    if (question.id === "B01" && field.key === "systeme") return "";
    if (!options.includeUnconfirmed && pending.has(field.key)) return "";
    if (!keepFiktiv && valueContainsFiktiv(shownValues[field.key])) return "";
    if (field.type === "date" && !entry?.status) return "";
    const shown = displayFieldValue(field.key, shownValues[field.key]);
    if (!shown) return "";
    if (field.type === "enum" || field.key === "kasse" || field.key === "shop") {
      return `${fieldLabel(question.id, field.key, field.label)}: ${shown}`;
    }
    return shown;
  });
  if (question.id === "A01") {
    const detail = asText(entry?.values?.rechtsformFreitext);
    const extraActivity = asText(entry?.values?.branchenFreitext);
    if (detail) bits.push(detail);
    if (extraActivity) bits.push(extraActivity);
    bits.push(...describedActivityLines(entry?.values ?? {}));
    // L2-1: abweichender gespeicherter Standort, nur in der Anzeige-Kopie gesetzt.
    const betriebsstaette = asText(entry?.values?.[STANDORT_BETRIEBSSTAETTE_KEY]).trim();
    if (betriebsstaette) bits.push(`${STANDORT_BETRIEBSSTAETTE_LABEL}: ${betriebsstaette}`);
  }
  if (question.id === "A02") {
    const where = asText(entry?.values?.ausgeschlossenWo);
    if (where) bits.push(`dokumentiert in: ${where}`);
  }
  return [...bits.filter(Boolean), ...presentationBits(question.id, shownValues)].filter(Boolean);
}

export function catalogSummary(answers: IntakeAnswers): Array<[string, string]> {
  const state = catalogState(answers);
  const rows: Array<[string, string]> = [];
  // Mehrere Abschnitte können dieselbe Frage zeigen; die Übersicht nennt sie nur einmal.
  const seen = new Set<string>();
  for (const step of CATALOG_STEPS) {
    for (const question of step.questions) {
      if (!catalogQuestionApplies(question, answers) && !state[question.id]?.status) continue;
      if (seen.has(question.id)) continue;
      seen.add(question.id);
      const entry = state[question.id];
      const status = entry?.status ? STATUS_LABEL[entry.status] : "offen";
      rows.push([
        customerPrompt(question.id, question.prompt),
        [status, ...summaryBits(question, entry, answers)].join(" · "),
      ]);
    }
  }
  return rows;
}

export type FragebogenQuestion = {
  id: string;
  prompt: string;
  hint: string;
  status: string;
  /** Answer lines; area questions carry their field labels. */
  lines: string[];
  reason: string;
};

export type FragebogenStep = { title: string; questions: FragebogenQuestion[] };

/**
 * Filled questionnaire grouped by step, as asked for this area. Used for the
 * Muster-Fragebogen page and PDF.
 */
export function catalogFragebogen(answers: IntakeAnswers): FragebogenStep[] {
  const state = catalogState(answers);
  const steps: FragebogenStep[] = [];
  CATALOG_STEPS.forEach((step, index) => {
    const questions = visibleCatalogQuestions(index, answers);
    if (!questions.length) return;
    steps.push({
      title: catalogStepTitle(index, answers),
      questions: questions.map((question) => {
        const entry = state[question.id];
        const area = bereichQuestion(question.id);
        const lines =
          isControlQuestionId(question.id) && isKeineKontrolleValues(entry?.values)
            ? [KEINE_KONTROLLE_SATZ]
            : area
          ? area.question.fields
              .map((field) => {
                const value = entry?.values?.[field.key];
                const text = Array.isArray(value)
                  ? value.map((item) => String(item)).filter(Boolean).join(", ")
                  : typeof value === "string"
                    ? value.trim()
                    : "";
                const shown = field.type === "enum" && text === "unbekannt" ? "noch zu klären" : text;
                return shown ? `${field.label}: ${shown}` : "";
              })
              .filter(Boolean)
          : summaryBits(question, entry, answers);
        return {
          id: question.id,
          prompt: customerPrompt(question.id, question.prompt),
          hint: question.hint ?? "",
          status: entry?.status ? STATUS_LABEL[entry.status] : "offen",
          lines,
          reason: entry?.status === "nicht_zutreffend" ? asText(entry.reason) : "",
        };
      }),
    });
  });
  return steps;
}

/**
 * Start answers for a new area document of a company that already has one:
 * the general part (company, systems, archive, rights, controls, upkeep) is
 * carried over from the latest version; area questions start empty.
 */
export function answersForNewBereich(base: IntakeAnswers, bereich: string, company = ""): IntakeAnswers {
  const drafted = withCatalogDraft(base, company);
  const state = catalogState(drafted);
  const katalog: CatalogState = {};
  for (const id of ALLGEMEINER_TEIL_IDS) {
    if (state[id]) katalog[id] = state[id];
  }
  return { ...emptyAnswers(), bereich, katalog };
}

/**
 * Customer-facing line for one catalog question (prompt, status, answer bits)
 * without technical ids. Used by the Gesamtdokument module chapters.
 */
export function catalogAnswerLine(
  id: string,
  answers: IntakeAnswers,
): { prompt: string; status: string; details: string[]; reason: string } | null {
  const question = CATALOG_STEPS.flatMap((step) => step.questions).find((item) => item.id === id);
  if (!question) return null;
  const entry = catalogState(answers)[id];
  const hasUnconfirmed =
    !entry?.status ||
    (entry.status === "bestaetigt" &&
      unconfirmedSuggestionKeys(
        entry,
        question.fields.map((field) => field.key),
      ).length > 0);
  const details = summaryBits(question, entry, answers);
  const status =
    hasUnconfirmed && details.length > 0
      ? "bereits angegeben, noch nicht bestätigt"
      : entry?.status
        ? PDF_STATUS_LABEL[entry.status]
        : "offen";
  return {
    prompt: customerPrompt(question.id, question.prompt),
    status,
    details,
    reason: entry?.status === "nicht_zutreffend" ? asText(entry.reason) : "",
  };
}

/** Anzeige-Schlüssel (nur in der Anzeige-Kopie, nie im gespeicherten Entwurf): abweichender A01-Standort. */
export const STANDORT_BETRIEBSSTAETTE_KEY = "standortBetriebsstaetteAnzeige";
export const STANDORT_BETRIEBSSTAETTE_LABEL = "Standort/Betriebsstätte";
/** L2-1-a: Hinweis in Modul 1 bei Firmenname und Standort (Freigabe durch den CoS offen). */
export const FIRMEN_STAMMDATEN_HINWEIS =
  "Firmenname und Sitz kommen aus den Stammdaten Ihrer Firma. „Angaben prüfen“ und das PDF zeigen diese Stammdaten. Weicht der hier eingetragene Standort davon ab, erscheint er dort zusätzlich als „Standort/Betriebsstätte“.";

function sitzNormalisiert(value: string): string {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/stra(?:ß|ss)e\b/g, "str")
    .replace(/str\./g, "str")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** D6: Teilangabe. Der normalisierte A01-Wert ist vollständig (an Wortgrenzen) im Sitz enthalten. */
function teilangabeImSitz(wert: string, sitz: string): boolean {
  const w = sitzNormalisiert(wert);
  const s = sitzNormalisiert(sitz);
  return Boolean(w) && ` ${s} `.includes(` ${w} `);
}

/** Ein im Entwurf mitgeschickter Anzeige-Wert wird nie übernommen (D5). */
function ohneAnzeigeSchluessel(answers: IntakeAnswers): IntakeAnswers {
  const a01 = answers.katalog?.A01;
  if (!answers.katalog || !a01?.values || !(STANDORT_BETRIEBSSTAETTE_KEY in a01.values)) return answers;
  const values = { ...a01.values };
  delete values[STANDORT_BETRIEBSSTAETTE_KEY];
  return { ...answers, katalog: { ...answers.katalog, A01: { ...a01, values } } };
}

/**
 * N-463-1: Stammdaten der Firma für die Anzeige („Angaben prüfen“, PDF), gemeinsam für alle Render-Pfade.
 * Firmenname und Anschrift kommen aus der Firma. Die Rechnungsadresse aus dem Checkout kommt dazu,
 * so wie „Angaben prüfen“ sie aus der Intake-Sitzung übernimmt (firmFactsFor). Ohne Firma und ohne
 * Rechnungsadresse null.
 */
export function firmenStammdatenMitRechnung(
  entity: { name?: string; street?: string; zip?: string; city?: string } | null | undefined,
  billing?: BillingAddressParts | null,
): FirmFacts | null {
  if (!entity && !billing) return null;
  return {
    ...(entity
      ? { name: entity.name, street: entity.street, zip: entity.zip, city: entity.city }
      : {}),
    ...(billing
      ? {
          billingLine1: billing.line1 ?? undefined,
          billingPostalCode: billing.postalCode ?? undefined,
          billingCity: billing.city ?? undefined,
        }
      : {}),
  };
}

/** N-463-2: Der eigene UO01-Text nennt den Sitz schon (Sitz ganz enthalten oder Straße und Ort enthalten). */
function eigenerTextNenntSitz(text: string, sitz: string): boolean {
  const t = ' ' + sitzNormalisiert(text) + ' ';
  const s = sitzNormalisiert(sitz);
  if (s && t.includes(' ' + s + ' ')) return true;
  const teile = sitz.split(',').map((teil) => teil.trim()).filter(Boolean);
  if (teile.length < 2) return false;
  const strasse = sitzNormalisiert(teile[0]);
  const ort = sitzNormalisiert(teile[teile.length - 1].replace(/^\d{4,5}\s+/, ''));
  return Boolean(strasse && ort) && t.includes(' ' + strasse + ' ') && t.includes(' ' + ort + ' ');
}

/**
 * L2-1: Nur für die Anzeige („Angaben prüfen“, PDF). Gibt eine Kopie zurück, in der
 * Firmenname und Sitz in A01 aus den Stammdaten der Firma kommen (Firmenadresse, sonst
 * Rechnungsadresse, D3). Weicht der gespeicherte A01-Standort (normalisiert verglichen) vom Sitz ab,
 * steht er zusätzlich als „Standort/Betriebsstätte“ in der Kopie; eine Teilangabe des Sitzes nicht (D6).
 * Spiegelt UO01.standorte (Kapitel 1.2) den gespeicherten A01-Standort, zeigt die Kopie dort den Sitz
 * und denselben Zusatz (D1). Enthält UO01 einen eigenen Text, steht davor „Sitz: <Sitz>“ und der Text
 * bleibt unverändert (N1, Variante B); nennt der eigene Text den Sitz schon, steht nichts davor (N-463-2). Der Anzeige-Schlüssel wird immer neu abgeleitet (D5).
 * Der übergebene Entwurf bleibt unverändert. Ohne Firmenangabe bleibt alles, wie es gespeichert ist.
 */
export function mitFirmenStammdaten(answers: IntakeAnswers, firm?: FirmFacts | null): IntakeAnswers {
  const basis = ohneAnzeigeSchluessel(answers);
  if (!firm || !answers.katalog) return basis;
  const adresse = standortPrefillLine(firm);
  const name = firm.name?.trim() ?? "";
  if (!adresse && !name) return basis;
  const katalog: CatalogState = { ...basis.katalog! };
  const a01 = katalog.A01;
  const values = { ...(a01?.values ?? {}) };
  const gespeichert = listFieldDisplay(values.standort).trim() || asText(values.standort).trim();
  let zusatz = "";
  if (adresse) {
    values.standort = adresse;
    if (
      gespeichert &&
      sitzNormalisiert(gespeichert) !== sitzNormalisiert(adresse) &&
      !teilangabeImSitz(gespeichert, adresse)
    ) {
      zusatz = gespeichert;
      values[STANDORT_BETRIEBSSTAETTE_KEY] = gespeichert;
    }
    // D1: UO01.standorte folgt dem gespeicherten A01-Standort (Vorbelegung): in der Kopie wie A01 behandeln.
    const uo01 = katalog.UO01;
    const spiegel = uo01 ? uo01StoredText(uo01.values?.standorte) : "";
    if (uo01 && gespeichert && spiegel && sitzNormalisiert(spiegel) === sitzNormalisiert(gespeichert)) {
      const uoValues = { ...(uo01.values ?? {}) };
      uoValues.standorte = zusatz ? `${adresse} · ${STANDORT_BETRIEBSSTAETTE_LABEL}: ${zusatz}` : adresse;
      katalog.UO01 = { ...uo01, values: uoValues };
    } else if (uo01 && spiegel) {
      // N1 (Variante B): eigener UO01-Text bleibt unverändert, davor steht der Sitz aus den Stammdaten.
      const uoValues = { ...(uo01.values ?? {}) };
      // N-463-2: nennt der eigene Text den Sitz schon, kein zweites „Sitz: …“ davor.
      uoValues.standorte = eigenerTextNenntSitz(spiegel, adresse) ? spiegel : `Sitz: ${adresse} · ${spiegel}`;
      katalog.UO01 = { ...uo01, values: uoValues };
    }
  }
  if (name) values.company = name;
  katalog.A01 = { ...(a01 ?? {}), values };
  return { ...basis, katalog };
}
