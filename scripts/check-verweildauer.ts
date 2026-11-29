/**
 * Prebuild: cookieless dwell bands per source stay free of cookies,
 * sessionStorage, localStorage, click ids, IP and user ids. Bots are filtered.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isAmpelBotUserAgent } from "@/lib/ampel-bot";
import { getVerweildauerSheetsTab } from "@/lib/env";
import { countRowsToDelete, MEASURE_COUNT_TABS, shiftMonths, verweildauerRetentionExecuteEnabled } from "@/lib/measure-retention";
import {
  buildVerweildauerReport,
  classifyVerweildauerSource,
  dwellBand,
  hasAdsSignal,
  isoWeekFromBerlinDate,
  isVerweildauerPathGroup,
  parseVerweildauerBody,
  pathGroup,
  scrollBand,
  VERWEILDAUER_COLUMNS,
  VERWEILDAUER_PATH_GROUPS,
  VERWEILDAUER_RETENTION_MONTHS,
  verweildauerCells,
} from "@/lib/verweildauer";
import {
  buildVerweildauerPayload,
  isVerweildauerWebdriver,
  resetVerweildauerClientForTest,
  resolvePageSource,
  sendVerweildauerBeacon,
  shouldSkipVerweildauerSend,
  VERWEILDAUER_FETCH_INIT,
  VERWEILDAUER_URL,
} from "@/lib/verweildauer-client";

function ok(condition: boolean, label: string): void {
  assert.ok(condition, label);
}

ok(dwellBand(0) === "<10s", "0 ms is <10s");
ok(dwellBand(9_999) === "<10s", "just under 10 s is <10s");
ok(dwellBand(10_000) === "10-30s", "10 s starts 10-30s");
ok(dwellBand(29_999) === "10-30s", "just under 30 s stays 10-30s");
ok(dwellBand(30_000) === "30-120s", "30 s starts 30-120s");
ok(dwellBand(119_999) === "30-120s", "just under 2 min stays 30-120s");
ok(dwellBand(120_000) === ">2min", "2 min starts >2min");
ok(dwellBand(600_000) === ">2min", "long dwell is >2min");

ok(scrollBand(0) === "<25%", "0 % is <25%");
ok(scrollBand(24.9) === "<25%", "just under 25 % is <25%");
ok(scrollBand(25) === "25-50%", "25 % starts 25-50%");
ok(scrollBand(49.9) === "25-50%", "just under 50 % stays 25-50%");
ok(scrollBand(50) === "50-75%", "50 % starts 50-75%");
ok(scrollBand(74.9) === "50-75%", "just under 75 % stays 50-75%");
ok(scrollBand(75) === ">75%", "75 % starts >75%");
ok(scrollBand(100) === ">75%", "full scroll is >75%");

const ads = classifyVerweildauerSource({ search: "?gclid=CLICK-ID-SECRET", referrer: "https://www.google.de/search?q=gobd" });
ok(ads === "ads", "gclid classifies as ads");
ok(!JSON.stringify(ads).includes("CLICK"), "classified source does not contain the click id");
ok(hasAdsSignal("?gclid=CLICK-ID-SECRET"), "gclid is an ads signal");
ok(hasAdsSignal("?utm_medium=cpc"), "utm_medium=cpc is an ads signal");
ok(hasAdsSignal("?utm_medium=paid"), "utm_medium=paid is an ads signal");
ok(!hasAdsSignal("?utm_medium=email"), "utm_medium=email is not ads");
ok(
  classifyVerweildauerSource({ search: "?utm_medium=cpc&utm_source=google", referrer: "" }) === "ads",
  "paid medium without referrer is ads",
);
ok(
  classifyVerweildauerSource({ search: "", referrer: "https://www.google.de/search?q=gobd" }) === "organic_google",
  "Google search referrer is organic_google",
);
ok(
  classifyVerweildauerSource({ search: "", referrer: "https://www.google.com/" }) === "organic_google",
  "google.com is organic_google",
);
ok(
  classifyVerweildauerSource({ search: "", referrer: "https://www.bing.com/search?q=gobd" }) === "organic_bing",
  "Bing referrer is organic_bing",
);
ok(
  classifyVerweildauerSource({ search: "", referrer: "https://duckduckgo.com/?q=gobd" }) === "organic_ddg",
  "DuckDuckGo referrer is organic_ddg",
);
ok(
  classifyVerweildauerSource({ search: "", referrer: "https://news.example.com/artikel" }) === "referral",
  "other external referrer is referral",
);
ok(
  classifyVerweildauerSource({ search: "", referrer: "https://www.gobd-doku-erstellen.de/blog" }) === "direct",
  "first-party referrer is not referral",
);
ok(classifyVerweildauerSource({ search: "", referrer: "" }) === "direct", "empty referrer and query is direct");
ok(
  classifyVerweildauerSource({ search: "?gclid=ABC", referrer: "https://www.google.de/" }) === "ads",
  "ads wins over a Google referrer",
);
ok(
  classifyVerweildauerSource({ search: "", referrer: "https://mail.google.com/mail" }) === "referral",
  "Gmail is not organic search",
);

const classified = classifyVerweildauerSource({
  search: "?gclid=CLICK-ID-SECRET&utm_source=google",
  referrer: "https://www.google.de/search?q=secret-query",
});
const encoded = JSON.stringify({
  source: classified,
  path: pathGroup("/ampel-check?gclid=CLICK-ID-SECRET"),
});
ok(!encoded.toLowerCase().includes("gclid"), "path group and source never include gclid");
ok(!encoded.includes("CLICK-ID-SECRET"), "click id is not stored");
ok(!encoded.includes("secret-query"), "referrer URL is not stored");
ok(!encoded.includes("google.de"), "referrer host is not stored");

ok(pathGroup("/") === "/", "home path group");
ok(pathGroup("/ampel-check?gclid=CLICK") === "/ampel-check", "ampel path drops the query");
ok(pathGroup("/blog/verfahrensdokumentation-kasse") === "/blog", "blog posts share a group");
ok(pathGroup("/auth/verify") === "/konto", "auth paths are grouped");
ok(pathGroup("/datenschutz") === "/recht", "legal paths are grouped");
ok(pathGroup("/unknown-page") === "/other", "unknown paths are /other");

ok(isoWeekFromBerlinDate("2026-11-29").week === "2026-W48", "29.11.2026 is ISO week 48");
ok(isoWeekFromBerlinDate("2026-11-29").from === "2026-11-23", "week 48 starts Monday 23.11.");
ok(isoWeekFromBerlinDate("2026-11-29").to === "2026-11-29", "week 48 ends Sunday 29.11.");

const report = buildVerweildauerReport(
  [
    { date: "2026-11-24", source: "ads", pathGroup: "/", dwell: "10-30s", scroll: "50-75%" },
    { date: "2026-11-25", source: "ads", pathGroup: "/ampel-check", dwell: ">2min", scroll: ">75%" },
    { date: "2026-11-25", source: "organic_google", pathGroup: "/", dwell: "<10s", scroll: "<25%" },
  ],
  { now: new Date("2026-11-29T12:00:00+01:00") },
);
ok(report.weeks.length === 1 && report.weeks[0]?.week === "2026-W48", "rows aggregate into the Berlin week");
ok(report.weeks[0]?.sources.find((row) => row.source === "ads")?.total === 2, "ads count for the week");
ok(report.weeks[0]?.sources.find((row) => row.source === "ads")?.dwell[">2min"] === 1, "dwell band counted");
ok(report.weeks[0]?.sources.find((row) => row.source === "organic_google")?.scroll["<25%"] === 1, "scroll band counted");
ok(report.weeks[0]?.total.total === 3, "week total is the sum");

const accepted = parseVerweildauerBody({
  dwell: "10-30s",
  scroll: "50-75%",
  source: "ads",
  path: "/ampel-check",
});
ok(accepted?.source === "ads" && accepted.path === "/ampel-check", "valid body is accepted");
ok(
  parseVerweildauerBody({
    dwell: "10-30s",
    scroll: "50-75%",
    source: "ads",
    path: "/ampel-check",
    ip: "1.2.3.4",
  }) === null,
  "body with an IP field is rejected",
);
ok(
  parseVerweildauerBody({
    dwell: "10-30s",
    scroll: "50-75%",
    source: "ads",
    path: "/ampel-check",
    userId: "u-1",
  }) === null,
  "body with a user id is rejected",
);
ok(
  parseVerweildauerBody({
    dwell: "10-30s",
    scroll: "50-75%",
    source: "ads",
    path: "/ampel-check",
    gclid: "CLICK",
  }) === null,
  "body with gclid is rejected",
);
ok(
  parseVerweildauerBody({
    dwell: "10-30s",
    scroll: "50-75%",
    source: "ads",
    path: "/ampel-check",
    referrer: "https://www.google.de/",
  }) === null,
  "body with a referrer is rejected",
);

const payload = buildVerweildauerPayload({
  startedAt: 0,
  now: 15_000,
  maxScroll: 40,
  source: "organic_bing",
  path: "/fragen/was-ist-eine-tse?utm_medium=cpc",
});
ok(payload.dwell === "10-30s" && payload.scroll === "25-50%", "payload bands follow the mapping");
ok(payload.path === "/fragen", "payload path is the group, without slug or query");
ok(payload.path !== "/fragen/was-ist-eine-tse", "the article slug never enters the payload");
ok(isVerweildauerPathGroup(payload.path), "payload path is in the allowlist");
ok(!isVerweildauerPathGroup("/fragen/was-ist-eine-tse"), "a slug is not an allowed group");
ok(!isVerweildauerPathGroup("/blog/aufbewahrungsfristen-gobd"), "a blog slug is not an allowed group");
ok(
  parseVerweildauerBody({
    dwell: "10-30s",
    scroll: "50-75%",
    source: "ads",
    path: "/blog/aufbewahrungsfristen-gobd",
  }) === null,
  "the server rejects a slug that is not a path group",
);
ok(pathGroup("/blog/aufbewahrungsfristen-gobd?gclid=CLICK") === "/blog", "client grouping drops slug and query");
ok((VERWEILDAUER_PATH_GROUPS as readonly string[]).includes("/blog"), "/blog is an allowed group");
const payloadKeys = Object.keys(payload).sort();
assert.deepEqual(payloadKeys, ["dwell", "path", "scroll", "source"], "payload has only the four fields");
ok(!JSON.stringify(payload).toLowerCase().includes("ip"), "payload text has no ip");
ok(!JSON.stringify(payload).toLowerCase().includes("user"), "payload text has no user id field");
ok(!JSON.stringify(payload).includes("utm_"), "payload does not keep query params");

resetVerweildauerClientForTest();
const first = resolvePageSource({
  search: "?gclid=CLICK-ID-SECRET",
  referrer: "https://www.google.de/",
});
ok(first === "ads", "first touch with gclid is ads");
const later = resolvePageSource({
  search: "",
  referrer: "https://www.gobd-doku-erstellen.de/ampel-check",
});
ok(later === "ads", "later pages in the same load keep the class in memory");
resetVerweildauerClientForTest();
const afterReload = resolvePageSource({
  search: "",
  referrer: "https://www.gobd-doku-erstellen.de/ampel-check",
});
ok(afterReload === "direct", "a new page load with a first-party referrer is direct");
ok(shouldSkipVerweildauerSend({ search: "?gobd_test=1", referrer: "" }), "explicit test pages are not sent");
ok(shouldSkipVerweildauerSend({ search: "", referrer: "https://mail.grokbot.com/" }), "grokbot referrer is not sent");
ok(!shouldSkipVerweildauerSend({ search: "", referrer: "https://www.google.de/" }), "ordinary visits are sent");

resetVerweildauerClientForTest();
ok(isVerweildauerWebdriver({ webdriver: true }), "webdriver clients are filtered");
ok(!isVerweildauerWebdriver({ webdriver: false }), "ordinary browsers are not filtered");
ok(!isVerweildauerWebdriver({}), "missing webdriver is not a bot");

let sent = 0;
let fetchInit: RequestInit | undefined;
const blocked = sendVerweildauerBeacon(
  { dwell: "<10s", scroll: "<25%", source: "direct", path: "/" },
  { webdriver: true },
  (async () => {
    sent += 1;
    return new Response(null, { status: 204 });
  }) as typeof fetch,
);
ok(!blocked && sent === 0, "webdriver does not send");
const allowed = sendVerweildauerBeacon(
  { dwell: "<10s", scroll: "<25%", source: "direct", path: "/" },
  { webdriver: false },
  ((url: string, init?: RequestInit) => {
    ok(url === VERWEILDAUER_URL, "request hits /api/verweildauer");
    fetchInit = init;
    sent += 1;
    return Promise.resolve(new Response(null, { status: 204 }));
  }) as typeof fetch,
);
ok(allowed && sent === 1, "ordinary browser sends one request");
ok(fetchInit?.method === "POST", "the request is POST");
ok(fetchInit?.credentials === "omit", "credentials are omitted");
ok(fetchInit?.referrerPolicy === "no-referrer", "referrer policy is no-referrer");
ok(fetchInit?.keepalive === true, "keepalive is set");
ok(VERWEILDAUER_FETCH_INIT.credentials === "omit", "the shared init omits credentials");
ok(VERWEILDAUER_FETCH_INIT.referrerPolicy === "no-referrer", "the shared init uses no-referrer");

ok(isAmpelBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)"), "Googlebot is a bot");
ok(isAmpelBotUserAgent("HeadlessChrome/120"), "HeadlessChrome is a bot");
ok(isAmpelBotUserAgent("Playwright"), "Playwright UA is a bot");
ok(!isAmpelBotUserAgent(""), "empty UA is not a bot");
ok(!isAmpelBotUserAgent("Mozilla/5.0 (Linux; Android 13; Cubot X70) Chrome/120"), "Cubot phones are not bots");
ok(!isAmpelBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0"), "ordinary Chrome is not a bot");

const route = readFileSync(path.join(process.cwd(), "app/api/verweildauer/route.ts"), "utf8");
ok(route.includes("isAmpelBotUserAgent"), "the route reuses the Ampel UA bot filter");
ok(route.includes("recordVerweildauerRow"), "the route stores a verweildauer row");
ok(!/console\.(log|info|debug)\([^)]*user-agent/i.test(route), "the route does not log the UA");
ok(!/headers\.get\("x-forwarded-for"\)/.test(route) || route.includes("takeAmpelStepRate"), "IP is only used for the in-memory rate limit");
ok(!route.includes("localStorage") && !route.includes("document.cookie"), "the route touches no browser storage");
ok(!route.includes("suppressesOldStat"), "the route does not use the Referer test branch");
ok(!/headers\.get\(["']referer["']\)/.test(route), "the route does not read the Referer header");

const store = readFileSync(path.join(process.cwd(), "lib/verweildauer-store.ts"), "utf8");
ok(store.includes("liveMeasureWriteAllowed"), "sheet writes follow the existing production-only rule");
ok(store.includes("getVerweildauerSheetsTab"), "the store uses the verweildauer tab helper");
ok(getVerweildauerSheetsTab() === "verweildauer", "the tab is verweildauer and not an env var");

ok(MEASURE_COUNT_TABS.verweildauer.months === 6, "retention tab uses 6 months");
ok(VERWEILDAUER_RETENTION_MONTHS === 6, "period is 6 months");
ok(MEASURE_COUNT_TABS.verweildauer.dateIndex === 0, "date is the first column");
const today = "2026-11-29";
ok(shiftMonths(today, -VERWEILDAUER_RETENTION_MONTHS) === "2026-05-29", "6 months before 29.11.2026 is 29.05.2026");
const due = countRowsToDelete({
  tab: "verweildauer",
  today,
  values: [
    [...VERWEILDAUER_COLUMNS],
    ["2026-05-28", "ads", "/", "<10s", "<25%"],
    ["2026-05-29", "ads", "/", "<10s", "<25%"],
    ["2026-11-29", "direct", "/", ">2min", ">75%"],
  ],
});
assert.deepEqual(due.rows, [2], "rows older than 6 months are due, the cutoff day is kept");
assert.deepEqual(
  verweildauerCells({ date: "2026-11-29", source: "ads", pathGroup: "/", dwell: "<10s", scroll: "<25%" }),
  ["2026-11-29", "ads", "/", "<10s", "<25%"],
  "stored cells are only the aggregatable fields",
);

const modules = [
  "lib/verweildauer.ts",
  "lib/verweildauer-client.ts",
  "lib/verweildauer-store.ts",
  "components/verweildauer-beacon.tsx",
  "components/verweildauer-admin.tsx",
  "app/api/verweildauer/route.ts",
  "app/admin/verweildauer/page.tsx",
];
for (const file of modules) {
  const source = readFileSync(path.join(process.cwd(), file), "utf8");
  ok(!/\blocalStorage\s*[.\[=]/.test(source), `${file} does not call localStorage`);
  ok(!/\bsessionStorage\s*[.\[=]/.test(source), `${file} does not call sessionStorage`);
  ok(!/document\.cookie\s*[.\[=]/.test(source) && !/document\.cookie\s*;/.test(source), `${file} does not use document.cookie`);
  ok(!/\bcookieStore\b/.test(source), `${file} does not use cookieStore`);
  ok(!/document\.cookie\s*=/.test(source), `${file} does not set a cookie`);
  ok(!source.includes("gobd_quelle"), `${file} does not use gobd_quelle`);
}

const clientSource = readFileSync(path.join(process.cwd(), "lib/verweildauer-client.ts"), "utf8");
ok(!/\bsessionStorage\s*[.\[=]/.test(clientSource), "the client does not call sessionStorage");
ok(!/\bsendBeacon\b/.test(clientSource) || clientSource.includes("sendBeacon is not used") || clientSource.includes("sendBeacon always includes cookies"), "sendBeacon is not called");
ok(!clientSource.includes("navigator.sendBeacon"), "the client does not call sendBeacon");
ok(clientSource.includes('credentials: "omit"'), "the client omits credentials");
ok(clientSource.includes('referrerPolicy: "no-referrer"'), "the client uses no-referrer");
ok(!/document\.cookie\s*[.\[=]/.test(clientSource), "the client does not touch cookies");
ok(!/\blocalStorage\s*[.\[=]/.test(clientSource), "the client does not call localStorage");
ok(!clientSource.includes("gobd_quelle"), "the client does not use gobd_quelle");

const beacon = readFileSync(path.join(process.cwd(), "components/verweildauer-beacon.tsx"), "utf8");
ok(beacon.includes("pagehide"), "the beacon listens for pagehide");
ok(beacon.includes("visibilitychange"), "the beacon listens for visibilitychange");
ok(!beacon.includes("hasMarketingConsent"), "the beacon is not gated on marketing consent");
ok(!beacon.includes("gobd_consent"), "the beacon does not read the consent cookie");

const layout = readFileSync(path.join(process.cwd(), "app/layout.tsx"), "utf8");
ok(layout.includes("<VerweildauerBeacon />"), "the root layout mounts the beacon");

const admin = readFileSync(path.join(process.cwd(), "app/admin/verweildauer/page.tsx"), "utf8");
ok(admin.includes("isAmpelAdminEmail"), "the admin view uses the existing admin auth");
ok(admin.includes("notFound()"), "unknown visitors see 404");

const retention = readFileSync(path.join(process.cwd(), "lib/measure-retention.ts"), "utf8");
ok(retention.includes("verweildauer:"), "the new tab is in MEASURE_COUNT_TABS");
ok(/Philip decided 6 months/i.test(retention), "the 6-month period is Philip's decision");

const run = readFileSync(path.join(process.cwd(), "lib/measure-retention-run.ts"), "utf8");
ok(run.includes("getVerweildauerSheetsTab"), "the daily retention run includes the new tab");
ok(run.includes("verweildauerRetentionExecuteEnabled"), "verweildauer deletion is behind its own switch");
ok(verweildauerRetentionExecuteEnabled({} as NodeJS.ProcessEnv) === false, "unset VERWEILDAUER_RETENTION_EXECUTE_ENABLED means off");
ok(
  verweildauerRetentionExecuteEnabled({ VERWEILDAUER_RETENTION_EXECUTE_ENABLED: "true" } as unknown as NodeJS.ProcessEnv) === true,
  "the switch can be turned on when execute is scheduled",
);

console.log("check-verweildauer: ok");
