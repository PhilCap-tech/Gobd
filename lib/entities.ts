import { emailsEqual, type CheckoutIdentity } from "@/lib/types";

export const MAX_ENTITIES_PER_ACCOUNT = 5;
export const DEFAULT_ENTITY_NAME = "Meine Firma";

/** Empty until checkout prefill runs. `review` still needs a look. `done` is settled. */
export type CheckoutPrefillState = "" | "review" | "done";

export function normalizeCheckoutPrefill(value: unknown): CheckoutPrefillState {
  return value === "review" || value === "done" ? value : "";
}

export type Entity = {
  entityId: string;
  userEmail: string;
  name: string;
  street: string;
  zip: string;
  city: string;
  stnr: string;
  ustId: string;
  createdAt: string;
  updatedAt: string;
  /** Set once from checkout. A later user save is `done` and is not filled again. */
  checkoutPrefill: CheckoutPrefillState;
  /**
   * Spalte `offer_dauerhaft_card`: "1" blendet im Konto der Inhaber:in die
   * Buchungskarte „Dauerhaft“ ein. Leer oder fehlende Spalte = aus. Gesetzt
   * wird sie nur von Hand oder per Admin-Weg, nie von der App-Oberfläche.
   */
  offerDauerhaftCard?: string;
};

export type EntityInput = {
  name: string;
  street?: string;
  zip?: string;
  city?: string;
  stnr?: string;
  ustId?: string;
};

export const ENTITY_SHEET_COLUMNS = [
  "entity_id",
  "user_email",
  "name",
  "street",
  "zip",
  "city",
  "stnr",
  "ust_id",
  "created_at",
  "updated_at",
  "checkout_prefill",
  "offer_dauerhaft_card",
] as const;

export type EntitySheetColumn = (typeof ENTITY_SHEET_COLUMNS)[number];

export const ENTITY_SHEET_COLUMN_FIELDS = {
  entity_id: "entityId",
  user_email: "userEmail",
  name: "name",
  street: "street",
  zip: "zip",
  city: "city",
  stnr: "stnr",
  ust_id: "ustId",
  created_at: "createdAt",
  updated_at: "updatedAt",
  checkout_prefill: "checkoutPrefill",
  offer_dauerhaft_card: "offerDauerhaftCard",
} as const satisfies Record<EntitySheetColumn, keyof Entity>;

export class EntityLimitError extends Error {
  readonly code = "limit" as const;
  readonly max = MAX_ENTITIES_PER_ACCOUNT;

  constructor(readonly count: number) {
    super(`Maximal ${MAX_ENTITIES_PER_ACCOUNT} Firmen pro Konto.`);
    this.name = "EntityLimitError";
  }
}

export function emptyEntity(): Entity {
  return {
    entityId: "",
    userEmail: "",
    name: "",
    street: "",
    zip: "",
    city: "",
    stnr: "",
    ustId: "",
    createdAt: "",
    updatedAt: "",
    checkoutPrefill: "",
    offerDauerhaftCard: "",
  };
}

export function normalizeEntityInput(input: EntityInput): EntityInput {
  return {
    name: input.name.trim(),
    street: (input.street ?? "").trim(),
    zip: (input.zip ?? "").trim(),
    city: (input.city ?? "").trim(),
    stnr: (input.stnr ?? "").trim(),
    ustId: (input.ustId ?? "").trim(),
  };
}

export function toEntity(
  email: string,
  input: EntityInput,
  entityId: string,
  createdAt = new Date().toISOString(),
): Entity {
  const fields = normalizeEntityInput(input);
  return {
    entityId,
    userEmail: email.trim().toLowerCase(),
    name: fields.name,
    street: fields.street ?? "",
    zip: fields.zip ?? "",
    city: fields.city ?? "",
    stnr: fields.stnr ?? "",
    ustId: fields.ustId ?? "",
    createdAt,
    updatedAt: createdAt,
    checkoutPrefill: "",
    offerDauerhaftCard: "",
  };
}

