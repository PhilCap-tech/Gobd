/**
 * P2 Punkt 7: Auf /daten steht, dass der Administrator nicht zu den Mitwirkenden zählt.
 * Statische Prüfung der Quelle, kein Netz.
 *
 *   npm run check:p2-daten-admin
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MITWIRKENDE_KARTE } from "../lib/dauerhaft-karte";

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}
const satz = MITWIRKENDE_KARTE.adminHinweis;
ok(satz === "Der Administrator zählt nicht zu den Mitwirkenden.", "Satz: " + satz);
ok(!/\b(du|dein|deine|dir)\b/i.test(satz) && !/fertig|reicht|garantiert|rechtssicher|GoBD-konform|prüfungssicher|Bestseller|Minute/i.test(satz), "Sie-Form, keine verbotenen Wörter");
const daten = readFileSync("app/account/firma/[id]/daten/page.tsx", "utf8");
const abschnitt = daten.slice(daten.indexOf("data-firma-mitwirkende>"), daten.indexOf("data-firma-mitwirkende-verwalten"));
ok(abschnitt.includes("MITWIRKENDE_KARTE.adminHinweis") && abschnitt.includes("data-mitwirkende-admin-hinweis"), "Satz steht im Bereich Mitwirkende auf /daten");
ok(abschnitt.indexOf("mitwirkende-heading") < abschnitt.indexOf("adminHinweis"), "Satz steht unter der Überschrift „Mitwirkende“");
ok(daten.split('<h2 id="mitwirkende-heading">').length === 2, "weiterhin genau eine Überschrift „Mitwirkende“");
ok(daten.includes('<h2 id="administrator-heading">Administrator</h2>'), "Karte „Administrator“ bleibt");
console.log("check-p2-daten-admin: ok");
