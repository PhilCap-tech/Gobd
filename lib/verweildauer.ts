/**
 * Cookieless dwell and scroll bands per source. One stored row is one
 * page-view beacon. The sheet keeps only the Berlin day, the source
 * class, a path group, the dwell band and the scroll band. No IP, user
 * id, user-agent, click id, referrer URL or exact clock time.
 *
 * Rows are deleted 6 months after the count day (Philip, 29.11.2026).
 * Deleting needs VERWEILDAUER_RETENTION_EXECUTE_ENABLED on top of execute.
 */
import { isFirstPartyHost } from "@/lib/measure-channel";
import { measureDate } from "@/lib/measure-event";

export const VERWEILDAUER_SOURCES = [
  "ads",
  "organic_google",
  "organic_bing",
  "organic_ddg",
  "referral",
  "direct",
] as const;

export type VerweildauerSource = (typeof VERWEILDAUER_SOURCES)[number];

export const VERWEILDAUER_DWELL_BANDS = ["<10s", "10-30s", "30-120s", ">2min"] as const;

export type VerweildauerDwell = (typeof VERWEILDAUER_DWELL_BANDS)[number];

export const VERWEILDAUER_SCROLL_BANDS = ["<25%", "25-50%", "50-75%", ">75%"] as const;

export type VerweildauerScroll = (typeof VERWEILDAUER_SCROLL_BANDS)[number];

export const VERWEILDAUER_COLUMNS = ["date", "source", "path_group", "dwell", "scroll"] as const;

export const VERWEILDAUER_BODY_MAX_BYTES = 1024;

/** Philip decided 6 months on 29.11.2026, 13:01 Europe/Berlin. */
export const VERWEILDAUER_RETENTION_MONTHS = 6;

export const VERWEILDAUER_ADMIN_WEEKS = 12;

export const VERWEILDAUER_SOURCE_LABELS: Record<VerweildauerSource, string> = {
  ads: "Anzeige",
  organic_google: "Organisch Google",
  organic_bing: "Organisch Bing",
  organic_ddg: "Organisch DuckDuckGo",
  referral: "Verweis",
  direct: "Direkt",
};

export const VERWEILDAUER_DWELL_LABELS: Record<VerweildauerDwell, string> = {
  "<10s": "< 10 s",
  "10-30s": "10–30 s",
  "30-120s": "30–120 s",
  ">2min": "> 2 min",
};

export const VERWEILDAUER_SCROLL_LABELS: Record<VerweildauerScroll, string> = {
  "<25%": "< 25 %",
  "25-50%": "25–50 %",
  "50-75%": "50–75 %",
  ">75%": "> 75 %",
};

const SOURCE_SET = new Set<string>(VERWEILDAUER_SOURCES);
const DWELL_SET = new Set<string>(VERWEILDAUER_DWELL_BANDS);
const SCROLL_SET = new Set<string>(VERWEILDAUER_SCROLL_BANDS);
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const PAID_MEDIUMS = new Set(["cpc", "paid"]);
const CLICK_ID_KEYS = new Set(["gclid", "gbraid", "wbraid"]);

const GOOGLE_PRODUCTS = new Set([
  "mail",
  "accounts",
  "docs",
  "drive",
  "ads",
  "adwords",
  "maps",
  "news",
  "play",
  "calendar",
  "translate",
  "myaccount",
  "support",
  "about",
  "blog",
  "cloud",
  "business",
  "workspace",
  "adservice",
  "clients",
  "optimize",
  "tagmanager",
  "analytics",
  "admanager",
]);

