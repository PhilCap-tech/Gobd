/**
 * Statusableitung und Betriebs-Check für die 24 Module.
 */
import type { IntakeAnswers } from "@/lib/types";
import { grundVorhanden } from "@/lib/module/grund";
import { MODULE, modulById, modulFragen } from "@/lib/module/katalog";
import type {
  CheckAntwort,
  CheckKey,
  ModulEintrag,
  ModulStatus,
  FeldSync,
  ModulZustand,
  SoftwareBeitrag,
  Stammdaten,
  BuchfuehrungArt,
} from "@/lib/module/typen";
import { BUCHFUEHRUNG_ARTEN, CHECK_KEYS, MODUL_STATUSES } from "@/lib/module/typen";
import { einstiegVorschlaegeFuerBetriebsCheck } from "@/lib/basis-modul-vorschau";
import {
  KANZLEI_HILFE,
  KANZLEI_LABEL,
  RETOUREN_HILFE,
  activitySelected,
  selectedActivities,
  suggestionCountsAsAnswered,
} from "@/lib/modul-verstaendnis";

export const CHECK_FRAGEN: Array<{ key: CheckKey; label: string; hilfe: string }> = [
  { key: "bargeld", label: "Bargeld oder Kasse", hilfe: "Elektronische Kasse, POS oder offene Ladenkasse." },
  { key: "lager", label: "Lager oder Warenwirtschaft", hilfe: "Bestandsführung, Inventur oder Warenwirtschaftssystem." },
  { key: "personal", label: "Personal und Lohnabrechnung", hilfe: "Eigene Beschäftigte oder Lohnabrechnung (intern oder extern)." },
  { key: "zeiterfassung", label: "Zeiterfassung", hilfe: "Elektronische oder manuelle Erfassung von Arbeitszeiten." },
  { key: "online", label: "Onlineshop, Marktplätze oder Plattformen", hilfe: "Eigener Shop oder Verkauf über Marktplätze." },
  { key: "retouren", label: "Retouren und Erstattungen", hilfe: RETOUREN_HILFE },
  { key: "papier", label: "Papierbelege", hilfe: "Rechnungen oder Belege, die als Papier ankommen." },
  { key: "erechnung", label: "Elektronische Belege und E-Rechnungen", hilfe: "PDF-Rechnungen, XRechnung, ZUGFeRD oder andere strukturierte Formate." },
  { key: "anlagen", label: "Anlagevermögen", hilfe: "Aktive Anlagenbuchhaltung oder AfA-Verzeichnis." },
  { key: "kanzlei", label: KANZLEI_LABEL, hilfe: KANZLEI_HILFE },
  { key: "branche", label: "Branchenspezifische Abläufe", hilfe: "Zum Beispiel Bau, Vermietung, Praxis, Gastro, Taxi, Produktion." },
  { key: "zahlungsdienstleister", label: "Zahlungsdienstleister", hilfe: "PayPal, Stripe, Klarna, Kartenterminal oder ähnliche Anbieter." },
];

export const BRANCHEN_VORLAGEN = [
  {
    id: "dienstleister",
    label: "Dienstleister / Freiberufler",
    check: { bargeld: "nein", lager: "nein", personal: "unbekannt", zeiterfassung: "unbekannt", online: "nein", retouren: "nein", papier: "ja", erechnung: "ja", anlagen: "unbekannt", kanzlei: "ja", branche: "nein", zahlungsdienstleister: "unbekannt" } satisfies Partial<Record<CheckKey, CheckAntwort>>,
    moduleHint: ["m02", "m03", "m04", "m05", "m06", "m07", "m09"],
  },
  {
    id: "handel",
    label: "Handel mit Kasse und Lager",
    check: { bargeld: "ja", lager: "ja", personal: "unbekannt", zeiterfassung: "unbekannt", online: "nein", retouren: "ja", papier: "ja", erechnung: "ja", anlagen: "unbekannt", kanzlei: "ja", branche: "nein", zahlungsdienstleister: "ja" },
    moduleHint: ["m02", "m03", "m04", "m05", "m06", "m07", "m08", "m10", "m13"],
  },
  {
    id: "gastro",
    label: "Gastronomie / Hotel",
    check: { bargeld: "ja", lager: "ja", personal: "ja", zeiterfassung: "ja", online: "unbekannt", retouren: "nein", papier: "ja", erechnung: "ja", anlagen: "unbekannt", kanzlei: "ja", branche: "ja", zahlungsdienstleister: "ja" },
    moduleHint: ["m08", "m10", "m12", "m14"],
  },
  {
    id: "baeckerei",
    label: "Bäckerei / Lebensmittelhandwerk",
    check: { bargeld: "ja", lager: "ja", personal: "ja", zeiterfassung: "ja", online: "unbekannt", retouren: "nein", papier: "ja", erechnung: "ja", anlagen: "ja", kanzlei: "ja", branche: "ja", zahlungsdienstleister: "ja" },
    moduleHint: ["m08", "m10", "m12", "m14"],
  },
  {
    id: "handwerk",
    label: "Handwerk / Bau",
    check: { bargeld: "nein", lager: "unbekannt", personal: "ja", zeiterfassung: "ja", online: "nein", retouren: "nein", papier: "ja", erechnung: "ja", anlagen: "ja", kanzlei: "ja", branche: "ja", zahlungsdienstleister: "unbekannt" },
    moduleHint: ["m02", "m04", "m11", "m12", "m14"],
  },
  {
    id: "ecommerce",
    label: "E-Commerce",
    check: { bargeld: "nein", lager: "ja", personal: "unbekannt", zeiterfassung: "unbekannt", online: "ja", retouren: "ja", papier: "unbekannt", erechnung: "ja", anlagen: "unbekannt", kanzlei: "ja", branche: "nein", zahlungsdienstleister: "ja" },
    moduleHint: ["m05", "m10", "m13"],
  },
] as const;

export type SoftwarePreset = {
  id: string;
  label: string;
  /** Katalog- und Modulfragen, die vorbelegt werden (nur Werte, kein Status). */
  values: Record<string, Record<string, unknown>>;
  stammdaten?: Partial<Stammdaten>;
};

export const SOFTWARE_PRESETS: SoftwarePreset[] = [
  {
    id: "datev",
    label: "DATEV",
    values: {
      B01: { systeme: [{ name: "DATEV", funktion: "Finanzbuchhaltung", typ: "fibu" }] },
      BU01: { kontenrahmen: "SKR 03" },
    },
    stammdaten: { fibu: "DATEV" },
  },
  {
    id: "lexoffice",
    label: "lexoffice",
    values: {
      B01: { systeme: [{ name: "lexoffice", funktion: "Finanzbuchhaltung und Rechnungen", typ: "fibu" }] },
      E05: { systeme: ["lexoffice"] },
    },
    stammdaten: { fibu: "lexoffice" },
  },
  {
    id: "sevdesk",
    label: "sevDesk",
    values: {
      B01: { systeme: [{ name: "sevDesk", funktion: "Finanzbuchhaltung und Rechnungen", typ: "fibu" }] },
      E05: { systeme: ["sevDesk"] },
    },
    stammdaten: { fibu: "sevDesk" },
  },
  {
    id: "shopify",
    label: "Shopify",
    values: {
      EC02: { system: "Shopify" },
    },
    stammdaten: { shop: "Shopify" },
  },
  {
    id: "pos",
    label: "Kassensystem (POS)",
    values: {},
  },
];

