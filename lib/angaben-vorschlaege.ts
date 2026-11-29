/**
 * Textbaustein-Vorschläge aus Anfangsangaben (Betriebs-Check, Modul 1).
 * Berechnung nur aus dem Entwurf. Der Generator liest diese Texte nicht,
 * solange sie nicht nach „Übernehmen“ in values stehen.
 */
import { kanzleiAbgelehnt } from "@/lib/module/aussagen";
import { modulZustand } from "@/lib/module/status";
import {
  BUCHFUEHRUNG_ARTEN,
  type BuchfuehrungArt,
  type Stammdaten,
} from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export const ANGABEN_VORSCHLAG_MARKE = "Vorschlag aus Ihren Angaben – bitte prüfen";
export const ANGABEN_UEBERNEHMEN = "Übernehmen";
export const ANGABEN_VERWERFEN = "Verwerfen";
export const ANGABEN_GEAENDERT = "Ihre Angaben haben sich geändert";

export const BUCHFUEHRUNG_LABEL = "Wer erledigt die laufende Buchführung?";
export const BUCHFUEHRUNG_HINWEIS = "Sie können diese Angabe später ergänzen.";
export const BUCHFUEHRUNG_OPTIONS: ReadonlyArray<{ value: BuchfuehrungArt; label: string }> = [
  { value: "selbst", label: "Sie selbst im Unternehmen" },
  { value: "kanzlei", label: "Die Steuerkanzlei" },
  { value: "beides", label: "Beides: Sie sammeln die Belege, die Kanzlei bucht" },
];

export type AngabenVorschlagModus = "vorschlag" | "geaendert";

export type AngabenVorschlag = {
  questionId: string;
  fieldKey: string;
  text: string;
  modus: AngabenVorschlagModus;
};

export type AngabenVorschlagFeldStand = {
  accepted?: string;
  dismissed?: string;
};

export type AngabenVorschlagStand = Record<string, AngabenVorschlagFeldStand>;

type Mapping = {
  questionId: string;
  fieldKey: string;
  build: (src: Quellen) => string;
};

type Quellen = {
  gf: string;
  buchhaltung: string;
  it: string;
  kanzlei: string;
  fibu: string;
  archiv: string;
  buchfuehrung: BuchfuehrungArt | "";
  kanzleiBeteiligt: boolean;
  kanzleiAbgelehnt: boolean;
  solo: boolean;
};

function asText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value
      .map((item) => asText(item))
      .filter(Boolean)
      .join(", ");
  }
  return "";
}

function firstFilled(...values: unknown[]): string {
  for (const value of values) {
    const text = asText(value);
    if (text && text !== "nicht angegeben") return text;
  }
  return "";
}

function catalogValue(answers: IntakeAnswers, id: string, key: string): unknown {
  return answers.katalog?.[id]?.values?.[key];
}

function fibuName(answers: IntakeAnswers, stamm: Partial<Stammdaten>): string {
  const fromStamm = asText(stamm.fibu);
  if (fromStamm) return fromStamm;
  const rows = catalogValue(answers, "B01", "systeme");
  if (!Array.isArray(rows)) return "";
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    if (asText(item.typ) === "fibu") {
      const name = asText(item.name);
      if (name) return name;
    }
  }
  return "";
}

function isSolo(answers: IntakeAnswers): boolean {
  const raw = `${asText(answers.mitarbeitende)} ${asText(catalogValue(answers, "A01", "mitarbeitende"))}`.toLowerCase();
  return /nur ich|1 \(nur ich\)|keine beschäftigten|ein-personen|allein/.test(raw);
}