const PATH_PREFIX_GROUPS: Array<[string, string]> = [
  ["/ampel-check", "/ampel-check"],
  ["/fragebogen", "/fragebogen"],
  ["/intake", "/intake"],
  ["/blog", "/blog"],
  ["/branchen", "/branchen"],
  ["/fragen", "/fragen"],
  ["/kassen-check", "/kassen-check"],
  ["/schnellversion", "/schnellversion"],
  ["/muster", "/muster"],
  ["/steuerberater", "/steuerberater"],
  ["/faq", "/faq"],
  ["/readiness", "/readiness"],
  ["/angebote", "/angebote"],
  ["/datenschutz", "/recht"],
  ["/impressum", "/recht"],
  ["/agb", "/recht"],
  ["/cookies", "/recht"],
  ["/account", "/konto"],
  ["/auth", "/konto"],
  ["/login", "/konto"],
  ["/billing", "/konto"],
  ["/portal", "/konto"],
  ["/meine-dokumente", "/konto"],
  ["/checkout", "/konto"],
  ["/success", "/konto"],
];

export const VERWEILDAUER_PATH_GROUPS = [
  "/",
  "/ampel-check",
  "/fragebogen",
  "/intake",
  "/blog",
  "/branchen",
  "/fragen",
  "/kassen-check",
  "/schnellversion",
  "/muster",
  "/steuerberater",
  "/faq",
  "/readiness",
  "/angebote",
  "/recht",
  "/konto",
  "/other",
] as const;

export type VerweildauerPathGroup = (typeof VERWEILDAUER_PATH_GROUPS)[number];

const PATH_GROUP_SET = new Set<string>(VERWEILDAUER_PATH_GROUPS);

export function isVerweildauerPathGroup(value: unknown): value is VerweildauerPathGroup {
  return typeof value === "string" && PATH_GROUP_SET.has(value);
}

export type VerweildauerFields = {
  dwell: VerweildauerDwell;
  scroll: VerweildauerScroll;
  source: VerweildauerSource;
  path: string;
};

export type VerweildauerRow = {
  date: string;
  source: VerweildauerSource;
  pathGroup: string;
  dwell: VerweildauerDwell;
  scroll: VerweildauerScroll;
};

export type VerweildauerBandCounts<T extends string> = Record<T, number>;

export type VerweildauerSourceStat = {
  source: VerweildauerSource;
  dwell: VerweildauerBandCounts<VerweildauerDwell>;
  scroll: VerweildauerBandCounts<VerweildauerScroll>;
  total: number;
};

export type VerweildauerWeekStat = {
  week: string;
  label: string;
  from: string;
  to: string;
  sources: VerweildauerSourceStat[];
  total: VerweildauerSourceStat;
};

export type VerweildauerReport = {
  timezone: "Europe/Berlin";
  weeks: VerweildauerWeekStat[];
  hasRows: boolean;
  retentionMonths: typeof VERWEILDAUER_RETENTION_MONTHS;
};

const ALLOWED_BODY_KEYS = new Set(["dwell", "scroll", "source", "path"]);

export function isVerweildauerSource(value: unknown): value is VerweildauerSource {
  return typeof value === "string" && SOURCE_SET.has(value);
}

export function dwellBand(ms: number): VerweildauerDwell {
  if (!Number.isFinite(ms) || ms < 10_000) return "<10s";
  if (ms < 30_000) return "10-30s";
  if (ms < 120_000) return "30-120s";
  return ">2min";
}

export function scrollBand(percent: number): VerweildauerScroll {
  if (!Number.isFinite(percent) || percent < 25) return "<25%";
  if (percent < 50) return "25-50%";
  if (percent < 75) return "50-75%";
  return ">75%";
}

function entries(search: string): Array<[string, string]> {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  const list: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    list.push([key.toLowerCase(), value.trim()]);
  }
  return list;
}

/** True when a paid click id or utm_medium cpc/paid is present. The id itself is not returned. */
export function hasAdsSignal(search: string): boolean {
  for (const [key, value] of entries(search)) {
    if (!value) continue;
    if (key === "utm_medium" && PAID_MEDIUMS.has(value.toLowerCase())) return true;
    if (CLICK_ID_KEYS.has(key)) return true;
  }
  return false;
}

function hostnameOf(referrer: string): string {
  const trimmed = referrer.trim();
  if (!trimmed) return "";
  try {
    return new URL(trimmed).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return "";
  }
}

