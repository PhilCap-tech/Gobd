import type { ModulZustand } from "@/lib/module/typen";

export type TriState = "ja" | "nein" | "unbekannt";

export type VorsystemArt = "Kasse" | "Shop" | "Lager" | "Lohn" | "Plattform";

export type SystemEintrag = { name: string; funktion: string };

export type OriginalEintrag = { weg: string; original: string };

export type KontrolleEintrag = {
  was: string;
  turnus: string;
  wer: string;
  nachweis: string;
};

export type IntakeAnswers = {
  branchen: string[];
  rechtsform: string;
  mitarbeitende: string;
  fibu: string[];
  weitereSysteme: string;
  eingangsbelege: string[];
  ausgangsrechnungen: string[];
  archiv: string;
  hosting: string;
  backup: string[];
  zugriff: string;
  gf: string;
  buchhaltung: string;
  it: string;
  steuerberater: string;
  /**
   * Bereich (business area) of this Verfahrensdokumentation, see lib/bereiche.ts.
   * Absent on older rows; those are Belegfluss documents.
   */
  bereich?: string;
  /**
   * 24-Module Gesamtdokument. Presence means the document uses the module
   * catalog (Betriebs-Check, statuses, four-part structure). Absent on
   * legacy Bereich documents.
   */
  module?: ModulZustand;
  /** MVP Fragenkatalog. Absent on rows from the older five-step intake. */
  standort?: string;
  geltung?: string;
  geltungBelegarten?: string;
  geltungAusschluss?: string;
  vorsysteme?: string;
  vorsystemAntwort?: Partial<Record<VorsystemArt, TriState>>;
  seitWann?: string;
  systeme?: SystemEintrag[];
  formate?: string[];
  originalErhalt?: string;
  originalJeWeg?: OriginalEintrag[];
  anbieterUnterlagen?: string;
  sichtung?: string;
  postfach?: string;
  sichtungWer?: string;
  sichtungTurnus?: string;
  papierannahme?: string;
  scanZweck?: string;
  scanAufbewahrung?: string;
  papierlager?: string;
  erechnungVerfahren?: string;
  validierung?: TriState | "";
  sachlichePruefung?: string;
  pruefkriterien?: string;
  pruefrolle?: string;
  belegId?: string;
  rollePruefen?: string;
  rolleFreigeben?: string;
  rolleBuchen?: string;
  rollen?: string;
  loeschfreigabe?: string;
  wiederherstellungstest?: string;
  backupGetestet?: TriState | "";
  kontrollen?: string;
  kontrollenListe?: KontrolleEintrag[];
  dokumentenpflege?: string;
  anlagenliste?: string;
  fassungsrahmen?: string;
  bestaetigungName?: string;
  bestaetigungDatum?: string;
  /**
   * Delivery catalog MVP (INTAKE-CATALOG-MVP-v1). Primary intake.
   * Absent on older short-intake rows; those stay on the legacy bridge.
   */
  katalog?: Record<
    string,
    {
      status?: "bestaetigt" | "geplant" | "unbekannt" | "nicht_zutreffend";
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
      /**
       * Offene Rückfrage je Feld. Gehört nicht in den gespeicherten Entwurf
       * und wird beim Laden entfernt.
       */
      vorschlagRueckfrage?: string[];
    }
  >;
  fragen?: Partial<
    Record<
      string,
      {
        status: "bestätigt" | "geplant" | "unbekannt" | "nicht zutreffend";
        text?: string;
        verantwortung?: string;
        datum?: string;
      }
    >
  >;
};

/** Billing address already present on a retrieved Checkout Session. */
export type CheckoutBillingAddress = {
  line1?: string;
  postalCode?: string;
  city?: string;
};

