/**
 * Offline guard for Live-Test Paket C (PDF quality, Anhang C, consistent Web vs. PDF open points,
 * and unconfirmed-value status distinction).
 * Usage: npx tsx scripts/check-paket-c-pdf.ts
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { antwortenMitBasis } from "@/lib/basis-angaben";
import { generatePdf } from "@/lib/delivery";
import { renderDeliveryDocument } from "@/lib/delivery-templates";
import { setCatalogStatus, setCatalogValue } from "@/lib/intake-catalog";
import { reviewOpenItems } from "@/lib/intake-offene-punkte";
import { ensureGesamt } from "@/lib/module/status";
import { evaluateOpenPoints } from "@/lib/open-points";
import { emptyAnswers, type IntakeAnswers } from "@/lib/types";

const identity = {
  email: "qa-paket-c@example.de",
  company: "Musterbetrieb Nord GmbH & Co. KG — Beratung und Dienstleistungen",
  stripeSessionId: "cs_test_paket_c",
  stripeCustomerId: "cus_test_paket_c",
  stub: true,
};

function buildIncompleteDraft(): IntakeAnswers {
  let answers = ensureGesamt(emptyAnswers());
  answers = antwortenMitBasis(answers, {
    company: identity.company,
    rechtsform: "GmbH & Co. KG",
    street: "Große Bleichen 21",
    zip: "20354",
    city: "Hamburg",
    branchen: ["Dienstleistung", "Handel", "Beratung"],
    branchenFreitext: "",
    mitarbeitende: "2–5",
    email: identity.email,
    buchhaltungssoftware: "",
    kasse: "auto",
    belegweg: "",
  });
  // Select lexoffice without confirming status (live-test bug reproduction)
  answers = setCatalogValue(answers, "B01", "systeme", [
    { name: "lexoffice", funktion: "Buchhaltung", typ: "fibu" },
  ]);
  return answers;
}

function assertGaplessOp(body: string, expected: number, label: string) {
  const ids = [...body.matchAll(/^\| OP-(\d+) \|/gm)].map((m) => Number(m[1]));
  assert.equal(ids.length, expected, `${label}: Anhang A prints ${ids.length} OP rows, expected ${expected}`);
  ids.forEach((n, i) => assert.equal(n, i + 1, `${label}: OP numbering gap at row ${i + 1} (OP-${n})`));
}

async function main() {
  const answers = buildIncompleteDraft();

  // 1) Web vs. PDF open-points consistency
  const webOpen = reviewOpenItems(answers);
  const pdfOpen = evaluateOpenPoints({ answers, identity });
  const pdfFragebogen = pdfOpen.filter((point) => point.source === "fragebogen");
  const pdfHinweise = pdfOpen.filter((point) => point.source !== "fragebogen");

  assert.ok(webOpen.length > 100, `expected >100 open items on incomplete draft, got ${webOpen.length}`);
  assert.equal(
    pdfFragebogen.length,
    webOpen.length,
    `Web (${webOpen.length}) and PDF Fragebogen open points (${pdfFragebogen.length}) must match 1-to-1`,
  );

  // 2) Render document and verify Anhang A breakdown, Anhang C, and lexoffice status
  const versionMeta = {
    versionLabel: "2.0",
    validFrom: "2026-12-21",
    validTo: "",
    changeSummary: "Erstfassung mit vorausgefüllten Grunddaten und lexoffice-Auswahl",
    changedBy: "Max Mustermann",
  };
  const rendered = renderDeliveryDocument({
    answers,
    identity,
    documentId: "qa-paket-c",
    version: 2,
    versionMeta,
  });

  const anhangA = rendered.chapters.find((c) => c.id === "anhang-a");
  assert.ok(anhangA, "Anhang A must exist");
  assert.ok(
    anhangA.body.includes(`**${webOpen.length} offene Fragebogen-Punkte**`),
    "Anhang A must state exact Web-matching Fragebogen open-point count",
  );
  if (pdfHinweise.length > 0) {
    assert.ok(
      anhangA.body.includes("### Automatische Prüfhinweise") && anhangA.body.includes("| PH-1 |"),
      "Anhang A must cleanly separate automated Prüfhinweise (PH-1..)",
    );
  }
  assert.ok(anhangA.body.includes(`| OP-${webOpen.length} |`), "Anhang A must number OP-1..OP-N");
  assert.ok(!anhangA.body.includes(`| OP-${webOpen.length + 1} |`), "Anhang A must not exceed OP-N");
  assertGaplessOp(anhangA.body, webOpen.length, "unconfirmed draft");
  for (const term of ["Geschäftskonten und Kreditkarten", "Vier-Augen-Prinzip", "Kreditkartenabrechnungen", "Personal und Lohnabrechnung"]) {
    assert.ok(anhangA.body.includes(term), `Anhang A must not redact open item containing "${term}"`);
  }

  // 3) lexoffice unconfirmed value distinction (chapter + open point)
  const m17 = rendered.chapters.find((c) => c.id === "modul-m17");
  assert.ok(m17, "Modul 17 must exist");
  assert.ok(
    m17.body.includes("bereits angegeben, noch nicht bestätigt") && m17.body.includes("lexoffice"),
    "Modul 17 must show lexoffice as 'bereits angegeben, noch nicht bestätigt'",
  );
  assert.ok(
    !anhangA.body.includes("FiBu-/Buchhaltungssoftware nicht angegeben"),
    "Legacy op-fibu must not call selected lexoffice 'nicht angegeben'",
  );

  // Also test B01 with status = unbekannt + lexoffice selected
  const withUnbekannt = setCatalogStatus(answers, "B01", "unbekannt");
  const b01Point = evaluateOpenPoints({ answers: withUnbekannt, identity }).find((p) => p.id === "op-b01");
  assert.ok(b01Point, "op-b01 must exist when B01 is unbekannt");
  assert.ok(
    b01Point.text.includes("lexoffice") && b01Point.text.includes("bereits angegeben") && b01Point.text.includes("noch nicht bestätigt"),
    `op-b01 must show lexoffice as unconfirmed, got: ${b01Point.text}`,
  );
  assert.ok(!b01Point.text.includes("nicht angegeben"), "op-b01 with lexoffice must not say 'nicht angegeben'");

  // Truly empty field must still say 'nicht angegeben'
  const g01Point = pdfOpen.find((p) => p.id === "op-g01");
  assert.ok(g01Point && g01Point.text.includes("nicht angegeben"), "Truly empty G01 must still say 'nicht angegeben'");

  // 4) Anhang C: incomplete draft must explain missing confirmations + list modules (never bare heading + intro)
  const anhangC = rendered.chapters.find((c) => c.id === "anhang-c");
  assert.ok(anhangC, "Anhang C must exist");
  assert.ok(
    anhangC.body.includes("Fehlende Bestätigungen") && anhangC.body.includes("Bestätigung ausstehend"),
    "Anhang C must transparently explain missing confirmations on incomplete draft",
  );

  // Partially confirmed draft: Anhang C must render BOTH real matrix AND missing-modules table
  let partial = setCatalogValue(answers, "VK02", "weg", "Angebote und Aufträge werden in lexoffice erstellt und abgelegt");
  partial = setCatalogValue(partial, "VK02", "ablage", "lexoffice");
  partial = setCatalogStatus(partial, "VK02", "bestaetigt");
  const partialDoc = renderDeliveryDocument({ answers: partial, identity, documentId: "qa-paket-c-partial", version: 1 });
  const partialC = partialDoc.chapters.find((c) => c.id === "anhang-c");
  const partialA = partialDoc.chapters.find((c) => c.id === "anhang-a");
  assert.ok(partialA, "Partial Anhang A must exist");
  const partialWeb = reviewOpenItems(partial).length;
  assert.equal(partialWeb, webOpen.length - 1, "VK02 confirmation must close exactly one open item");
  assert.ok(partialA.body.includes(`**${partialWeb} offene Fragebogen-Punkte**`), "Partial Anhang A summary must match Web");
  assertGaplessOp(partialA.body, partialWeb, "VK02 confirmed");
  assert.ok(partialC, "Partial Anhang C must exist");
  assert.ok(
    partialC.body.includes("## Modul 2 Verkauf und Leistungserbringung") &&
      partialC.body.includes("| Nr. | Schritt | Nachweis |") &&
      partialC.body.includes("## Noch nicht bestätigte Module für die Prozessmatrix"),
    "Partial Anhang C must include both confirmed matrix table and remaining unconfirmed modules",
  );

  // 5) Neutral third-person tone & forbidden words check on new Anhang A/C copy
  const newCopy = [anhangA.body, anhangC.body, partialC.body, b01Point.text].join("\n");
  const forbidden = /\b(fertig|fertige|Minute|Minuten|garantiert|Garantie|rechtssicher|prüfungssicher|prüfsicher|Intake|Bestseller|Readiness)\b|≠/i;
  assert.equal(forbidden.test(newCopy), false, "New PDF copy must not contain forbidden words");
  const addressPronoun = /\b(Sie|Ihnen|Ihr|Ihre|Ihrem|Ihren|du|dich|dein|deine)\b/;
  assert.equal(addressPronoun.test(anhangC.body), false, "Anhang C must use neutral third-person tone");

  // 6) Generate real in-memory PDF and verify layout via pdftotext when available
  const pdf = await generatePdf({
    answers,
    identity,
    documentId: "qa-paket-c",
    version: 2,
    variant: "kunde",
    versionMeta,
  });
  assert.ok(pdf.buffer.subarray(0, 5).toString("utf8") === "%PDF-", "Output must be a valid PDF buffer");

  const pdftotext = spawnSync("pdftotext", ["-layout", "-", "-"], {
    input: pdf.buffer,
    encoding: "utf8",
  });
  if (pdftotext.status === 0 && pdftotext.stdout) {
    const pages = pdftotext.stdout.split("\f").filter((p) => p.trim().length > 0);
    assert.ok(pages.length >= 20, `expected multi-page PDF, got ${pages.length} pages`);

    // Page 1 must hold the complete Deckblatt including the disclaimer
    assert.ok(
      pages[0].includes("Freigabevermerk") && pages[0].includes("Hinweis:"),
      "Page 1 must contain complete Deckblatt including Freigabevermerk and Hinweis",
    );
    // Page 2 must start with Vollständigkeitsübersicht (NOT an almost-empty 2-line overflow page!)
    const page2Lines = pages[1].split("\n").filter((l) => l.trim().length > 0);
    assert.ok(
      pages[1].includes("Vollständigkeitsübersicht") && page2Lines.length >= 12,
      `Page 2 must start cleanly with Vollständigkeitsübersicht (got ${page2Lines.length} lines)`,
    );

    // 3-digit OP IDs (OP-100+) must stay single-line (no OP-10\n0 wrap)
    assert.ok(pdftotext.stdout.includes("OP-100"), "PDF text must contain single-line OP-100");
    assert.ok(
      pdftotext.stdout.includes(`OP-${webOpen.length}`),
      `PDF text must contain single-line OP-${webOpen.length}`,
    );
    const pdfOps = [...pdftotext.stdout.matchAll(/\bOP-(\d+)\b/g)].map((m) => Number(m[1]));
    for (let n = 1; n <= webOpen.length; n += 1) assert.ok(pdfOps.includes(n), `PDF text misses OP-${n}`);
    assert.ok(!pdfOps.some((n) => n > webOpen.length), "PDF text must not exceed OP-N");
    const anhangCPage = pages.find((p) => p.includes("Anhang C — Prozessmatrix") && p.includes("Fehlende Bestätigungen"));
    assert.ok(anhangCPage, "Anhang C heading must share its page with the table start");
    // Grammar & Kap. 24.5 Änderungshistorie + Prüfhinweise keep-with-next guards
    assert.ok(!pdftotext.stdout.includes("des dem Fragebogens"), "Deckblatt must not contain 'des dem Fragebogens'");
    assert.ok(pages[0].includes("des Fragebogens"), "Deckblatt S. 1 must contain 'des Fragebogens'");
    assert.ok(!pdftotext.stdout.includes("*(von GF festzulegen)*"), "PDF must not contain raw markdown '*(von GF festzulegen)*'");
    const histPage = pages.find((p) => p.includes("Änderungshistorie") && p.includes("Gültig ab"));
    assert.ok(histPage, "Kap. 24.5 Änderungshistorie table must exist");
    assert.ok(
      histPage.includes("2.0") && histPage.includes(versionMeta.validFrom),
      "Kap. 24.5 Änderungshistorie must populate Version (2.0) and Gültig ab",
    );
    const phPage = pages.find((p) => p.includes("Automatische Prüfhinweise") && p.includes("PH-1"));
    assert.ok(phPage, "Automatische Prüfhinweise heading+intro must share its page with PH-1");
    const brokenOp = pdftotext.stdout
      .split("\n")
      .filter((line) => /\bOP-\d{1,2}\s*$/.test(line.trim()) || /^\s*\d\s*$/.test(line));
    assert.equal(brokenOp.length, 0, `Found wrapped OP ID lines: ${brokenOp.slice(0, 5).join(" | ")}`);
    console.log(`check-paket-c-pdf: ok (pdftotext verified ${pages.length} pages, ${webOpen.length} OP + ${pdfHinweise.length} PH)`);
  } else {
    console.log(`check-paket-c-pdf: ok (in-memory verified, ${webOpen.length} OP + ${pdfHinweise.length} PH; pdftotext unavailable)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
