/**
 * Client-safe helpers for Intake-Entwürfe (keine Node-/Store-Imports).
 */
import type { IntakeAnswers } from "@/lib/types";

/** Gültig ab/bis and Änderungsgrund, stored with the Entwurf (R10). */
export type DraftVersionChange = {
  validFrom: string;
  validTo: string;
  changeSummary: string;
  changedBy: string;
  /** True when the customer deliberately emptied Gültig ab. */
  validFromCleared?: boolean;
  /** True when a stored date before today was confirmed at completion. */
  validFromPastConfirmed?: boolean;
};

export type IntakeDraft = {
  draftKey: string;
  email: string;
  stripeSessionId: string;
  documentId: string;
  entityId: string;
  step: number;
  /**
   * Katalog-Schritt, z. B. step-M01b. Fehlt bei Entwürfen von vor der
   * Aufteilung von Modul 1; dann gilt die gespeicherte Schrittnummer.
   */
  stepId?: string;
  answers: IntakeAnswers;
  updatedAt: string;
  /**
   * Monotonic edit counter from the client. Missing on drafts saved before
   * revision tracking (treated as 0). A higher revision always wins, even
   * when its timestamp is older — an in-flight save must not overwrite a
   * later edit just because the server stamped it later.
   */
  revision?: number;
  /**
   * Mail of the last successful save. Set by the server from the session.
   * Absent on drafts saved before Mitwirkende.
   */
  updatedBy?: string;
  /** Absent on drafts saved before version fields were part of the Entwurf. */
  change?: DraftVersionChange;
  /**
   * Modell-Marker: `v3` = gespeichert unter dem neuen Preismodell (28.10.).
   * Nur solche Entwürfe fasst der Löschlauf an (30 Tage nach updatedAt, wenn unbezahlt).
   */
  pricingModel?: string;
};

/** Browser or server snapshot used to pick which Entwurf to restore. */
export type IntakeDraftSnapshot = {
  answers: IntakeAnswers;
  step: number;
  stepId?: string;
  savedAt: string;
  revision?: number;
  change?: DraftVersionChange;
};

/**
 * Firm segment of an unbound login draft (`email:…:default:…`).
 * Not a company id. The key is not migrated; this segment stays `default`.
 */
export const DRAFT_DEFAULT_ENTITY = "default";

export function normalizeDraftKey(parts: {
  sessionId?: string;
  documentId?: string;
  areaFromDocumentId?: string;
  email?: string;
  entityId?: string;
  modus?: string;
}): string {
  if (parts.documentId?.trim()) return `doc:${parts.documentId.trim()}`;
  if (parts.areaFromDocumentId?.trim()) {
    return `area:${parts.areaFromDocumentId.trim()}:${parts.modus === "bereich" ? "bereich" : "gesamt"}`;
  }
  if (parts.sessionId?.trim()) {
    return `session:${parts.sessionId.trim()}:${parts.modus === "bereich" ? "bereich" : "gesamt"}`;
  }
  const email = parts.email?.trim().toLowerCase() ?? "";
  const entity = parts.entityId?.trim() ?? "";
  if (email) {
    return `email:${email}:${entity || DRAFT_DEFAULT_ENTITY}:${parts.modus === "bereich" ? "bereich" : "gesamt"}`;
  }
  return "";
}

/** Unbezahlter Login-Entwurf (email:-Schlüssel, keine Checkout-Session). */
export function isUnpaidLoginDraft(
  draft: Pick<IntakeDraft, "draftKey" | "stripeSessionId">,
): boolean {
  return draft.draftKey.startsWith("email:") && !draft.stripeSessionId?.trim();
}

/**
 * Firm segment of an `email:` draft key.
 * `default` and a key without a firm segment are the unbound draft (`""`).
 * Returns null when the key is not an email draft.
 */
export function emailDraftEntityId(draftKey: string): string | null {
  if (!draftKey.startsWith("email:")) return null;
  const parts = draftKey.slice("email:".length).split(":");
  if (parts.length < 3) return "";
  const segment = (parts[parts.length - 2] ?? "").trim();
  if (!segment || segment === DRAFT_DEFAULT_ENTITY) return "";
  return segment;
}

