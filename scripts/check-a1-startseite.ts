/**
 * A1 (Startseite auf die Anzeige ausrichten): Wortregel für die neuen Texte,
 * Button-Reihenfolge im Hero, Event-Name, Blog-Baustein, kein „Readiness-Check“
 * mehr in sichtbaren Blog-Texten. Liest nur Dateien, kein Netz, kein Blob.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import * as copy from "../lib/a1-copy";
import { HOME_CTA_IDS } from "../lib/home-cta-event";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

// 1) Verbotene Wörter in allen A1-Texten (Sie-Form, kein Zeitversprechen).
const FORBIDDEN =
  /(^|[^a-zäöüß])(fertig\w*|reicht\w*|garantiert|garantie\w*|rechtssicher\w*|gobd-konform\w*|prüfungssicher\w*|bestseller|intake\w*|minute\w*)/i;
const strings: string[] = [];
function collect(value: unknown): void {
  if (typeof value === "string") strings.push(value);
  else if (value && typeof value === "object") Object.values(value).forEach(collect);
}
collect(copy);
assert.ok(strings.length >= 15, "A1-Texte gefunden");
for (const text of strings) {
  assert.ok(!FORBIDDEN.test(text), `verbotenes Wort in A1-Text: ${text.slice(0, 80)}`);
  assert.ok(!/\b(du|dein\w*|dir)\b/i.test(text), `Sie-Form: ${text.slice(0, 80)}`);
  assert.ok(!/Readiness/i.test(text), `kein Readiness in A1-Text: ${text.slice(0, 80)}`);
}

// 2) H1 mit „Verfahrensdokumentation“, Preis und Laufzeit aus den Konstanten.
assert.ok(copy.A1_HERO_HEADLINE.includes("Verfahrensdokumentation"), "H1 nennt Verfahrensdokumentation");
assert.ok(copy.A1_HERO_TAGLINE.includes("99 €") && copy.A1_HERO_TAGLINE.includes("117,81 €"), "Preis in der Unterzeile");
assert.ok(copy.A1_STEP_DOKUMENTATION.text.includes("30 Tage Zugang"), "Schritt 3 nennt 30 Tage Zugang");
assert.ok(!/Anmelden/.test(copy.A1_STEP_AMPEL.title + copy.A1_STEP_FRAGEBOGEN_GUEST.title + copy.A1_STEP_FRAGEBOGEN_LOGIN.title), "Schritt 1 heißt nicht Anmelden");
const home = read("app/page.tsx");
assert.ok(home.includes("<h1>{A1_HERO_HEADLINE}</h1>"), "Startseite nutzt die neue H1");
assert.ok(!home.includes('title: "Anmelden"'), "keine Karte „Anmelden“ auf der Startseite");
assert.ok(home.includes("A1_STEP_DOKUMENTATION"), "Schritt 3 mit Laufzeit");

// 3) Button-Reihenfolge im Hero: Ampel, Fragebogen, Muster.
const hero = read("components/hero-start-ctas.tsx");
const iAmpel = hero.indexOf('cta="hero_ampel" href="/ampel-check"');
const iFrage = hero.indexOf('cta="hero_fragebogen" href="/fragebogen"');
const iMuster = hero.indexOf('cta="hero_muster" href="#muster"');
assert.ok(iAmpel > 0 && iFrage > iAmpel && iMuster > iFrage, "Hero: Ampel zuerst, dann Fragebogen, dann Muster");
assert.ok(hero.includes("{A1_HERO_AMPEL_BUTTON}") && hero.includes("{CTA_START}"), "Hero-Labels aus den Konstanten");
assert.ok(!hero.includes("hero_checkout"), "Hero sendet nicht mehr hero_checkout");

// 4) Event-Name: neu im Hero, alter Name bleibt lesbar.
assert.ok(!home.includes('cta="hero_checkout"'), "Startseite sendet hero_checkout nicht mehr");
assert.ok(HOME_CTA_IDS.includes("hero_fragebogen") && HOME_CTA_IDS.includes("hero_checkout"), "beide Namen sind gültig");

// 5) Blog: Baustein nur auf Checklisten- und Muster-/Vorlagenseiten.
assert.equal(copy.ampelBrueckeArt("verfahrensdokumentation-checkliste"), "checkliste");
assert.equal(copy.ampelBrueckeArt("verfahrensdokumentation-muster-einzelunternehmer"), "muster");
assert.equal(copy.ampelBrueckeArt("verfahrensdokumentation-vorlage"), "muster");
assert.equal(copy.ampelBrueckeArt("verfahrensdokumentation-kasse"), null);
const blogPage = read("app/blog/[slug]/page.tsx");
assert.ok(blogPage.indexOf("<AmpelBruecke") > 0 && blogPage.indexOf("<AmpelBruecke") < blogPage.indexOf("<BlogMarkdown"), "Baustein steht vor dem Artikeltext");
const bruecke = read("components/ampel-bruecke.tsx");
assert.ok(bruecke.includes('href="/ampel-check"') && !bruecke.includes("/ampel-check?"), "Ampel-Link ohne Parameter");

// 6) „Readiness-Check“ ist aus den sichtbaren Blog-Texten raus.
for (const file of readdirSync(path.join(root, "content/blog"))) {
  if (!file.endsWith(".md") || file === "README.md") continue;
  const text = read(`content/blog/${file}`);
  assert.ok(!/Readiness[- ]?Check/i.test(text), `${file}: Readiness-Check ist noch sichtbar`);
}
assert.ok(read("content/blog/verfahrensdokumentation-checkliste.md").includes("Machen Sie die kostenlose [GoBD-Ampel](/ampel-check): 10 Ja/Nein-Fragen, Ergebnis ohne E-Mail."), "Textkorrektur Checkliste");

// 7) Kein „Readiness“ in sichtbaren Kundentexten (Konto, Mails, Seiten, Blog).
//    Ausnahmen: Bezeichner, Routen, Dateinamen, Event-Namen, Logs, Kommentare und content/legal/**.
{
  const files: string[] = [];
  const collectFiles = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) collectFiles(full);
      else if (/\.(tsx|ts|md)$/.test(entry.name)) files.push(full);
    }
  };
  for (const dir of ["app", "components", "lib", "content"]) collectFiles(path.join(root, dir));
  const hits: string[] = [];
  for (const file of files) {
    const rel = path.relative(root, file);
    if (rel.startsWith(path.join("content", "legal") + path.sep)) continue;
    // Das alte Readiness-PDF (content/readiness) ist ein anderes Produkt als die heutige Ampel; siehe Bericht.
    if (rel.startsWith(path.join("content", "readiness") + path.sep)) continue;
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (/^(\/\/|\*|\/\*)/.test(trimmed)) return;
      if (rel.endsWith("README.md")) return;
      if (/^\s*(import|export \{)/.test(line) || /from ["']/.test(line)) return;
      if (/logError|console\./.test(line)) return;
      if (/^\s*"\[[a-z-]+\] /.test(line)) return; // Server-Log
      // PDF-Metadaten des alten Readiness-Leitfadens (anderes Produkt als die Ampel), siehe Bericht.
      if (rel === path.join("lib", "readiness.ts") && trimmed.startsWith("Subject:")) return;
      // Bezeichner, Routen, Dateinamen, Schlüssel und Status entfernen; übrig bleibt nur sichtbarer Text.
      const rest = line
        .replace(/\/readiness[\w\/-]*/g, "")
        .replace(/\b\w*readiness\w+\b/gi, "")
        .replace(/\b\w+readiness\w*\b/gi, "")
        .replace(/\breadiness\b/g, "")
        .replace(/\b[A-Z_]*READINESS[A-Z_]*\b/g, "");
      if (/readiness/i.test(rest)) hits.push(rel + ":" + (index + 1) + ": " + trimmed.slice(0, 120));
    });
  }
  assert.equal(hits.length, 0, "Readiness in sichtbarem Text:\n" + hits.join("\n"));
}


console.log("check-a1-startseite ok");
