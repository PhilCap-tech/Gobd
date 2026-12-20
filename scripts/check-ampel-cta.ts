/**
 * Ampel CTAs go to /ampel-check, /readiness 308s to /ampel-check,
 * the sitemap stays clear of /readiness, and Ampel-Start counts the
 * first answer (not the question-1 view). Bots are filtered.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { isAmpelBotUserAgent } from "../lib/ampel-bot";
import { isAmpelWebdriverClient } from "../lib/ampel-step-beacon";
import { measureMetricFromAmpelStep } from "../lib/measure-event";
import { INDEXABLE_STATIC_PATHS } from "../lib/seo";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
}

const root = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build", "coverage", "out", "target"]);
const SOURCE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".md", ".css"]);

/** Readiness form, account tiles, download API and test fixtures — not Ampel CTAs. */
const ALLOW_HREF = new Set([
  "components/account-free.tsx",
  "components/account-abo.tsx",
  "app/readiness/page.tsx",
  "app/readiness/readiness-form.tsx",
  "app/api/readiness/route.ts",
  "lib/readiness.ts",
  "lib/token-pages.ts",
  "scripts/check-account-tiles.ts",
  "scripts/check-forbidden-words.mjs",
  "scripts/check-ads-consent.ts",
  "scripts/check-utm-first.ts",
  "scripts/check-token-pages.ts",
  "scripts/check-ampel-cta.ts",
  "README.md",
].map((rel) => path.join(root, rel)));

function walk(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (SOURCE_EXT.has(path.extname(entry))) acc.push(full);
  }
  return acc;
}

const CTA_HREF =
  /href=["']\/readiness(?:\?[^"']*)?["']|href:\s*["']\/readiness(?:\?[^"']*)?["']|\]\(\/readiness(?:\?[^)]*)?\)|ctaSoft:\s*["']\/readiness/;

const hits: string[] = [];
for (const file of walk(root)) {
  const rel = path.relative(root, file);
  if (rel.startsWith(`content${path.sep}readiness${path.sep}`)) continue;
  if (rel.startsWith(`content${path.sep}legal${path.sep}`)) continue;
  if (rel.startsWith(`app${path.sep}api${path.sep}readiness${path.sep}`)) continue;
  if (ALLOW_HREF.has(file)) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (CTA_HREF.test(line)) hits.push(`${rel}:${index + 1}:${line.trim()}`);
  });
}

ok(hits.length === 0, `no Ampel CTA still points to /readiness (${hits.join("; ")})`);

const header = readFileSync(path.join(root, "components/site-header.tsx"), "utf8");
const home = readFileSync(path.join(root, "app/page.tsx"), "utf8");
const hero = readFileSync(path.join(root, "components/hero-start-ctas.tsx"), "utf8");
const kassen = readFileSync(path.join(root, "lib/kassen-check-questions.ts"), "utf8");
const success = readFileSync(path.join(root, "app/readiness/success/page.tsx"), "utf8");
const leadMagnet = readFileSync(path.join(root, "lib/lead-magnet.ts"), "utf8");

ok(header.includes('{ href: "/ampel-check", label: "GoBD-Ampel mit PDF-Bericht" }'), "header Ampel link goes to /ampel-check");
// GB-78 (Philip 17.12.): Startseite ohne „GoBD-Ampel“ in der Kopfzeile; Footer-Link bleibt.
ok(!home.includes('{ href: "/ampel-check", label: "GoBD-Ampel" }'), "homepage header has no Ampel link (GB-78)");
ok(readFileSync(path.join(root, "components/site-footer.tsx"), "utf8").includes('<Link href="/ampel-check">GoBD-Ampel</Link>'), "footer keeps the Ampel link");
ok(hero.includes('cta="hero_ampel" href="/ampel-check"'), "hero card goes to /ampel-check");
ok(home.includes('cta="unsure_readiness" href="/ampel-check"'), "secondary Ampel button goes to /ampel-check");
ok(kassen.includes('export const KASSEN_CTA_SOFT = "/ampel-check"'), "Kassen Ampel CTA goes to /ampel-check");
ok(success.includes('href="/ampel-check"') && success.includes("GoBD-Ampel mit PDF-Bericht starten"), "success fallback CTA goes to /ampel-check");
ok(leadMagnet.includes("`/ampel-check?${LEAD_MAGNET_UTM}`"), "lead-magnet PDF links go to /ampel-check and keep utm");
ok(!leadMagnet.includes("`/readiness?"), "lead-magnet helpers no longer build /readiness");

