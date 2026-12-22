/**
 * Typen des Modulkatalogs (komplette Verfahrensdokumentation in 24 Modulen).
 * Konzept: gobd-ops/product/24-module-konzept.md
 */
import type {
  BereichField,
  BereichFrist,
  BereichKontrolle,
  BereichQuestion,
  BereichSchritt,
} from "@/lib/bereiche";

/** Vier Teile nach GoBD Rz. 153. */
export type ModulTeil = 1 | 2 | 3 | 4;

/** kern: immer aktiv · regel: standardmäßig aktiv · betrieb: vom Betriebs-Check aktiviert. */
export type ModulTyp = "kern" | "regel" | "betrieb";

export type ModulStatus = "tool" | "extern" | "offen" | "nicht_vorhanden" | "nicht_relevant";

/** Alle gültigen Werte. „nicht_relevant“ setzt nur die Aktion in der Modulübersicht des Dashboards. */
export const MODUL_STATUSES: ModulStatus[] = ["tool", "extern", "offen", "nicht_vorhanden", "nicht_relevant"];

/** Auswahl auf „Module und Dokumentationsstatus“ (ohne „nicht_relevant“). */
export const MODUL_STATUS_AUSWAHL: ModulStatus[] = ["tool", "extern", "offen", "nicht_vorhanden"];

export const CHECK_KEYS = [
  "bargeld",
  "lager",
  "personal",
  "zeiterfassung",
  "online",
  "retouren",
  "papier",
  "erechnung",
  "anlagen",
  "kanzlei",
  "branche",
  "zahlungsdienstleister",
] as const;

export type CheckKey = (typeof CHECK_KEYS)[number];
export type CheckAntwort = "ja" | "nein" | "unbekannt";

export const BUCHFUEHRUNG_ARTEN = ["selbst", "kanzlei", "beides"] as const;
export type BuchfuehrungArt = (typeof BUCHFUEHRUNG_ARTEN)[number];

export type AngabenVorschlagFeldStand = {
  accepted?: string;
  dismissed?: string;
};

export type EinstiegKasse = "auto" | "ja" | "nein";
export type EinstiegBelegweg = "gemischt" | "digital" | "papier";
export type EinstiegSoftware = "" | "datev" | "lexoffice" | "sevdesk";

/**
 * Optionale Hinweise aus dem Einstieg auf /fragebogen.
 * Werden im Betriebs-Check als Vorschlag angezeigt und erst nach
 * ausdrücklicher Bestätigung übernommen.
 */
export type EinstiegVorschlag = {
  kasse?: EinstiegKasse;
  belegweg?: EinstiegBelegweg;
  buchhaltungssoftware?: EinstiegSoftware;
};

export type ModulEintrag = {
  status: ModulStatus;
  /** Begründung bei „nicht vorhanden“, optionaler Kurzgrund bei „nicht relevant“. */
  reason?: string;
  /** Nur bei „nicht relevant“: ausdrücklicher Eintrag davor, für „Rückgängig“. Fehlt: abgeleiteter Status. */
  vorher?: Omit<ModulEintrag, "vorher">;
  /** Verweis auf bestehende Dokumentation (Pflicht bei „extern“). */
  ref?: string;
  /** Link oder Ablageort der bestehenden Dokumentation. */
  link?: string;
  /** Hochgeladene bestehende Dokumentation (Vercel Blob oder lokaler Fallback). */
  uploadUrl?: string;
  uploadName?: string;
  uploadAt?: string;
  uploadSize?: number;
  uploadType?: string;
};

export type Stammdaten = {
  gf?: string;
  buchhaltung?: string;
  it?: string;
  kanzlei?: string;
  fibu?: string;
  archiv?: string;
  kasse?: string;
  shop?: string;
  lohn?: string;
  warenwirtschaft?: string;
  bank?: string;
};

/** Werte, die eine Software-Vorlage selbst eingetragen hat. */
export type SoftwareBeitrag = {
  stammdaten?: Partial<Stammdaten>;
  katalog?: Record<string, Record<string, unknown>>;
};

