/**
 * Browser helper for the cookieless dwell beacon. No cookies, no
 * localStorage, no fingerprint. The source class is kept only in
 * sessionStorage, in this tab, as the class string.
 */
import {
  classifyVerweildauerSource,
  dwellBand,
  isVerweildauerSource,
  normalizePath,
  scrollBand,
  type VerweildauerFields,
  type VerweildauerSource,
} from "@/lib/verweildauer";

export const VERWEILDAUER_URL = "/api/verweildauer";

/** sessionStorage key. Value is only the source class, never a click id. */
export const VERWEILDAUER_SOURCE_KEY = "gobd_quelle";

export type VerweildauerPageView = {
  path: string;
  startedAt: number;
  maxScroll: number;
  sent: boolean;
};

export function isVerweildauerWebdriver(nav: { webdriver?: boolean | null } | null | undefined): boolean {
  return Boolean(nav && nav.webdriver);
}

export function readStoredSource(
  storage: Pick<Storage, "getItem"> | null | undefined = typeof sessionStorage === "undefined" ? undefined : sessionStorage,
): VerweildauerSource | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(VERWEILDAUER_SOURCE_KEY);
    return isVerweildauerSource(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function rememberSource(
  source: VerweildauerSource,
  storage: Pick<Storage, "setItem"> | null | undefined = typeof sessionStorage === "undefined" ? undefined : sessionStorage,
): void {
  if (!storage) return;
  try {
    storage.setItem(VERWEILDAUER_SOURCE_KEY, source);
  } catch {
    // Private mode may refuse sessionStorage. Classification still works per page.
  }
}

/**
 * First-touch source for this tab. A stored class wins. Otherwise the
 * current query and referrer are classified and the class is stored.
 */
export function resolveTabSource(input: {
  search?: string | null;
  referrer?: string | null;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
}): VerweildauerSource {
  const stored = readStoredSource(input.storage);
  if (stored) return stored;
  const source = classifyVerweildauerSource({
    search: input.search,
    referrer: input.referrer,
  });
  rememberSource(source, input.storage);
  return source;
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
    path: normalizePath(input.path),
  };
}

/** Beacon first. fetch keepalive covers browsers that refuse the beacon. */
export function sendVerweildauerBeacon(
  fields: VerweildauerFields,
  nav: { sendBeacon?: (url: string, data: Blob) => boolean; webdriver?: boolean | null } | null | undefined = typeof navigator === "undefined" ? undefined : navigator,
  fetcher: typeof fetch | null | undefined = typeof fetch === "undefined" ? undefined : fetch,
): boolean {
  if (isVerweildauerWebdriver(nav)) return false;
  const payload = JSON.stringify(fields);
  try {
    if (nav && typeof nav.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (nav.sendBeacon(VERWEILDAUER_URL, blob)) return true;
    }
    if (typeof fetcher === "function") {
      void fetcher(VERWEILDAUER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => undefined);
      return true;
    }
  } catch {
    // The page may still leave when the beacon cannot be sent.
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
  if (releaseTimer != null) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
    if (current && current.path === path && !current.sent) return current;
  }
  const normalized = normalizePath(path);
  current = { path: normalized, startedAt: now(), maxScroll: scroll, sent: false };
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
