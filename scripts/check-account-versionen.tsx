/**
 * Versionen der Verfahrensdokumentation im Dashboard (Philip 13.12.).
 * Ohne abgeschlossene Fassung (documentId fehlt) gibt es keine Versionsnummer,
 * auch wenn ein Entwurf existiert. Mit abgeschlossenen Fassungen: Nummer, gültig ab,
 * Status, PDF.
 *   npx tsx scripts/check-account-versionen.tsx
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountVersionen } from "../components/account-versionen";
import { ENTWURF_IN_BEARBEITUNG, VERSIONEN_LEER, dashboardVersionen } from "../lib/account-versionen";
import type { DocumentFamily } from "../lib/documents";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import type { SheetRow } from "../lib/types";

function row(documentId: string | null, version: string, validFrom: string): SheetRow {
  return { documentId, version, validFrom, validTo: "", timestamp: "2026-12-01T10:00:00.000Z", pdfUrl: "" } as unknown as SheetRow;
}
const draft = {
  draftKey: "d1",
  documentId: "",
  updatedAt: "2026-12-13T13:21:07.444Z",
  change: { validFrom: "", validTo: "", changeSummary: "", changedBy: "" },
} as IntakeDraft;
const render = (v: ReturnType<typeof dashboardVersionen>) =>
  renderToStaticMarkup(createElement(AccountVersionen, { entityId: "e1", versionen: v }));

// Ohne Version und ohne Entwurf
{
  const v = dashboardVersionen([], [], true);
  assert.deepEqual(v, { versionen: [], entwurfInBearbeitung: false });
  const html = render(v);
  assert.ok(html.includes(VERSIONEN_LEER) && html.includes("data-versionen-leer"), "ohne Version: Hinweis");
  assert.ok(!html.includes(ENTWURF_IN_BEARBEITUNG) && !html.includes("PDF herunterladen"));
  console.log("ok: ohne Version und ohne Entwurf zeigt „Noch keine Version erstellt“");
}

// documentId null, ohne Entwurf
{
  const ohneDoc = { familyId: "x", latest: row(null, "1", ""), versions: [row(null, "1", "")] } as unknown as DocumentFamily;
  for (const families of [[], [ohneDoc]]) {
    const v = dashboardVersionen(families, [], true);
    assert.deepEqual(v.versionen, [], "documentId null ist keine Version");
    const html = render(v);
    assert.ok(html.includes(VERSIONEN_LEER) && !html.includes("Version 1.0") && !html.includes(ENTWURF_IN_BEARBEITUNG));
  }
  console.log("ok: documentId null, ohne Entwurf: „Noch keine Version erstellt“");
}

// documentId null, mit Entwurf: keine Versionsnummer, darunter „Entwurf in Bearbeitung“
{
  const ohneDoc = { familyId: "x", latest: row(null, "1", ""), versions: [row(null, "1", "")] } as unknown as DocumentFamily;
  for (const families of [[], [ohneDoc]]) {
    const v = dashboardVersionen(families, [draft], true);
    assert.deepEqual(v.versionen, [], "Entwurf ist keine Version");
    assert.equal(v.entwurfInBearbeitung, true);
    const html = render(v);
    assert.ok(html.includes(VERSIONEN_LEER), "Hinweis bleibt");
    assert.ok(!/Version \d/.test(html) && !html.includes("Entwurf<") && !html.includes("Stand "), "keine Versionsnummer, kein Status Entwurf");
    assert.ok(html.indexOf(ENTWURF_IN_BEARBEITUNG) > html.indexOf(VERSIONEN_LEER), "„Entwurf in Bearbeitung“ unter dem Hinweis");
    assert.ok(!html.includes("PDF herunterladen"));
  }
  console.log("ok: documentId null, mit Entwurf: „Noch keine Version erstellt“ und darunter „Entwurf in Bearbeitung“");
}

// Abgeschlossene Versionen, neueste zuerst, mit Download; Downloads gesperrt ohne Link
{
  const family = {
    familyId: "a",
    latest: row("doc2", "2", "2026-12-10"),
    versions: [row("doc1", "1", "2026-11-01"), row("doc2", "2", "2026-12-10")],
  } as DocumentFamily;
  const v = dashboardVersionen([family], [], true);
  assert.deepEqual(
    v.versionen.map((x) => [x.nummer, x.datum, x.status, x.downloadHref]),
    [
      ["Version 2.0", "gültig ab 10.12.2026", "abgeschlossen", "/api/docs/doc2/download"],
      ["Version 1.0", "gültig ab 01.11.2026", "abgeschlossen", "/api/docs/doc1/download"],
    ],
  );
  const html = render(v);
  assert.equal(html.split("PDF herunterladen").length - 1, 2, "Download je Version");
  assert.ok(html.includes('href="/api/docs/doc1/download"') && !html.includes(VERSIONEN_LEER));
  const locked = dashboardVersionen([family], [], false);
  assert.ok(locked.versionen.every((x) => x.downloadHref === ""), "nach der Download-Frist kein Download");
  // Überarbeitung als Entwurf: keine zusätzliche Versionsnummer.
  const edit = dashboardVersionen([family], [{ ...draft, documentId: "doc2" } as IntakeDraft], true);
  assert.deepEqual(edit.versionen.map((x) => x.nummer), ["Version 2.0", "Version 1.0"]);
  assert.ok(render(edit).includes(ENTWURF_IN_BEARBEITUNG) && !render(edit).includes("Version 3.0"));
  console.log("ok: abgeschlossene Versionen mit Nummer, gültig ab, Status und PDF; Überarbeitung ohne neue Versionsnummer");
}

// Dashboard und Konto-Seite binden den Bereich ein
{
  assert.ok(readFileSync("components/account-dashboard.tsx", "utf8").includes("<AccountVersionen entityId={entityId} versionen={versionen} />"));
  assert.ok(readFileSync("app/account/page.tsx", "utf8").includes("versionen={dash.versionen}"));
  assert.ok(readFileSync("components/account-company-card.tsx", "utf8").includes("{VERSIONEN_LEER}"), "Firmenkarte ohne Entwurf und ohne Dokument: Hinweis");
  console.log("ok: Dashboard zeigt die Versionen");
}

console.log("check-account-versionen: alles ok");
