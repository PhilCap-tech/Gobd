/**
 * Prebuild: homepage FAQ JSON-LD matches the visible FAQ, branch pages
 * carry the unchanged net offers, the sitemap has lastmod, and share
 * tags point at the 1200×630 image.
 *
 *   npx tsx scripts/check-seo.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import sitemap from "../app/sitemap";
import openGraphImage, { size as ogSize } from "../app/opengraph-image";
import { listPublishedPosts } from "../lib/blog";
import {
  BRANCHEN_SLUGS,
  branchenAnchorLabel,
  branchenPath,
  listBranchenFooterLinks,
  listBranchenSeiten,
} from "../lib/branchen";
import { HANDEL_MUSTER_HREF, HANDEL_MUSTER_LABEL } from "../lib/branchen-links";
import { HOME_CRUMBS, HOME_FAQ } from "../lib/home-faq";
import {
  ORGANIZATION_ID,
  articleJsonLd,
  breadcrumbJsonLd,
  faqPageJsonLd,
  productOfferJsonLd,
  type JsonLdNode,
} from "../lib/jsonld";
import { buildLlmsTxt } from "../lib/llms-txt";
import { MONTHLY_EUR, SETUP_EUR } from "../lib/pricing";
import {
  HOME_DESCRIPTION,
  HOME_OPEN_GRAPH,
  HOME_TITLE,
  HOME_TWITTER,
  OG_IMAGE,
  ROOT_OPEN_GRAPH,
  ROOT_TWITTER,
  HOME_CANONICAL_URL,
  canonicalUrl,
} from "../lib/seo";
import { articleDateModified, gitCommitDate, isIsoDate, sourceLastmod } from "../lib/source-date";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

/** Same serialization the JSON-LD script tag uses. */
function parseJsonLd(data: JsonLdNode): JsonLdNode {
  const payload = JSON.stringify(data).replace(/</g, "\\u003c");
  return JSON.parse(payload) as JsonLdNode;
}