/** Quellen ohne das Zielfeld selbst, damit Spiegelungen nicht zirkeln. */
export function angabenQuellen(answers: IntakeAnswers): Quellen {
  const stamm = modulZustand(answers).stammdaten ?? {};
  const gf = firstFilled(stamm.gf, answers.gf, catalogValue(answers, "A01", "gf"));
  const buchhaltung = firstFilled(
    stamm.buchhaltung,
    answers.buchhaltung,
    catalogValue(answers, "F01", "buchhaltung"),
  );
  const it = firstFilled(stamm.it, answers.it, catalogValue(answers, "B01", "it"));
  const kanzlei = firstFilled(stamm.kanzlei, answers.steuerberater, catalogValue(answers, "F05", "kanzleiName"));
  const archiv = firstFilled(stamm.archiv, answers.archiv, catalogValue(answers, "G01", "ablage"));
  const abgelehnt = kanzleiAbgelehnt(answers);
  const check = answers.module?.check?.kanzlei;
  const beteiligt =
    !abgelehnt && (check === "ja" || Boolean(kanzlei) || catalogValue(answers, "F05", "kanzleiBeteiligt") === "ja");
  const buchfuehrung = parseBuchfuehrung(answers.module?.buchfuehrung);
  return {
    gf,
    buchhaltung,
    it,
    kanzlei,
    fibu: fibuName(answers, stamm),
    archiv,
    buchfuehrung,
    kanzleiBeteiligt: beteiligt,
    kanzleiAbgelehnt: abgelehnt,
    solo: isSolo(answers),
  };
}

export function parseBuchfuehrung(value: unknown): BuchfuehrungArt | "" {
  return typeof value === "string" && (BUCHFUEHRUNG_ARTEN as readonly string[]).includes(value)
    ? (value as BuchfuehrungArt)
    : "";
}

