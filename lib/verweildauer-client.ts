/**
 * Browser helper for the cookieless dwell measurement. No cookies, no
 * localStorage, no sessionStorage, no fingerprint. The source class
 * lives only in a module-level variable for this page load.
 */
import { isMeasureTestReferrer, referrerHasExplicitTest, searchHasExplicitTest } from "@/lib/measure-test";
import {
  classifyVerweildauerSource,
  dwellBand,
  pathGroup,
  scrollBand,
  type VerweildauerFields,
  type VerweildauerSource,
} from "@/lib/verweildauer";

export const VERWEILDAUER_URL = "/api/verweildauer";

/** sendBeacon always includes cookies on same-origin requests, so this measurement uses fetch only. */
export const VERWEILDAUER_FETCH_INIT = {
  method: "POST",
  keepalive: true,
  credentials: "omit",
  referrerPolicy: "no-referrer",
  headers: { "Content-Type": "application/json" },
} as const;

export type VerweildauerPageView = {
  path: string;
  startedAt: number;
  maxScroll: number;
  sent: boolean;
};

/** Source class for this document load. Null until first classification. */
let sourceForThisLoad: VerweildauerSource | null = null;

export function isVerweildauerWebdriver(nav: { webdriver?: boolean | null } | null | undefined): boolean {
  return Boolean(nav && nav.webdriver);
}

/**
 * First-touch source for this page load, held only in module memory.
 * A full reload or a new tab classifies again from referrer and params.
 */
export function resolvePageSource(input: {
  search?: string | null;
  referrer?: string | null;
}): VerweildauerSource {
  if (sourceForThisLoad) return sourceForThisLoad;
  sourceForThisLoad = classifyVerweildauerSource({
    search: input.search,
    referrer: input.referrer,
  });
  return sourceForThisLoad;
}

/** Internal tests are dropped in the browser. Referrer and query never leave the device. */
export function shouldSkipVerweildauerSend(input: {
  search?: string | null;
  referrer?: string | null;
}): boolean {
  return (
    searchHasExplicitTest(input.search) ||
    referrerHasExplicitTest(input.referrer) ||
    isMeasureTestReferrer(input.referrer)
  );
}

export function currentScrollDepth(win: {
  innerHeight: number;
  scrollY: number;
  document: { documentElement: { scrollHeight: number }; body?: { scrollHeight: number } | null };
}): number {
  const height = Math.max(win.document.documentElement.scrollHeight, win.document.body?.scrollHeight ?? 0);
  const view = win.innerHeight || 0;
  if (height <= view + 1) return 100;
  const reached = win.scrollY + view;
  return Math.min(100, Math.max(0, (reached / height) * 100));
}

export function buildVerweildauerPayload(input: {
  startedAt: number;
  now: number;
  maxScroll: number;
  source: VerweildauerSource;
  path: string;
}): VerweildauerFields {
  return {
    dwell: dwellBand(input.now - input.startedAt),
    scroll: scrollBand(input.maxScroll),
    source: input.source,
    path: pathGroup(input.path),
  };
}

/** fetch with credentials omitted and no-referrer. sendBeacon is not used. */
export function sendVerweildauerBeacon(
  fields: VerweildauerFields,
  nav: { webdriver?: boolean | null } | null | undefined = typeof navigator === "undefined" ? undefined : navigator,
  fetcher: typeof fetch | null | undefined = typeof fetch === "undefined" ? undefined : fetch,
): boolean {
  if (isVerweildauerWebdriver(nav)) return false;
  const payload = JSON.stringify(fields);
  try {
    if (typeof fetcher === "function") {
      void fetcher(VERWEILDAUER_URL, {
        ...VERWEILDAUER_FETCH_INIT,
        body: payload,
      }).catch(() => undefined);
      return true;
    }
  } catch {
    // The page may still leave when the request cannot be sent.
  }
  return false;
}

let current: VerweildauerPageView | null = null;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;
let nowForTest: (() => number) | null = null;

export function setVerweildauerNowForTest(next: (() => number) | null): void {
  nowForTest = next;
}

function now(): number {
  return nowForTest ? nowForTest() : Date.now();
}

export function currentVerweildauerView(): VerweildauerPageView | null {
  return current;
}

export function resetVerweildauerClientForTest(): void {
  if (releaseTimer != null) clearTimeout(releaseTimer);
  releaseTimer = null;
  current = null;
  nowForTest = null;
  sourceForThisLoad = null;
}

function flushView(source: VerweildauerSource, send: (fields: VerweildauerFields) => boolean): void {
  if (!current || current.sent) return;
  const fields = buildVerweildauerPayload({
    startedAt: current.startedAt,
    now: now(),
    maxScroll: current.maxScroll,
    source,
    path: current.path,
  });
  current.sent = true;
  send(fields);
}

/**
 * Starts a page view. A remount of the same path cancels a pending
 * release, so React Strict Mode does not send a short extra beacon.
 */
export function startVerweildauerView(path: string, scroll = 0): VerweildauerPageView {
  const group = pathGroup(path);
  if (releaseTimer != null) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
    if (current && current.path === group && !current.sent) return current;
  }
  current = { path: group, startedAt: now(), maxScroll: scroll, sent: false };
  return current;
}

export function noteVerweildauerScroll(percent: number): void {
  if (!current || current.sent) return;
  if (percent > current.maxScroll) current.maxScroll = percent;
}

export function flushVerweildauerView(input: {
  source: VerweildauerSource;
  send?: (fields: VerweildauerFields) => boolean;
}): void {
  if (releaseTimer != null) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  flushView(input.source, input.send ?? ((fields) => sendVerweildauerBeacon(fields)));
}

/** Arms a delayed flush so a remount can cancel it. pagehide should call flushVerweildauerView instead. */
export function releaseVerweildauerView(input: {
  source: VerweildauerSource;
  send?: (fields: VerweildauerFields) => boolean;
  schedule?: (release: () => void) => void;
}): void {
  if (releaseTimer != null) clearTimeout(releaseTimer);
  const send = input.send ?? ((fields) => sendVerweildauerBeacon(fields));
  const schedule =
    input.schedule ??
    ((release) => {
      releaseTimer = setTimeout(release, 0);
    });
  schedule(() => {
    releaseTimer = null;
    flushView(input.source, send);
  });
}
