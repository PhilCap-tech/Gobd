import { readIntakeDraftEntry, type StorageLike } from "@/lib/browser-storage-expiry";
import { setCatalogValue } from "@/lib/intake-catalog";
import { emptyAnswers, type IntakeAnswers } from "@/lib/types";

/**
 * Philip 17.12. 11:26: vor der Zahlung genau eine Seite „Angaben zu Ihrem Unternehmen“.
 * Die Werte liegen in den bestehenden M01-Feldern (A01), damit nach der Zahlung nichts doppelt gefragt wird.
 */
export const BASIS_H1 = "Angaben zu Ihrem Unternehmen";
export const BASIS_WEITER_PAKETAUSWAHL = "Weiter zur Paketauswahl";
export const BASIS_WEITER_BESTELLUNG = "Weiter zur Bestellung";
/** Philip 17.12. 11:26: Knopf der Paketseite, wörtlich. */
export const PAKET_KOSTENPFLICHTIG_BESTELLEN = "Kostenpflichtig bestellen";
export const BASIS_EMAIL_KEY = "gobd-intake-draft:basis-email";

export type BasisFelder = {
  company: string;
  rechtsform: string;
  street: string;
  zip: string;
  city: string;
  branchen: string[];
  branchenFreitext: string;
  mitarbeitende: string;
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
  email: "",
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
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
  return {
    ...BASIS_LEER,
    company: text(values.company).trim() || fallbackCompany,
    rechtsform: text(values.rechtsform),
    ...address,
    branchen,
    branchenFreitext: text(values.branchenFreitext),
    mitarbeitende: text(values.mitarbeitende),
  };
}

/** Schreibt die Basisangaben in A01; alle anderen Antworten bleiben unverändert. */
export function antwortenMitBasis(answers: IntakeAnswers | null | undefined, felder: BasisFelder): IntakeAnswers {
  let next = answers ?? emptyAnswers();
  next = setCatalogValue(next, "A01", "company", felder.company.trim());
  next = setCatalogValue(next, "A01", "rechtsform", felder.rechtsform);
  next = setCatalogValue(next, "A01", "standort", joinStandort(felder.street, felder.zip, felder.city));
  next = setCatalogValue(next, "A01", "branchen", felder.branchen);
  next = setCatalogValue(next, "A01", "branchenFreitext", felder.branchen.includes("Sonstiges") ? felder.branchenFreitext.trim() : "");
  next = setCatalogValue(next, "A01", "mitarbeitende", felder.mitarbeitende);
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
