/**
 * Loading the stored Entwurf in the Fragebogen. A failed load (non-2xx, network
 * error, unreadable body) is retried with a short backoff. If it still fails,
 * the form is not shown and nothing is saved: an empty form must never be
 * able to replace the stored Entwurf. No React here so a prebuild check can run it.
 */

/** Waits before retry 1, 2 and 3 (after the first attempt). */
export const DRAFT_LOAD_RETRY_MS: readonly number[] = [500, 1500, 3000];

export const DRAFT_LOAD_FAILED_MESSAGE =
  "Ihre Daten konnten gerade nicht geladen werden – bitte Seite neu laden.";
export const DRAFT_LOAD_RETRYING_MESSAGE = "Ihre Daten werden geladen …";
export const DRAFT_LOAD_RELOAD_LABEL = "Seite neu laden";

/** loading: first attempt running. ok: loaded (or nothing to load). */
export type DraftLoadState = "loading" | "retrying" | "failed" | "ok";

/** Saving (autosave, manual save, final save, restore push) only after a successful load. */
export function draftSavesAllowed(state: DraftLoadState): boolean {
  return state === "ok";
}

/** The form is replaced by a notice while the load retries or has failed. */
export function draftFormHidden(state: DraftLoadState): boolean {
  return state === "retrying" || state === "failed";
}

export type DraftLoadResult<T> = { ok: true; value: T } | { ok: false };

/** `load` throws on any failure. A stored draft that is simply empty is a success. */
export async function loadDraftWithRetry<T>(input: {
  load: () => Promise<T>;
  onRetry?: () => void;
  cancelled?: () => boolean;
  wait?: (ms: number) => Promise<void>;
  delays?: readonly number[];
}): Promise<DraftLoadResult<T>> {
  const wait = input.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const delays = input.delays ?? DRAFT_LOAD_RETRY_MS;
  for (let attempt = 0; ; attempt++) {
    try {
      return { ok: true, value: await input.load() };
    } catch {
      if (attempt >= delays.length || input.cancelled?.()) return { ok: false };
    }
    input.onRetry?.();
    await wait(delays[attempt] ?? 0);
    if (input.cancelled?.()) return { ok: false };
  }
}