export function draftIsNewer(serverUpdatedAt: string, clientUpdatedAt: string): boolean {
  if (!clientUpdatedAt) return Boolean(serverUpdatedAt);
  return serverUpdatedAt.localeCompare(clientUpdatedAt) > 0;
}

export function draftIsEmpty(draft: IntakeDraft | null | undefined): boolean {
  if (!draft) return true;
  if (!draft.draftKey) return true;
  if (!draft.answers || typeof draft.answers !== "object") return true;
  return false;
}

/** Positive integer revisions only. Missing, zero, or garbage counts as unset. */
export function draftRevision(value: { revision?: number } | null | undefined): number {
  const revision = value?.revision;
  if (typeof revision !== "number" || !Number.isFinite(revision) || revision <= 0) return 0;
  return Math.floor(revision);
}

/**
 * Whether a PUT may replace the stored draft.
 * Revisions decide when either side has one. Otherwise the older timestamp rule applies.
 * An equal revision is accepted so a repeated flush of the same edit is not a conflict.
 */
export function incomingDraftWins(
  incoming: { revision?: number; clientUpdatedAt?: string },
  existing: { revision?: number; updatedAt?: string } | null | undefined,
): boolean {
  if (!existing) return true;
  const incomingRev = draftRevision(incoming);
  const existingRev = draftRevision(existing);
  if (incomingRev > 0 || existingRev > 0) return incomingRev >= existingRev;
  return !draftIsNewer(existing.updatedAt ?? "", incoming.clientUpdatedAt ?? "");
}

/**
 * Pick the snapshot to restore. Higher revision wins over a newer clock time.
 * Without revisions, the later timestamp wins (server on a tie, if passed first).
 */
export function preferIntakeSnapshot<T extends IntakeDraftSnapshot>(
  left: T | null,
  right: T | null,
): T | null {
  if (!left) return right;
  if (!right) return left;
  const leftRev = draftRevision(left);
  const rightRev = draftRevision(right);
  if (leftRev !== rightRev) return leftRev > rightRev ? left : right;
  return left.savedAt.localeCompare(right.savedAt) >= 0 ? left : right;
}

/**
 * Server time of the save the restored Entwurf may claim.
 * Empty when the chosen snapshot is a newer unsaved edit than the server copy.
 * The same revision counts as that save, even if the local clock is later.
 * Without a revision, a later local clock is not treated as already stored.
 */
function snapshotBody(value: { step?: number; answers?: unknown } | null | undefined): string {
  return JSON.stringify({ step: value?.step ?? null, answers: value?.answers ?? null });
}

export function serverSaveCoversRestore(
  server: { revision?: number; savedAt?: string; step?: number; answers?: unknown } | null | undefined,
  chosen: { revision?: number; savedAt?: string; step?: number; answers?: unknown } | null | undefined,
): string {
  const savedAt = server?.savedAt ?? "";
  if (!savedAt || !chosen) return "";
  const serverRev = draftRevision(server);
  const chosenRev = draftRevision(chosen);
  const sameBody = snapshotBody(server) === snapshotBody(chosen);
  if (chosenRev > serverRev && !(sameBody && chosenRev > 0)) return "";
  if (chosenRev === serverRev && chosenRev === 0 && (chosen.savedAt ?? "") > savedAt) return "";
  return savedAt;
}

export type RestoreSavePlan = {
  /** Serverzeit, wenn der wiederhergestellte Stand schon gespeichert ist. */
  savedAt: string;
  /** Der lokale Stand liegt vor dem Server und muss vor der Speicherzeile geschrieben werden. */
  flush: boolean;
};

/**
 * Nach dem Laden: die Zeile nur bei einem echten Server-Stand.
 * Ein neuerer lokaler Entwurf (Reload vor dem Autosave, abgebrochener PUT)
 * wird sofort geschrieben; die Zeile folgt erst der Bestätigung.
 */
export function restoreSavePlan(
  server: { revision?: number; savedAt?: string; step?: number; answers?: unknown } | null | undefined,
  chosen: { revision?: number; savedAt?: string; step?: number; answers?: unknown } | null | undefined,
): RestoreSavePlan {
  const savedAt = serverSaveCoversRestore(server, chosen);
  return { savedAt, flush: Boolean(chosen) && savedAt === "" };
}