/**
 * Letzter Katalogtext, den ein Stammdatenfeld selbst geschrieben hat.
 * Schlüssel ist „KA01.system“. Fehlt der Eintrag, hat das Feld noch nichts
 * geschrieben; bestehende Entwürfe bleiben dann unangetastet.
 */
export type FeldSync = Partial<Record<"kasse" | "shop" | "lohn" | "warenwirtschaft" | "bank", Record<string, string>>>;

/** Gesamtdokument-Zustand. Vorhanden = Dokument im 24-Module-Format. */
export type ModulZustand = {
  version: 1;
  check: Partial<Record<CheckKey, CheckAntwort>>;
  /** Art der branchenspezifischen Abläufe (Modul 14). */
  branchenArt?: string[];
  /** Gewählte Branchenvorlage. */
  vorlage?: string;
  /** Gewählte Software-Vorlagen. */
  software?: string[];
  /**
   * Was eine gewählte Vorlage tatsächlich in leere Felder geschrieben hat.
   * Fehlt bei Entwürfen vor dieser Unterscheidung; dann zählt der Vergleich
   * mit dem Vorlagenwert.
   */
  softwareBeitraege?: Record<string, SoftwareBeitrag>;
  /** Herkunft der Katalogtexte aus Kasse, Shop, Lohn, Warenwirtschaft und Bank. */
  feldSync?: FeldSync;
  stammdaten?: Stammdaten;
  /** Optionale Angabe zur laufenden Buchführung (selbst / Kanzlei / beides). */
  buchfuehrung?: BuchfuehrungArt;
  /** Optionale Einstiegs-Hinweise von /fragebogen (Vorschläge für den Betriebs-Check, noch unbestätigt). */
  einstiegVorschlag?: EinstiegVorschlag;
  /**
   * UI-Stand der Angaben-Vorschläge (übernommen / verworfen).
   * Der Generator und das PDF lesen diesen Block nicht als Antwort.
   */
  angabenVorschlag?: Record<string, AngabenVorschlagFeldStand>;
  /** Ausdrücklich gesetzter Status je Modul; sonst gilt der abgeleitete Status. */
  status: Record<string, ModulEintrag>;
};

export type ModulGruppe = {
  /** Abschnittstitel im Kapitel. */
  titel: string;
  /** Fragen aus einem bisherigen Bereich (lib/bereiche.ts). */
  bereich?: string;
  /** Teilmenge der Bereichsfragen; ohne Angabe alle spezifischen Fragen + Rahmen 91/92. */
  ids?: string[];
  /** Eigene Fragen des Moduls. */
  questions?: BereichQuestion[];
  /** Nur wenn diese Betriebs-Check-Antwort nicht „nein“ ist. */
  teil?: CheckKey;
  /** Gliederung der Fragen im PDF. */
  sections?: Array<{ title: string; hinweis?: string; questions: string[] }>;
};

export type ModulDef = {
  id: string;
  nr: number;
  titel: string;
  kurz: string;
  /** Was das Modul beschreibt (Gegenstand, aus dem Expertenmaßstab). */
  inhalt: string[];
  teil: ModulTeil;
  typ: ModulTyp;
  /** Betriebs-Check-Frage, die das Modul aktiviert (nur typ „betrieb“). */
  trigger?: CheckKey;
  /** Fragen aus dem bestehenden Katalog (Schritte A–I). */
  catalogIds: string[];
  /** Abschnitte aus dem Belegfluss-Dokument (Kapitel.Abschnitt, z. B. "05.1"). */
  vorlagen: string[];
  gruppen: ModulGruppe[];
  /** Allgemeiner Hinweis (Rechtslage, keine betriebliche Aussage). */
  hinweis?: string;
  prozess?: BereichSchritt[];
  kontrollen?: BereichKontrolle[];
  aufbewahrung?: BereichFrist[];
  begriffe?: Array<[string, string]>;
};

export type { BereichField, BereichQuestion };