function isGoogleSearchHost(host: string): boolean {
  if (host === "googleweblight.com" || host.endsWith(".googleweblight.com")) return true;
  const parts = host.split(".");
  const at = parts.lastIndexOf("google");
  if (at < 0 || at === parts.length - 1) return false;
  const prefix = parts.slice(0, at);
  if (prefix.some((label) => GOOGLE_PRODUCTS.has(label))) return false;
  if (prefix.length === 0) return true;
  if (prefix.length === 1 && (prefix[0] === "www" || prefix[0] === "ipv6" || prefix[0] === "encrypted")) {
    return true;
  }
  return false;
}

/**
 * Source class from this page's query and referrer. Only the class is
 * returned. Click ids and the raw referrer are not part of the result.
 */
export function classifyVerweildauerSource(input: {
  search?: string | null;
  referrer?: string | null;
}): VerweildauerSource {
  if (hasAdsSignal(input.search ?? "")) return "ads";
  const host = hostnameOf(input.referrer ?? "");
  if (!host || isFirstPartyHost(host)) return "direct";
  if (isGoogleSearchHost(host)) return "organic_google";
  if (host === "bing.com" || host.endsWith(".bing.com")) return "organic_bing";
  if (host === "duckduckgo.com" || host.endsWith(".duckduckgo.com")) return "organic_ddg";
  return "referral";
}

export function normalizePath(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "/";
  let path = trimmed;
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
      path = new URL(trimmed).pathname;
    } else {
      path = trimmed.split("#")[0]?.split("?")[0] ?? "/";
    }
  } catch {
    return "/other";
  }
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    decoded = path;
  }
  const clean = decoded.replace(/\/+$/, "") || "/";
  if (!clean.startsWith("/") || clean.includes("://") || clean.includes("\\") || clean.includes("@")) {
    return "/other";
  }
  return clean;
}

export function pathGroup(raw: string): VerweildauerPathGroup {
  const path = normalizePath(raw);
  if (path === "/") return "/";
  for (const [prefix, group] of PATH_PREFIX_GROUPS) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return group as VerweildauerPathGroup;
  }
  return "/other";
}

export function verweildauerCells(row: VerweildauerRow): string[] {
  return [row.date, row.source, row.pathGroup, row.dwell, row.scroll];
}

export function parseVerweildauerBody(parsed: unknown): VerweildauerFields | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const keys = Object.keys(parsed);
  if (keys.length === 0 || keys.some((key) => !ALLOWED_BODY_KEYS.has(key))) return null;
  const record = parsed as Record<string, unknown>;
  if (!isVerweildauerPathGroup(record.path)) return null;
  if (!DWELL_SET.has(String(record.dwell)) || !SCROLL_SET.has(String(record.scroll))) return null;
  if (!isVerweildauerSource(record.source)) return null;
  return {
    dwell: record.dwell as VerweildauerDwell,
    scroll: record.scroll as VerweildauerScroll,
    source: record.source,
    path: record.path,
  };
}

function cell(raw: string[] | undefined, index: number): string {
  return (raw?.[index] ?? "").trim();
}

export function parseVerweildauerRow(raw: string[]): VerweildauerRow | null {
  const date = cell(raw, 0);
  const source = cell(raw, 1);
  const group = cell(raw, 2);
  const dwell = cell(raw, 3);
  const scroll = cell(raw, 4);
  if (!DATE_ONLY.test(date) || date.includes("T") || date.includes(":")) return null;
  if (!isVerweildauerSource(source)) return null;
  if (!isVerweildauerPathGroup(group)) return null;
  if (!DWELL_SET.has(dwell) || !SCROLL_SET.has(scroll)) return null;
  return {
    date,
    source,
    pathGroup: group,
    dwell: dwell as VerweildauerDwell,
    scroll: scroll as VerweildauerScroll,
  };
}

