import { readIntakeDraftEntry, type StorageLike } from "@/lib/browser-storage-expiry";
import { setCatalogValue } from "@/lib/intake-catalog";
import { ensureGesamt, modulZustand } from "@/lib/module/status";
import type {
  EinstiegBelegweg,
  EinstiegKasse,
  EinstiegSoftware,
  EinstiegVorschlag,
} from "@/lib/module/typen";
import { emptyAnswers, type IntakeAnswers } from "@/lib/types";

/**
 * Philip 17.12. 11:26: vor der Zahlung genau eine Seite „Angaben zu Ihrem Unternehmen“.
 * Die Werte liegen in den bestehenden M01-Feldern (A01), damit nach der Zahlung nichts doppelt gefragt wird.
 * Optionale Hinweise (Buchhaltungssoftware, Kasse, Belegweg) werden als Vorschlag für den
 * Betriebs-Check gespeichert und dort erst nach Bestätigung übernommen.
 */
export const BASIS_H1 = "Angaben zu Ihrem Unternehmen";
export const BASIS_WEITER_PAKETAUSWAHL = "Weiter zur Paketauswahl";
export const BASIS_WEITER_BESTELLUNG = "Weiter zur Bestellung";
/** Philip 17.12. 11:26: Knopf der Paketseite, wörtlich. */
export const PAKET_KOSTENPFLICHTIG_BESTELLEN = "Kostenpflichtig bestellen";
export const BASIS_EMAIL_KEY = "gobd-intake-draft:basis-email";

export const BASIS_SOFTWARE_OPTIONEN: Array<{ value: EinstiegSoftware; label: string }> = [
  { value: "", label: "Keine Angabe / andere Software" },
  { value: "datev", label: "DATEV" },
  { value: "lexoffice", label: "lexoffice" },
  { value: "sevdesk", label: "sevDesk" },
];

export const BASIS_KASSE_OPTIONEN: Array<{ value: EinstiegKasse; label: string }> = [
  { value: "auto", label: "Nach Branche" },
  { value: "ja", label: "Ja (Kasse / Bargeld)" },
  { value: "nein", label: "Nein" },
];

export const BASIS_BELEGWEG_OPTIONEN: Array<{ value: EinstiegBelegweg; label: string }> = [
  { value: "gemischt", label: "Digital & Papier" },
  { value: "digital", label: "Überwiegend digital" },
  { value: "papier", label: "Viele Papierbelege" },
];

export type BasisFelder = {
  company: string;
  rechtsform: string;
  street: string;
  zip: string;
  city: string;
  branchen: string[];
  branchenFreitext: string;
  mitarbeitende: string;
  buchhaltungssoftware: EinstiegSoftware;
  kasse: EinstiegKasse;
  belegweg: EinstiegBelegweg | "";
  email: string;
};