/** Ein Flush braucht eine positive Revision, sonst verwirft der PUT den Stand. */
export function revisionForRestoreFlush(revision: number): number {
  return revision > 0 ? revision : 1;
}

export function parseDraftVersionChange(value: unknown): DraftVersionChange | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const text = (key: string) => (typeof raw[key] === "string" ? raw[key] : "");
  const change: DraftVersionChange = {
    validFrom: text("validFrom"),
    validTo: text("validTo"),
    changeSummary: text("changeSummary"),
    changedBy: text("changedBy"),
    validFromCleared: raw.validFromCleared === true ? true : undefined,
    validFromPastConfirmed: raw.validFromPastConfirmed === true ? true : undefined,
  };
  if (
    !change.validFrom &&
    !change.validTo &&
    !change.changeSummary &&
    !change.changedBy &&
    !change.validFromCleared &&
    !change.validFromPastConfirmed
  ) {
    return null;
  }
  return change;
}

/** Katalog-Schritt-Id, sonst undefined. Keine freien Texte. */
export function parseDraftStepId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const id = value.trim();
  if (!/^step-[A-Za-z0-9]+$/.test(id) || id.length > 40) return undefined;
  return id;
}

export type DraftLoadDecision = {
  /** Saved Entwurf replaced the untouched form. */
  restored: boolean;
  answers: IntakeAnswers;
  step: number;
  change: DraftVersionChange;
  /**
   * Revision the next save starts from. Local edits keep at least the saved
   * revision so a later flush is not rejected as stale and then discarded.
   */
  revision: number;
};

/**
 * What the form shows once a saved Entwurf has been read.
 * Untouched form: restore the Entwurf, including Gültig ab/bis and Änderungsgrund.
 * Edits already typed on this page: those edits stay. The saved Entwurf must
 * not replace them.
 */
export function resolveDraftAfterLoad(input: {
  saved: Pick<IntakeDraftSnapshot, "answers" | "step" | "revision" | "change"> | null;
  localEdited: boolean;
  localRevision: number;
  current: {
    answers: IntakeAnswers;
    step: number;
    change: DraftVersionChange;
  };
}): DraftLoadDecision {
  const currentChange = input.current.change;
  if (!input.saved?.answers) {
    return {
      restored: false,
      answers: input.current.answers,
      step: input.current.step,
      change: currentChange,
      revision: input.localRevision,
    };
  }
  const savedRevision = draftRevision(input.saved);
  if (input.localEdited) {
    return {
      restored: false,
      answers: input.current.answers,
      step: input.current.step,
      change: currentChange,
      revision: Math.max(input.localRevision, savedRevision),
    };
  }
  const savedChange = input.saved.change ?? null;
  return {
    restored: true,
    answers: input.saved.answers,
    step: Number.isFinite(input.saved.step) ? Number(input.saved.step) : 0,
    change: savedChange
      ? {
          validFrom: savedChange.validFrom || currentChange.validFrom,
          validTo: savedChange.validTo,
          changeSummary: savedChange.changeSummary,
          changedBy: savedChange.changedBy || currentChange.changedBy,
          validFromCleared: savedChange.validFromCleared || currentChange.validFromCleared,
          validFromPastConfirmed: savedChange.validFromPastConfirmed || currentChange.validFromPastConfirmed,
        }
      : currentChange,
    revision: Math.max(input.localRevision, savedRevision),
  };
}

/**
 * Whether an intake snapshot should be persisted, and the next load baseline.
 *
 * The first observed state is remembered and not saved (untouched prefill).
 * After the first deviation the baseline is dropped, so a later return to the
 * load state is saved as well. `false` means the baseline has been dropped.
 */
export function intakeAutosaveDecision(
  snapshot: string,
  baseline: string | false,
): { persist: boolean; nextBaseline: string | false } {
  if (baseline === false) {
    return { persist: true, nextBaseline: false };
  }
  if (!baseline) {
    return { persist: false, nextBaseline: snapshot };
  }
  if (snapshot === baseline) {
    return { persist: false, nextBaseline: baseline };
  }
  return { persist: true, nextBaseline: false };
}