export function verweildauerRowsFromValues(values: string[][]): VerweildauerRow[] {
  if (values.length === 0) return [];
  const header = values[0].map((item) => item.trim());
  const headerOk =
    VERWEILDAUER_COLUMNS.every((column, index) => header[index] === column) &&
    header.slice(VERWEILDAUER_COLUMNS.length).every((cellValue) => cellValue === "");
  if (!headerOk) return [];
  const rows: VerweildauerRow[] = [];
  for (let index = 1; index < values.length; index += 1) {
    const row = parseVerweildauerRow(values[index] ?? []);
    if (row) rows.push(row);
  }
  return rows;
}

export function verweildauerDate(now: Date): string {
  return measureDate(now);
}

/** ISO week from a Berlin calendar day already stored as YYYY-MM-DD. */
export function isoWeekFromBerlinDate(iso: string): {
  week: string;
  year: number;
  weekNum: number;
  from: string;
  to: string;
} {
  const match = DATE_ONLY.exec(iso);
  if (!match) {
    return { week: "unknown", year: 0, weekNum: 0, from: iso, to: iso };
  }
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNum = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  const thursday = date;
  const fromDate = new Date(thursday);
  fromDate.setUTCDate(thursday.getUTCDate() - 3);
  const toDate = new Date(thursday);
  toDate.setUTCDate(thursday.getUTCDate() + 3);
  const fmt = (value: Date) =>
    `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
  return {
    week: `${isoYear}-W${String(weekNum).padStart(2, "0")}`,
    year: isoYear,
    weekNum,
    from: fmt(fromDate),
    to: fmt(toDate),
  };
}

export function formatIsoWeekLabel(week: string, from: string, to: string): string {
  const match = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!match) return week;
  const fromLabel = `${from.slice(8)}.${from.slice(5, 7)}.${from.slice(0, 4)}`;
  const toLabel = `${to.slice(8)}.${to.slice(5, 7)}.${to.slice(0, 4)}`;
  return `Kalenderwoche ${Number(match[2])} / ${match[1]} (${fromLabel}–${toLabel})`;
}

function emptyDwell(): VerweildauerBandCounts<VerweildauerDwell> {
  return { "<10s": 0, "10-30s": 0, "30-120s": 0, ">2min": 0 };
}

function emptyScroll(): VerweildauerBandCounts<VerweildauerScroll> {
  return { "<25%": 0, "25-50%": 0, "50-75%": 0, ">75%": 0 };
}

function emptySource(source: VerweildauerSource): VerweildauerSourceStat {
  return { source, dwell: emptyDwell(), scroll: emptyScroll(), total: 0 };
}

function addInto(target: VerweildauerSourceStat, row: VerweildauerRow): void {
  target.dwell[row.dwell] += 1;
  target.scroll[row.scroll] += 1;
  target.total += 1;
}

export function buildVerweildauerReport(
  rows: VerweildauerRow[],
  input: { now?: Date; weeks?: number } = {},
): VerweildauerReport {
  const now = input.now ?? new Date();
  const today = verweildauerDate(now);
  const todayWeek = isoWeekFromBerlinDate(today);
  const keep = input.weeks ?? VERWEILDAUER_ADMIN_WEEKS;
  const byWeek = new Map<string, VerweildauerWeekStat>();
  for (const row of rows) {
    const meta = isoWeekFromBerlinDate(row.date);
    if (meta.week === "unknown") continue;
    if (meta.week > todayWeek.week) continue;
    let week = byWeek.get(meta.week);
    if (!week) {
      week = {
        week: meta.week,
        label: formatIsoWeekLabel(meta.week, meta.from, meta.to),
        from: meta.from,
        to: meta.to,
        sources: VERWEILDAUER_SOURCES.map((source) => emptySource(source)),
        total: emptySource("direct"),
      };
      byWeek.set(meta.week, week);
    }
    const stat = week.sources.find((item) => item.source === row.source);
    if (!stat) continue;
    addInto(stat, row);
    addInto(week.total, row);
  }
  const weeks = [...byWeek.values()].sort((left, right) => (left.week < right.week ? 1 : -1)).slice(0, keep);
  return {
    timezone: "Europe/Berlin",
    weeks,
    hasRows: weeks.some((week) => week.total.total > 0),
    retentionMonths: VERWEILDAUER_RETENTION_MONTHS,
  };
}