const config = readFileSync(path.join(root, "next.config.ts"), "utf8");
ok(
  /source:\s*["']\/readiness["']/.test(config) &&
    /destination:\s*["']\/ampel-check["']/.test(config) &&
    /statusCode:\s*308/.test(config),
  "next.config redirects /readiness to /ampel-check with 308",
);
ok(!/source:\s*["']\/readiness\/:/.test(config) && !/source:\s*["']\/readiness\/\*/.test(config), "the redirect does not swallow /readiness/*");

ok(INDEXABLE_STATIC_PATHS.includes("/ampel-check"), "sitemap source lists /ampel-check");
ok(!(INDEXABLE_STATIC_PATHS as readonly string[]).includes("/readiness"), "sitemap source does not list /readiness");
const sitemap = readFileSync(path.join(root, "app/sitemap.ts"), "utf8");
ok(sitemap.includes('"/ampel-check"') && !sitemap.includes('"/readiness"'), "app/sitemap.ts has /ampel-check and not /readiness");

const emptyFields = { status: "", choice: "", valid: "", v: "default" } as const;
assert.equal(
  measureMetricFromAmpelStep({ event: "ampel_q_view", n: "1", ...emptyFields }),
  null,
  "showing question 1 is not ampel_start",
);
assert.deepEqual(
  measureMetricFromAmpelStep({ event: "ampel_q_answer", n: "1", ...emptyFields }),
  { metric: "ampel_start", n: "" },
  "the first answer is ampel_start",
);
assert.deepEqual(
  measureMetricFromAmpelStep({ event: "ampel_q_answer", n: "2", ...emptyFields }),
  { metric: "ampel_answer", n: "2" },
  "later answers stay ampel_answer",
);

ok(!isAmpelBotUserAgent(""), "an empty UA is not a bot");
ok(!isAmpelBotUserAgent(undefined), "a missing UA is not a bot");
ok(
  !isAmpelBotUserAgent(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  ),
  "Chrome is not a bot",
);
ok(!isAmpelBotUserAgent("Mozilla/5.0 (Linux; Android 13; CUBOT_X70) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36"), "Cubot phones are not bots");
ok(isAmpelBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), "Googlebot is a bot");
ok(isAmpelBotUserAgent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36"), "HeadlessChrome is a bot");
ok(isAmpelBotUserAgent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Chrome-Lighthouse"), "Lighthouse is a bot");
ok(isAmpelBotUserAgent("SomeCrawler/1.0"), "crawler is a bot");
ok(isAmpelBotUserAgent("IAB-Spider/1.0"), "spider is a bot");

ok(!isAmpelWebdriverClient(undefined), "missing navigator is not webdriver");
ok(!isAmpelWebdriverClient({ webdriver: false }), "webdriver false is not filtered");
ok(isAmpelWebdriverClient({ webdriver: true }), "navigator.webdriver is filtered");

const route = readFileSync(path.join(root, "app/api/ampel/step/route.ts"), "utf8");
const botCallAt = route.indexOf("isAmpelBotUserAgent(request.headers.get(\"user-agent\"))");
const stepWriteAt = route.indexOf("await recordAmpelStep");
const measureWriteAt = route.indexOf("await recordAmpelMeasure");
ok(botCallAt > 0 && botCallAt < stepWriteAt && botCallAt < measureWriteAt, "the step route filters bot UAs before writing");

const beacon = readFileSync(path.join(root, "lib/ampel-step-beacon.ts"), "utf8");
ok(
  beacon.includes("if (isAmpelWebdriverClient") &&
    beacon.indexOf("if (isAmpelWebdriverClient") < beacon.indexOf("navigator.sendBeacon"),
  "the beacon skips webdriver clients",
);

console.log("check-ampel-cta: ok");