function normalizeHeaderKey(col: string): string {
  return col.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

const ENTITY_HEADER_FIELDS: Record<string, keyof Entity> = (() => {
  const map: Record<string, keyof Entity> = {};
  for (const [column, field] of Object.entries(ENTITY_SHEET_COLUMN_FIELDS) as Array<
    [EntitySheetColumn, keyof Entity]
  >) {
    map[column] = field;
    map[normalizeHeaderKey(column)] = field;
    map[field] = field;
    map[field.toLowerCase()] = field;
  }
  return map;
})();

export function entityFieldForHeader(header: string): keyof Entity | undefined {
  const trimmed = header.trim();
  if (!trimmed) return undefined;
  return (
    ENTITY_HEADER_FIELDS[trimmed] ?? ENTITY_HEADER_FIELDS[normalizeHeaderKey(trimmed)]
  );
}

export function entitySheetValues(
  entity: Entity,
  header: readonly string[] = ENTITY_SHEET_COLUMNS,
): string[] {
  return header.map((col) => {
    const field =
      entityFieldForHeader(col) ?? ENTITY_SHEET_COLUMN_FIELDS[col as EntitySheetColumn];
    return field ? (entity[field] ?? "") : "";
  });
}

/**
 * Spalten, die die App nicht kennt (z. B. ein vom Support gesetztes Merkmal),
 * behalten beim Überschreiben einer Firmenzeile ihren Zellwert.
 */
export function preserveUnknownColumns(
  header: readonly string[],
  fresh: string[],
  existing: readonly string[],
): string[] {
  return fresh.map((value, index) =>
    entityFieldForHeader(header[index] ?? "") ? value : String(existing[index] ?? ""),
  );
}

export function parseEntity(header: string[], values: string[]): Entity {
  const entity = emptyEntity();
  header.forEach((col, index) => {
    const field = entityFieldForHeader(col);
    if (!field) return;
    const value = String(values[index] ?? "").trim();
    if (field === "checkoutPrefill") {
      entity.checkoutPrefill = normalizeCheckoutPrefill(value);
      return;
    }
    entity[field] = value;
  });
  return entity;
}

function entityText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function coerceEntity(value: unknown): Entity | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const entity = { ...emptyEntity(), ...(value as Partial<Entity>) };
  if (!entity.entityId && typeof raw.entity_id === "string") {
    entity.entityId = raw.entity_id;
  }
  if (!entity.userEmail && typeof raw.user_email === "string") {
    entity.userEmail = raw.user_email;
  }
  if (!entity.ustId && typeof raw.ust_id === "string") {
    entity.ustId = raw.ust_id;
  }
  if (!entity.createdAt && typeof raw.created_at === "string") {
    entity.createdAt = raw.created_at;
  }
  if (!entity.updatedAt && typeof raw.updated_at === "string") {
    entity.updatedAt = raw.updated_at;
  }
  if (!entity.offerDauerhaftCard && typeof raw.offer_dauerhaft_card === "string") {
    entity.offerDauerhaftCard = raw.offer_dauerhaft_card;
  }
  if (!entity.checkoutPrefill && typeof raw.checkout_prefill === "string") {
    entity.checkoutPrefill = normalizeCheckoutPrefill(raw.checkout_prefill);
  }
  entity.entityId = entityText(entity.entityId);
  entity.userEmail = entityText(entity.userEmail);
  entity.name = entityText(entity.name);
  entity.street = entityText(entity.street);
  entity.zip = entityText(entity.zip);
  entity.city = entityText(entity.city);
  entity.stnr = entityText(entity.stnr);
  entity.ustId = entityText(entity.ustId);
  entity.createdAt = entityText(entity.createdAt);
  entity.updatedAt = entityText(entity.updatedAt);
  entity.checkoutPrefill = normalizeCheckoutPrefill(entity.checkoutPrefill);
  entity.offerDauerhaftCard = entityText(entity.offerDauerhaftCard);
  return entity.entityId ? entity : null;
}

/** Nur der Wert "1" schaltet die Karte ein. */
export function entityOffersDauerhaftCard(entity: Pick<Entity, "offerDauerhaftCard">): boolean {
  return entityText(entity.offerDauerhaftCard).trim() === "1";
}

export function latestEntities(rows: Entity[]): Entity[] {
  const map = new Map<string, Entity>();
  for (const row of rows) {
    if (!row.entityId) continue;
    const prev = map.get(row.entityId);
    if (!prev || row.updatedAt.localeCompare(prev.updatedAt) >= 0) {
      map.set(row.entityId, row);
    }
  }
  return [...map.values()].sort((a, b) => {
    const created = entityText(a.createdAt).localeCompare(entityText(b.createdAt));
    if (created !== 0) return created;
    return entityText(a.name).localeCompare(entityText(b.name), "de");
  });
}

export function entitiesForEmail(rows: Entity[], email: string): Entity[] {
  if (!email.trim()) return [];
  return latestEntities(rows.filter((row) => emailsEqual(row.userEmail, email)));
}

export function formatEntityAddress(entity: Pick<Entity, "street" | "zip" | "city">): string {
  const street = entityText(entity.street).trim();
  const line = [entityText(entity.zip), entityText(entity.city)]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
  return [street, line].filter(Boolean).join(", ");
}

export function entityCapReached(count: number): boolean {
  return count >= MAX_ENTITIES_PER_ACCOUNT;
}

const CUSTOMER_SAVE_PREFIXES = ["Die Firma", "Bitte ", "Maximal "];

/**
 * Null only when the response names the stored company. The form stays put
 * for every other answer, including `{ ok: true }` without an id.
 */
export function firmaSaveError(
  data: { ok?: boolean; error?: string; entity?: { entityId?: string } | null },
  fallback: string,
): string | null {
  const entityId = data.entity?.entityId?.trim() ?? "";
  if (data.ok && entityId) return null;
  const message = data.error?.trim() ?? "";
  return message || fallback;
}

/** Customer copy only. A Sheets or runtime message must not replace the Sie-Form sentence. */
export function customerFacingSaveError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const message = error.message.trim();
  if (!message) return fallback;
  if (CUSTOMER_SAVE_PREFIXES.some((prefix) => message.startsWith(prefix))) return message;
  return fallback;
}

export function entityOwnedByEmail(
  entity: Pick<Entity, "userEmail">,
  email: string,
): boolean {
  return Boolean(email.trim()) && emailsEqual(entity.userEmail, email);
}

export function entityById(
  entities: Entity[],
  entityId: string,
): Entity | undefined {
  const id = entityId.trim();
  if (!id) return undefined;
  return entities.find((entity) => entity.entityId === id);
}

/** Fill empty checkout/intake company from Firma Stammdaten. No extra legal text. */
export function applyEntityToIdentity(
  identity: CheckoutIdentity,
  entity: Pick<Entity, "name"> | null | undefined,
): CheckoutIdentity {
  if (!entity) return identity;
  return {
    ...identity,
    company: identity.company.trim() || entity.name.trim(),
  };
}

export type EntityChoice = {
  entityId: string;
  name: string;
  street?: string;
  zip?: string;
  city?: string;
  stnr?: string;
  ustId?: string;
};

export function entityChoices(entities: Entity[]): EntityChoice[] {
  return entities.map((entity) => ({
    entityId: entity.entityId,
    name: entity.name,
    street: entity.street,
    zip: entity.zip,
    city: entity.city,
    stnr: entity.stnr,
    ustId: entity.ustId,
  }));
}