/** Anzeige in Übersicht und PDF. Enum-Werte (tool, extern, offen, nicht_vorhanden) bleiben. */
export const STATUS_LABEL: Record<ModulStatus, string> = {
  tool: "Im Tool beschreiben",
  extern: "durch bestehende Dokumentation abgedeckt",
  offen: "Später ausfüllen",
  nicht_vorhanden: "nicht vorhanden",
  nicht_relevant: "Nicht relevant",
};

/** Bezeichnung in der Status-Auswahl auf „Module und Dokumentationsstatus“. */
export const STATUS_OPTION_LABEL: Record<ModulStatus, string> = {
  tool: "Im Tool beschreiben",
  extern: "bestehende Dokumentation",
  offen: "Später ausfüllen",
  nicht_vorhanden: "nicht vorhanden",
  nicht_relevant: "Nicht relevant",
};

/** Ein Satz je Option, Sie-Form, ohne Rechtsanspruch. */
export const STATUS_HILFE: Record<ModulStatus, string> = {
  tool: "Sie beantworten die Fragen zu diesem Modul hier; die Angaben erscheinen im Gesamt-PDF.",
  extern: "Sie haben die Beschreibung schon und verlinken oder laden sie hier hoch.",
  offen: "Sie haben noch nicht genügend Informationen (zum Beispiel, weil der Prozess unklar ist oder ein Mitarbeiter fehlt) und füllen das Modul später aus; es bleibt als offene Aufgabe sichtbar, bis Sie es beschreiben oder auf „nicht vorhanden“ setzen.",
  nicht_vorhanden: "Diesen Ablauf gibt es in Ihrem Betrieb nicht; Sie schließen ihn bewusst aus.",
  nicht_relevant: "Sie haben diesen Bereich in der Übersicht Ihrer Firma als nicht relevant markiert.",
};

export function emptyModulZustand(): ModulZustand {
  return { version: 1, check: {}, status: {} };
}

export function isGesamt(answers: IntakeAnswers | null | undefined): boolean {
  return Boolean(answers?.module);
}

const MODUL_STATUS_VALUES = new Set<ModulStatus>(MODUL_STATUSES);

function modulStatusMap(value: unknown): Record<string, ModulEintrag> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, ModulEintrag> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as ModulEintrag;
    if (!MODUL_STATUS_VALUES.has(raw.status)) continue;
    out[key] = {
      ...raw,
      uploadAt: typeof raw.uploadAt === "string" ? raw.uploadAt : undefined,
    };
  }
  return out;
}

export function modulZustand(answers: IntakeAnswers | null | undefined): ModulZustand {
  const raw = answers?.module;
  if (!raw || typeof raw !== "object") return emptyModulZustand();
  const check =
    raw.check && typeof raw.check === "object" ? raw.check : emptyModulZustand().check;
  return {
    ...emptyModulZustand(),
    ...raw,
    check,
    status: modulStatusMap(raw.status),
    buchfuehrung: parseBuchfuehrung((raw as ModulZustand).buchfuehrung),
  };
}

const AUTO_REASON: Partial<Record<CheckKey, string>> = {
  bargeld: "Kein Bargeldgeschäft und keine Kasse laut Betriebs-Check.",
  lager: "Keine Warenwirtschaft und kein Lager laut Betriebs-Check.",
  personal: "Keine Personalabrechnung laut Betriebs-Check.",
  online: "Kein Onlineshop und keine Marktplätze laut Betriebs-Check.",
  papier: "Keine Papierbelege laut Betriebs-Check.",
  erechnung: "Keine elektronischen Belege und keine E-Rechnungen laut Betriebs-Check.",
  anlagen: "Kein Anlagevermögen mit eigener Anlagenbuchhaltung laut Betriebs-Check.",
  branche: "Keine branchenspezifischen Abläufe laut Betriebs-Check.",
};

/**
 * Trigger, die ein Betriebsmodul einschalten.
 * Modul 13 hängt an Online oder Retouren, Modul 12 an Personal oder Zeiterfassung.
 */
function triggerKeys(modulId: string, trigger: CheckKey | undefined): CheckKey[] {
  if (modulId === "m13") return ["online", "retouren"];
  if (modulId === "m12") return ["personal", "zeiterfassung"];
  return trigger ? [trigger] : [];
}

/** Abgeleiteter Status, wenn kein ausdrücklicher Status gesetzt ist. */
export function derivedModulStatus(zustand: ModulZustand, modulId: string): ModulEintrag {
  const modul = modulById(modulId);
  if (!modul) return { status: "offen" };
  if (modul.typ === "kern" || modul.typ === "regel") return { status: "tool" };
  const keys = triggerKeys(modul.id, modul.trigger);
  if (!keys.length) return { status: "offen" };
  const answers = keys.map((key) => zustand.check[key]);
  if (answers.some((value) => value === "ja")) return { status: "tool" };
  if (answers.every((value) => value === "nein")) {
    const reasonKey = modul.id === "m13" ? "online" : modul.id === "m12" ? "personal" : modul.trigger;
    return {
      status: "nicht_vorhanden",
      reason: (reasonKey && AUTO_REASON[reasonKey]) || "Laut Betriebs-Check nicht vorhanden.",
    };
  }
  return { status: "offen" };
}

/**
 * „Nicht relevant“ ist gesperrt, solange die Angaben der Firma den Bereich bejahen
 * (F-F2, sonst widerspricht das Kapitel dem Rest des Dokuments):
 * - `check`: mindestens ein Betriebs-Check-Schlüssel des Moduls steht auf „ja“
 *   (m05 erechnung, m06 papier, m08 bargeld, m10 lager, m11 anlagen,
 *   m12 personal oder zeiterfassung, m13 online oder retouren, m14 branche);
 * - `stammdaten`: das Stammdatenfeld des Moduls nennt ein System
 *   (m08 Kasse, m10 Warenwirtschaft, m12 Lohn, m13 Shop).
 * Grundmodule und Regelmodule haben keinen Betriebs-Check-Schlüssel und bleiben unberührt.
 */
const SPERRE_STAMMDATEN: Record<string, keyof Stammdaten> = {
  m08: "kasse",
  m10: "warenwirtschaft",
  m12: "lohn",
  m13: "shop",
};

/**
 * Angabe, die ein System ausschließt („keine“, „keins mehr“, „Kein Lager“, „nein“, „-“,
 * „nicht vorhanden“, „ohne Kasse“ …). Alles andere gilt als eingetragenes System.
 */
