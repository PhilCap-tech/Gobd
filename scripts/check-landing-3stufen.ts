/**
 * Startseite nach Mockup v1 (3 Stufen): Wortregel, Preise aus lib/pricing.ts, Kacheln, Siegel,
 * Vorauswahl nur Einmalig, kein neues Tracking, kein Speicher. Liest nur Dateien, kein Netz, kein Blob.
 *
 *   npm run check:landing-3stufen
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as copy from "../lib/landing-3stufen-copy";
import { HOME_CTA_IDS } from "../lib/home-cta-event";
import { SV_ENTRY_CENTS, V3_ENTRY_CENTS, V3_YEAR_CENTS } from "../lib/pricing";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

// 1) Wortregel und Sie-Form in allen Texten der Startseite.
const FORBIDDEN =
  /(^|[^a-zäöüß])(fertig\w*|reicht\w*|garantiert|garantie\w*|rechtssicher\w*|prüfsicher\w*|prüfungssicher\w*|gobd-konform\w*|intake\w*|zertifiziert\w*|bestseller|zeitversprechen|minute\w*)/i;
const strings: string[] = [];
function collect(value: unknown): void {
  if (typeof value === "string") strings.push(value);
  else if (value && typeof value === "object") Object.values(value).forEach(collect);
}
collect(copy);
ok(strings.length >= 40, "Startseiten-Texte gefunden (" + strings.length + ")");
for (const text of strings) {
  assert.ok(!FORBIDDEN.test(text), "verbotenes Wort: " + text.slice(0, 80));
  assert.ok(!/\b(du|dein\w*|dir)\b/i.test(text), "Sie-Form: " + text.slice(0, 80));
  assert.ok(!/Readiness/i.test(text), "kein Readiness: " + text.slice(0, 80));
}
ok(true, "keine verbotenen Wörter, Sie-Form, kein Readiness");

// 2) Preise aus lib/pricing.ts: 49 / 99 / 99 + 49 (netto), brutto mit 19 %.
ok(SV_ENTRY_CENTS === 4900 && V3_ENTRY_CENTS === 9900 && V3_YEAR_CENTS === 4900, "Preise unverändert: 49 €, 99 €, 99 € + 49 €/Jahr");
const [schnell, einmalig, dauerhaft] = copy.L3_TIERS;
ok(copy.L3_TIERS.length === 3 && schnell.id === "schnell" && einmalig.id === "einmalig" && dauerhaft.id === "dauerhaft", "drei Kacheln in der Reihenfolge Schnellversion, Einmalig, Dauerhaft");
ok(schnell.price === "49 €" && schnell.brutto.startsWith("58,31 € brutto"), "Schnellversion 49 € (58,31 € brutto)");
ok(einmalig.price === "99 €" && einmalig.brutto.startsWith("117,81 € brutto"), "Einmalig 99 € (117,81 € brutto)");
ok(dauerhaft.price === "99 €" && dauerhaft.price2?.price === "+ 49 €" && dauerhaft.brutto.startsWith("117,81 € + 58,31 € pro Jahr brutto"), "Dauerhaft 99 € + 49 €/Jahr");
ok(einmalig.bullets.some((line) => line.includes("30 Tage Zugang")), "Einmalig nennt 30 Tage Zugang");
const BRUTTO_ZZGL_RE = /brutto\s*·\s*zzgl\.\s*USt/i;
const STALE_PAYMENT_RE = /erst vor der PDF-Erstellung|zahlen erst,\s*wenn Ihre Dokumentation erstellt/i;
ok(BRUTTO_ZZGL_RE.test("58,31 € brutto · zzgl. USt"), "Regex-Wächter erkennt brutto · zzgl. USt");
ok(STALE_PAYMENT_RE.test("Sie zahlen erst, wenn Ihre Dokumentation erstellt wird"), "Regex-Wächter erkennt veralteten Zahlungszeitpunkt");
for (const tier of copy.L3_TIERS) {
  ok(!BRUTTO_ZZGL_RE.test(tier.brutto), `Kachel ${tier.id}: kein Widerspruch brutto · zzgl. USt`);
}
for (const text of strings) {
  ok(!STALE_PAYMENT_RE.test(text), "Startseite ohne veralteten Zahlungszeitpunkt");
}

// 3) Vorauswahl nur Einmalig; Dauerhaft ohne Badge und ohne Satz unter dem Button.
const tiles = read("components/landing-3stufen-pakete.tsx");
ok(tiles.includes('const selected = tier.id === "einmalig";') && (tiles.match(/L3_BADGE_SELECTED/g) ?? []).length === 2, "Vorausgewählt-Badge nur bei Einmalig");
const afterButton = tiles.slice(tiles.indexOf("</CampaignLink>"), tiles.indexOf("</article>"));
ok(!/<p\b/.test(afterButton), "kein Satz unter dem Button der Kacheln (auch nicht bei Dauerhaft)");
ok(tiles.includes('einmalig: "/fragebogen",') && tiles.includes('dauerhaft: "/fragebogen?paket=mitglied",'), "Kachel-Ziele: Einmalig ohne paket=, Dauerhaft mit paket=mitglied");
ok(tiles.split("\n").filter((line) => /paket=/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)).length === 1, "paket= kommt im Code nur bei Dauerhaft vor");
ok(tiles.includes("<SchnellversionKachelCta") && tiles.includes("svEnabled={svEnabled}"), "Schnellversion-Kachel hängt am Flag");
const svBtn = read("components/schnellversion-hero.tsx");
ok(svBtn.includes('href="/schnellversion"') && !svBtn.includes('arm !== "test"') && svBtn.includes("enabled ? <KachelCta"), "Schnellversion-Button mit Flag für alle (50/50-Test beendet), Ziel /schnellversion");
{
  const gate = read("lib/schnellversion-gate.ts");
  ok(!gate.includes("redirect(") && !gate.includes("SV_ARM_COOKIE"), "/schnellversion und /schnellversion/kauf leiten nicht mehr wegen des Arms auf / um");
  const svCheckout = read("app/api/schnellversion/checkout/route.ts");
  ok(!svCheckout.includes("SV_ARM_COOKIE"), "SV-Checkout verlangt keinen Testarm mehr");
  const browser = read("components/schnellversion-browser.ts");
  ok(!browser.includes("syncSvArm") && !browser.includes("writeArmCookie") && browser.includes("clearLegacySvArmCookie"), "Arm-Cookie sv49_arm wird nicht mehr gesetzt (nur Alt-Cookie gelöscht)");
  ok(!/gclid/.test(browser + svBtn + gate), "kein gclid in der Schnellversion-Zuteilung");
}
ok(!svBtn.includes("/start"), "Gate und Ziel der Schnellversion unverändert");

// 4) Hero, Siegel, Aufbau.
const home = read("app/page.tsx");
const l3 = read("components/landing-3stufen.tsx");
ok(home.includes("<Landing3Hero />") && home.includes("<Landing3Pakete") && home.includes("<Landing3Schritte />") && home.includes("<Landing3Trust />"), "Startseite setzt Hero, Kacheln, Schritte und Leiste ein");
ok(l3.indexOf("<HeroStartCtas />") > l3.indexOf("{L3_HERO_LEAD}") && l3.indexOf("<ExpertenSiegel") > l3.indexOf("<HeroStartCtas />"), "Hero: Eyebrow, Lead, Buttons, dann Siegel");
const heroCtas = read("components/hero-start-ctas.tsx");
ok(copy.L3_HERO_START_BUTTON === "Dokumentation kostenlos beginnen" && copy.L3_HERO_AMPEL_BUTTON === "Erst GoBD-Status prüfen", "Hero-Buttons auf Kaufabsicht ausgerichtet");
ok(copy.L3_HERO_MUSTER_LINK === "Muster ansehen" && copy.L3_HERO_TRUST_SUFFIX === "ab 49 € netto · keine Anmeldung zum Start", "Hero-Orientierungszeile: Muster ansehen · ab 49 € netto · keine Anmeldung zum Start");
ok(
  heroCtas.includes('cta="hero_fragebogen" href="/fragebogen"') &&
    heroCtas.includes('cta="hero_ampel" href="/ampel-check"') &&
    heroCtas.includes('cta="hero_muster" href="#muster"') &&
    heroCtas.indexOf('cta="hero_fragebogen"') < heroCtas.indexOf('cta="hero_ampel"') &&
    heroCtas.indexOf('cta="hero_ampel"') < heroCtas.indexOf('cta="hero_muster"'),
  "Hero-Reihenfolge: Dokumentation beginnen (/fragebogen), GoBD-Status prüfen (/ampel-check), Muster-Zeile (#muster)",
);
const seal = read("components/experten-siegel.tsx");
ok(seal.includes("<svg") && !seal.includes("<img") && seal.includes("pathId"), "Siegel ist ein Inline-SVG mit eigener Pfad-Id");
ok(l3.includes('pathId="siegel-hero"') && home.includes('pathId="siegel-buch"'), "Siegel im Hero und am Buch-Cover, Ids unterschiedlich");
ok(!/\bimg\b[^>]*seal|siegel[^>]*\.(png|webp)/i.test(home + l3), "Siegel nicht als Bilddatei");

// 5) Kein neues Tracking, kein Speicher, keine Preis- oder Rechtsseiten angefasst.
const ctaIds = [...(home + tiles + read("components/hero-start-ctas.tsx")).matchAll(/cta="([a-z_]+)"/g)].map((m) => m[1]);
ok(ctaIds.length >= 8 && ctaIds.every((id) => (HOME_CTA_IDS as readonly string[]).includes(id)), "nur bestehende Klick-Ereignisse (" + [...new Set(ctaIds)].join(", ") + ")");
const events = [...svBtn.matchAll(/name: "([a-z_0-9]+)"/g)].map((m) => m[1]);
ok(events.every((name) => ["sv_home_view", "sv_block_view", "sv_click", "fragebogen_start"].includes(name)), "nur bestehende Schnellversion-Ereignisse (" + events.join(", ") + ")");
for (const file of ["components/landing-3stufen.tsx", "components/landing-3stufen-pakete.tsx", "components/experten-siegel.tsx", "components/hero-start-ctas.tsx"]) {
  const src = read(file);
  ok(!/localStorage|sessionStorage|document\.cookie|gclid/.test(src), file + ": kein Speicher, keine Klick-Id");
}

// 6) Kopfzeile: „Anmelden“ ohne Sitzung, „Mein Konto“ mit Sitzung; Seite bleibt statisch (Client-Check).
{
  const konto = read("components/konto-nav-link.tsx");
  const header = read("components/site-header.tsx");
  ok(konto.startsWith('"use client"'), "Konto-Link ist ein kleiner Client-Check");
  ok(/KONTO_NAV_LOGGED_OUT = "Anmelden"/.test(konto) && /KONTO_NAV_LOGGED_IN = "Mein Konto"/.test(konto), "Texte „Anmelden“ und „Mein Konto“ wie im Mockup");
  ok(/useState\(false\)/.test(konto) && konto.includes('loggedIn ? KONTO_NAV_LOGGED_IN : KONTO_NAV_LOGGED_OUT'), "Server und erster Aufruf zeigen „Anmelden“, erst der Client-Check wechselt");
  ok(konto.includes('"/api/auth/session"') && konto.includes('cache: "no-store"') && konto.includes("data?.ok === true"), "Client fragt /api/auth/session (no-store) und liest nur ja/nein");
  ok(!/localStorage|sessionStorage|document\.cookie/.test(konto), "Konto-Link liest kein Cookie und speichert nichts");
  ok(header.includes("kontoNav ? <KontoNavLink />"), "Kopfzeile nutzt den Link nur mit kontoNav");
  const s = read("app/api/auth/session/route.ts");
  ok(s.includes('dynamic = "force-dynamic"') && s.includes("private, no-store") && !s.includes("email }"), "Session-Route: dynamisch, no-store, ohne Adresse in der Antwort");
  const pageSrc = read("app/page.tsx");
  ok(/<SiteHeader\s+kontoNav\b/.test(pageSrc), "Startseite schaltet kontoNav ein");
  ok(!/\bcookies\(\)|\bheaders\(\)|force-dynamic/.test(pageSrc), "Startseite liest weder Cookies noch Header (bleibt statisch)");
}

console.log("check-landing-3stufen ok");
