/**
 * Navigation: no "Zurück zur Landing", landing CTAs go to /fragebogen,
 * and ?schritt=/?modul= parse/serialize round-trip.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  FRAGEBOGEN_PATH,
  parseQuestionnaireStepParams,
  serializeQuestionnaireStepParams,
  stepToQuestionnaireParams,
} from "../lib/fragebogen";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
}

const root = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build", "coverage"]);
const SOURCE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css"]);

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

const files = walk(root).filter((file) => !file.endsWith(`${path.sep}scripts${path.sep}check-navigation.ts`));

const landingHits: string[] = [];
const checkoutHits: string[] = [];
const landingFiles = new Set([
  path.join(root, "app/page.tsx"),
  path.join(root, "components/hero-start-ctas.tsx"),
  path.join(root, "components/site-header.tsx"),
  path.join(root, "components/schnellversion-shell.tsx"),
  path.join(root, "components/schnellversion-hero.tsx"),
]);

for (const file of files) {
  const text = readFileSync(file, "utf8");
  const rel = path.relative(root, file);
  if (text.includes("Zurück zur Landing")) landingHits.push(rel);
  if (landingFiles.has(file)) {
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      if (!/href=["']\/checkout|ctaHref\s*=\s*["']\/checkout/.test(line)) return;
      if (line.includes("entity_id") || /partner/i.test(line)) return;
      checkoutHits.push(`${rel}:${index + 1}:${line.trim()}`);
    });
  }
}

ok(landingHits.length === 0, `no "Zurück zur Landing" remains (${landingHits.join(", ")})`);
ok(checkoutHits.length === 0, `no landing CTA still points to /checkout (${checkoutHits.join("; ")})`);

const header = readFileSync(path.join(root, "components/site-header.tsx"), "utf8");
ok(header.includes("SiteBreadcrumb") && header.includes("crumbs"), "the header can render a breadcrumb");
ok(header.includes("FRAGEBOGEN_PATH") && header.includes("ctaHref = FRAGEBOGEN_PATH"), "the header CTA defaults to /fragebogen");
ok(!header.includes("history.back"), "the header does not use history.back");

const home = readFileSync(path.join(root, "app/page.tsx"), "utf8");
const homeTiles = readFileSync(path.join(root, "components/landing-3stufen-pakete.tsx"), "utf8");
ok((home.match(/href="\/fragebogen"/g) ?? []).length >= 3, "homepage start CTAs point to /fragebogen");
ok(homeTiles.includes('einmalig: "/fragebogen"') && homeTiles.includes('dauerhaft: "/fragebogen?paket=mitglied"'), "package tiles point to /fragebogen");
ok(!/ctaHref="\/checkout"/.test(home), "the homepage header CTA is not /checkout");

const roundTrips: Array<{ search: string; next: { schritt: string; modul: string }; path?: string }> = [
  { search: "", next: { schritt: "step-BC", modul: "" } },
  { search: "entity_id=ent-1", next: { schritt: "step-M08", modul: "m08" } },
  { search: "?schritt=step-BC", next: { schritt: "step-A01", modul: "" } },
  { search: "schritt=old&modul=m01&keep=1", next: { schritt: "step-M02", modul: "m02" } },
  { search: "gast=1", next: { schritt: "step-M01", modul: "m01" } },
  { search: "gast=1&schritt=step-BC", next: { schritt: "step-M01", modul: "m01" } },
];

for (const item of roundTrips) {
  const href = serializeQuestionnaireStepParams(item.search, item.next, item.path ?? FRAGEBOGEN_PATH);
  const parsed = parseQuestionnaireStepParams(href);
  ok(parsed.schritt === item.next.schritt && parsed.modul === item.next.modul, `round-trip ${href}`);
  ok(href.startsWith(item.path ?? FRAGEBOGEN_PATH), `href stays on ${item.path ?? FRAGEBOGEN_PATH}: ${href}`);
  if (item.search.includes("entity_id=ent-1")) ok(href.includes("entity_id=ent-1"), "entity_id is kept");
  if (item.search.includes("keep=1")) ok(href.includes("keep=1"), "other query params are kept");
  if (item.search.includes("gast=1")) {
    ok(href.includes("gast=1"), `gast=1 is kept with schritt/modul: ${href}`);
    ok(href.includes("schritt=") && href.includes("modul="), `schritt and modul coexist with gast: ${href}`);
  }
}

ok(parseQuestionnaireStepParams("?schritt=../x&modul=nope").schritt === "", "invalid schritt is dropped");
ok(parseQuestionnaireStepParams("?schritt=../x&modul=nope").modul === "", "invalid modul is dropped");
ok(parseQuestionnaireStepParams("?schritt=step-BC;drop&modul=m3").schritt === "", "malformed schritt is dropped");
ok(parseQuestionnaireStepParams("schritt=step-MO&modul=m08").modul === "m08", "valid modul is kept");
ok(serializeQuestionnaireStepParams("schritt=step-BC&modul=m08", { schritt: "", modul: "" }) === FRAGEBOGEN_PATH, "empty params drop the query");
ok(
  serializeQuestionnaireStepParams("gast=1&schritt=step-BC", { schritt: "", modul: "" }) === `${FRAGEBOGEN_PATH}?gast=1`,
  "clearing schritt/modul keeps gast=1",
);

const fromStep = stepToQuestionnaireParams("step-M08");
ok(fromStep.schritt === "step-M08" && fromStep.modul === "m08", "step-M08 serializes to modul m08");
ok(stepToQuestionnaireParams("step-BC").modul === "", "non-module steps have no modul");
ok(stepToQuestionnaireParams("not-a-step").schritt === "", "invalid step ids are dropped");

const intake = readFileSync(path.join(root, "app/intake/intake-form.tsx"), "utf8");
ok(intake.includes("router.push(href, { scroll: false })"), "the questionnaire writes steps with router.push");
ok(intake.includes("parseQuestionnaireStepParams"), "the questionnaire restores the step from the URL");
ok(intake.includes("goToStep") && intake.includes("goBackStep"), "forward and back update the step URL");
ok(intake.includes("guestFlowLoginNext") && intake.includes("guestQuestionnaireLoginNext"), "guest login next keeps schritt/modul and sets gast=1");

const guest = readFileSync(path.join(root, "app/fragebogen/page.tsx"), "utf8");
ok(guest.includes("<BasisAngabenForm") && !guest.includes("initialStepId={initialStepId}"), "the guest start shows the single base page (Philip 17.12. 11:26); schritt from the URL no longer applies");
ok(!guest.includes("focusModulId={focusModulId}"), "the single base page has no module focus (Philip 17.12. 11:26)");
ok(guest.includes("GuestElsewhereHint") && guest.includes('params.gast'), "the guest-elsewhere hint still reads ?gast=1");

console.log("check-navigation: ok");