const VERNEINT_ANFANG =
  /^(kein\p{L}*|nein|nicht|nichts|ohne|entfällt|entfaellt|n\/a|n\.a\.|na|0|-+|–|—|\/)(?![\p{L}\p{N}])/iu;
const VERNEINT_UEBERALL =
  /(?<![\p{L}])(nicht\s+(?:mehr\s+)?(?:vorhanden|genutzt|im\s+einsatz|relevant)|nicht\s+mehr|entfällt|entfaellt|abgeschafft|aufgegeben|gekündigt|gekuendigt)(?![\p{L}])/iu;

/**
 * F2, nur die eindeutigen Randfälle: eine Verneinung, der ein anderes System folgt
 * („Alte Kasse abgeschafft, jetzt Orderbird“) oder eine Einschränkung („Nicht alle Filialen: Kasse X“),
 * schließt kein System aus. Umgekehrt ist „Kasse: keine“ oder „Excel (kein WaWi)“ verneint.
 */
const VERNEINT_MIT_FOLGESYSTEM =
  /(?<![\p{L}])(?:abgeschafft|aufgegeben|gekündigt|gekuendigt|nicht\s+mehr(?:\s+(?:vorhanden|genutzt|im\s+einsatz))?)\s*[,;:]?\s*(?:jetzt|nun|dafür|dafuer|ersetzt\s+durch|neu|stattdessen)\s+(?!kein)\S/iu;
const EINSCHRAENKUNG_ANFANG = /^nicht\s+(?:alle|jede[rsn]?|immer|überall|ueberall|nur)(?![\p{L}])/iu;
const VERNEINT_NACHGESTELLT =
  /(?:[:,]\s*(?:kein\p{L}*|nein|nicht\s+vorhanden|nichts)\s*[.!]?|\(\s*(?:kein\p{L}*|nein|nicht\s+vorhanden|nichts)[^()]*\)\s*[.!]?)$/iu;

export function istVerneint(text: string): boolean {
  const value = text.normalize("NFC").trim();
  if (!value) return true;
  if (VERNEINT_NACHGESTELLT.test(value)) return true;
  if (EINSCHRAENKUNG_ANFANG.test(value) || VERNEINT_MIT_FOLGESYSTEM.test(value)) return false;
  return VERNEINT_ANFANG.test(value) || VERNEINT_UEBERALL.test(value);
}

/**
 * Felder im Fragebogen, in denen ein System des Bereichs stehen kann
 * (Stammdaten-Abgleich, siehe STAMM_TEXT_FELDER): Frage, Feld, Anzeigename.
 */
const SPERRE_MODULFELDER: Record<string, Array<[string, string, string]>> = {
  m08: [["KA01", "system", "Kassensystem"], ["A01", "gastroKasse", "Kasse in der Gastronomie"], ["A03", "kasse", "Vorsysteme: Kasse"]],
  m10: [["WW01", "system", "Warenwirtschaftssystem"], ["A01", "onlineWawi", "Warenwirtschaft im Onlinehandel"], ["A03", "lager", "Vorsysteme: Lager"]],
  m12: [["LO01", "system", "Lohnsystem"], ["A03", "lohn", "Vorsysteme: Lohn"]],
  m13: [
    ["EC02", "system", "Shopsystem"],
    ["A01", "onlineShop", "Onlineshop"],
    ["A03", "shop", "Vorsysteme: Shop"],
    ["A03", "plattformen", "Vorsysteme: Plattformen"],
  ],
};

/** Stichworte in Name oder Funktion einer Karte der Systemliste (B01, speist Modul 14, 17 und Anhang D). */
const SPERRE_SYSTEMLISTE: Record<string, RegExp> = {
  m08: /(?<![\p{L}])(?:kasse|kassen|registrierkasse|pos(?![\p{L}])|tse(?![\p{L}]))/iu,
  m10: /(?<![\p{L}])(?:warenwirtschaft|wawi|lager|inventur|erp(?![\p{L}]))/iu,
  m12: /(?<![\p{L}])(?:lohn|gehalt|payroll|personalabrechnung|zeiterfassung)/iu,
  m13: /(?<![\p{L}])(?:(?:online|web)?shop|marktplatz|marktplätze|amazon|ebay|etsy|woocommerce|magento)/iu,
};

export type NichtRelevantSperre = {
  /** Wo die Angabe steht: Betriebs-Check, Stammdaten, Feld im Fragebogen oder Systemliste. */
  art: "check" | "stammdaten" | "modulfeld" | "systemliste";
  /** Anzeigename der auslösenden Angabe. */
  angabe: string;
  /** Frage des Fragebogens, in der die Angabe steht (modulfeld, systemliste). */
  frageId?: string;
  /** Feld in dieser Frage (modulfeld). */
  feld?: string;
  /** Betriebs-Check-Schlüssel der auslösenden Antwort (check). */
  checkKey?: CheckKey;
} | null;

function asRowsOf(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    : [];
}

export function nichtRelevantSperre(zustand: ModulZustand, modulId: string, katalog?: IntakeAnswers["katalog"]): NichtRelevantSperre {
  const modul = modulById(modulId);
  if (!modul || modul.typ === "kern") return null;
  const checkKey = triggerKeys(modul.id, modul.trigger).find((key) => zustand.check[key] === "ja");
  if (checkKey) return { art: "check", angabe: CHECK_FRAGEN.find((frage) => frage.key === checkKey)?.label ?? checkKey, checkKey };
  const stammKey = SPERRE_STAMMDATEN[modul.id];
  const value = stammKey ? zustand.stammdaten?.[stammKey]?.trim() : "";
  if (stammKey && value && !istVerneint(value)) return { art: "stammdaten", angabe: STAMM_ANZEIGE[stammKey] ?? stammKey };
  if (!katalog) return null;
  for (const [frageId, key, label] of SPERRE_MODULFELDER[modul.id] ?? []) {
    const raw = katalog[frageId]?.values?.[key];
    const text = typeof raw === "string" ? raw.trim() : "";
    // Vorsysteme (A03) sind ja/nein/unbekannt, die Systemfelder Freitext.
    const gesetzt = frageId === "A03" ? text === "ja" : text !== "" && !istVerneint(text);
    if (gesetzt) return { art: "modulfeld", angabe: label, frageId, feld: key };
  }
  const muster = SPERRE_SYSTEMLISTE[modul.id];
  if (muster) {
    for (const row of asRowsOf(katalog.B01?.values?.systeme)) {
      const name = String(row.name ?? "").trim();
      if (!name || istVerneint(name)) continue;
      const funktion = String(row.funktion ?? "").trim();
      if (muster.test(name) || (funktion && !istVerneint(funktion) && muster.test(funktion))) {
        return { art: "systemliste", angabe: name, frageId: "B01" };
      }
    }
  }
  return null;
}

const STAMM_ANZEIGE: Partial<Record<keyof Stammdaten, string>> = {
  kasse: "Kasse",
  warenwirtschaft: "Warenwirtschaft",
  lohn: "Lohnabrechnung",
  shop: "Shop",
};

