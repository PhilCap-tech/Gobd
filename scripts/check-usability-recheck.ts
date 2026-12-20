/**
 * Usability-Punkte aus dem Tester-Recheck (14.12.2026):
 * /daten Mitwirkende (eine Überschrift, „Noch keine aktive Person“ nur ohne Person),
 * Kopfzeile der Paketseite, Tippflächen 44 px, Text der offenen Punkte mit Pluralformen,
 * „Weiter zur Paketwahl“ ohne Hydrations-Sperre.
 * Statische Prüfung der Quellen, kein Netz.
 *
 *   npm run check:usability-recheck
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openItemsHeading } from "../lib/intake-offene-punkte";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}
const read = (f: string) => readFileSync(f, "utf8");
const count = (text: string, needle: string) => text.split(needle).length - 1;

// 1) /daten: Mitwirkende
{
  const daten = read("app/account/firma/[id]/daten/page.tsx");
  const panel = read("app/account/firma/mitwirkende-panel.tsx");
  ok(daten.includes("ohneUeberschrift") && panel.includes("ohneUeberschrift"), "Panel unter /daten ohne zweite Überschrift");
  ok(panel.includes('{ohneUeberschrift ? null : <h2 id="mitwirkende-heading">Mitwirkende</h2>}'), "Panel: Überschrift nur ohne ohneUeberschrift");
  ok(count(daten, '<h2 id="mitwirkende-heading">') === 1, "Datenseite: genau eine Überschrift „Mitwirkende“ mit dem Anker #mitwirkende-heading");
  ok(!daten.includes("Für diese Firma sind noch keine weiteren Personen eingetragen."), "Datenseite: kein zweiter Leer-Hinweis über der Liste");
  ok(panel.includes('invited.length === 0 ? <p className="hint">Noch keine aktive Person.</p> : null'), "„Noch keine aktive Person.“ nur ohne aktive Person und ohne offene Einladung");
  ok(daten.includes('<h2 id="administrator-heading">Administrator</h2>'), "Administrator bleibt eigene Karte (Inhaber:in ist keine Mitwirkende)");
  ok(!read("app/account/firma/[id]/page.tsx").includes("ohneUeberschrift"), "Bisherige Firmenseite behält die Überschrift im Panel");
}

// 2) Kopfzeile Paketseite
{
  const paket = read("app/fragebogen/paket/page.tsx");
  ok(!paket.includes("Zurück zum Fragebogen"), "Paketseite: alter langer Rückweg-Text entfernt");
  ok(count(paket, 'backLabel="← Zum Fragebogen"') === 2, "Paketseite: „← Zum Fragebogen“ in beiden Kopfzeilen");
}

// 3) Tippflächen 44 px
{
  const css = read("app/globals.css");
  const start = css.indexOf("/* Usability-Recheck 14.12.2026: Tippflächen");
  ok(start > 0, "CSS-Block für Tippflächen vorhanden");
  const block = css.slice(start);
  ok(block.includes("@media (max-width: 640px)"), "Tippflächen-Regeln gelten auf Mobil");
  for (const sel of ["[data-zurueck-uebersicht]", "[data-modul-footer]", ".modul-seiten .btn", ".chip", ".dash-chip", ".teil-chip"]) {
    ok(block.includes(sel), "Tippfläche 44 px: " + sel);
  }
  ok(count(block, "min-height: 44px") >= 4 && count(block, "min-width: 44px") >= 4, "mindestens 44 px hoch und breit");
  ok(read("app/intake/intake-form.tsx").includes("data-zurueck-uebersicht"), "Link „Zurück zur Übersicht“ trägt das Merkmal");
}

// 4) Offene Punkte: keine Sperre, Pluralformen
{
  ok(openItemsHeading(0) === "Keine offenen Punkte", "0: „Keine offenen Punkte“");
  ok(openItemsHeading(1) === "1 Punkt ist noch offen – Sie können diesen auch später ergänzen.", "1: Singular");
  ok(openItemsHeading(228) === "228 Punkte sind noch offen – Sie können diese auch später ergänzen.", "228: Plural");
  ok(openItemsHeading(2).startsWith("2 Punkte sind noch offen"), "2: Plural");
  const banned = /\b(fertig|reicht|garantiert|Garantie|rechtssicher|GoBD-konform|prüfungssicher|Bestseller|Minute|Minuten|Sekunde|Sekunden|sofort)\b|(\bdu\b|\bdich\b|\bdein\b)/i;
  for (const n of [0, 1, 2, 228]) ok(!banned.test(openItemsHeading(n)), "keine verbotenen Wörter, kein Zeitversprechen, Sie-Form: " + n);
}

// 5) „Weiter zur Paketwahl“
{
  const form = read("app/intake/intake-form.tsx");
  const at = form.indexOf("{step === INTAKE_STEPS.length && (\n            <button");
  ok(at > 0, "Absende-Knopf im letzten Schritt gefunden");
  const btn = form.slice(at, at + 900);
  ok(btn.includes("? einstiegWeiterLabel"), "Knopf der Abschlussseite im unbezahlten Weg: GB-75-Knopftexte (einstiegWeiterLabel)");
  ok(btn.includes("disabled={pending || Boolean(offeneVorschlaege)}"), "Knopf nur bei laufendem Speichern oder offenen Vorschlägen gesperrt, nicht bis zur Hydration");
  ok(!/suppressHydrationWarning|typeof window/.test(btn), "keine Hydrations-Sonderbehandlung am Knopf");
  ok(form.includes("prepayHref}?") || form.includes("window.location.href = new URL("), "Weiterleitung zur Paketwahl unverändert nach bestätigtem Speichern");
}

// Unverändert: Checkbox der Paketseite
{
  ok(read("app/checkout/checkout-form.tsx").includes("Ich bestelle als Unternehmer"), "Checkbox „Ich bestelle als Unternehmer“ unverändert vorhanden");
}
console.log("check-usability-recheck: alles ok");
