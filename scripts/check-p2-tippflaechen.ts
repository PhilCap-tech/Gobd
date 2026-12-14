/**
 * P2 Punkt 2: Tippflächen auf Mobil mindestens 44 px (Kopfzeile „Konto“, Buttons, Selects, Fußlinks).
 * Statische Prüfung der Quellen, kein Netz. Der Stripe-Button „Kostenpflichtig abonnieren“ liegt
 * auf der Stripe-Seite und steht nicht im Repo; dieser Check stellt sicher, dass es dazu keinen Eintrag gibt.
 *
 *   npm run check:p2-tippflaechen
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}
const css = readFileSync("app/globals.css", "utf8");
const start = css.indexOf("/* P2 (14.12.2026): Tippflächen");
ok(start > 0, "P2-Block für Tippflächen vorhanden");
const block = css.slice(start);
ok(block.startsWith("/* P2") && block.includes("@media (max-width: 640px)"), "Regeln gelten nur auf Mobil (max-width 640px)");
const rules = [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim(), body: m[2] }));
const find = (needle: string) => rules.find((rule) => rule.selector.includes(needle));
const has44 = (rule: { body: string } | undefined) => Boolean(rule && /min-height:\s*44px/.test(rule.body));

ok(has44(find(".btn:not(.linkish)")), "Buttons und Button-Links (.btn): 44 px hoch");
ok(/inline-flex/.test(find(".btn:not(.linkish)")!.body) && /align-items:\s*center/.test(find(".btn:not(.linkish)")!.body), "Buttons zentrieren den Text bei 44 px");
ok(has44(rules.find((rule) => rule.selector === "select")), "Selects: 44 px hoch");
const header = find(".site-header .nav a:not(.hide-sm)");
ok(has44(header) && /min-width:\s*44px/.test(header!.body), "Kopfzeile: „Konto“ und Logo mindestens 44 × 44 px");
ok(find(".site-header .logo") === header, "Logo und „Konto“ teilen die Regel");
ok(has44(find(".site-menu-btn")), "Menü-Knopf: 44 px");
const footer = find(".site-footer .footer-links a");
ok(has44(footer), "Fußlinks: 44 px hoch");
for (const selector of [".site-footer .footer-branchen a", ".site-footer .footer-text-btn", ".site-footer .footer-branchen summary"]) {
  ok(footer!.selector.includes(selector), "Fuß: " + selector);
}
ok(!/\.btn\s*\{/.test(block.replace(/\.btn:not\(\.linkish\)\s*\{/, "")), "kein pauschales .btn ohne Ausnahme für Textlinks");
const earlier = css.slice(0, start);
ok(earlier.includes("[data-zurueck-uebersicht]") && earlier.includes(".modul-seiten .btn"), "Regeln aus #457 bleiben bestehen");
const grep = spawnSync("git", ["grep", "-n", "-i", "kostenpflichtig abonnieren", "--", "app", "components", "lib", "content"], { encoding: "utf8" });
ok(grep.status === 1, "kein Eintrag „Kostenpflichtig abonnieren“ im Repo, nichts davon angefasst");

// Elemente, die in der Prüfseite und im Dashboard vorkommen, tragen .btn (also die 44-px-Regel).
const intake = readFileSync("app/intake/intake-form.tsx", "utf8");
ok((intake.match(/className="btn( ghost)?"/g) ?? []).length >= 4, "Prüfseite: Zurück, Weiter, Absenden sind .btn");
const dash = readFileSync("components/account-modul-liste.tsx", "utf8");
ok(dash.includes('"btn ghost btn-sm btn-spaeter" : "btn ghost btn-sm"'), "Dashboard-Aktionen sind .btn");
const hinweis = readFileSync("components/modul-ruht-hinweis.tsx", "utf8");
ok(hinweis.includes('className="btn"'), "„Im Tool beschreiben“ ist .btn");
// P2-Zusatz: „Jetzt bestellen“ (39 px) sowie Bestätigen und „Rückgängig“ bei „Nicht relevant“ (30 px).
const checkout = readFileSync("app/checkout/checkout-form.tsx", "utf8");
ok(/<button className="btn" type="submit"[^>]*>\s*\{pending/.test(checkout) && checkout.includes('? "Jetzt bestellen"'), "„Jetzt bestellen“ ist ein .btn (44 px)");
const nr = readFileSync("components/nicht-relevant-aktion.tsx", "utf8");
const nrButtons = nr.split("<button").slice(1).map((part) => part.slice(0, part.indexOf("</button>")));
ok(nrButtons.length >= 4 && nrButtons.every((part) => /className="btn( ghost)? btn-sm"/.test(part)), "Nicht relevant: alle Knöpfe (Öffnen, Bestätigen, Rückgängig, Abbrechen) sind .btn und damit 44 px");
const cssAll = readFileSync("app/globals.css", "utf8");
ok(!/\.btn\.btn-sm\s*\{[^}]*min-height/.test(cssAll) && !/\.dash-nr-act[^{]*\.btn[^{]*\{[^}]*(min-)?height:\s*[0-9]{1,2}px/.test(cssAll), "keine spätere Regel setzt .btn-sm wieder niedriger");
console.log("check-p2-tippflaechen: ok");