export type CheckoutIdentity = {
  email: string;
  company: string;
  stripeSessionId: string;
  stripeCustomerId: string;
  stub: boolean;
  entityId?: string;
  /** From `customer_details.address` when the session was retrieved. */
  billingAddress?: CheckoutBillingAddress;
  /** `customer_details.name` when the session was retrieved. */
  customerName?: string;
  /** `customer_details.business_name` when the session payload includes it. */
  businessName?: string;
  /** EU VAT id from `customer_details.tax_ids` (USt-IdNr.). */
  ustId?: string;
  /** Neues Modell, Login zuerst: Entwurf aus dem Fragebogen (Metadaten `gobd_draft_key`). */
  draftKey?: string;
  /** Schnellversion: Kauf, auf den diese Zahlung angerechnet wird. */
  svPurchaseId?: string;
  /** Netto-Kaufwert in EUR für die einheitliche Kaufmessung (49 / 99 / 148 €). */
  purchaseValueEur?: number;
  /** Stripe `livemode` der Session. Steuert den Test-Zusatz der Inhaber-Notiz. */
  livemode?: boolean;
  /** Gastkauf (GB-76): Bestelldaten, nur wenn die Session zur Gast-Rückkehrseite führt. */
  guestOrder?: import("@/lib/gast-kauf").GastOrder;
  /** Tatsächliche Stripe-Beträge in Cent (inkl. 0 bei 100-%-Gutschein / Rabatt). */
  orderAmounts?: CheckoutOrderAmounts;
  /** Stripe payment_status der Session (z. B. "paid", "no_payment_required"). */
  paymentStatus?: string;
  /** Produkt/Paket aus den Stripe-Metadaten für die Funnel-Zuordnung. */
  plan?: "single" | "member" | "schnell";
};

export type CheckoutOrderAmounts = {
  /** Tatsächlicher Stripe-Gesamtbetrag brutto in Cent (0 bei 100-%-Gutschein). */
  amountTotalCents: number;
  /** Enthaltene USt in Cent, sofern von Stripe geliefert. */
  taxCents?: number;
  /** Rabattbetrag in Cent, sofern > 0 (z. B. Gutschein oder Anrechnung). */
  discountCents?: number;
  /** Zwischensumme vor Rabatt in Cent, sofern von Stripe geliefert. */
  subtotalCents?: number;
  /** Nettobetrag in Cent (amountTotalCents - taxCents), sofern USt bekannt. */
  netCents?: number;
};

export type SheetRow = {
  timestamp: string;
  stripeSessionId: string;
  stripeCustomerId: string;
  email: string;
  company: string;
  branchen: string;
  rechtsform: string;
  mitarbeitende: string;
  fibu: string;
  weitereSysteme: string;
  eingangsbelege: string;
  ausgangsrechnungen: string;
  archiv: string;
  hosting: string;
  backup: string;
  zugriff: string;
  gf: string;
  buchhaltung: string;
  it: string;
  steuerberater: string;
  status: string;
  deliveryStatus: string;
  documentId: string;
  parentDocumentId: string;
  pdfUrl: string;
  version: string;
  chapterContent: string;
  entityId: string;
  /** ISO date `YYYY-MM-DD`. Empty on rows created before versioning metadata. */
  validFrom: string;
  /** ISO date `YYYY-MM-DD`. Empty means “until the next Gültig-ab” (derived in the UI). */
  validTo: string;
  /** Why this version exists (Kurz-Changelog). */
  changeSummary: string;
  /** Who recorded the version (session email or free text). */
  changedBy: string;
  /** JSON map of MVP question statuses. Empty on older rows. */
  fragen: string;
};

export const SHEET_COLUMNS = [
  "timestamp",
  "stripe_session_id",
  "stripe_customer_id",
  "email",
  "company",
  "branchen",
  "rechtsform",
  "mitarbeitende",
  "fibu",
  "weitere_systeme",
  "eingangsbelege",
  "ausgangsrechnungen",
  "archiv",
  "hosting",
  "backup",
  "zugriff",
  "gf",
  "buchhaltung",
  "it",
  "steuerberater",
  "status",
  "delivery_status",
  "document_id",
  "pdf_url",
  "version",
  "parent_document_id",
  "chapter_content",
  "entity_id",
  "valid_from",
  "valid_to",
  "change_summary",
  "changed_by",
  "fragen",
] as const;

