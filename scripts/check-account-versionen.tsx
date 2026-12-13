/**
 * Versionen der Verfahrensdokumentation im Dashboard (Philip 13.12.).
 * Beide Zustände: mit Versionen (Entwurf und abgeschlossene Fassungen) und ohne Version.
 *   npx tsx scripts/check-account-versionen.tsx
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountVersionen } from "../components/account-versionen";
import { VERSIONEN_LEER, dashboardVersionen } from "../lib/account-versionen";
import type { DocumentFamily } from "../lib/documents";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import type { SheetRow } from "../lib/types";

function row(documentId: string, version: string, validFrom: string): SheetRow {
  return { documentId, version, validFrom, validTo: "", timestamp: "2026-12-01T10:00:00.000Z", pdfUrl: "" } as SheetRow;
}

// Ohne Version und ohne Entwurf
{
  const v = dashboardVersionen([], [], true);
  assert.deepEqual(v, []);
  const html = renderToStaticMarkup(createElement(AccountVersionen, { entityId: "e1", versionen: v }));
  assert.ok(html.includes(VERSIONEN_LEER) && html.includes("data-versionen-leer"), "ohne Version: Hinweis");
  assert.ok(!html.includes("PDF herunterladen"));
  console.log("ok: ohne Version zeigt „Noch keine Version erstellt“");
}

// Nur Entwurf
{
  const draft = {
    draftKey: "d1",
    updatedAt: "2026-12-13T13:21:07.444Z",
    change: { validFrom: "", validTo: "", changeSummary: "", changedBy: "" },
  } as IntakeDraft;
  const v = dashboardVersionen([], [draft], true);
  assert.equal(v.length, 1);
  assert.equal(v[0].nummer, "Version 1.0");
  assert.equal(v[0].status, "Entwurf");
  assert.equal(v[0].datum, "Stand 13.12.2026");
  assert.equal(v[0].downloadHref, "");
  const html = renderToStaticMarkup(createElement(AccountVersionen, { entityId: "e1", versionen: v }));
  assert.ok(html.includes("Version 1.0") && html.includes("Entwurf") && !html.includes(VERSIONEN_LEER));
  console.log("ok: offener Entwurf als Version 1.0, Entwurf, ohne Download");
}

// Abgeschlossene Versionen, neueste zuerst, mit Download; Downloads gesperrt ohne Link
{
  const family = { familyId: "a", latest: row("doc2", "2", "2026-12-10"), versions: [row("doc1", "1", "2026-11-01"), row("doc2", "2", "2026-12-10")] } as DocumentFamily;
  const v = dashboardVersionen([family], [], true);
  assert.deepEqual(
    v.map((x) => [x.nummer, x.datum, x.status, x.downloadHref]),
    [
      ["Version 2.0", "gültig ab 10.12.2026", "abgeschlossen", "/api/docs/doc2/download"],
      ["Version 1.0", "gültig ab 01.11.2026", "abgeschlossen", "/api/docs/doc1/download"],
    ],
  );
  const html = renderToStaticMarkup(createElement(AccountVersionen, { entityId: "e1", versionen: v }));
  assert.equal(html.split("PDF herunterladen").length - 1, 2, "Download je Version");
  assert.ok(html.includes('href="/api/docs/doc1/download"'));
  const locked = dashboardVersionen([family], [], false);
  assert.ok(locked.every((x) => x.downloadHref === ""), "nach der Download-Frist kein Download");
  const draft = { draftKey: "d2", documentId: "doc2", updatedAt: "2026-12-12T10:00:00.000Z" } as IntakeDraft;
  const withDraft = dashboardVersionen([family], [draft], true);
  assert.equal(withDraft[0].nummer, "Version 3.0");
  assert.equal(withDraft[0].status, "Entwurf");
  console.log("ok: abgeschlossene Versionen mit Nummer, gültig ab, Status und PDF; Überarbeitung als nächster Entwurf");
}

// Dashboard und Konto-Seite binden den Bereich ein
{
  assert.ok(readFileSync("components/account-dashboard.tsx", "utf8").includes("<AccountVersionen entityId={entityId} versionen={versionen} />"));
  assert.ok(readFileSync("app/account/page.tsx", "utf8").includes("versionen={dash.versionen}"));
  assert.ok(readFileSync("components/account-company-card.tsx", "utf8").includes("{VERSIONEN_LEER}"), "Firmenkarte ohne Entwurf und ohne Dokument: Hinweis");
  console.log("ok: Dashboard zeigt die Versionen");
}
console.log("check-account-versionen: alles ok");
