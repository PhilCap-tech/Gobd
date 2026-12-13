import { AsyncLocalStorage } from "node:async_hooks";
import { runWithSheetsMeasure } from "@/lib/sheets-meter";
import {
  isRetryableSheetsStatus,
  sheetsStatusCode,
} from "@/lib/sheets-unavailable";

export {
  isSheetsOutage,
  SHEETS_RETRY_AFTER_SECONDS,
  SHEETS_RETRY_MESSAGE,
  SheetsUnavailableError,
  sheetsStatusCode,
} from "@/lib/sheets-unavailable";

/** Module-level intake snapshot. Long enough to stay under the per-minute read quota. */
export const INTAKE_READ_TTL_MS = 45_000;

/** Header and column width stay for the life of the instance. Writes do not re-read them. */
export const SHEETS_HEADER_TTL_MS = Number.POSITIVE_INFINITY;

const SHEETS_BACKOFF_MS = [250, 700];

/**
 * For reads that decide access on a page load (draft GET): 5 attempts, 4 waits.
 * A Retry-After header from Google counts when it is longer. All waits together
 * stay under SHEETS_RETRY_BUDGET_MS so the request ends well inside the function limit.
 */
export const SHEETS_PATIENT_BACKOFF_MS: readonly number[] = [400, 800, 1400, 2000];
export const SHEETS_RETRY_BUDGET_MS = 7000;

export type SheetsRetryOptions = { backoffMs?: readonly number[]; honorRetryAfter?: boolean };

/** Seconds from a Retry-After header on the Google error, as milliseconds. 0 if absent. */
export function sheetsRetryAfterMs(error: unknown): number {
  const headers = (error as { response?: { headers?: unknown } } | null)?.response?.headers as
    | { get?: (name: string) => unknown; [name: string]: unknown }
    | undefined;
  if (!headers) return 0;
  const raw = typeof headers.get === "function" ? headers.get("retry-after") : headers["retry-after"];
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
}

/** Per request: the route name and the reads already made (see memoPerRequest). */
const routeStore = new AsyncLocalStorage<{ route: string; memo: Map<string, Promise<unknown>> }>();

export function currentSheetsRoute(): string {
  return routeStore.getStore()?.route || "store";
}

export function sheetsRouteIsSet(): boolean {
  return routeStore.getStore() !== undefined;
}

export function runWithSheetsRoute<T>(route: string, fn: () => Promise<T>): Promise<T> {
  return routeStore.run({ route, memo: new Map() }, () => runWithSheetsMeasure(route, fn));
}

/**
 * One read per key within one request (inside runWithSheetsRoute). Outside a
 * request it just loads. A failed load is not kept, so a retry reads again.
 * A write must call forgetRequestMemo, so the same request never sees stale rows.
 */
export function memoPerRequest<T>(key: string, load: () => Promise<T>): Promise<T> {
  const memo = routeStore.getStore()?.memo;
  if (!memo) return load();
  const known = memo.get(key);
  if (known) return known as Promise<T>;
  const pending = load();
  memo.set(key, pending);
  pending.catch(() => {
    if (memo.get(key) === pending) memo.delete(key);
  });
  return pending;
}

export function forgetRequestMemo(key: string): void {
  routeStore.getStore()?.memo.delete(key);
}

export function logSheetsFailure(op: string, status: number, attempt?: number): void {
  console.error(
    "[store] Sheets-Aufruf fehlgeschlagen",
    JSON.stringify({
      route: currentSheetsRoute(),
      op,
      status,
      ...(attempt === undefined ? {} : { attempt }),
    }),
  );
}

export async function retrySheetsCall<T>(
  op: string,
  fn: () => Promise<T>,
  wait: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
  options?: SheetsRetryOptions,
): Promise<T> {
  const backoff = options?.backoffMs ?? SHEETS_BACKOFF_MS;
  let waited = 0;
  let last: unknown;
  for (let attempt = 0; attempt <= backoff.length; attempt++) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      const status = sheetsStatusCode(error);
      logSheetsFailure(op, status, attempt);
      if (attempt === backoff.length || !isRetryableSheetsStatus(status)) break;
      const wanted = Math.max(
        backoff[attempt] ?? 0,
        options?.honorRetryAfter ? sheetsRetryAfterMs(error) : 0,
      );
      const delay = Math.min(wanted, SHEETS_RETRY_BUDGET_MS - waited);
      if (delay < wanted && delay <= 0) break;
      waited += delay;
      await wait(delay);
    }
  }
  throw last;
}

export function createTtlSingleflight<T>(ttlMs: number) {
  let entry: { at: number; value: T } | null = null;
  let inflight: Promise<T> | null = null;
  let generation = 0;
  const freshEnough = (at: number) => Date.now() - at < ttlMs;
  return {
    clear() {
      entry = null;
      inflight = null;
      generation += 1;
    },
    peek(): T | null {
      if (!entry || !freshEnough(entry.at)) return null;
      return entry.value;
    },
    /** Last stored value regardless of age. Only for stale-on-error reads. */
    peekLast(): T | null {
      return entry ? entry.value : null;
    },
    remember(value: T) {
      entry = { at: Date.now(), value };
    },
    async read(load: () => Promise<T>, fresh = false): Promise<T> {
      if (!fresh && entry && freshEnough(entry.at)) return entry.value;
      if (!fresh && inflight) return inflight;
      const token = generation;
      const run = load().then((value) => {
        if (token === generation) entry = { at: Date.now(), value };
        return value;
      });
      const current = run.finally(() => {
        if (inflight === current) inflight = null;
      });
      inflight = current;
      return current;
    },
  };
}