/**
 * „Nicht relevant“ gespeichert, aber ohne Grund (Alteintrag aus der Zeit vor dem Pflichtgrund)
 * und nicht schon durch Grundmodul oder Sperre außer Kraft: gilt nicht als erledigt (N-2).
 */
export function nichtRelevantGrundFehlt(answers: IntakeAnswers, modulId: string): boolean {
  const zustand = modulZustand(answers);
  const stored = zustand.status[modulId];
  if (stored?.status !== "nicht_relevant" || grundVorhanden(stored.reason)) return false;
  return modulById(modulId)?.typ !== "kern" && !nichtRelevantSperre(zustand, modulId, answers.katalog);
}

export function effectiveModulStatus(answers: IntakeAnswers, modulId: string): ModulEintrag {
  const zustand = modulZustand(answers);
  const stored = zustand.status[modulId];
  // Ein „Nicht relevant“-Eintrag gilt nicht, wenn das Modul Grundmodul ist oder die Angaben den Bereich bejahen.
  if (stored?.status === "nicht_relevant" && (modulById(modulId)?.typ === "kern" || nichtRelevantSperre(zustand, modulId, answers.katalog))) {
    return (stored.vorher as ModulEintrag | undefined) ?? derivedModulStatus(zustand, modulId);
  }
  // Alteintrag ohne Grund: gilt nicht als erledigt, das Modul bleibt ein offener Punkt (N-2).
  if (stored?.status === "nicht_relevant" && !grundVorhanden(stored.reason)) return { status: "offen" };
  return stored ?? derivedModulStatus(zustand, modulId);
}

/** Module, die im Gesamtdokument beschrieben werden müssen (nicht „nicht vorhanden“). */
export function activeModules(answers: IntakeAnswers): typeof MODULE {
  if (!isGesamt(answers)) return [];
  return MODULE.filter((modul) => effectiveModulStatus(answers, modul.id).status !== "nicht_vorhanden");
}

/** Module mit Status „tool“ — Fragen werden gestellt. */
export function toolModules(answers: IntakeAnswers): typeof MODULE {
  return activeModules(answers).filter((modul) => effectiveModulStatus(answers, modul.id).status === "tool");
}

export function setCheckAntwort(answers: IntakeAnswers, key: CheckKey, value: CheckAntwort): IntakeAnswers {
  const zustand = { ...modulZustand(answers), check: { ...modulZustand(answers).check, [key]: value } };
  return { ...answers, module: zustand };
}

export function setModulEintrag(answers: IntakeAnswers, modulId: string, eintrag: ModulEintrag | null): IntakeAnswers {
  const status = { ...modulZustand(answers).status };
  if (eintrag) status[modulId] = eintrag;
  else delete status[modulId];
  return { ...answers, module: { ...modulZustand(answers), status } };
}

export function setStammdaten(answers: IntakeAnswers, patch: Partial<Stammdaten>): IntakeAnswers {
  const zustand = modulZustand(answers);
  return {
    ...answers,
    module: { ...zustand, stammdaten: { ...(zustand.stammdaten ?? {}), ...patch } },
  };
}

export function setBuchfuehrung(answers: IntakeAnswers, value: BuchfuehrungArt | ""): IntakeAnswers {
  const zustand = modulZustand(answers);
  const next = { ...zustand };
  if (value) next.buchfuehrung = value;
  else delete next.buchfuehrung;
  return { ...answers, module: next };
}

function parseBuchfuehrung(value: unknown): BuchfuehrungArt | undefined {
  return typeof value === "string" && (BUCHFUEHRUNG_ARTEN as readonly string[]).includes(value)
    ? (value as BuchfuehrungArt)
    : undefined;
}

/**
 * Einheitlicher AF01-Wortlaut für Vorlage und Muster.
 * Wortlaut des Prüfers zu § 147 Abs. 1, 3, 4 AO.
 */
export const AF01_ZUORDNUNG =
  "Jeder Unterlagenart wird ihre Frist nach § 147 Abs. 1, 3 AO zugeordnet: Bücher, Aufzeichnungen, Inventare, Jahresabschlüsse, Lageberichte, Eröffnungsbilanz sowie Arbeitsanweisungen und Organisationsunterlagen 10 Jahre; Buchungsbelege 8 Jahre, auch wenn sie zugleich Handels- oder Geschäftsbrief sind; übrige empfangene Handels- und Geschäftsbriefe, Kopien abgesandter und sonstige steuerlich bedeutsame Unterlagen 6 Jahre; Lieferscheine ohne Belegfunktion bis zum Erhalt bzw. Versand der Rechnung (§ 147 Abs. 3 Satz 3, 4 AO). Die Frist beginnt mit dem Schluss des Kalenderjahres, in dem die Unterlage entstanden ist (§ 147 Abs. 4 AO); vor einer Löschung wird die Ablaufhemmung nach § 147 Abs. 3 Satz 5 AO geprüft.";

/** Schlanke Branchenvorlagen-Vorschläge für das Intake (ohne Muster-PDF-Volumen). */
const VORLAGE_VALUES: Record<string, Record<string, Record<string, unknown>>> = {
  dienstleister: {
    UO02: { kunden: ["Geschäftskunden (B2B)"], taetigkeiten: "B2B-Beratung und Projektleistungen, Abschläge/Schluss, keine Kasse/Lager" },
    UO03: { organigramm: "ja" },
    AR01: { nummernkreis: "Fortlaufend je Geschäftsjahr" },
    AR04: { abschlaege: "Abschläge bei Projekten, Schlussrechnung mit Bezug" },
    ER01: { formate: ["PDF", "ZUGFeRD", "XRechnung"] },
    BU07: { umfang: "FiBu, USt-Voranmeldung, Jahresabschluss, Lohn" },
  },
  handel: {
    UO02: { kunden: ["Privatkunden (B2C)", "Geschäftskunden (B2B)"], taetigkeiten: "Einzel-/Großhandel mit Kasse und Lager" },
    KA01: { kassenart: "Elektronisches Kassensystem mit TSE" },
  },
  ecommerce: {
    UO02: { kunden: ["Privatkunden (B2C)"], taetigkeiten: "Onlineshop und Marktplätze" },
    EC01: { kanaele: "Eigener Onlineshop, Marktplatz" },
  },
  gastro: {
    UO02: { kunden: ["Privatkunden (B2C)"], taetigkeiten: "Gastronomie / Hotel mit Tagesgeschäft und Veranstaltungen" },
    KA01: { kassenart: "Elektronisches Kassensystem mit TSE" },
    BS01: { art: ["Gastronomie / Hotel"], vorgaenge: "Kasse/TSE, Wareneinkauf Küche, Personalzeiten, Kartenzahlung" },
  },
  baeckerei: {
    UO02: { kunden: ["Privatkunden (B2C)"], taetigkeiten: "Herstellung und Verkauf von Backwaren im Ladengeschäft, mit Tagesabschluss an der Kasse" },
    KA01: { kassenart: "Elektronisches Kassensystem mit TSE" },
    BS01: { art: ["Produktion und Fertigung"], vorgaenge: "Herstellung und Verkauf von Backwaren, Kasse/TSE, Wareneinkauf (Mehl, Zutaten), Personalzeiten, Kartenzahlung" },
  },
  handwerk: {
    UO02: { kunden: ["Geschäftskunden (B2B)", "Privatkunden (B2C)"], taetigkeiten: "Handwerk / Bau mit Projekten, Abschlägen und Material" },
    BS01: { art: ["Handwerk / Bau"], vorgaenge: "Bauprojekte, Aufmaß, Abschläge/Schluss, Material, Nachunternehmer" },
    AR04: { abschlaege: "Abschläge nach Fortschritt, Schlussrechnung mit Bezug" },
  },
};