export const BASIS_LEER: BasisFelder = {
  company: "",
  rechtsform: "",
  street: "",
  zip: "",
  city: "",
  branchen: [],
  branchenFreitext: "",
  mitarbeitende: "",
  buchhaltungssoftware: "",
  kasse: "auto",
  belegweg: "",
  email: "",
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseKasse(value: unknown): EinstiegKasse {
  return value === "ja" || value === "nein" || value === "auto" ? value : "auto";
}

function parseBelegweg(value: unknown): EinstiegBelegweg | "" {
  return value === "gemischt" || value === "digital" || value === "papier" ? value : "";
}

function parseSoftware(value: unknown): EinstiegSoftware {
  return value === "datev" || value === "lexoffice" || value === "sevdesk" ? value : "";
}

/** „Straße Hausnummer, PLZ Ort“ (bestehende Standort-Form) in drei Felder zerlegen. */
export function splitStandort(standort: string): { street: string; zip: string; city: string } {
  const value = standort.trim();
  if (!value) return { street: "", zip: "", city: "" };
  const comma = value.lastIndexOf(",");
  const head = comma >= 0 ? value.slice(0, comma).trim() : "";
  const tail = comma >= 0 ? value.slice(comma + 1).trim() : value;
  const match = /^(\d{4,5})\s+(.+)$/.exec(tail);
  if (match) return { street: comma >= 0 ? head : "", zip: match[1], city: match[2] };
  return { street: value, zip: "", city: "" };
}

export function joinStandort(street: string, zip: string, city: string): string {
  const place = [zip.trim(), city.trim()].filter(Boolean).join(" ");
  return [street.trim(), place].filter(Boolean).join(", ");
}

export function basisAusAntworten(answers: IntakeAnswers | null | undefined, fallbackCompany = ""): BasisFelder {
  const values = answers?.katalog?.A01?.values ?? {};
  const address = splitStandort(text(values.standort));
  const branchen = Array.isArray(values.branchen) ? values.branchen.filter((v): v is string => typeof v === "string") : [];
  const vorschlag = answers?.module?.einstiegVorschlag;
  return {
    ...BASIS_LEER,
    company: text(values.company).trim() || fallbackCompany,
    rechtsform: text(values.rechtsform),
    ...address,
    branchen,
    branchenFreitext: text(values.branchenFreitext),
    mitarbeitende: text(values.mitarbeitende),
    buchhaltungssoftware: parseSoftware(vorschlag?.buchhaltungssoftware),
    kasse: parseKasse(vorschlag?.kasse),
    belegweg: parseBelegweg(vorschlag?.belegweg),
  };
}

/**
 * Schreibt die Basisangaben in A01 und sichert optionale Einstiegs-Hinweise
 * (Buchhaltungssoftware, Kasse, Belegweg) als unverbindliche Vorschläge für
 * den späteren Betriebs-Check. Alle anderen Antworten bleiben unverändert.
 */
export function antwortenMitBasis(answers: IntakeAnswers | null | undefined, felder: BasisFelder): IntakeAnswers {
  let next = answers ?? emptyAnswers();
  next = setCatalogValue(next, "A01", "company", felder.company.trim());
  next = setCatalogValue(next, "A01", "rechtsform", felder.rechtsform);
  next = setCatalogValue(next, "A01", "standort", joinStandort(felder.street, felder.zip, felder.city));
  next = setCatalogValue(next, "A01", "branchen", felder.branchen);
  next = setCatalogValue(next, "A01", "branchenFreitext", felder.branchen.includes("Sonstiges") ? felder.branchenFreitext.trim() : "");
  next = setCatalogValue(next, "A01", "mitarbeitende", felder.mitarbeitende);

  const kasse = parseKasse(felder.kasse);
  const belegweg = parseBelegweg(felder.belegweg);
  const software = parseSoftware(felder.buchhaltungssoftware);
  const vorschlag: EinstiegVorschlag = {};
  if (kasse === "ja" || kasse === "nein") vorschlag.kasse = kasse;
  if (belegweg) vorschlag.belegweg = belegweg;
  if (software) vorschlag.buchhaltungssoftware = software;
  const hasVorschlag = Object.keys(vorschlag).length > 0;

  if (hasVorschlag || next.module) {
    const gesamt = ensureGesamt(next);
    next = {
      ...gesamt,
      module: {
        ...modulZustand(gesamt),
        einstiegVorschlag: hasVorschlag ? vorschlag : undefined,
      },
    };
  }
  return next;
}

/** E-Mail der anlegenden Person: nur in diesem Browser (30-Tage-Regel der Entwürfe gilt mit). */
export function readBasisEmail(storage: StorageLike, now: number): string {
  const raw = readIntakeDraftEntry(storage, BASIS_EMAIL_KEY, now);
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw) as { email?: unknown };
    return typeof parsed.email === "string" ? parsed.email : "";
  } catch {
    return "";
  }
}

export function writeBasisEmail(storage: StorageLike, email: string, now: number): void {
  try {
    storage.setItem(BASIS_EMAIL_KEY, JSON.stringify({ email: email.trim(), savedAt: new Date(now).toISOString() }));
  } catch {
    /* Speicher gesperrt */
  }
}
