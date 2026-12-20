import { ABSCHLUSS_SCHRITT } from "@/lib/abschluss-schritt";
import { DRAFT_DEFAULT_ENTITY } from "@/lib/intake-draft-shared";

/** Neues Preismodell, Login zuerst: Pfade des Fragebogens vor der Zahlung. */
export const FRAGEBOGEN_PATH = "/fragebogen";
export const FRAGEBOGEN_PAKET_PATH = "/fragebogen/paket";
export const FRAGEBOGEN_BEZAHLT_PATH = "/fragebogen/bezahlt";

/**
 * `?entity_id=default` wählt den ungebundenen Login-Entwurf
 * (`email:…:default:…`). Das ist kein Firmen-Schlüssel.
 */
export const FRAGEBOGEN_DEFAULT_ENTITY = DRAFT_DEFAULT_ENTITY;

/** Fragebogen-URL. Leer bleibt /fragebogen; eine Id (auch `default`) wird als entity_id gesetzt. */
export function fragebogenHref(
  entityId?: string,
  extra?: { schritt?: string; modul?: string },
): string {
  const params = new URLSearchParams();
  const id = entityId?.trim() ?? "";
  if (id) params.set("entity_id", id);
  const schritt = extra?.schritt?.trim() ?? "";
  const modul = extra?.modul?.trim() ?? "";
  if (schritt) params.set("schritt", schritt);
  if (modul) params.set("modul", modul);
  const query = params.toString();
  return query ? `${FRAGEBOGEN_PATH}?${query}` : FRAGEBOGEN_PATH;
}

export type FragebogenEntitySelection<T extends { entityId: string }> = {
  entities: T[];
  initialEntityId: string;
};

/**
 * Welche Firma /fragebogen öffnet.
 *
 * - `?entity_id=<id>` nur, wenn die Id zu diesem Konto gehört.
 * - `?entity_id=default` hält den ungebundenen Entwurf. Die erste Firma
 *   wird dann nicht eingesetzt, auch wenn das Konto inzwischen eine hat.
 * - Fehlende oder fremde Id: bisheriges Verhalten (erste Firma, sonst keine).
 *   Eine fremde Id wird nicht an das Formular gegeben.
 *
 * Ohne `entity_id` wird nicht nach einem vorhandenen default-Entwurf gesucht.
 * Den Marker setzt nur der Link aus dem Konto.
 */
export function fragebogenEntitiesForQuery<T extends { entityId: string }>(
  entities: readonly T[],
  entityIdParam: string | null | undefined,
): FragebogenEntitySelection<T> {
  const requested = entityIdParam?.trim() ?? "";
  if (requested === FRAGEBOGEN_DEFAULT_ENTITY) {
    return { entities: [], initialEntityId: "" };
  }
  if (requested) {
    const match = entities.find((entity) => entity.entityId === requested);
    if (match) return { entities: [match], initialEntityId: match.entityId };
  }
  const first = entities[0];
  return {
    entities: first ? [first] : [],
    initialEntityId: first?.entityId ?? "",
  };
}

/** Growth landing-v3 Abschnitt 3 (1:1). */
export const PAKET_H1 = "Ihre Angaben sind gespeichert. Wählen Sie Ihr Paket.";
export const PAKET_INTRO =
  "Nach der Zahlung ergänzen Sie die weiteren Angaben in Ihrem Konto und erstellen dort Ihre Verfahrensdokumentation als PDF.";

/** Query-Wert für ?schritt=, z. B. step-BC oder step-M08. */
export const QUESTIONNAIRE_SCHRITT_RE = /^step-[A-Za-z0-9]+$/;
/** Query-Wert für ?modul=, z. B. m08. */
export const QUESTIONNAIRE_MODUL_RE = /^m\d{2}$/;

export type QuestionnaireStepParams = {
  schritt: string;
  modul: string;
};

function asSearchParams(source: string | URLSearchParams): URLSearchParams {
  if (typeof source !== "string") return new URLSearchParams(source);
  const trimmed = source.trim();
  if (!trimmed) return new URLSearchParams();
  if (/^https?:/i.test(trimmed)) return new URL(trimmed).searchParams;
  const queryAt = trimmed.indexOf("?");
  if (queryAt >= 0) return new URLSearchParams(trimmed.slice(queryAt + 1));
  if (trimmed.startsWith("/")) return new URLSearchParams();
  return new URLSearchParams(trimmed);
}

/** Liest ?schritt= und ?modul=. Ungültige Werte werden zu einem leeren String. */
export function parseQuestionnaireStepParams(
  source: string | URLSearchParams,
): QuestionnaireStepParams {
  const params = asSearchParams(source);
  const schritt = (params.get("schritt") ?? "").trim();
  const modul = (params.get("modul") ?? "").trim();
  return {
    schritt: QUESTIONNAIRE_SCHRITT_RE.test(schritt) || schritt === ABSCHLUSS_SCHRITT ? schritt : "",
    modul: QUESTIONNAIRE_MODUL_RE.test(modul) ? modul : "",
  };
}

/** Schritt-Id (z. B. step-M08) in die Query-Paare für die Adresszeile. */
export function stepToQuestionnaireParams(stepId: string | undefined | null): QuestionnaireStepParams {
  const schritt = (stepId ?? "").trim();
  // Hotfix: ?schritt=abschluss (Abschluss-Seite) bleibt in der Adresse.
  if (schritt === ABSCHLUSS_SCHRITT) return { schritt, modul: "" };
  if (!QUESTIONNAIRE_SCHRITT_RE.test(schritt)) return { schritt: "", modul: "" };
  const modulMatch = /^step-M(\d{2})$/.exec(schritt);
  return { schritt, modul: modulMatch ? `m${modulMatch[1]}` : "" };
}

/**
 * Schreibt schritt/modul in die bestehende Query (entity_id und andere
 * Parameter bleiben). Ungültige Werte werden entfernt.
 */
export function serializeQuestionnaireStepParams(
  currentSearch: string | URLSearchParams,
  next: QuestionnaireStepParams,
  pathname = FRAGEBOGEN_PATH,
): string {
  const params = asSearchParams(currentSearch);
  const schritt = next.schritt.trim();
  const modul = next.modul.trim();
  if (QUESTIONNAIRE_SCHRITT_RE.test(schritt) || schritt === ABSCHLUSS_SCHRITT) params.set("schritt", schritt);
  else params.delete("schritt");
  if (QUESTIONNAIRE_MODUL_RE.test(modul)) params.set("modul", modul);
  else params.delete("modul");
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