export function setVorlage(answers: IntakeAnswers, vorlageId: string): IntakeAnswers {
  const vorlage = BRANCHEN_VORLAGEN.find((item) => item.id === vorlageId);
  if (!vorlage) return answers;
  const zustand = modulZustand(answers);
  let next: IntakeAnswers = {
    ...answers,
    module: {
      ...zustand,
      vorlage: vorlage.id,
      check: { ...zustand.check, ...vorlage.check },
    },
  };
  const vorschlaege = VORLAGE_VALUES[vorlage.id];
  if (vorschlaege) next = applyVorlageVorschlaege(next, vorschlaege);
  return next;
}

/** Branchenvorlagen-Vorschläge in leere Katalogfelder schreiben (ohne Status zu setzen). */
export function applyVorlageVorschlaege(
  answers: IntakeAnswers,
  vorschlaege: Record<string, Record<string, unknown>>,
): IntakeAnswers {
  if (!Object.keys(vorschlaege).length) return answers;
  const katalog = { ...(answers.katalog ?? {}) };
  for (const [qid, values] of Object.entries(vorschlaege)) {
    const current = katalog[qid] ?? {};
    const merged = { ...(current.values ?? {}) };
    const vorschlag = { ...(current.vorschlag ?? {}) };
    let wrote = false;
    for (const [key, value] of Object.entries(values)) {
      const existing = merged[key];
      const empty =
        existing == null ||
        existing === "" ||
        (Array.isArray(existing) && existing.length === 0);
      if (!empty) continue;
      merged[key] = value;
      vorschlag[key] = value;
      wrote = true;
    }
    katalog[qid] = wrote ? { ...current, values: merged, vorschlag } : { ...current, values: merged };
  }
  return { ...answers, katalog };
}