function zustaendigkeitenText(src: Quellen): string {
  return [
    src.gf ? `Geschäftsleitung: ${src.gf}` : "",
    src.buchhaltung ? `Buchhaltung: ${src.buchhaltung}` : "",
    src.it ? `IT: ${src.it}` : "",
    src.kanzlei && !src.kanzleiAbgelehnt ? `Steuerkanzlei: ${src.kanzlei}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function personBuchhaltungOderGf(src: Quellen): string {
  return src.buchhaltung || src.gf;
}

function buchungsPerson(src: Quellen): string {
  const intern = src.buchhaltung || src.gf;
  const kanzleiText = src.kanzlei && !src.kanzleiAbgelehnt ? `Die Steuerkanzlei ${src.kanzlei}` : "";
  const art =
    src.buchfuehrung ||
    (kanzleiText && intern && src.kanzleiBeteiligt ? "beides" : kanzleiText && !intern ? "kanzlei" : intern ? "selbst" : "");
  if (art === "kanzlei") return kanzleiText;
  if (art === "beides" && intern && kanzleiText) {
    return `${intern} bereitet vor, die Steuerkanzlei ${src.kanzlei} bucht.`;
  }
  if (art === "beides") return kanzleiText || intern;
  return intern;
}

function kanzleiUmfang(src: Quellen): string {
  if (!src.kanzlei || src.kanzleiAbgelehnt) return "";
  return `Die Steuerkanzlei ${src.kanzlei} übernimmt steuerliche Beratung und den Jahresabschluss. Den genauen Umfang entnehmen Sie der Vereinbarung mit der Kanzlei.`;
}

const MAPPINGS: Mapping[] = [
  { questionId: "A01", fieldKey: "gf", build: (src) => src.gf },
  { questionId: "UO03", fieldKey: "zustaendigkeiten", build: zustaendigkeitenText },
  {
    questionId: "UO04",
    fieldKey: "vertretung",
    build: (src) => {
      if (!src.gf) return "";
      if (src.solo) {
        return `${src.gf} ist allein verantwortlich. Eine schriftliche Vertretungsregelung besteht derzeit nicht.`;
      }
      return `Die Vertretung der Geschäftsleitung (${src.gf}) ist intern zu regeln. Bitte Person oder Rolle und den Vertretungsfall ergänzen.`;
    },
  },
  {
    questionId: "UO05",
    fieldKey: "befugnisse",
    build: (src) =>
      src.gf
        ? `${src.gf} schließt Verträge, gibt Zahlungen frei und genehmigt Rechnungen. Eine betragsmäßige Grenze ist hier nicht angegeben – bitte ergänzen, falls eine gilt.`
        : "",
  },
  { questionId: "C02", fieldKey: "wer", build: (src) => src.buchhaltung },
  { questionId: "E03", fieldKey: "pruefer", build: personBuchhaltungOderGf },
  { questionId: "E05", fieldKey: "wer", build: personBuchhaltungOderGf },
  { questionId: "E05", fieldKey: "systeme", build: (src) => src.fibu },
  { questionId: "AR04", fieldKey: "ort", build: (src) => src.archiv },
  { questionId: "AR03", fieldKey: "freigabe", build: (src) => src.gf },
  { questionId: "F01", fieldKey: "sachlich", build: personBuchhaltungOderGf },
  { questionId: "F01", fieldKey: "freigabe", build: (src) => src.gf },
  { questionId: "F01", fieldKey: "buchung", build: buchungsPerson },
  { questionId: "F01", fieldKey: "buchhaltung", build: (src) => src.buchhaltung },
  { questionId: "B01", fieldKey: "it", build: (src) => src.it },
  { questionId: "BU01", fieldKey: "wer", build: buchungsPerson },
  {
    questionId: "BU05",
    fieldKey: "erstellt",
    build: (src) => {
      if (src.buchfuehrung === "kanzlei" || (!src.buchfuehrung && src.kanzlei && !src.kanzleiAbgelehnt && !src.buchhaltung)) {
        return src.kanzlei;
      }
      return src.kanzlei && !src.kanzleiAbgelehnt && src.buchfuehrung !== "selbst" ? src.kanzlei : src.buchhaltung;
    },
  },
  {
    questionId: "BU06",
    fieldKey: "wer",
    build: (src) => {
      if (src.buchfuehrung === "selbst") return src.buchhaltung || src.gf;
      if (src.kanzlei && !src.kanzleiAbgelehnt) return src.kanzlei;
      return src.buchhaltung || src.gf;
    },
  },
  {
    questionId: "BU07",
    fieldKey: "ablauf",
    build: (src) =>
      src.kanzlei && !src.kanzleiAbgelehnt
        ? `Belege und Auswertungen werden an die Steuerkanzlei ${src.kanzlei} übergeben. Bitte Weg, Termin und Nachweis ergänzen.`
        : "",
  },
  { questionId: "AW01", fieldKey: "elektronisch", build: (src) => src.archiv },
  { questionId: "G01", fieldKey: "ablage", build: (src) => src.archiv },
  { questionId: "G01", fieldKey: "ort", build: (src) => src.archiv },
  { questionId: "G05", fieldKey: "rolleFristen", build: (src) => src.gf },
  { questionId: "AF03", fieldKey: "wer", build: (src) => src.gf },
  { questionId: "F05", fieldKey: "kanzleiName", build: (src) => (src.kanzleiAbgelehnt ? "" : src.kanzlei) },
  { questionId: "F05", fieldKey: "leistungsumfang", build: kanzleiUmfang },
  {
    questionId: "AU01",
    fieldKey: "dienstleister",
    build: (src) =>
      src.kanzlei && !src.kanzleiAbgelehnt
        ? `Steuerkanzlei ${src.kanzlei}: steuerliche Beratung und Abschluss. Weitere Dienstleister bitte ergänzen, falls vorhanden.`
        : "",
  },
  {
    questionId: "AU05",
    fieldKey: "grenzen",
    build: (src) => {
      if (!src.kanzlei || src.kanzleiAbgelehnt) return "";
      if (src.buchhaltung) {
        return `Die Steuerkanzlei ${src.kanzlei} übernimmt die vereinbarten steuerlichen Aufgaben. Die Verantwortung für Belege und die Ordnungsmäßigkeit der Aufzeichnungen bleibt bei ${src.buchhaltung} bzw. der Geschäftsleitung.`;
      }
      return `Die Steuerkanzlei ${src.kanzlei} übernimmt die vereinbarten steuerlichen Aufgaben. Die Verantwortung für Belege und die Ordnungsmäßigkeit der Aufzeichnungen bleibt beim Unternehmen.`;
    },
  },
  { questionId: "PZ00", fieldKey: "ansprechpartner", build: (src) => src.gf },
  { questionId: "I01", fieldKey: "pfleger", build: (src) => src.gf },
  { questionId: "I05", fieldKey: "speicherortHistorie", build: (src) => src.archiv },
];

export const ANGABEN_VORSCHLAG_FELDER: ReadonlyArray<{ questionId: string; fieldKey: string }> = MAPPINGS.map(
  (item) => ({ questionId: item.questionId, fieldKey: item.fieldKey }),
);

const TARGET_KEYS = new Set(MAPPINGS.map((item) => `${item.questionId}.${item.fieldKey}`));

export function isAngabenVorschlagTarget(questionId: string, fieldKey: string): boolean {
  return TARGET_KEYS.has(`${questionId}.${fieldKey}`);
}

export function angabenVorschlagKey(questionId: string, fieldKey: string): string {
  return `${questionId}.${fieldKey}`;
}

function fieldValue(answers: IntakeAnswers, questionId: string, fieldKey: string): string {
  return asText(catalogValue(answers, questionId, fieldKey));
}

export function visibleAngabenWert(value: unknown): string {
  return asText(value);
}

function sameText(left: string, right: string): boolean {
  return left.trim() === right.trim();
}

export function angabenVorschlagStand(
  answers: IntakeAnswers,
  questionId: string,
  fieldKey: string,
): AngabenVorschlagFeldStand | undefined {
  return answers.module?.angabenVorschlag?.[angabenVorschlagKey(questionId, fieldKey)];
}

export function vorschlagTextFuerFeld(answers: IntakeAnswers, questionId: string, fieldKey: string): string {
  if (questionId === "I04" && fieldKey === "name") return "";
  if (/00$/.test(questionId) && fieldKey === "verantwortlich") return "";
  const mapping = MAPPINGS.find((item) => item.questionId === questionId && item.fieldKey === fieldKey);
  if (!mapping) return "";
  const src = angabenQuellen(answers);
  if (questionId === "A01" && fieldKey === "gf") return asText(answers.module?.stammdaten?.gf) || asText(answers.gf);
  if (questionId === "F01" && fieldKey === "buchhaltung") {
    return asText(answers.module?.stammdaten?.buchhaltung) || asText(answers.buchhaltung);
  }
  if (questionId === "B01" && fieldKey === "it") {
    return asText(answers.module?.stammdaten?.it) || asText(answers.it);
  }
  if (questionId === "F05" && fieldKey === "kanzleiName") {
    if (src.kanzleiAbgelehnt) return "";
    return asText(answers.module?.stammdaten?.kanzlei) || asText(answers.steuerberater);
  }
  if ((questionId === "G01" && (fieldKey === "ablage" || fieldKey === "ort")) || questionId === "AR04" || questionId === "AW01" || questionId === "I05") {
    if (fieldKey === "ablage" || fieldKey === "ort" || fieldKey === "elektronisch" || fieldKey === "speicherortHistorie") {
      /* keep mapping */
    }
  }
  return mapping.build(src).trim();
}

export function computeAngabenVorschlag(
  answers: IntakeAnswers,
  questionId: string,
  fieldKey: string,
  visibleValue?: unknown,
): AngabenVorschlag | null {
  const text = vorschlagTextFuerFeld(answers, questionId, fieldKey);
  if (!text) return null;
  const value = visibleAngabenWert(visibleValue !== undefined ? visibleValue : fieldValue(answers, questionId, fieldKey));
  const stand = angabenVorschlagStand(answers, questionId, fieldKey);
  const accepted = stand?.accepted?.trim() ?? "";
  const dismissed = stand?.dismissed?.trim() ?? "";
  if (value && sameText(value, text)) return null;
  if (!value) {
    if (dismissed && sameText(dismissed, text)) return null;
    return { questionId, fieldKey, text, modus: "vorschlag" };
  }
  if (accepted && sameText(value, accepted) && !sameText(text, accepted)) {
    return { questionId, fieldKey, text, modus: "geaendert" };
  }
  return null;
}

export function listAngabenVorschlaege(answers: IntakeAnswers): AngabenVorschlag[] {
  const out: AngabenVorschlag[] = [];
  for (const field of ANGABEN_VORSCHLAG_FELDER) {
    const item = computeAngabenVorschlag(answers, field.questionId, field.fieldKey);
    if (item) out.push(item);
  }
  return out;
}

function withAngabenStand(
  answers: IntakeAnswers,
  questionId: string,
  fieldKey: string,
  patch: AngabenVorschlagFeldStand,
): IntakeAnswers {
  const id = angabenVorschlagKey(questionId, fieldKey);
  const current = { ...(answers.module?.angabenVorschlag ?? {}) };
  const nextStand = { ...(current[id] ?? {}), ...patch };
  if (!nextStand.accepted) delete nextStand.accepted;
  if (!nextStand.dismissed) delete nextStand.dismissed;
  if (Object.keys(nextStand).length) current[id] = nextStand;
  else delete current[id];
  const module = { ...modulZustand(answers), ...(answers.module ?? {}) };
  return {
    ...answers,
    module: {
      ...module,
      angabenVorschlag: Object.keys(current).length ? current : undefined,
    },
  };
}

function writeCatalogText(answers: IntakeAnswers, questionId: string, fieldKey: string, text: string): IntakeAnswers {
  const current = answers.katalog?.[questionId] ?? {};
  const values = { ...(current.values ?? {}) };
  if (questionId === "E05" && fieldKey === "systeme") {
    values.systeme = text ? [text] : [];
  } else if (!text) {
    delete values[fieldKey];
  } else {
    values[fieldKey] = text;
  }
  const cleared = new Set(current.cleared ?? []);
  if (text) cleared.delete(fieldKey);
  return {
    ...answers,
    katalog: {
      ...(answers.katalog ?? {}),
      [questionId]: {
        ...current,
        values,
        cleared: cleared.size ? [...cleared] : undefined,
      },
    },
  };
}

/**
 * Übernehmen: schreibt den Baustein in den Feldwert (oder über rewrite)
 * und merkt den übernommenen Text. Der Vorschlag selbst wird nicht als Antwort gespeichert.
 */
export function uebernehmeAngabenVorschlag(
  answers: IntakeAnswers,
  questionId: string,
  fieldKey: string,
  text: string,
  rewrite?: (answers: IntakeAnswers, text: string) => IntakeAnswers,
): IntakeAnswers {
  const trimmed = text.trim();
  const written = rewrite ? rewrite(answers, trimmed) : writeCatalogText(answers, questionId, fieldKey, trimmed);
  return withAngabenStand(written, questionId, fieldKey, { accepted: trimmed, dismissed: undefined });
}

export function verwerfeAngabenVorschlag(
  answers: IntakeAnswers,
  questionId: string,
  fieldKey: string,
  text: string,
): IntakeAnswers {
  return withAngabenStand(answers, questionId, fieldKey, { dismissed: text.trim() });
}

/**
 * Merkt einen bereits gespeicherten Wert als übernommen, wenn er genau
 * dem aktuellen Vorschlag entspricht. Ändert keine Feldwerte.
 */
export function merkePassendeAngabenVorschlaege(answers: IntakeAnswers): IntakeAnswers {
  let next = answers;
  let changed = false;
  for (const field of ANGABEN_VORSCHLAG_FELDER) {
    const text = vorschlagTextFuerFeld(next, field.questionId, field.fieldKey);
    const value = fieldValue(next, field.questionId, field.fieldKey);
    if (!text || !value || !sameText(value, text)) continue;
    const stand = angabenVorschlagStand(next, field.questionId, field.fieldKey);
    if (stand?.accepted && sameText(stand.accepted, text)) continue;
    next = withAngabenStand(next, field.questionId, field.fieldKey, { accepted: text });
    changed = true;
  }
  return changed ? next : answers;
}

export function angabenVorschlagKapitelText(chapters: ReadonlyArray<{ title?: string; body?: string } | string>): string {
  return chapters
    .map((chapter) => (typeof chapter === "string" ? chapter : `${chapter.title ?? ""}\n${chapter.body ?? ""}`))
    .join("\n");
}