export type SheetColumn = (typeof SHEET_COLUMNS)[number];

export const SHEET_COLUMN_FIELDS = {
  timestamp: "timestamp",
  stripe_session_id: "stripeSessionId",
  stripe_customer_id: "stripeCustomerId",
  email: "email",
  company: "company",
  branchen: "branchen",
  rechtsform: "rechtsform",
  mitarbeitende: "mitarbeitende",
  fibu: "fibu",
  weitere_systeme: "weitereSysteme",
  eingangsbelege: "eingangsbelege",
  ausgangsrechnungen: "ausgangsrechnungen",
  archiv: "archiv",
  hosting: "hosting",
  backup: "backup",
  zugriff: "zugriff",
  gf: "gf",
  buchhaltung: "buchhaltung",
  it: "it",
  steuerberater: "steuerberater",
  status: "status",
  delivery_status: "deliveryStatus",
  document_id: "documentId",
  pdf_url: "pdfUrl",
  version: "version",
  parent_document_id: "parentDocumentId",
  chapter_content: "chapterContent",
  entity_id: "entityId",
  valid_from: "validFrom",
  valid_to: "validTo",
  change_summary: "changeSummary",
  changed_by: "changedBy",
  fragen: "fragen",
} as const satisfies Record<SheetColumn, keyof SheetRow>;

export function emptyAnswers(): IntakeAnswers {
  return {
    branchen: [],
    rechtsform: "",
    mitarbeitende: "",
    fibu: [],
    weitereSysteme: "",
    eingangsbelege: [],
    ausgangsrechnungen: [],
    archiv: "",
    hosting: "",
    backup: [],
    zugriff: "",
    gf: "",
    buchhaltung: "",
    it: "",
    steuerberater: "",
    standort: "",
    geltung: "",
    geltungBelegarten: "",
    geltungAusschluss: "",
    vorsysteme: "",
    vorsystemAntwort: {},
    seitWann: "",
    systeme: [],
    formate: [],
    originalErhalt: "",
    originalJeWeg: [],
    anbieterUnterlagen: "",
    sichtung: "",
    postfach: "",
    sichtungWer: "",
    sichtungTurnus: "",
    papierannahme: "",
    scanZweck: "",
    scanAufbewahrung: "",
    papierlager: "",
    erechnungVerfahren: "",
    validierung: "",
    sachlichePruefung: "",
    pruefkriterien: "",
    pruefrolle: "",
    belegId: "",
    rollePruefen: "",
    rolleFreigeben: "",
    rolleBuchen: "",
    rollen: "",
    loeschfreigabe: "",
    wiederherstellungstest: "",
    backupGetestet: "",
    kontrollen: "",
    kontrollenListe: [],
    dokumentenpflege: "",
    anlagenliste: "",
    fassungsrahmen: "",
    bestaetigungName: "",
    bestaetigungDatum: "",
    katalog: {},
    fragen: {},
  };
}

const CATALOG_KEYS = [
  "bereich",
  "module",
  "standort",
  "geltung",
  "geltungBelegarten",
  "geltungAusschluss",
  "vorsysteme",
  "vorsystemAntwort",
  "seitWann",
  "systeme",
  "formate",
  "originalErhalt",
  "originalJeWeg",
  "anbieterUnterlagen",
  "sichtung",
  "postfach",
  "sichtungWer",
  "sichtungTurnus",
  "papierannahme",
  "scanZweck",
  "scanAufbewahrung",
  "papierlager",
  "erechnungVerfahren",
  "validierung",
  "sachlichePruefung",
  "pruefkriterien",
  "pruefrolle",
  "belegId",
  "rollePruefen",
  "rolleFreigeben",
  "rolleBuchen",
  "rollen",
  "loeschfreigabe",
  "wiederherstellungstest",
  "backupGetestet",
  "kontrollen",
  "kontrollenListe",
  "dokumentenpflege",
  "anlagenliste",
  "fassungsrahmen",
  "bestaetigungName",
  "bestaetigungDatum",
  "katalog",
] as const satisfies readonly (keyof IntakeAnswers)[];