const root = process.cwd();
function source(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

const ANCHOR_SPERRE = /rechtssicher|gobd-konform|prüfungssicher/i;

function checkAnchors(seiten: Awaited<ReturnType<typeof listBranchenSeiten>>) {
  const published = seiten.filter((seite) => !seite.noindex);
  ok(published.length >= 2, "at least two indexable branch pages");
  for (const seite of published) {
    const label = branchenAnchorLabel(seite.h1);
    const fromH1 = seite.h1.split(":")[0]?.trim();
    ok(label === fromH1 && label.length > 0, `anchor for ${seite.slug} is the H1 up to the colon`);
    ok(!ANCHOR_SPERRE.test(label), `anchor for ${seite.slug} has no blocked claim`);
    ok(seite.route.endsWith(`-${seite.slug}`), `anchor href matches ${seite.route}`);
  }
  ok(!ANCHOR_SPERRE.test(HANDEL_MUSTER_LABEL), "handel muster anchor has no blocked claim");
  ok(HANDEL_MUSTER_HREF === "/muster/gesamt/handel", "handel muster path");
}

function checkFaqJsonLd() {
  const parsed = parseJsonLd(faqPageJsonLd(HOME_FAQ));
  ok(parsed["@type"] === "FAQPage", "homepage JSON-LD is FAQPage");
  const entities = parsed.mainEntity as Array<{
    "@type": string;
    name: string;
    acceptedAnswer: { "@type": string; text: string };
  }>;
  ok(entities.length === HOME_FAQ.length, "FAQPage has one question per visible item");
  for (let index = 0; index < HOME_FAQ.length; index += 1) {
    const visible = HOME_FAQ[index];
    const entity = entities[index];
    ok(entity["@type"] === "Question", `FAQ item ${index + 1} is a Question`);
    ok(entity.name === visible.question, `FAQ question ${index + 1} matches the visible text`);
    ok(entity.acceptedAnswer["@type"] === "Answer", `FAQ item ${index + 1} has an Answer`);
    ok(
      entity.acceptedAnswer.text === visible.answer,
      `FAQ answer ${index + 1} matches the visible text`,
    );
  }
  const page = source("app/page.tsx");
  ok(page.includes("faqPageJsonLd(HOME_FAQ)"), "homepage renders FAQPage from HOME_FAQ");
  ok(page.includes("<h3>{item.question}</h3>"), "visible FAQ question is item.question");
  ok(page.includes("<p>{item.answer}</p>"), "visible FAQ answer is item.answer");
  ok(page.includes("HOME_FAQ.map"), "visible FAQ iterates HOME_FAQ");
}

function checkBreadcrumb() {
  const parsed = parseJsonLd(breadcrumbJsonLd(HOME_CRUMBS));
  ok(parsed["@type"] === "BreadcrumbList", "homepage JSON-LD includes BreadcrumbList");
  const items = parsed.itemListElement as Array<{
    position: number;
    name: string;
    item: string;
  }>;
  ok(items.length === 1, "homepage breadcrumb has the start page");
  ok(items[0]?.name === "Startseite", "homepage breadcrumb name");
  ok(items[0]?.item === canonicalUrl("/"), "homepage breadcrumb canonical");
  ok(source("app/page.tsx").includes("CrumbJsonLd items={HOME_CRUMBS}"), "homepage renders HOME_CRUMBS");
}

function checkOffers() {
  const parsed = parseJsonLd(productOfferJsonLd());
  const offers = parsed.offers as Array<{
    "@type": string;
    price: string;
    priceCurrency: string;
    priceSpecification: Array<{ price: string; priceCurrency: string; valueAddedTaxIncluded: boolean }>;
  }>;
  if (["v2", "v3"].includes((process.env.PRICING_MODEL ?? "").trim().toLowerCase())) {
    // Drei Pakete (P0a): Schnellversion 49 €, Einmalig 99 €, Dauerhaft 148 € im 1. Jahr + 49 €/Jahr, netto.
    const sv = offers.find((offer) => offer.price === "49.00" && String((offer as { name?: string }).name ?? "").includes("Schnellversion"));
    const entry = offers.find((offer) => offer.price === "99.00");
    const firstYear = offers.find((offer) => offer.price === "148.00");
    const year = offers.find((offer) => offer.price === "49.00" && String((offer as { name?: string }).name ?? "").includes("Jahrespaket"));
    ok(sv?.["@type"] === "Offer" && sv.priceCurrency === "EUR", "v3 schnellversion offer is 49.00 EUR");
    ok(entry?.["@type"] === "Offer" && entry.priceCurrency === "EUR", "v3 entry offer is 99.00 EUR");
    ok(firstYear?.["@type"] === "Offer" && firstYear.priceCurrency === "EUR", "v3 dauerhaft first-year offer is 148.00 EUR");
    ok(year?.["@type"] === "Offer" && year.priceCurrency === "EUR", "v3 annual offer is 49.00 EUR");
    ok(!offers.some((offer) => offer.price === "149.00" || offer.price === "99.90"), "v3 no legacy/old-v2 price");
    const auditFaq = HOME_FAQ.find((item) => /Prüfung verwendbar/i.test(item.question));
    ok(auditFaq && !/^Nein/i.test(auditFaq.answer.trim()), "HOME_FAQ Prüfbarkeit beginnt nicht mit hartem Nein");
    ok(source("components/branchen-page.tsx").includes("productOfferJsonLd()"), "branch pages render the product offers");
    return;
  }
  const setup = offers.find((offer) => offer.price === `${SETUP_EUR}.00`);
  const monthly = offers.find((offer) => offer.price === `${MONTHLY_EUR}.00`);
  ok(setup?.["@type"] === "Offer", "setup offer type");
  ok(setup?.price === "149.00" && setup.priceCurrency === "EUR", "setup offer is 149.00 EUR");
  ok(monthly?.["@type"] === "Offer", "monthly offer type");
  ok(monthly?.price === "49.00" && monthly.priceCurrency === "EUR", "monthly offer is 49.00 EUR");
  ok(
    setup?.priceSpecification.some(
      (spec) => spec.price === "149.00" && spec.priceCurrency === "EUR" && spec.valueAddedTaxIncluded === false,
    ),
    "setup net price specification is 149.00 EUR",
  );
  ok(
    monthly?.priceSpecification.some(
      (spec) => spec.price === "49.00" && spec.priceCurrency === "EUR" && spec.valueAddedTaxIncluded === false,
    ),
    "monthly net price specification is 49.00 EUR",
  );
  const branchen = source("components/branchen-page.tsx");
  ok(branchen.includes("productOfferJsonLd()"), "branch pages render the product offers");
}

function checkShareMeta() {
  const homeOg = HOME_OPEN_GRAPH;
  const images = homeOg.images as Array<{ url: string; width: number; height: number; alt: string }>;
  ok(homeOg.title === HOME_TITLE, "homepage og:title matches the document title");
  ok(homeOg.description === HOME_DESCRIPTION, "homepage og:description matches the document description");
  ok(
    !("url" in homeOg),
    "homepage og:url is not openGraph.url, because Next strips the root slash",
  );
  ok(
    homeOg.locale === "de_DE" && "type" in homeOg && homeOg.type === "website",
    "homepage og locale and type",
  );
  ok(images[0]?.url === "/opengraph-image", "homepage og:image url");
  ok(images[0]?.width === 1200 && images[0]?.height === 630, "homepage og:image is 1200x630");
  ok(images[0]?.alt === HOME_TITLE, "homepage og:image alt is the existing title");
  ok(
    "card" in HOME_TWITTER && HOME_TWITTER.card === "summary_large_image",
    "homepage twitter card",
  );
  ok(HOME_TWITTER.title === HOME_TITLE, "homepage twitter title");
  ok(HOME_TWITTER.description === HOME_DESCRIPTION, "homepage twitter description");
  ok(
    Array.isArray(HOME_TWITTER.images) && HOME_TWITTER.images[0] === OG_IMAGE.url,
    "homepage twitter image",
  );
  const rootImages = ROOT_OPEN_GRAPH.images as Array<{ width: number; height: number }>;
  ok(
    ROOT_OPEN_GRAPH.locale === "de_DE" && "type" in ROOT_OPEN_GRAPH && ROOT_OPEN_GRAPH.type === "website",
    "global og locale and type",
  );
  ok(rootImages[0]?.width === 1200 && rootImages[0]?.height === 630, "global og:image is 1200x630");
  ok(
    "card" in ROOT_TWITTER && ROOT_TWITTER.card === "summary_large_image",
    "global twitter card",
  );
  ok(ogSize.width === 1200 && ogSize.height === 630, "opengraph-image size export");
  const layout = source("app/layout.tsx");
  const page = source("app/page.tsx");
  ok(layout.includes("openGraph: ROOT_OPEN_GRAPH"), "root layout sets global Open Graph");
  ok(layout.includes("twitter: ROOT_TWITTER"), "root layout sets global Twitter");
  ok(page.includes("openGraph: HOME_OPEN_GRAPH"), "homepage sets its Open Graph");
  ok(page.includes("twitter: HOME_TWITTER"), "homepage sets its Twitter tags");
}

function pngSize(buffer: Buffer): { width: number; height: number } {
  ok(buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a", "og image is a PNG");
  ok(buffer.subarray(12, 16).toString("ascii") === "IHDR", "og image has an IHDR chunk");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function checkImage() {
  const response = await openGraphImage();
  ok(response.headers.get("content-type")?.startsWith("image/png"), "og image content type");
  const bytes = Buffer.from(await response.arrayBuffer());
  const { width, height } = pngSize(bytes);
  ok(width === 1200 && height === 630, `generated og image is ${width}x${height}`);
}

async function checkSitemapLastmod() {
  const entries = await sitemap();
  ok(entries.length > 0, "sitemap has urls");
  for (const entry of entries) {
    assert.ok(entry.lastModified, `lastmod for ${entry.url}`);
    const value =
      entry.lastModified instanceof Date
        ? entry.lastModified.toISOString()
        : String(entry.lastModified);
    assert.ok(/^\d{4}-\d{2}-\d{2}/.test(value), `lastmod date for ${entry.url}`);
  }
  const dates = new Set(
    entries.map((entry) => {
      const value =
        entry.lastModified instanceof Date
          ? entry.lastModified.toISOString()
          : String(entry.lastModified);
      return value.slice(0, 10);
    }),
  );
  ok(dates.size > 1, "sitemap lastmod is not one blanket date");
  ok(!entries.some((entry) => entry.url.endsWith("/llms.txt")), "sitemap omits /llms.txt");
  ok(!source("lib/seo.ts").includes("SITEMAP_LASTMOD"), "no blanket sitemap lastmod constant");
  ok(!source("app/sitemap.ts").includes("2026-10-15"), "sitemap source has no blanket date");
  const home = entries.find((entry) => entry.url === canonicalUrl("/"));
  ok(
    String(home?.lastModified).slice(0, 10) === sourceLastmod("app/page.tsx"),
    "homepage lastmod is the page source commit",
  );
  const posts = await listPublishedPosts();
  ok(posts.length >= 30, "published blog articles are in the sitemap check");
  for (const post of posts) {
    const entry = entries.find((item) => item.url === canonicalUrl(`/blog/${post.slug}`));
    ok(
      String(entry?.lastModified).slice(0, 10) === post.dateModified,
      `blog lastmod follows dateModified for ${post.slug}`,
    );
  }
  const seiten = await listBranchenSeiten();
  for (const seite of seiten) {
    const entry = entries.find((item) => item.url === canonicalUrl(branchenPath(seite.slug)));
    if (seite.noindex) {
      ok(!entry, `sitemap omits noindex ${seite.slug}`);
      continue;
    }
    ok(
      String(entry?.lastModified).slice(0, 10) === seite.stand,
      `branch lastmod is stand for ${seite.slug}`,
    );
  }
  const llms = buildLlmsTxt();
  for (const slug of BRANCHEN_SLUGS) {
    ok(llms.includes(canonicalUrl(branchenPath(slug))), `llms.txt links ${branchenPath(slug)}`);
  }
  ok(true, `lastmod on all ${entries.length} sitemap urls`);
  const branchen = entries.filter((entry) => entry.url.includes("/verfahrensdokumentation-"));
  ok(branchen.length >= 2, "sitemap lists the branch pages");
  ok(
    entries.some((entry) => entry.url.includes("/verfahrensdokumentation-taxi")),
    "sitemap lists /verfahrensdokumentation-taxi",
  );
  ok(
    entries.some((entry) => entry.url.includes("/verfahrensdokumentation-kiosk")),
    "sitemap lists /verfahrensdokumentation-kiosk",
  );
  ok(
    entries.some((entry) => entry.url.includes("/verfahrensdokumentation-verein")),
    "sitemap lists /verfahrensdokumentation-verein",
  );
  ok(
    entries.some((entry) => entry.url.includes("/verfahrensdokumentation-apotheke")),
    "sitemap lists /verfahrensdokumentation-apotheke",
  );
  ok(
    entries.some((entry) => entry.url === canonicalUrl("/steuerberater")),
    "sitemap lists /steuerberater",
  );
  ok(
    entries.some((entry) => entry.url === canonicalUrl("/kassen-check")),
    "sitemap lists /kassen-check",
  );
  for (const path of [
    "/steuerberater/muster",
    "/steuerberater/demo",
    "/steuerberater/merkblatt/bestaetigen",
    "/steuerberater/merkblatt/abmelden",
    "/ampel-check/bestaetigen",
    "/ampel-check/abmelden",
    "/kassen-check/bestaetigen",
    "/success",
    "/readiness/success",
    "/partner-angebot",
  ]) {
    ok(!entries.some((entry) => entry.url === canonicalUrl(path)), `sitemap omits noindex ${path}`);
  }
}

function checkHomeCanonical() {
  ok(
    canonicalUrl("/") === HOME_CANONICAL_URL &&
      HOME_CANONICAL_URL === "https://www.gobd-doku-erstellen.de/",
    "homepage canonical matches the apex 308 target",
  );
  const page = source("app/page.tsx");
  ok(page.includes('rel="canonical" href={canonicalUrl("/")}'), "homepage renders the canonical link");
  ok(page.includes('property="og:url" content={canonicalUrl("/")}'), "homepage renders og:url");
  ok(!page.includes("alternates:"), "homepage canonical bypasses metadata normalization");
  const policy = source("next.config.ts");
  const header = policy.slice(
    policy.indexOf("const contentSecurityPolicy"),
    policy.indexOf("].join"),
  );
  ok(
    header.includes("const contentSecurityPolicy") &&
      !header.includes("upgrade-insecure-requests"),
    "report-only CSP omits upgrade-insecure-requests",
  );
}

async function checkArticles() {
  const posts = await listPublishedPosts();
  const page = source("app/blog/[slug]/page.tsx");
  ok(page.includes("articleJsonLd("), "article pages render Article JSON-LD");
  ok(
    articleDateModified("2026-10-05", "2026-11-02", "content/blog/missing.md") === "2026-11-02",
    "explicit dateModified wins",
  );
  const sample = "content/blog/verfahrensdokumentation-pflicht.md";
  const git = gitCommitDate(sample);
  const modified = articleDateModified("2026-10-05", "", sample);
  if (git && git >= "2026-10-05") {
    ok(modified === git, "missing dateModified uses the file commit date");
  } else {
    ok(modified === "2026-10-05", "missing dateModified uses datePublished");
  }
  for (const post of posts) {
    ok(isIsoDate(post.date), `${post.slug} has datePublished`);
    ok(isIsoDate(post.dateModified), `${post.slug} has dateModified`);
    const parsed = parseJsonLd(
      articleJsonLd({
        headline: post.h1,
        description: post.metaDescription,
        datePublished: post.date,
        dateModified: post.dateModified,
        url: canonicalUrl(`/blog/${post.slug}`),
      }),
    );
    ok(parsed["@type"] === "Article", `${post.slug} JSON-LD is Article`);
    ok(parsed.headline === post.h1, `${post.slug} headline is the H1`);
    ok(parsed.datePublished === post.date, `${post.slug} datePublished`);
    ok(parsed.dateModified === post.dateModified, `${post.slug} dateModified`);
    const author = parsed.author as { "@type": string; "@id": string; name: string };
    const publisher = parsed.publisher as { "@type": string; "@id": string; name: string };
    ok(author["@type"] === "Organization" && author["@id"] === ORGANIZATION_ID, `${post.slug} author is the org`);
    ok(author.name === "IKAT GmbH", `${post.slug} author name`);
    ok(
      publisher["@type"] === "Organization" && publisher["@id"] === ORGANIZATION_ID,
      `${post.slug} publisher is the org`,
    );
    ok(publisher.name === "IKAT GmbH", `${post.slug} publisher name`);
  }
  ok(true, `Article JSON-LD on ${posts.length} posts`);
}

async function main() {
  const seiten = await listBranchenSeiten();
  checkAnchors(seiten);
  checkFaqJsonLd();
  checkBreadcrumb();
  checkOffers();
  checkShareMeta();
  checkHomeCanonical();
  await checkArticles();
  await checkImage();
  await checkSitemapLastmod();
  const footer = source("components/site-footer.tsx");
  const header = source("components/site-header.tsx");
  const home = source("app/page.tsx");
  const faq = source("app/faq/page.tsx");
  const muster = source("app/muster/page.tsx");
  const branchen = source("components/branchen-page.tsx");
  ok(
    source("lib/branchen.ts").includes(
      '["friseure", "einzelhandel", "taxi", "kiosk", "verein", "apotheke", "automaten", "hotel", "hofladen", "kosmetikstudio", "marktstand", "reisebuero", "kfz-werkstatt", "fitnessstudio"]',
    ),
    "BRANCHEN_SLUGS includes verein, apotheke, automaten, hotel, hofladen, kosmetikstudio, marktstand, reisebuero, kfz-werkstatt and fitnessstudio",
  );
  ok(footer.includes("listBranchenFooterLinks"), "footer reads content/branchen");
  ok(footer.includes("Verfahrensdokumentation nach Branche (") && footer.includes("<details"), "footer row is titled Branche, native <details>");
  ok(!footer.includes("BRANCHEN_LINKS"), "footer branch list is not hardcoded");
  const footerLinks = listBranchenFooterLinks();
  const bySlug = [...seiten]
    .map((seite) => seite.slug)
    .sort((a, b) => a.localeCompare(b, "de"));
  ok(footerLinks.length === seiten.length, "footer lists every industry page");
  ok(
    footerLinks.map((item) => item.slug).join(",") === bySlug.join(","),
    "footer lists industry pages alphabetically by slug",
  );
  for (const seite of seiten) {
    const link = footerLinks.find((item) => item.slug === seite.slug);
    ok(link?.label === branchenAnchorLabel(seite.h1), `footer anchor for ${seite.slug}`);
    ok(link?.href === seite.route, `footer href for ${seite.slug}`);
  }
  for (const slug of ["taxi", "kiosk"] as const) {
    const seite = seiten.find((item) => item.slug === slug);
    ok(seite?.noindex === false, `${slug} is indexable`);
  }
  for (const slug of ["verein", "apotheke", "automaten", "hotel", "hofladen", "kosmetikstudio", "marktstand", "reisebuero", "kfz-werkstatt", "fitnessstudio"] as const) {
    const seite = seiten.find((item) => item.slug === slug);
    ok(seite?.noindex === false, `${slug} is indexable`);
  }
  ok(
    branchen.includes("item.slug !== seite.slug"),
    "other-industries block omits the current page",
  );
  ok(
    !header.includes("BRANCHEN_LINKS") && !header.includes("Branchenseiten"),
    "header has no branch navigation",
  );
  ok(!home.includes("BRANCHEN_LINKS") && !home.includes("branchenNav"), "homepage has no branch links");
  ok(!faq.includes("BRANCHEN_LINKS") && !faq.includes("Branchenseiten"), "faq has no branch links");
  ok(!muster.includes("BRANCHEN_LINKS"), "muster has no branch links");
  ok(branchen.includes("listBranchenFooterLinks"), "branch pages cross-link from content");
  ok(branchen.includes("Weitere Branchenseiten"), "branch pages cross-link");
  ok(branchen.includes("HANDEL_MUSTER_HREF"), "branch pages link the handel muster");
  console.log("check-seo: ok");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
