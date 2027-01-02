/**
 * /fragen: published pages, index, sitemap section, FAQPage and breadcrumbs.
 * Counts follow the content files and the catalog, not a fixed wave size.
 *   npx tsx scripts/check-fragen.ts
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, type Dirent } from "node:fs";
import path from "node:path";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sitemap from "../app/sitemap";
import { CalmDisclaimer } from "../components/calm-disclaimer";
import { BlogMarkdown } from "../lib/blog-markdown";
import { formatBlogDate, listPublishedPosts } from "../lib/blog";
import { listBranchenFooterLinks } from "../lib/branchen";
import { FRAGEN_GRUPPEN, FRAGEN_KURZLINKS, FRAGEN_SEITEN_NR } from "../lib/fragen-katalog";
import {
  FRAGEN_DISCLAIMER,
  FRAGEN_INDEX_H1,
  FRAGEN_INDEX_INTRO,
  bodyShowsKurzantwort,
  exactMetaDescription,
  fragenBodyForMarkdown,
  fragenZielLabel,
  groupFragenIndex,
  splitFragenDisclaimer,
  latestFragenStand,
  listFragenIndex,
  listFragenSeiten,
} from "../lib/fragen";
import {
  ORGANIZATION_ID,
  breadcrumbJsonLd,
  fragenCollectionJsonLd,
  fragenFaqJsonLd,
  type JsonLdNode,
} from "../lib/jsonld";
import { rewriteLegacyEffortClaims } from "../lib/offer-copy";
import { canonicalUrl } from "../lib/seo";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

function source(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

function findNamed(dir: string, name: string): string[] {
  const hits: string[] = [];
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return hits;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === name) hits.push(full);
      else hits.push(...findNamed(full, name));
    } else if (entry.name === name) hits.push(full);
  }
  return hits;
}

function parseJsonLd(data: JsonLdNode): JsonLdNode {
  return JSON.parse(JSON.stringify(data).replace(/</g, "\\u003c")) as JsonLdNode;
}

const LABEL_WORD = /(?<![\p{L}\p{N}_])(?:GEO|LLM)(?![\p{L}\p{N}_])/iu;
const DU_PRONOUN =
  /(?<![\p{L}\p{N}_])(?:[Dd]u|[Dd]ich|[Dd]ir|[Dd]ein(?:en|em|er|es|e|s)?|[Ee]uch|[Ee]u(?:ren|rem|rer|res|er|re))(?![\p{L}\p{N}_])/u;

function assertClean(text: string, where: string) {
  ok(!LABEL_WORD.test(text), `${where} has no GEO or LLM label`);
  ok(!text.includes("# intern:"), `${where} does not render an internal note`);
  ok(DU_PRONOUN.exec(text) === null, `${where} has no du address`);
}

async function main() {
  ok(FRAGEN_INDEX_H1 === "Fragen zu GoBD und Verfahrensdokumentation", "index H1 is the approved wording");
  ok(
    FRAGEN_INDEX_INTRO ===
      "Hier beantworten wir häufige Fragen zu den GoBD und zur Verfahrensdokumentation, kurz und mit Verweisen auf ausführliche Beiträge. Die Antworten sind allgemeine Arbeitshilfen und ersetzen keine Steuerberatung.",
    "index intro is the approved wording",
  );
  ok(formatBlogDate("2026-11-11") === "11. November 2026", "stand renders as 11. November 2026");

  const files = readdirSync("content/fragen").filter((file) => file.endsWith(".md") || file.endsWith(".mdx"));
  ok(findNamed(process.cwd(), "01-katalog.md").length === 0, "the internal catalog is not in the repo");
  ok(findNamed(process.cwd(), "02-erste-welle.md").length === 0, "the internal wave brief is not in the repo");
  ok(findNamed(process.cwd(), "_build").length === 0, "the draft build scripts are not in the repo");

  const seiten = await listFragenSeiten();
  const explicitSeiten: { slug: string; stand: string; gruppe: string }[] = [
    { slug: "verfahrensdokumentation-ab-wann", stand: "2026-11-14", gruppe: "pflicht-adressaten" },
    { slug: "verfahrensdokumentation-freiberufler-pflicht", stand: "2026-11-15", gruppe: "pflicht-adressaten" },
    { slug: "kasse-beim-finanzamt-melden", stand: "2026-11-16", gruppe: "kasse-tse-kassennachschau" },
    { slug: "ihk-awv-muster-verbindlich", stand: "2026-11-17", gruppe: "erstellen-vorlage-muster" },
    { slug: "ersetzendes-scannen", stand: "2026-11-18", gruppe: "aufbewahrung-archiv" },
    { slug: "e-rechnung-aufbewahren", stand: "2026-11-22", gruppe: "belege-e-rechnung" },
    { slug: "cloud-ordner-archiv", stand: "2026-11-23", gruppe: "aufbewahrung-archiv" },
    { slug: "gobd-einnahmenueberschussrechnung", stand: "2026-11-24", gruppe: "pflicht-adressaten" },
    { slug: "offene-ladenkasse-tse", stand: "2026-11-25", gruppe: "kasse-tse-kassennachschau" },
    { slug: "finanzamt-verlangt-verfahrensdokumentation", stand: "2026-11-26", gruppe: "pflicht-adressaten" },
    { slug: "gobd-aktuelle-fassung", stand: "2026-11-27", gruppe: "grundlagen-gobd" },
    { slug: "gobd-gesetz-oder-verwaltungsanweisung", stand: "2026-11-28", gruppe: "grundlagen-gobd" },
    { slug: "was-ist-eine-tse", stand: "2026-11-29", gruppe: "kasse-tse-kassennachschau" },
    { slug: "gobd-unveraenderbarkeit", stand: "2026-11-30", gruppe: "grundlagen-gobd" },
    { slug: "belegausgabepflicht", stand: "2026-12-01", gruppe: "kasse-tse-kassennachschau" },
    { slug: "sachverstaendiger-dritter", stand: "2026-12-02", gruppe: "grundlagen-gobd" },
    { slug: "betriebsdokumentation", stand: "2026-12-03", gruppe: "verfahrensdokumentation-begriff-inhalt" },
    { slug: "dv-system-gobd", stand: "2026-12-04", gruppe: "grundlagen-gobd" },
    { slug: "herstellerdokumentation-ausreichend", stand: "2026-12-05", gruppe: "verfahrensdokumentation-begriff-inhalt" },
    { slug: "freigabe-verfahrensdokumentation", stand: "2026-12-06", gruppe: "aktualisieren-versionierung" },
    { slug: "versionierung-verfahrensdokumentation", stand: "2026-12-07", gruppe: "aktualisieren-versionierung" },
    { slug: "umfang-verfahrensdokumentation", stand: "2026-12-08", gruppe: "verfahrensdokumentation-begriff-inhalt" },
    { slug: "pdf-rechnung-e-rechnung", stand: "2026-12-09", gruppe: "belege-e-rechnung" },
    { slug: "aufbewahrungsfrist-verfahrensdokumentation", stand: "2026-12-10", gruppe: "aufbewahrung-archiv" },
    { slug: "zeitgerechte-erfassung-gobd", stand: "2026-12-11", gruppe: "grundlagen-gobd" },
    { slug: "beleg-inhalt-gobd", stand: "2026-12-12", gruppe: "belege-e-rechnung" },
    { slug: "einzelaufzeichnungspflicht", stand: "2026-12-13", gruppe: "kasse-tse-kassennachschau" },
    { slug: "grundsatz-ordnung-gobd", stand: "2026-12-14", gruppe: "grundlagen-gobd" },
    { slug: "grundaufzeichnungen-gobd", stand: "2026-12-15", gruppe: "grundlagen-gobd" },
    { slug: "grundsatz-richtigkeit-gobd", stand: "2026-12-16", gruppe: "grundlagen-gobd" },
    { slug: "journal-und-kontenfunktion-gobd", stand: "2026-12-17", gruppe: "grundlagen-gobd" },
    { slug: "festschreibung-gobd", stand: "2026-12-18", gruppe: "grundlagen-gobd" },
    { slug: "maschinelle-auswertbarkeit-gobd", stand: "2026-12-19", gruppe: "aufbewahrung-archiv" },
    { slug: "kassenbuch-gobd-anforderungen", stand: "2026-12-20", gruppe: "kasse-tse-kassennachschau" },
    { slug: "rechnungseingang-verfahrensdokumentation", stand: "2026-12-21", gruppe: "belege-e-rechnung" },
    { slug: "cloud-software-verfahrensdokumentation", stand: "2026-12-22", gruppe: "it-cloud-systeme" },
    { slug: "revisionssichere-archivierung-gobd", stand: "2026-12-23", gruppe: "aufbewahrung-archiv" },
    { slug: "e-mail-archivierung-gobd", stand: "2026-12-24", gruppe: "aufbewahrung-archiv" },
    { slug: "buchfuehrung-im-ausland-gobd", stand: "2026-12-25", gruppe: "it-cloud-systeme" },
    { slug: "schaetzung-finanzamt-buchfuehrung-maengel", stand: "2026-12-26", gruppe: "betriebspruefung-datenzugriff" },
    { slug: "progressive-und-retrograde-pruefbarkeit-gobd", stand: "2026-12-27", gruppe: "betriebspruefung-datenzugriff" },
    { slug: "automatische-buchungen-beleg-gobd", stand: "2026-12-28", gruppe: "belege-e-rechnung" },
    { slug: "beleg-mehrere-formate-aufbewahren", stand: "2026-12-29", gruppe: "belege-e-rechnung" },
    { slug: "verschluesselte-aufbewahrung-gobd", stand: "2026-12-30", gruppe: "aufbewahrung-archiv" },
    { slug: "freiwillige-buchfuehrung-gobd", stand: "2026-12-31", gruppe: "pflicht-adressaten" },
    { slug: "kosten-datenzugriff-betriebspruefung", stand: "2027-01-01", gruppe: "betriebspruefung-datenzugriff" },
    { slug: "zusammengefasste-aufzeichnungen-gobd", stand: "2027-01-02", gruppe: "pflicht-adressaten" },
  ];
  const wave1Pages = seiten.filter((seite) => seite.welle === 1).length;
  const expectedLatestStand = explicitSeiten.reduce(
    (latest, spec) => (spec.stand > latest ? spec.stand : latest),
    "2026-11-11",
  );
  ok(
    files.length === seiten.length && seiten.length === Object.keys(FRAGEN_SEITEN_NR).length,
    `page count is the number of content/fragen files (${files.length})`,
  );
  ok(
    files.length === wave1Pages + explicitSeiten.length &&
      seiten
        .filter((seite) => seite.welle !== 1)
        .every((seite) => explicitSeiten.some((spec) => spec.slug === seite.slug)),
    `content/fragen has ${files.length} pages`,
  );
  const repeated = `# Frage\n\n${FRAGEN_DISCLAIMER}\n\nDie Kurzantwort steht hier wortgleich.\n`;
  ok(
    bodyShowsKurzantwort(repeated, "Die Kurzantwort steht hier wortgleich."),
    "an identical body sentence counts as already shown",
  );
  ok(
    !bodyShowsKurzantwort(repeated, "Die Kurzantwort steht hier wortgleich. Ein zweiter Satz nicht."),
    "a longer kurzantwort is not treated as already shown",
  );
  const maxStand = seiten.reduce((latest, seite) => (seite.stand > latest ? seite.stand : latest), "");
  ok(latestFragenStand(seiten) === maxStand, "latest stand is the max stand");
  ok(maxStand === expectedLatestStand, `latest stand is ${expectedLatestStand}`);

  const published = new Set((await listPublishedPosts()).map((post) => post.slug));
  const index = source("app/fragen/page.tsx");
  const article = source("app/fragen/[slug]/page.tsx");
  ok(index.includes("FRAGEN_INDEX_H1") && index.includes("FRAGEN_INDEX_INTRO"), "index renders the approved heading and intro");
  ok(index.includes('robots: { index: true, follow: true }'), "index robots are index,follow");
  ok(article.includes('robots: { index: true, follow: true }'), "article robots are index,follow");
  ok(index.includes("alternates: { canonical:"), "index sets a canonical");
  ok(article.includes("alternates: { canonical:"), "article sets a canonical");
  ok(!index.includes("fragenFaqJsonLd") && !index.includes("faqPageJsonLd"), "index does not emit FAQPage");
  ok(article.includes("fragenFaqJsonLd"), "article emits one FAQPage");
  ok(article.includes("Stand: {formatBlogDate(seite.stand)}"), "article shows the stand line");
  ok(article.includes("{seite.kurzantwort}"), "article prints the frontmatter kurzantwort");
  ok(article.includes("CalmDisclaimer") && article.includes("disclaimer"), "article renders the disclaimer as a calm line at the end");
  ok(article.includes("Startseite") && article.includes("Fragen"), "article header is a breadcrumb to Fragen");
  ok(article.includes("bodyShowsKurzantwort"), "article does not repeat a kurzantwort already in the body");
  ok(!article.includes("seite.quellen") && !article.includes(".quellen"), "article does not add a sources block");
  ok(!source("app/faq/page.tsx").includes("/fragen"), "/faq is unchanged");

  for (const seite of seiten) {
    ok(Number.isInteger(seite.welle) && seite.welle >= 1, `${seite.slug} welle is at least 1`);
    if (seite.welle === 1) ok(seite.stand === "2026-11-11", `${seite.slug} stand`);
    ok(seite.route === `/fragen/${seite.slug}`, `${seite.slug} route`);
    ok(seite.body.startsWith(`# ${seite.frage}\n`), `${seite.slug} H1 is the question`);
    ok(seite.body.includes(FRAGEN_DISCLAIMER), `${seite.slug} has the Friseur disclaimer`);
    ok(fragenBodyForMarkdown(seite.body) === seite.body, `${seite.slug} body spacing is already valid`);
    ok(rewriteLegacyEffortClaims(seite.body) === seite.body, `${seite.slug} effort wording is not rewritten`);
    assertClean(`${seite.frage}\n${seite.kurzantwort}\n${seite.body}`, seite.slug);
    ok(!/[*#]|\[|\]\(/.test(seite.kurzantwort), `${seite.slug} kurzantwort is plain text`);

    const description = exactMetaDescription(seite.kurzantwort);
    ok(seite.kurzantwort.startsWith(description), `${seite.slug} meta description keeps the original words`);
    ok(description.length <= 160, `${seite.slug} meta description is about 155 characters (${description.length})`);
    if (seite.kurzantwort.length <= 160) {
      ok(description === seite.kurzantwort, `${seite.slug} short kurzantwort is not shortened`);
    }

    const { lead, disclaimer, rest } = splitFragenDisclaimer(seite.body);
    const showKurzantwort = !bodyShowsKurzantwort(seite.body, seite.kurzantwort);
    const html = renderToStaticMarkup(
      createElement(
        Fragment,
        null,
        lead ? createElement(BlogMarkdown, { source: fragenBodyForMarkdown(lead) }) : null,
        showKurzantwort ? createElement("p", { className: "prose" }, seite.kurzantwort) : null,
        rest ? createElement(BlogMarkdown, { source: fragenBodyForMarkdown(rest) }) : null,
        createElement(CalmDisclaimer, { markdown: disclaimer }),
      ),
    );
    ok(html.includes("Keine Steuerberatung."), `${seite.slug} renders the disclaimer`);
    ok(html.includes('class="content-disclaimer"'), `${seite.slug} shows the disclaimer as a calm line`);
    const disclaimerAt = html.lastIndexOf("Keine Steuerberatung.");
    const kurzAt = html.indexOf(seite.kurzantwort);
    ok(kurzAt >= 0 && kurzAt < disclaimerAt, `${seite.slug} prints the answer before the disclaimer`);
    ok(!html.includes("# intern") && !html.includes("Intent „"), `${seite.slug} hides the internal note`);
    ok(html.split(seite.kurzantwort).length - 1 === 1, `${seite.slug} shows the kurzantwort once`);
    for (const line of seite.body.split("\n")) {
      if (!line.startsWith("## ")) continue;
      ok(html.includes(line.slice(3).trim()), `${seite.slug} renders heading ${line.slice(3).trim()}`);
    }
    for (const link of seite.interneLinks) {
      if (link.startsWith("/blog/")) {
        ok(published.has(link.slice("/blog/".length)), `${seite.slug} links a published post ${link}`);
      }
    }
    if (seite.slug !== "was-kostet-verfahrensdokumentation" && seite.slug !== "verfahrensdokumentation-erstellen-einfach") {
      ok(!seite.body.includes("99 €") && !seite.kurzantwort.includes("99 €"), `${seite.slug} states no product price`);
    }
    ok(!seite.body.includes("149 €") && !seite.kurzantwort.includes("149 €"), `${seite.slug} has no legacy price`);

    const faq = parseJsonLd(
      fragenFaqJsonLd({
        frage: seite.frage,
        antwort: seite.kurzantwort,
        dateModified: seite.stand,
        url: canonicalUrl(seite.route),
      }),
    );
    ok(faq["@type"] === "FAQPage", `${seite.slug} JSON-LD is FAQPage`);
    const questions = faq.mainEntity as JsonLdNode[];
    ok(questions.length === 1, `${seite.slug} FAQPage has one question`);
    ok(questions[0].name === seite.frage, `${seite.slug} question name is the frage`);
    const answer = questions[0].acceptedAnswer as JsonLdNode;
    ok(answer.text === seite.kurzantwort, `${seite.slug} acceptedAnswer is the kurzantwort`);
    ok(faq.dateModified === seite.stand, `${seite.slug} dateModified is stand`);
    const publisher = faq.publisher as JsonLdNode;
    ok(
      publisher["@type"] === "Organization" && publisher["@id"] === ORGANIZATION_ID && publisher.name === "IKAT GmbH",
      `${seite.slug} publisher is IKAT GmbH`,
    );
    const crumbs = parseJsonLd(
      breadcrumbJsonLd([
        { name: "Startseite", path: "/" },
        { name: "Fragen", path: "/fragen" },
        { name: seite.frage, path: seite.route },
      ]),
    );
    const crumbItems = crumbs.itemListElement as JsonLdNode[];
    ok(crumbs["@type"] === "BreadcrumbList" && crumbItems.length === 3, `${seite.slug} breadcrumb has three steps`);
    ok(crumbItems[1].name === "Fragen" && crumbItems[1].item === canonicalUrl("/fragen"), `${seite.slug} breadcrumb passes Fragen`);
    ok(crumbItems[2].name === seite.frage && crumbItems[2].item === canonicalUrl(seite.route), `${seite.slug} breadcrumb ends at the question`);
  }

  ok(
    seiten.some((seite) => seite.slug === "was-kostet-verfahrensdokumentation" && seite.body.includes("99 €")),
    "the price page keeps the stated prices",
  );

  const introMeta = exactMetaDescription(FRAGEN_INDEX_INTRO);
  ok(FRAGEN_INDEX_INTRO.startsWith(introMeta) && introMeta.length <= 160, "index meta description is a prefix of the intro");

  const entries = await listFragenIndex();
  ok(entries.length === seiten.length + FRAGEN_KURZLINKS.length, "index entries are pages plus kurz+link rows");
  ok(
    FRAGEN_KURZLINKS.length === entries.length - seiten.length,
    `${FRAGEN_KURZLINKS.length} kurz+link rows`,
  );
  const slugs = new Set(seiten.map((seite) => seite.slug));
  for (const row of FRAGEN_KURZLINKS) {
    ok(!slugs.has(row.slug), `${row.slug} is not a thin /fragen page`);
    ok(row.hrefs.length >= 1 && row.hrefs.every((href) => href.startsWith("/") && !href.startsWith("/fragen/")), `${row.slug} links to an existing path`);
    assertClean(row.frage, row.slug);
  }
  const blogTitles = new Map((await listPublishedPosts()).map((post) => [post.slug, post.title]));
  const branchenLabels = new Map(listBranchenFooterLinks().map((link) => [link.href, link.label]));
  for (const entry of entries) {
    if (entry.kurzantwort === null) {
      ok(!entry.href.startsWith("/fragen/"), `${entry.slug} stays off /fragen`);
    } else {
      ok(entry.href === `/fragen/${entry.slug}`, `${entry.slug} links to its page`);
      ok(entry.moreHrefs.length === 0, `${entry.slug} has no extra index link`);
    }
    for (const href of entry.moreHrefs) {
      const label = fragenZielLabel(href, blogTitles, branchenLabels);
      ok(label !== href && !label.startsWith("/"), `${entry.slug} extra link uses the existing page title`);
    }
  }
  const groups = groupFragenIndex(entries);
  ok(groups.length === FRAGEN_GRUPPEN.length, "every group has a visible entry in this release");
  ok(
    groups.map((group) => group.title).join("|") === FRAGEN_GRUPPEN.map((group) => group.title).join("|"),
    "group headings are the approved titles",
  );
  const onlyGrundlagen = groupFragenIndex(entries.filter((entry) => entry.gruppe === "grundlagen-gobd"));
  ok(onlyGrundlagen.length === 1 && onlyGrundlagen[0].title === "Grundlagen der GoBD", "an empty group heading is omitted");

  const collection = parseJsonLd(
    fragenCollectionJsonLd({
      name: FRAGEN_INDEX_H1,
      dateModified: latestFragenStand(seiten),
      url: canonicalUrl("/fragen"),
      items: entries.map((entry) => ({ name: entry.frage, path: entry.href })),
    }),
  );
  ok(collection["@type"] === "CollectionPage", "index JSON-LD is a CollectionPage");
  ok(collection["@type"] !== "FAQPage", "index JSON-LD is not an FAQPage");
  const list = collection.mainEntity as JsonLdNode;
  ok(list["@type"] === "ItemList", "index main entity is an ItemList");
  const listItems = list.itemListElement as JsonLdNode[];
  ok(listItems.length === entries.length, "ItemList has one URL per visible question");
  ok(
    !listItems.some((item) => FRAGEN_KURZLINKS.some((row) => item.url === canonicalUrl(`/fragen/${row.slug}`))),
    "ItemList has no later-wave /fragen slug",
  );

  const sitemapEntries = await sitemap();
  const urls = sitemapEntries.map((entry) => entry.url);
  const fragenUrls = urls.filter((url) => url === canonicalUrl("/fragen") || url.includes("/fragen/"));
  ok(fragenUrls.length === 1 + seiten.length, `sitemap /fragen section is the index plus ${seiten.length} pages`);
  ok(fragenUrls.length === 1 + files.length, `sitemap /fragen section has ${fragenUrls.length} urls`);
  ok(urls.filter((url) => url === canonicalUrl("/fragen")).length === 1, "sitemap lists /fragen once");
  for (const seite of seiten) {
    const entry = sitemapEntries.find((item) => item.url === canonicalUrl(seite.route));
    ok(String(entry?.lastModified).slice(0, 10) === seite.stand, `sitemap lastmod is stand for ${seite.slug}`);
  }
  for (const row of FRAGEN_KURZLINKS) {
    ok(!urls.includes(canonicalUrl(`/fragen/${row.slug}`)), `sitemap omits later slug ${row.slug}`);
  }

  for (const spec of explicitSeiten) {
    const seite = seiten.find((item) => item.slug === spec.slug);
    ok(seite, `${spec.slug} is a published page`);
    const frage = seite?.frage ?? "";
    const kurz = seite?.kurzantwort ?? "";
    ok(seite?.gruppe === spec.gruppe, `${spec.slug} group is ${spec.gruppe}`);
    ok(seite?.stand === spec.stand, `${spec.slug} stand is ${spec.stand}`);
    const faq = parseJsonLd(
      fragenFaqJsonLd({
        frage,
        antwort: kurz,
        dateModified: seite?.stand ?? "",
        url: canonicalUrl(`/fragen/${spec.slug}`),
      }),
    );
    const questions = faq.mainEntity as JsonLdNode[];
    ok(faq["@type"] === "FAQPage" && questions.length === 1, `${spec.slug} FAQPage has exactly one Question`);
    ok(questions[0]?.name === frage, `${spec.slug} Question name is the frage`);
    ok((questions[0]?.acceptedAnswer as JsonLdNode).text === kurz, `${spec.slug} acceptedAnswer.text is the kurzantwort`);
    ok(faq.dateModified === spec.stand, `${spec.slug} dateModified is ${spec.stand}`);
    const publisher = faq.publisher as JsonLdNode;
    ok(
      publisher["@type"] === "Organization" &&
        publisher["@id"] === ORGANIZATION_ID &&
        publisher.name === "IKAT GmbH" &&
        ORGANIZATION_ID.endsWith("/#organization"),
      `${spec.slug} publisher is Organization IKAT GmbH (/#organization)`,
    );
    const crumbs = parseJsonLd(
      breadcrumbJsonLd([
        { name: "Startseite", path: "/" },
        { name: "Fragen", path: "/fragen" },
        { name: frage, path: `/fragen/${spec.slug}` },
      ]),
    );
    const crumbItems = crumbs.itemListElement as JsonLdNode[];
    ok(
      crumbs["@type"] === "BreadcrumbList" &&
        crumbItems.length === 3 &&
        crumbItems[0]?.name === "Startseite" &&
        crumbItems[1]?.name === "Fragen" &&
        crumbItems[2]?.name === frage,
      `${spec.slug} BreadcrumbList is Startseite → Fragen → Frage`,
    );
    const group = groups.find((item) => item.key === spec.gruppe);
    const indexEntry = group?.entries.find((entry) => entry.slug === spec.slug);
    ok(
      indexEntry?.kurzantwort === kurz && kurz.length > 0,
      `${spec.slug} is on the index in ${spec.gruppe} with its kurzantwort`,
    );
    ok(
      !FRAGEN_KURZLINKS.some((row) => row.nr === 14 || row.slug === spec.slug),
      `${spec.slug} is not in FRAGEN_KURZLINKS`,
    );
    ok(urls.includes(canonicalUrl(`/fragen/${spec.slug}`)), `${spec.slug} is in the sitemap`);
  }

  const header = source("components/site-header.tsx");
  const footer = source("components/site-footer.tsx");
  ok(header.indexOf('href="/blog"') !== -1 && header.indexOf('href="/blog"') < header.indexOf('href="/fragen"'), "header places Fragen next to Blog");
  ok(footer.indexOf('href="/blog"') !== -1 && footer.indexOf('href="/blog"') < footer.indexOf('href="/fragen"'), "footer places Fragen next to Blog");
  ok(footer.includes('href="/faq"'), "footer still links /faq");

  console.log("check-fragen: ok");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