function catalogFrom(answers: IntakeAnswers): Partial<IntakeAnswers> {
  const snapshot: Partial<IntakeAnswers> = {};
  for (const key of CATALOG_KEYS) {
    const value = answers[key];
    if (value == null) continue;
    if (typeof value === "string" && !value.trim()) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    if (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0) {
      continue;
    }
    (snapshot as Record<string, unknown>)[key] = value;
  }
  return snapshot;
}

function splitStoredFragen(raw: unknown): {
  fragen: IntakeAnswers["fragen"];
  katalog: Partial<IntakeAnswers>;
} {
  if (typeof raw !== "string" || !raw.trim()) return { fragen: {}, katalog: {} };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return { fragen: {}, katalog: {} };
    const katalog =
      parsed.katalog && typeof parsed.katalog === "object"
        ? (parsed.katalog as Partial<IntakeAnswers>)
        : {};
    const fragen: NonNullable<IntakeAnswers["fragen"]> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (key === "katalog") continue;
      if (value && typeof value === "object" && "status" in value) {
        fragen[key] = value as NonNullable<IntakeAnswers["fragen"]>[string];
      }
    }
    return { fragen, katalog };
  } catch {
    return { fragen: {}, katalog: {} };
  }
}

export function emptySheetRow(): SheetRow {
  return {
    timestamp: "",
    stripeSessionId: "",
    stripeCustomerId: "",
    email: "",
    company: "",
    branchen: "",
    rechtsform: "",
    mitarbeitende: "",
    fibu: "",
    weitereSysteme: "",
    eingangsbelege: "",
    ausgangsrechnungen: "",
    archiv: "",
    hosting: "",
    backup: "",
    zugriff: "",
    gf: "",
    buchhaltung: "",
    it: "",
    steuerberater: "",
    status: "",
    deliveryStatus: "",
    documentId: "",
    parentDocumentId: "",
    pdfUrl: "",
    version: "",
    chapterContent: "",
    entityId: "",
    validFrom: "",
    validTo: "",
    changeSummary: "",
    changedBy: "",
    fragen: "",
  };
}

export function toSheetRow(input: {
  identity: CheckoutIdentity;
  answers?: Partial<IntakeAnswers>;
  status: string;
  deliveryStatus: string;
  documentId?: string;
  parentDocumentId?: string;
  pdfUrl?: string;
  version?: string;
  chapterContent?: string;
  entityId?: string;
  validFrom?: string;
  validTo?: string;
  changeSummary?: string;
  changedBy?: string;
}): SheetRow {
  const a = { ...emptyAnswers(), ...input.answers };
  const join = (values: string[]) => values.join(", ");
  return {
    timestamp: new Date().toISOString(),
    stripeSessionId: input.identity.stripeSessionId,
    stripeCustomerId: input.identity.stripeCustomerId,
    email: input.identity.email,
    company: input.identity.company,
    branchen: join(a.branchen),
    rechtsform: a.rechtsform,
    mitarbeitende: a.mitarbeitende,
    fibu: join(a.fibu),
    weitereSysteme: a.weitereSysteme,
    eingangsbelege: join(a.eingangsbelege),
    ausgangsrechnungen: join(a.ausgangsrechnungen),
    archiv: a.archiv,
    hosting: a.hosting,
    backup: join(a.backup),
    zugriff: a.zugriff,
    gf: a.gf,
    buchhaltung: a.buchhaltung,
    it: a.it,
    steuerberater: a.steuerberater,
    status: input.status,
    deliveryStatus: input.deliveryStatus,
    documentId: input.documentId ?? "",
    parentDocumentId: input.parentDocumentId ?? "",
    pdfUrl: input.pdfUrl ?? "",
    version: input.version ?? "",
    chapterContent: input.chapterContent ?? "",
    entityId: input.entityId ?? "",
    validFrom: input.validFrom ?? "",
    validTo: input.validTo ?? "",
    changeSummary: input.changeSummary ?? "",
    changedBy: input.changedBy ?? "",
    fragen: JSON.stringify({ ...(a.fragen ?? {}), katalog: catalogFrom(a) }),
  };
}