function presetValueEmpty(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function stableValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableValue).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${key}:${stableValue(item)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

function sameToken(left: unknown, right: unknown): boolean {
  if (typeof left === "string" && typeof right === "string") return left.trim() === right.trim();
  if (left && right && typeof left === "object" && typeof right === "object" && !Array.isArray(left) && !Array.isArray(right)) {
    const preset = right as Record<string, unknown>;
    const row = left as Record<string, unknown>;
    for (const key of Object.keys(preset)) {
      if (!sameToken(row[key], preset[key])) return false;
    }
    for (const [key, item] of Object.entries(row)) {
      if (key in preset) continue;
      if (item == null || item === "" || (Array.isArray(item) && item.length === 0)) continue;
      return false;
    }
    return true;
  }
  return stableValue(left) === stableValue(right);
}

function insertedTokens(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

function blankValue(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** Nimmt ein unverändertes Vorlagen-Token aus einem Text, einer Liste oder einer Kommaliste. */
function withoutToken(stored: unknown, token: unknown): unknown {
  if (Array.isArray(stored)) return stored.filter((item) => !sameToken(item, token));
  if (typeof stored === "string" && typeof token === "string") {
    const parts = stored.split(",");
    if (parts.length > 1) {
      const kept = parts.map((part) => part.trim()).filter((part) => part && part !== token.trim());
      if (!parts.some((part) => part.trim() === token.trim())) return stored;
      return kept.join(", ");
    }
    if (stored.trim() === token.trim()) return "";
    return stored;
  }
  if (sameToken(stored, token)) return "";
  return stored;
}

function beitragFromPreset(preset: SoftwarePreset): SoftwareBeitrag {
  return {
    stammdaten: { ...(preset.stammdaten ?? {}) },
    katalog: Object.fromEntries(
      Object.entries(preset.values).map(([qid, fields]) => [qid, { ...fields }]),
    ),
  };
}

function fieldTokens(value: unknown): unknown[] {
  return insertedTokens(value).filter((token) => !blankValue(token));
}

function otherPresetProvides(
  remaining: SoftwarePreset[],
  qid: string | null,
  key: string,
  token: unknown,
): boolean {
  for (const preset of remaining) {
    if (!qid) {
      const value = preset.stammdaten?.[key as keyof Stammdaten];
      if (typeof value === "string" && sameToken(value, token)) return true;
      continue;
    }
    const field = preset.values[qid]?.[key];
    if (field == null) continue;
    if (fieldTokens(field).some((item) => sameToken(item, token))) return true;
  }
  return false;
}

function rememberToken(
  map: Record<string, SoftwareBeitrag>,
  presetId: string,
  qid: string | null,
  key: string,
  token: unknown,
): void {
  const current = map[presetId] ?? {};
  if (!qid) {
    const stamm = { ...(current.stammdaten ?? {}) };
    const stammKey = key as keyof Stammdaten;
    if (!stamm[stammKey]) stamm[stammKey] = String(token);
    map[presetId] = { ...current, stammdaten: stamm };
    return;
  }
  const katalog = { ...(current.katalog ?? {}) };
  const fields = { ...(katalog[qid] ?? {}) };
  fields[key] = storeToken(fields[key], token);
  katalog[qid] = fields;
  map[presetId] = { ...current, katalog };
}

function storeToken(current: unknown, token: unknown): unknown {
  if (blankValue(current)) return typeof token === "object" && token ? [token] : token;
  if (Array.isArray(current)) {
    if (current.some((item) => sameToken(item, token))) return current;
    return [...current, token];
  }
  if (sameToken(current, token)) return current;
  return current;
}

function readKatalogField(katalog: IntakeAnswers["katalog"], qid: string, key: string): unknown {
  return katalog?.[qid]?.values?.[key];
}

function writeKatalogField(
  katalog: NonNullable<IntakeAnswers["katalog"]>,
  qid: string,
  key: string,
  value: unknown,
): void {
  const entry = katalog[qid] ?? {};
  const values = { ...(entry.values ?? {}) };
  if (blankValue(value)) delete values[key];
  else values[key] = value;
  katalog[qid] = { ...entry, values };
}

function stripTokenFromField(stored: unknown, token: unknown): unknown {
  return withoutToken(stored, token);
}

/**
 * Vorlage wählen oder, wenn sie schon gewählt ist, wieder abwählen.
 * Abwählen entfernt nur, was diese Vorlage selbst eingetragen hat und
 * was noch unverändert dasteht. Ein bearbeiteter Text und fremde Einträge
 * in derselben Liste bleiben. Liefert eine andere noch gewählte Vorlage
 * denselben Wert, bleibt er stehen.
 */
export function toggleSoftwarePreset(answers: IntakeAnswers, presetId: string): IntakeAnswers {
  const preset = SOFTWARE_PRESETS.find((item) => item.id === presetId);
  if (!preset) return answers;
  const zustand = modulZustand(answers);
  const current = zustand.software ?? [];
  if (current.includes(preset.id)) return removeSoftwarePreset(answers, preset);
  return applySoftwarePreset(answers, preset.id);
}

function removeSoftwarePreset(answers: IntakeAnswers, preset: SoftwarePreset): IntakeAnswers {
  const zustand = modulZustand(answers);
  const remainingIds = (zustand.software ?? []).filter((id) => id !== preset.id);
  const remaining = SOFTWARE_PRESETS.filter((item) => remainingIds.includes(item.id));
  const beitraege: Record<string, SoftwareBeitrag> = { ...(zustand.softwareBeitraege ?? {}) };
  const known = Object.prototype.hasOwnProperty.call(beitraege, preset.id);
  const contribution = known ? (beitraege[preset.id] ?? {}) : beitragFromPreset(preset);
  const stamm = { ...(zustand.stammdaten ?? {}) };
  const katalog = { ...(answers.katalog ?? {}) };

  const dropOrKeep = (qid: string | null, key: string, token: unknown, read: () => unknown, write: (value: unknown) => void) => {
    const stored = read();
    if (blankValue(stored) || blankValue(token)) return;
    const next = stripTokenFromField(stored, token);
    if (stableValue(next) === stableValue(stored)) return;
    if (otherPresetProvides(remaining, qid, key, token)) {
      const owner = remaining[0];
      if (owner) rememberToken(beitraege, owner.id, qid, key, token);
      return;
    }
    write(next);
  };

  for (const [key, value] of Object.entries(contribution.stammdaten ?? {})) {
    if (typeof value !== "string") continue;
    dropOrKeep(
      null,
      key,
      value,
      () => stamm[key as keyof Stammdaten],
      (next) => {
        const stammKey = key as keyof Stammdaten;
        if (blankValue(next)) {
          const successor = remaining.find((item) => item.stammdaten?.[stammKey]?.trim());
          const replacement = successor?.stammdaten?.[stammKey]?.trim() ?? "";
          if (replacement && successor) {
            stamm[stammKey] = replacement;
            rememberToken(beitraege, successor.id, null, stammKey, replacement);
          } else {
            delete stamm[stammKey];
          }
          const activities = selectedActivities(answers, katalog.A01?.values?.branchen);
          for (const [copyId, field] of mirrorFields(stammKey, activities)) {
            const stored = readKatalogField(katalog, copyId, field);
            if (!sameToken(stored, value)) continue;
            writeKatalogField(katalog, copyId, field, replacement);
          }
        } else {
          stamm[stammKey] = String(next);
        }
      },
    );
  }

  for (const [qid, fields] of Object.entries(contribution.katalog ?? {})) {
    for (const [key, value] of Object.entries(fields)) {
      for (const token of fieldTokens(value)) {
        dropOrKeep(
          qid,
          key,
          token,
          () => readKatalogField(katalog, qid, key),
          (next) => writeKatalogField(katalog, qid, key, next),
        );
      }
    }
  }

  delete beitraege[preset.id];
  return {
    ...answers,
    katalog,
    module: {
      ...zustand,
      software: remainingIds,
      stammdaten: stamm,
      softwareBeitraege: Object.keys(beitraege).length ? beitraege : undefined,
    },
  };
}

export function applySoftwarePreset(answers: IntakeAnswers, presetId: string): IntakeAnswers {
  const preset = SOFTWARE_PRESETS.find((item) => item.id === presetId);
  if (!preset) return answers;
  const zustand = modulZustand(answers);
  const software = Array.from(new Set([...(zustand.software ?? []), preset.id]));
  const stamm = { ...(zustand.stammdaten ?? {}) };
  const written: SoftwareBeitrag = { stammdaten: {}, katalog: {} };
  for (const [key, value] of Object.entries(preset.stammdaten ?? {})) {
    const current = stamm[key as keyof Stammdaten];
    if (!String(current ?? "").trim() && value) {
      stamm[key as keyof Stammdaten] = value;
      written.stammdaten![key as keyof Stammdaten] = value;
    }
  }
  let next: IntakeAnswers = {
    ...answers,
    module: { ...zustand, software, stammdaten: stamm },
  };
  const katalog = { ...(next.katalog ?? {}) };
  for (const [qid, values] of Object.entries(preset.values)) {
    const current = katalog[qid] ?? {};
    const merged = { ...(current.values ?? {}) };
    const vorschlag = { ...(current.vorschlag ?? {}) };
    let wroteSuggestion = false;
    for (const [key, value] of Object.entries(values)) {
      if (key === "systeme" && Array.isArray(value)) {
        if (value.every((item) => typeof item === "string")) {
          const wanted = value.map((item) => item.trim()).filter(Boolean);
          const existing = merged.systeme;
          const currentTokens = Array.isArray(existing)
            ? existing.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)
            : typeof existing === "string"
              ? existing.split(",").map((item) => item.trim()).filter(Boolean)
              : [];
          const additions = wanted.filter((item) => !currentTokens.includes(item));
          if (!currentTokens.length) {
            if (wanted.length) {
              merged.systeme = wanted;
              vorschlag.systeme = wanted;
              wroteSuggestion = true;
              written.katalog![qid] = { ...(written.katalog![qid] ?? {}), systeme: wanted };
            }
          } else if (additions.length) {
            const combined = [...currentTokens, ...additions];
            merged.systeme = typeof existing === "string" ? combined.join(", ") : combined;
            written.katalog![qid] = { ...(written.katalog![qid] ?? {}), systeme: additions };
          }
          continue;
        }
        const existing = Array.isArray(merged.systeme)
          ? (merged.systeme as Record<string, unknown>[])
          : [];
        const named = existing.filter((row) => String(row.name ?? "").trim());
        const names = new Set(named.map((row) => String(row.name ?? "").trim()));
        const additions = (value as Record<string, unknown>[]).filter((row) => {
          const rowName = String(row.name ?? "").trim();
          return rowName && !names.has(rowName);
        });
        if (!named.length) {
          merged.systeme = value;
          vorschlag.systeme = value;
          wroteSuggestion = true;
          written.katalog![qid] = { ...(written.katalog![qid] ?? {}), systeme: value };
        } else if (additions.length) {
          merged.systeme = [...named, ...additions];
          written.katalog![qid] = { ...(written.katalog![qid] ?? {}), systeme: additions };
        }
        continue;
      }
      if (presetValueEmpty(merged[key])) {
        merged[key] = value;
        vorschlag[key] = value;
        wroteSuggestion = true;
        written.katalog![qid] = { ...(written.katalog![qid] ?? {}), [key]: value };
      }
    }
    katalog[qid] = wroteSuggestion ? { ...current, values: merged, vorschlag } : { ...current, values: merged };
  }
  const beitraege = { ...(zustand.softwareBeitraege ?? {}), [preset.id]: written };
  next = {
    ...next,
    katalog,
    module: { ...next.module!, softwareBeitraege: beitraege },
  };
  return next;
}

/**
 * True when a catalog field may still receive a Stammdaten value: it is empty,
 * or it still holds the previous automatic text. A different stored value was
 * typed or saved and stays.
 */
function untouchedPrefill(current: unknown, prior: string | undefined): boolean {
  if (current == null) return true;
  if (typeof current !== "string") return false;
  const text = current.trim();
  if (!text) return true;
  const before = prior?.trim() ?? "";
  return Boolean(before) && text === before;
}

/** Markierung der B01-Karte, die das FiBu-Feld selbst angelegt hat. */
const FIBU_FELD_KARTE = "fibu";

const STAMM_TEXT_FELDER: Array<{ key: keyof FeldSync; fields: Array<[string, string]> }> = [
  { key: "kasse", fields: [["KA01", "system"], ["A01", "gastroKasse"]] },
  { key: "shop", fields: [["EC02", "system"], ["A01", "onlineShop"]] },
  { key: "lohn", fields: [["LO01", "system"]] },
  { key: "warenwirtschaft", fields: [["WW01", "system"], ["A01", "onlineWawi"]] },
  { key: "bank", fields: [["BA01", "konten"]] },
];

/**
 * Die Karte des FiBu-Felds anlegen, umbenennen oder entfernen.
 * Vorlagen- und Handkarten (ohne Markierung) bleiben stehen.
 * Trifft der Text den Namen einer solchen Karte, entfällt die eigene Karte,
 * damit nichts doppelt steht. Gibt null zurück, wenn nichts zu ändern ist.
 */
export function syncFibuSystems(
  systems: Record<string, unknown>[],
  name: string,
  defaults: { funktion: string; typ: string } = { funktion: "Finanzbuchhaltung", typ: "fibu" },
): Record<string, unknown>[] | null {
  const trimmed = name.trim();
  const owned = systems.filter((row) => row.vonFeld === FIBU_FELD_KARTE);
  const nameTaken = (target: string) =>
    systems.some((row) => row.vonFeld !== FIBU_FELD_KARTE && String(row.name ?? "").trim() === target);

  if (!trimmed) {
    if (!owned.length) return null;
    return systems.filter((row) => row.vonFeld !== FIBU_FELD_KARTE);
  }
  if (nameTaken(trimmed)) {
    if (!owned.length) return null;
    return systems.filter((row) => row.vonFeld !== FIBU_FELD_KARTE);
  }
  const last = owned.length ? owned[owned.length - 1] : undefined;
  if (last) {
    if (String(last.name ?? "").trim() === trimmed && owned.length === 1) return null;
    return systems.flatMap((row) => {
      if (row.vonFeld !== FIBU_FELD_KARTE) return [row];
      if (row !== last) return [];
      return [{ ...row, name: trimmed, vonFeld: FIBU_FELD_KARTE }];
    });
  }
  return [...systems, { name: trimmed, funktion: defaults.funktion, typ: defaults.typ, vonFeld: FIBU_FELD_KARTE }];
}

function catalogText(katalog: IntakeAnswers["katalog"], qid: string, key: string): string {
  const value = katalog?.[qid]?.values?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function writeCatalogText(
  katalog: NonNullable<IntakeAnswers["katalog"]>,
  qid: string,
  key: string,
  value: string,
): void {
  const entry = katalog[qid] ?? {};
  const values = { ...(entry.values ?? {}) };
  if (!value) delete values[key];
  else values[key] = value;
  katalog[qid] = { ...entry, values };
}

function mirrorFields(
  key: keyof Stammdaten,
  activities: readonly string[],
): Array<[string, string]> {
  if (key === "kasse") {
    const fields: Array<[string, string]> = [["KA01", "system"]];
    if (activitySelected(activities, "Gastronomie")) fields.push(["A01", "gastroKasse"]);
    return fields;
  }
  if (key === "shop") {
    const fields: Array<[string, string]> = [["EC02", "system"]];
    if (activitySelected(activities, "Onlinehandel")) fields.push(["A01", "onlineShop"]);
    return fields;
  }
  if (key === "warenwirtschaft") {
    const fields: Array<[string, string]> = [["WW01", "system"]];
    if (activitySelected(activities, "Onlinehandel")) fields.push(["A01", "onlineWawi"]);
    return fields;
  }
  return STAMM_TEXT_FELDER.find((item) => item.key === key)?.fields ?? [];
}

function clearAutomaticMirror(
  katalog: NonNullable<IntakeAnswers["katalog"]>,
  qid: string,
  field: string,
  automatic: string,
  previous: string | undefined,
): void {
  const current = catalogText(katalog, qid, field);
  if (!current) return;
  const prior = previous?.trim() ?? "";
  if (current === automatic || (prior && current === prior)) writeCatalogText(katalog, qid, field, "");
}

/** Kasse, Shop, Lohn, Warenwirtschaft und Bank in ihre Textfelder spiegeln. */
function syncStammTexts(
  katalog: NonNullable<IntakeAnswers["katalog"]>,
  stamm: Partial<Stammdaten>,
  previous: FeldSync | undefined,
  activities: readonly string[],
): FeldSync {
  const sync: FeldSync = {};
  for (const { key } of STAMM_TEXT_FELDER) {
    const fields = mirrorFields(key, activities);
    const blocked = (STAMM_TEXT_FELDER.find((item) => item.key === key)?.fields ?? []).filter(
      ([qid, field]) => !fields.some(([allowedId, allowedField]) => allowedId === qid && allowedField === field),
    );
    const trimmed = stamm[key]?.trim() ?? "";
    const recorded = previous?.[key] ?? {};
    const nextRecord: Record<string, string> = {};
    for (const [qid, field] of fields) {
      const id = `${qid}.${field}`;
      const entry = katalog[qid];
      const current = catalogText(katalog, qid, field);
      const written = recorded[id];
      if (current === trimmed && trimmed) {
        nextRecord[id] = trimmed;
        continue;
      }
      if (written === undefined) {
        if (!trimmed || current) continue;
        if (entry?.cleared?.includes(field)) continue;
        writeCatalogText(katalog, qid, field, trimmed);
        nextRecord[id] = trimmed;
        continue;
      }
      if (current && current !== written) continue;
      if (!current && entry?.cleared?.includes(field) && written === trimmed) continue;
      writeCatalogText(katalog, qid, field, trimmed);
      if (trimmed) nextRecord[id] = trimmed;
    }
    if (Object.keys(nextRecord).length) sync[key] = nextRecord;
    for (const [qid, field] of blocked) {
      const id = `${qid}.${field}`;
      clearAutomaticMirror(katalog, qid, field, trimmed, recorded[id]);
    }
  }
  return sync;
}

/** Stammdaten in leere oder noch unveränderte Katalogfelder schreiben. */
export function applyStammdatenPrefill(
  answers: IntakeAnswers,
  previous?: Partial<Stammdaten>,
): IntakeAnswers {
  const s = modulZustand(answers).stammdaten;
  if (!s) return answers;
  const katalog = { ...(answers.katalog ?? {}) };
  const fill = (id: string, key: string, value: string | undefined, prior?: string) => {
    const trimmed = value?.trim() ?? "";
    if (!trimmed) return;
    // Angaben-Vorschläge: keine neue Auto-Vorbelegung dieser Namens- und Ablagefelder.
    if (
      (id === "A01" && key === "gf") ||
      (id === "F01" && key === "buchhaltung") ||
      (id === "B01" && key === "it") ||
      (id === "F05" && key === "kanzleiName") ||
      (id === "G01" && key === "ablage")
    ) {
      return;
    }
    const entry = katalog[id] ?? {};
    const values = { ...(entry.values ?? {}) };
    if (entry.cleared?.includes(key)) return;
    if (!untouchedPrefill(values[key], prior)) return;
    if (typeof values[key] === "string" && values[key].trim() === trimmed) return;
    values[key] = trimmed;
    katalog[id] = { ...entry, values };
  };
  fill("A01", "gf", s.gf, previous?.gf);
  fill("F01", "buchhaltung", s.buchhaltung, previous?.buchhaltung);
  fill("B01", "it", s.it, previous?.it);
  fill("F05", "kanzleiName", s.kanzlei, previous?.kanzlei);
  fill("G01", "ablage", s.archiv, previous?.archiv);
  const entry = katalog.B01 ?? {};
  const values = { ...(entry.values ?? {}) };
  const systems = Array.isArray(values.systeme) ? (values.systeme as Record<string, unknown>[]) : [];
  const nextSystems = syncFibuSystems(systems, s.fibu ?? "");
  if (nextSystems) {
    values.systeme = nextSystems;
    katalog.B01 = { ...entry, values };
  }
  const feldSync = syncStammTexts(
    katalog,
    s,
    modulZustand(answers).feldSync,
    selectedActivities(answers, katalog.A01?.values?.branchen),
  );
  return {
    ...answers,
    katalog,
    module: {
      ...modulZustand(answers),
      feldSync: Object.keys(feldSync).length ? feldSync : undefined,
    },
  };
}

export function ensureGesamt(answers: IntakeAnswers): IntakeAnswers {
  if (answers.module) return answers;
  return { ...answers, module: emptyModulZustand(), bereich: undefined };
}

export function betriebsCheckVollstaendig(answers: IntakeAnswers): boolean {
  const check = modulZustand(answers).check;
  return CHECK_KEYS.every((key) => check[key] === "ja" || check[key] === "nein" || check[key] === "unbekannt");
}

export function modulStatusError(answers: IntakeAnswers, modulId: string): string {
  const modul = modulById(modulId);
  if (!modul) return "";
  const eintrag = effectiveModulStatus(answers, modulId);
  if (eintrag.status === "nicht_vorhanden") {
    if (modul.typ === "kern") return `Modul ${modul.nr} ist ein Kernmodul und kann nicht auf „nicht vorhanden“ gesetzt werden.`;
    if (!eintrag.reason?.trim()) return `Bitte kurz begründen, warum „${modul.titel}“ nicht vorhanden ist.`;
  }
  if (eintrag.status === "extern" && !eintrag.ref?.trim()) {
    return `Bitte die bestehende Dokumentation für „${modul.titel}“ benennen (Titel oder Ablageort).`;
  }
  return "";
}

export function vollstaendigkeitsZeilen(answers: IntakeAnswers): Array<{
  modul: string;
  nr: number;
  titel: string;
  status: ModulStatus;
  label: string;
  detail: string;
}> {
  return MODULE.map((modul) => {
    const eintrag = effectiveModulStatus(answers, modul.id);
    const detail =
      eintrag.status === "extern"
        ? [
            eintrag.ref,
            eintrag.link,
            eintrag.uploadName
              ? `Datei: ${eintrag.uploadName}${
                  typeof eintrag.uploadAt === "string" && eintrag.uploadAt
                    ? ` (${eintrag.uploadAt.slice(0, 10)})`
                    : ""
                }`
              : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : eintrag.status === "nicht_vorhanden" || eintrag.status === "nicht_relevant"
          ? eintrag.reason ?? ""
          : eintrag.status === "offen"
            ? nichtRelevantGrundFehlt(answers, modul.id)
              ? "Offener Punkt: Als „Nicht relevant“ markiert, aber ohne Grund. Bitte Begründung ergänzen."
              : `Offener Punkt: Status „${STATUS_LABEL.offen}“.`
            : "";
    return {
      modul: modul.id,
      nr: modul.nr,
      titel: modul.titel,
      status: eintrag.status,
      label: STATUS_LABEL[eintrag.status],
      detail,
    };
  });
}


/** Bearbeitungsstand eines Moduls: beantwortete / alle Fragen (Modulfragen + Katalogfragen). */
export function modulFortschritt(answers: IntakeAnswers, modulId: string): { beantwortet: number; gesamt: number; offen: number } {
  const modul = modulById(modulId);
  if (!modul) return { beantwortet: 0, gesamt: 0, offen: 0 };
  const state = answers.katalog ?? {};
  const questions = modulFragen(modul);
  const ids = [...new Set([...questions.map((question) => question.id), ...modul.catalogIds])];
  const fieldKeys = new Map(questions.map((question) => [question.id, question.fields.map((field) => field.key)]));
  let beantwortet = 0;
  let offen = 0;
  for (const id of ids) {
    const entry = state[id];
    if (entry?.status === "unbekannt") offen += 1;
    if (suggestionCountsAsAnswered(entry, fieldKeys.get(id))) beantwortet += 1;
  }
  return { beantwortet, gesamt: ids.length, offen };
}

/**
 * Übernimmt unbestätigte Einstiegs-Vorschläge (/fragebogen) erst nach
 * ausdrücklicher Bestätigung durch den Nutzer in den Betriebs-Check.
 * Bereits beantwortete Betriebs-Check-Fragen bleiben unverändert.
 */
export function uebernehmeEinstiegVorschlaege(answers: IntakeAnswers): IntakeAnswers {
  const vorschlaege = einstiegVorschlaegeFuerBetriebsCheck(answers.module?.einstiegVorschlag);
  let next = ensureGesamt(answers);
  const currentCheck = modulZustand(next).check;
  for (const [key, value] of Object.entries(vorschlaege.check) as Array<[CheckKey, CheckAntwort]>) {
    if (!currentCheck[key]) {
      next = setCheckAntwort(next, key, value);
    }
  }
  if (vorschlaege.softwareId) {
    const currentSoftware = modulZustand(next).software ?? [];
    if (!currentSoftware.includes(vorschlaege.softwareId)) {
      next = toggleSoftwarePreset(next, vorschlaege.softwareId);
    }
  }
  return next;
}
