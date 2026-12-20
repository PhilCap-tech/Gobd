/**
 * Ampel ohne E-Mail (Flag AMPEL_NO_EMAIL_ENABLED, Preview-Override ?ampel_v2=1).
 * - Override wirkt nie in Production.
 * - Flag aus: bisheriger Ablauf unverändert (Dateien gepinnt, Seite rendert AmpelCheck).
 * - Flag an: kein `?a=` in der URL, gclid/utm bleiben erhalten, neue Schritte nur im Flag-Pfad.
 * Usage: npx tsx scripts/check-ampel-v2.ts
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  ampelNoEmailEnvEnabled,
  ampelV2OverrideAllowed,
  isAmpelNoEmailEnabled,
  stripAnswerCodeFromSearch,
} from "@/lib/ampel-v2-flag";
import { AMPEL_STEP_EVENTS, parseAmpelStepBody } from "@/lib/ampel-step-event";
import {
  AMPEL_V2_COPY,
  AMPEL_V2_PLACEHOLDER,
  AMPEL_V2_PRODUCT_OFFER,
  AMPEL_V2_SHORT_LABELS,
  ampelV2Einordnung,
  ampelV2NeinHeading,
  ampelV2SentText,
} from "@/lib/ampel-v2-copy";
import { isPricingV2 } from "@/lib/pricing-model";
import { deliverAmpelResult } from "@/lib/ampel-result-send";
import { campaignTargetHref } from "@/lib/campaign-params";
import { AMPEL_CTA, AMPEL_QUESTIONS } from "@/lib/ampel-questions";
import { replaceCheckSearch } from "@/lib/campaign-params";

const read = (path: string) => readFileSync(path, "utf8");
const sha = (path: string) => createHash("sha256").update(read(path)).digest("hex");

// --- Flag + override -------------------------------------------------------
const on = { ampel_v2: "1" };
assert.equal(isAmpelNoEmailEnabled(undefined, {}), false, "unset env means OFF");
assert.equal(isAmpelNoEmailEnabled(undefined, { AMPEL_NO_EMAIL_ENABLED: "" }), false);
assert.equal(isAmpelNoEmailEnabled(undefined, { AMPEL_NO_EMAIL_ENABLED: "0" }), false);
assert.equal(isAmpelNoEmailEnabled(undefined, { AMPEL_NO_EMAIL_ENABLED: "yes" }), false);
assert.equal(ampelNoEmailEnvEnabled({ AMPEL_NO_EMAIL_ENABLED: "true" }), true);
assert.equal(isAmpelNoEmailEnabled(undefined, { AMPEL_NO_EMAIL_ENABLED: "1", VERCEL_ENV: "production" }), true);

// Production: the override must never work, whatever the query looks like.
const prod = { VERCEL_ENV: "production" };
assert.equal(ampelV2OverrideAllowed(prod), false, "override not allowed in production");
for (const query of [on, { ampel_v2: ["1"] }, { ampel_v2: "true" }, { ampel_v2: "1", a: "x" }]) {
  assert.equal(isAmpelNoEmailEnabled(query, prod), false, `production ignores ${JSON.stringify(query)}`);
  assert.equal(isAmpelNoEmailEnabled(query, { ...prod, AMPEL_NO_EMAIL_ENABLED: "0" }), false);
}
// Preview / local: only the exact value 1.
assert.equal(isAmpelNoEmailEnabled(on, { VERCEL_ENV: "preview" }), true);
assert.equal(isAmpelNoEmailEnabled({ ampel_v2: ["1", "0"] }, { VERCEL_ENV: "preview" }), true);
assert.equal(isAmpelNoEmailEnabled({ ampel_v2: "0" }, { VERCEL_ENV: "preview" }), false);
assert.equal(isAmpelNoEmailEnabled({}, { VERCEL_ENV: "preview" }), false);
assert.equal(isAmpelNoEmailEnabled(on, {}), true, "local dev may use the override");

// The page must not read search params in production and must pick the old flow when OFF.
const page = read("app/ampel-check/page.tsx");
assert.match(page, /const query = ampelV2OverrideAllowed\(\) \? await searchParams : undefined;/);
assert.match(page, /noEmail \? <AmpelCheckV2 ctaPrice=\{AMPEL_CTA\.price\} pricingV3=\{isPricingV2\(\)\} \/> : <AmpelCheck ctaPrice=\{AMPEL_CTA\.price\} \/>/);
assert.doesNotMatch(page, /"ampel_v2"/, "page leaves the override to lib/ampel-v2-flag");

// --- Flag OFF: unchanged ---------------------------------------------------
// Pinned so the flag-off flow stays byte-for-byte as before. Update only on purpose.
const PINNED: Record<string, string> = {
  "app/ampel-check/ampel-check.tsx": "df6f146e31ee1ff68c737956f4480a8f700224bdaea27495ff6ab1ad4c5a0037",
  "components/ampel-result.tsx": "1372e43d2a7cb9261030da64c65dfcd777e509d07eeafc4fba2b9b89560b0afc",
};
for (const [path, hash] of Object.entries(PINNED)) {
  assert.equal(sha(path), hash, `${path} changed: flag-off flow must stay unchanged`);
}

// --- Events only on the flag-on path ----------------------------------------
const NEW_EVENTS = [
  "ampel_result_view",
  "ampel_report_offer_view",
  "ampel_report_submit",
  "ampel_report_sent",
  "ampel_product_click",
] as const;
const v1 = read("app/ampel-check/ampel-check.tsx");
const v2 = read("app/ampel-check/ampel-check-v2.tsx");
for (const event of NEW_EVENTS) {
  assert.ok((AMPEL_STEP_EVENTS as readonly string[]).includes(event), `${event} is whitelisted`);
  assert.ok(!v1.includes(event), `${event} must not be sent by the flag-off flow`);
}
for (const event of ["ampel_result_view", "ampel_report_offer_view", "ampel_report_submit", "ampel_product_click"]) {
  assert.ok(v2.includes(`event: "${event}"`), `flag-on flow sends ${event}`);
}
assert.ok(v2.includes("noteAmpelReportSent("), "flag-on flow sends ampel_report_sent");
assert.ok(!v2.includes("noteAmpelSubmitResult") && !v2.includes("ampel_submit_click") && !v2.includes("sendAmpelEmailView"));
for (const component of ["components/ampel-result.tsx", "components/campaign-link.tsx", "components/consent-banner.tsx"]) {
  const text = read(component);
  for (const event of NEW_EVENTS) assert.ok(!text.includes(event), `${component} must not send ${event}`);
}
// Server whitelist: plain events take no extra fields; submit/sent take valid/status only.
assert.ok(parseAmpelStepBody({ event: "ampel_result_view" }));
assert.equal(parseAmpelStepBody({ event: "ampel_result_view", n: 1 }), null);
assert.equal(parseAmpelStepBody({ event: "ampel_product_click", email: "x@y.de" }), null);
assert.equal(parseAmpelStepBody({ event: "ampel_report_submit", valid: true })?.valid, "true");
assert.equal(parseAmpelStepBody({ event: "ampel_report_submit" }), null);
assert.equal(parseAmpelStepBody({ event: "ampel_report_sent", status: "pending_ok" })?.status, "pending_ok");
assert.equal(parseAmpelStepBody({ event: "ampel_report_sent", status: "200" }), null);

// No new tracking / Ads conversion / storage on the flag-on path.
for (const forbidden of [
  "gtag(",
  "fbq",
  "trackLeadSubmit",
  "conversion",
  "sessionStorage",
  "localStorage",
  "document.cookie",
  "router.replace",
  "router.push",
  "replaceCheckSearch",
  "pushState",
]) {
  assert.ok(!v2.includes(forbidden), `ampel-check-v2.tsx must not use ${forbidden}`);
}

// --- No ?a= in the URL with the flag on -----------------------------------
assert.ok(!/\ba:\s*code\b/.test(v2) && !v2.includes("encodeAmpelAnswers(next)) {"), "answer code is never written to the URL");
assert.ok(!/[?&]a=/.test(v2), "no literal ?a= in the flag-on flow");
assert.ok(!v2.includes('searchParams.get("a")'), "flag-on flow does not read answers from the URL");
assert.equal(stripAnswerCodeFromSearch("?gclid=G1&a=abc&utm_source=g&utm_campaign=c"), "?gclid=G1&utm_source=g&utm_campaign=c");
assert.equal(stripAnswerCodeFromSearch("?a=abc"), "");
assert.equal(stripAnswerCodeFromSearch("?gclid=G1"), null, "nothing to strip leaves the URL as is");

// --- gclid / utm carried --------------------------------------------------
// The flag-on flow never rewrites the URL (only the a= strip above), so gclid/gbraid/wbraid/utm_*
// stay in window.location.search for: questions, result, offer, submit (submitVariantFields as
// today) and product click (CampaignLink, consent-gated as today).
assert.ok(v2.includes("...submitVariantFields(window.location.search)"), "submit uses today's field helper");
assert.ok(v2.includes("<AmpelCta price={ctaPrice} />"), "product click uses today's CampaignLink CTA");
assert.equal(
  (v2.match(/history\.replaceState/g) ?? []).length,
  1,
  "only one address-bar write (the a= strip)",
);
// Same campaign keep-list as today, documented by the existing helper.
const kept = new URLSearchParams(
  replaceCheckSearch(new URLSearchParams("gclid=G1&utm_source=g&utm_medium=cpc&wbraid=W&a=abc"), { a: "" }),
);
assert.equal(kept.get("gclid"), "G1");
assert.equal(kept.get("utm_medium"), "cpc");
assert.equal(kept.has("a"), false);
// gclid is never sent to the server by the flag-on submit.
assert.ok(!/gclid|gbraid|wbraid/.test(v2.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), "no click id handling in v2 code");

// --- Copy: Growth content 1:1, remaining placeholders, two approved strings -----
assert.equal(AMPEL_V2_COPY.offerHeading, "Ihr ausführlicher Ampel-Bericht als PDF");
assert.equal(AMPEL_V2_COPY.offerButton, "Bericht per E-Mail erhalten");
assert.equal(AMPEL_V2_COPY.h1, "GoBD-Ampel: Ihre Ersteinschätzung zur Verfahrensdokumentation");
assert.equal(AMPEL_V2_COPY.title, "GoBD-Ampel: kostenlose Ersteinschätzung in 10 Fragen");
assert.equal(Object.keys(AMPEL_V2_SHORT_LABELS).length, 10);
for (const question of AMPEL_QUESTIONS) assert.ok(AMPEL_V2_SHORT_LABELS[question.id], `short label for ${question.id}`);
assert.match(ampelV2Einordnung("gelb", ["iks"]), /Bei 1 Frage haben/);
assert.match(ampelV2Einordnung("gelb", ["iks", "scannen"]), /Bei 2 Fragen haben/);
assert.match(ampelV2Einordnung("rot", ["kasse_tse"]), /Deshalb zeigt die Ampel Rot/);
assert.match(ampelV2Einordnung("rot", ["iks"]), /Die drei Grundlagen sind nach Ihren Angaben vorhanden/);
assert.ok(!ampelV2Einordnung("rot", ["kasse_tse"]).includes("häufig"), "E13");
assert.ok(AMPEL_V2_COPY.shareMessage.includes("(keine Steuer- oder Rechtsberatung durch den Anbieter des Tools)"), "E14");
// Ads conversion: flag-on only, only inside the accepted-send branch, never in the flag-off flow.
assert.ok(!v1.includes("trackAmpelReportConversion"), "flag-off flow sends no Ads conversion");
assert.ok(/if \(leadAccepted\) \{\n\s+trackAmpelCheckSubmit\(\);\n(?:\s+\/\/.*\n)?\s+trackAmpelReportConversion\(/.test(v2), "Ads conversion only after an accepted send");
assert.equal((v2.match(/trackAmpelReportConversion\(/g) ?? []).length, 1);
assert.ok(v2.includes('flow: "bericht"'), "flag-on submit asks for consent version 2026-10-30");
// Growth texts 30.10.2026 (ampel-pr305-platzhalter): no placeholder left anywhere in the flag path.
const copySrc = read("lib/ampel-v2-copy.ts");
for (const [name, src] of [["copy", copySrc.replace(/export const AMPEL_V2_PLACEHOLDER = .*\n/, "")], ["v2", v2], ["page", page]] as const) {
  assert.ok(!src.includes("PLATZHALTER"), `${name}: no PLATZHALTER left`);
}
assert.ok(!JSON.stringify({ AMPEL_V2_COPY, AMPEL_V2_PRODUCT_OFFER }).includes(AMPEL_V2_PLACEHOLDER), "no placeholder in exported copy");
assert.equal(ampelV2NeinHeading(1), "Hier setzen Sie am besten an: 1 Thema mit „Nein“");
assert.equal(ampelV2NeinHeading(3), "Hier setzen Sie am besten an: 3 Themen mit „Nein“");
assert.equal(AMPEL_V2_COPY.neinNone, "Sie haben keine Frage mit „Nein“ beantwortet.");
assert.equal(AMPEL_V2_COPY.offerBullets.length, 4);
assert.equal(AMPEL_V2_COPY.sentHeading, "Ihr Bericht ist unterwegs");
assert.ok(ampelV2SentText("a@b.de").includes(" an a@b.de gesendet."));
assert.ok(/\{marketing \? <p>\{AMPEL_V2_COPY\.sentMarketing\}<\/p> : null\}/.test(v2), "marketing addition only with checkbox");
// Price guard: 99 € only in the 2a block, which renders only with pricingV3 (= isPricingV2() on the server).
const copyNo2a = JSON.stringify(AMPEL_V2_COPY);
assert.ok(!copyNo2a.includes("99"), "no 99 € outside the 2a product offer");
assert.ok(AMPEL_V2_PRODUCT_OFFER.headline.includes("99 €"));
assert.ok(!v2.includes("99 €"), "no hard-coded price in v2 component");
assert.equal((v2.match(/<AmpelProductOffer \/>/g) ?? []).length, 1, "2a rendered at exactly one place");
assert.ok(v2.includes("{pricingV3 ? <AmpelProductOffer /> : <AmpelCta price={ctaPrice} />}"), "2a only with pricingV3");
assert.ok(v2.includes("pricingV3 = false"), "pricingV3 defaults to off");
assert.ok(page.includes("pricingV3={isPricingV2()}"), "page derives pricingV3 from the pricing model");
{
  const saved = process.env.PRICING_MODEL;
  for (const value of [undefined, "", "legacy", "v1", "V4"]) {
    if (value === undefined) delete process.env.PRICING_MODEL;
    else process.env.PRICING_MODEL = value;
    assert.equal(isPricingV2(), false, `PRICING_MODEL=${value} hides the 99 € offer`);
  }
  process.env.PRICING_MODEL = "v3";
  assert.equal(isPricingV2(), true, "PRICING_MODEL=v3 shows the 99 € offer");
  if (saved === undefined) delete process.env.PRICING_MODEL;
  else process.env.PRICING_MODEL = saved;
}
// Title/meta switch only with the flag: v1 metadata object stays the old one.
assert.match(page, /const metadataV1: Metadata = \{\n  title: \{ absolute: AMPEL_TITLE \},\n  description: AMPEL_INTRO,/);
assert.match(page, /if \(!isAmpelNoEmailEnabled\(query\)\) return metadataV1;/);

// #305 Tester-FAIL A: „unterwegs“ only after a confirmed send; stub is never a send in the flag path.
assert.equal((v2.match(/showResult\(/g) ?? []).length, 1, "only one unconditional showResult (inline mailed=true)");
assert.ok(v2.includes("(leadAccepted ? showResult : showError)("), "/senden result shows unterwegs only when accepted");
assert.ok(v2.includes("sendFailed ? AMPEL_V2_COPY.offerRetry"), "retry label after a failed send");
assert.equal(AMPEL_V2_COPY.offerRetry, "Erneut versuchen");
void (async () => {
  const stubbed = await deliverAmpelResult(
    "t@example.com",
    {},
    "JJJJJJJJJJ",
    { email: "t@example.com", answers: "JJJJJJJJJJ", ref: "", marketing: false, honeypot: "", ip: "1.2.3.4", flow: "bericht" },
    { mail: async () => ({ stub: true, sent: false }) },
  );
  assert.equal("mailed" in stubbed && stubbed.mailed, false, "stub mail is not reported as sent in the bericht flow");
  console.log("check-ampel-v2: stub ok");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
const sendSrc = read("lib/ampel-result-send.ts");
assert.ok(sendSrc.includes('deps.handoff && input.flow === "bericht" && trace.kind === "failopen"'), "fail-open still hands off to /senden");
// Tester-FAIL B: product CTA keeps gclid/utm via CampaignLink, consent-gated like every CTA on the site.
assert.ok(/<CampaignLink className="btn" href="\/fragebogen">\s*\{AMPEL_V2_PRODUCT_OFFER\.button\}/.test(v2), "2a CTA uses CampaignLink");
assert.ok(read("components/ampel-result.tsx").includes('<CampaignLink className="btn" href="/fragebogen">'), "fallback CTA uses CampaignLink");
assert.equal(campaignTargetHref("/checkout", "?ampel_v2=1&gclid=TEST&utm_source=t", true), "/checkout?gclid=TEST&utm_source=t");
assert.equal(campaignTargetHref("/checkout", "?ampel_v2=1&gclid=TEST&utm_source=t", false), "/checkout", "no params without marketing consent");

// Conversion Woche 1: direkter Produkt-CTA nach dem Ergebnis ohne E-Mail-Gate.
assert.equal(AMPEL_V2_PRODUCT_OFFER.button, "Diese Bereiche jetzt dokumentieren");
assert.equal(AMPEL_CTA.button, "Diese Bereiche jetzt dokumentieren");
const resultIdx = v2.indexOf("<AmpelResultNoEmail answers={answers} />");
const offerCtaIdx = v2.indexOf("{pricingV3 ? <AmpelProductOffer /> : <AmpelCta price={ctaPrice} />}");
const mailFormIdx = v2.indexOf("ampel-report-offer");
assert.ok(resultIdx > 0 && offerCtaIdx > resultIdx && mailFormIdx > offerCtaIdx, "Produkt-CTA erscheint direkt unter der Auswertung, vor dem optionalen E-Mail-Bericht (kein E-Mail-Gate)");

console.log("check-ampel-v2: ok");