function normalizeHeaderKey(col: string): string {
  return col.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

const SHEET_HEADER_FIELDS: Record<string, keyof SheetRow> = (() => {
  const map: Record<string, keyof SheetRow> = {};
  for (const [column, field] of Object.entries(SHEET_COLUMN_FIELDS) as Array<
    [SheetColumn, keyof SheetRow]
  >) {
    map[column] = field;
    map[normalizeHeaderKey(column)] = field;
    map[field] = field;
    map[field.toLowerCase()] = field;
  }
  return map;
})();

/** Maps a Sheets header cell (`stripe_session_id`, camelCase, spaced) to a row field. */
export function sheetFieldForHeader(header: string): keyof SheetRow | undefined {
  const trimmed = header.trim();
  if (!trimmed) return undefined;
  return (
    SHEET_HEADER_FIELDS[trimmed] ??
    SHEET_HEADER_FIELDS[normalizeHeaderKey(trimmed)]
  );
}

export function sheetRowValues(
  row: SheetRow,
  header: readonly string[] = SHEET_COLUMNS,
): string[] {
  return header.map((col) => {
    const field = sheetFieldForHeader(col) ?? SHEET_COLUMN_FIELDS[col as SheetColumn];
    return field ? row[field] : "";
  });
}

export function parseSheetRow(header: string[], values: string[]): SheetRow {
  const row = emptySheetRow();
  header.forEach((col, index) => {
    const field = sheetFieldForHeader(col);
    if (!field) return;
    // A later empty alias (documentId after document_id) must not wipe the value.
    const value = String(values[index] ?? "").trim();
    if (!value) return;
    row[field] = value;
  });
  return row;
}

/** Alias used by Sheets reads — same mapping as `parseSheetRow`. */
export function sheetRowFromValues(
  header: string[],
  values: string[],
): SheetRow {
  return parseSheetRow(header, values);
}

export function coerceSheetRow(value: unknown): SheetRow | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const row = { ...emptySheetRow(), ...(value as Partial<SheetRow>) };
  for (const [column, field] of Object.entries(SHEET_COLUMN_FIELDS) as Array<
    [SheetColumn, keyof SheetRow]
  >) {
    if (row[field]) continue;
    const alias = raw[column];
    if (typeof alias === "string" && alias.trim()) row[field] = alias.trim();
  }
  return row;
}

function splitList(value: unknown): string[] {
  if (typeof value !== "string" || !value) return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function answersFromSheetRow(row: SheetRow): IntakeAnswers {
  const stored = splitStoredFragen(row.fragen);
  return {
    ...emptyAnswers(),
    branchen: splitList(row.branchen),
    rechtsform: row.rechtsform,
    mitarbeitende: row.mitarbeitende,
    fibu: splitList(row.fibu),
    weitereSysteme: row.weitereSysteme,
    eingangsbelege: splitList(row.eingangsbelege),
    ausgangsrechnungen: splitList(row.ausgangsrechnungen),
    archiv: row.archiv,
    hosting: row.hosting,
    backup: splitList(row.backup),
    zugriff: row.zugriff,
    gf: row.gf,
    buchhaltung: row.buchhaltung,
    it: row.it,
    steuerberater: row.steuerberater,
    ...stored.katalog,
    fragen: stored.fragen,
  };
}

export function identityFromSheetRow(row: SheetRow): CheckoutIdentity {
  return {
    email: row.email,
    company: row.company,
    stripeSessionId: row.stripeSessionId,
    stripeCustomerId: row.stripeCustomerId,
    stub: row.status.includes("stub"),
    entityId: row.entityId || undefined,
  };
}

function compactEmail(value: string): string {
  return value.replace(/[\s\u200B-\u200D\uFEFF]+/g, "").toLowerCase();
}

export function emailsEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  return compactEmail(a) === compactEmail(b);
}
