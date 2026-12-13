/**
 * Admin-Modus prefill-module-sichtbar (POST /api/admin/czichos): Module mit Werten von
 * „Später ausfüllen“ auf „Im Tool beschreiben“, m08 und extern bleiben, Dry-Run ist Standard,
 * idempotent, Audit-Datei, und der Zähler auf dem Dashboard zählt danach alle offenen
 * importierten Vorschläge. Synthetische Daten mit derselben Modulstruktur wie der gemeldete Fall,
 * kein Netz, kein Sheet, kein Blob.
 *
 *   npx tsx scripts/check-prefill-module-sichtbar.ts
 */
import assert from "node:assert/strict";
import { handleCzichosAdmin, type CaseIo } from "../lib/czichos-admin";
import { CASE_OWNER, PREFILL_ENTITY_ID, entityDraftKey } from "../lib/czichos-case";
import { intakeDraftBlobPath } from "../lib/draft-path";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { buildDashboard } from "../lib/account-dashboard";
import { ensureGesamt } from "../lib/module/status";
import { emptyAnswers } from "../lib/types";
import { offeneVorschlaegeAnzahl } from "../lib/vorschlag-status";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const TOKEN = "t".repeat(40);
const NOW = new Date("2026-12-14T08:00:00.000Z");
const KEY = entityDraftKey(PREFILL_ENTITY_ID);

type Status = "tool" | "offen" | "extern" | "nicht_vorhanden" | "";
// Gespeicherte Modulstatus wie im gemeldeten Fall (visibility-all-dryrun).
const STATUS: Record<string, Status> = {
  m01: "tool", m02: "tool", m03: "offen", m04: "offen", m05: "offen", m06: "offen", m07: "offen", m08: "extern",
  m09: "tool", m10: "tool", m11: "offen", m12: "offen", m13: "offen", m14: "", m15: "tool", m16: "tool",
  m17: "tool", m18: "offen", m19: "offen", m20: "offen", m21: "tool", m22: "offen", m23: "offen", m24: "offen",
};
// Importierte Felder je Modul: [feldId, status]. Anzahl wie im Import-Ergebnis, Werte synthetisch.
const IMPORT: [string, "vorschlag" | "belegt"][] = [
  ["VK00.verantwortlich", "vorschlag"], ["VK01.ablauf", "vorschlag"], ["VK03.wer", "vorschlag"], ["VK04.wer", "vorschlag"], ["VK91.systeme", "belegt"], ["LE02.nachweis", "vorschlag"],
  ["C01.kanaele", "vorschlag"], ["C02.wer", "vorschlag"], ["E03.pruefer", "vorschlag"], ["EK00.verantwortlich", "vorschlag"], ["EK05.wer", "vorschlag"], ["EK06.wer", "vorschlag"], ["EK07.wer", "vorschlag"],
  ["AR00.verantwortlich", "vorschlag"], ["ER00.verantwortlich", "vorschlag"], ["PB00.verantwortlich", "vorschlag"],
  ["BA00.verantwortlich", "vorschlag"], ["BA04.wer", "vorschlag"], ["BA05.wer", "vorschlag"], ["BA07.wer", "vorschlag"], ["VK09.wer", "vorschlag"],
  ["F01.buchung", "vorschlag"], ["BU00.verantwortlich", "vorschlag"], ["BU01.wer", "vorschlag"],
  ["WW00.verantwortlich", "vorschlag"], ["WW01.vorgaenge", "vorschlag"], ["WW03.wer", "vorschlag"], ["WW04.wer", "vorschlag"], ["WW05.fuehrung", "vorschlag"], ["WW06.lagerorte", "vorschlag"],
  ["AN00.verantwortlich", "vorschlag"], ["AN01.wer", "vorschlag"], ["LO00.verantwortlich", "vorschlag"],
  ["RT00.verantwortlich", "vorschlag"], ["RT02.regeln", "belegt"], ["RT02.quelle", "belegt"],
  ["BS01.art", "belegt"], ["BS01.vorgaenge", "belegt"],
  ["G05.rolleFristen", "vorschlag"], ["AF03.wer", "vorschlag"], ["ZR02.genehmigung", "vorschlag"], ["KF05.wer", "vorschlag"],
  ["PZ00.ansprechpartner", "vorschlag"], ["PZ02.wer", "vorschlag"], ["AE00.verantwortlich", "vorschlag"],
  ["I01.pfleger", "vorschlag"], ["I01.ausloeser", "vorschlag"], ["PF01.turnus", "vorschlag"], ["PF01.wer", "vorschlag"], ["PF03.ablauf", "vorschlag"],
];

function stubDraft(): IntakeDraft {
  const base = ensureGesamt(emptyAnswers());
  const status: Record<string, unknown> = {};
  for (const [id, s] of Object.entries(STATUS)) {
    if (!s) continue;
    status[id] = s === "extern" ? { status: s, ref: "Bestehende Dokumentation (synthetisch)" } : { status: s };
  }
  const katalog: Record<string, Record<string, unknown>> = {
    A01: { values: { company: "Synthetik GmbH" } },
  };
  for (const [feldId, st] of IMPORT) {
    const [qid, key] = [feldId.slice(0, feldId.indexOf(".")), feldId.slice(feldId.indexOf(".") + 1)];
    const entry = (katalog[qid] ??= { values: {} }) as { values: Record<string, unknown>; vorschlag?: Record<string, unknown>; vorschlagQuelle?: Record<string, unknown> };
    // C02 ist nur sichtbar, wenn C01 einen elektronischen Eingangsweg enthält.
    const wert: unknown = feldId === "C01.kanaele" ? ["Post/Papier", "E-Mail-PDF"] : "Synthetisch " + feldId;
    entry.values[key] = wert;
    if (st === "vorschlag") {
      entry.vorschlag = { ...(entry.vorschlag ?? {}), [key]: wert };
      entry.vorschlagQuelle = { ...(entry.vorschlagQuelle ?? {}), [key]: "import" };
    }
  }
  return {
    draftKey: KEY,
    email: CASE_OWNER,
    stripeSessionId: "",
    documentId: "",
    entityId: PREFILL_ENTITY_ID,
    step: 3,
    revision: 381,
    updatedAt: "2026-12-13T15:00:00.000Z",
    answers: { ...base, module: { ...base.module!, status: status as never }, katalog: katalog as never },
  };
}

function rig() {
  const blobs = new Map<string, string>();
  const writes: string[] = [];
  const saved: IntakeDraft[] = [];
  blobs.set(intakeDraftBlobPath(KEY), JSON.stringify(stubDraft()));
  const fail = () => {
    throw new Error("nicht erlaubt");
  };
  const io: CaseIo = {
    readBlob: async (path) => blobs.get(path) ?? null,
    writeBlob: async (path, body) => {
      assert.ok(!blobs.has(path), "Backup-Pfad ist neu");
      blobs.set(path, body);
      writes.push(path);
    },
    listEntities: async (email) =>
      email !== CASE_OWNER ? [] : [{ entityId: PREFILL_ENTITY_ID, userEmail: CASE_OWNER, name: "Synthetic", street: "", zip: "", city: "", stnr: "", ustId: "", createdAt: "x", updatedAt: "x", checkoutPrefill: "done" }],
    saveDraft: async (draft) => {
      saved.push(draft);
      blobs.set(intakeDraftBlobPath(draft.draftKey), JSON.stringify(draft));
    },
    listMemberships: fail as never,
    createEntity: fail as never,
    rememberDraft: fail as never,
    forgetDraft: fail as never,
    insertMembership: fail as never,
    replaceMembership: fail as never,
    audit: fail as never,
    readEntityRow: fail as never,
    writeCell: fail as never,
    blobInfo: fail as never,
    copyBlob: fail as never,
  };
  return { io, blobs, writes, saved };
}

async function call(r: ReturnType<typeof rig>, body: unknown) {
  const request = new Request("https://example.invalid/api/admin/czichos", { method: "POST", headers: { authorization: "Bearer " + TOKEN }, body: JSON.stringify(body) });
  return handleCzichosAdmin(request, { io: r.io, token: TOKEN, now: NOW });
}

type Zeile = { modul: string; from: string; to: string; werte: number; importVorschlaege: number; aendern: boolean; grund: string };
const dash = (d: IntakeDraft) => buildDashboard(d.answers, { hrefFor: () => "" }).module.reduce((s, m) => s + m.vorschlaege, 0);
const read = (r: ReturnType<typeof rig>) => JSON.parse(r.blobs.get(intakeDraftBlobPath(KEY))!) as IntakeDraft;

async function main() {
  const r = rig();
  const start = read(r);
  const sichtbar = IMPORT.filter(([, s]) => s === "vorschlag").length;
  ok(sichtbar === 45, "Stub: 45 importierte Vorschläge");
  ok(dash(start) === 16, "vorher: Dashboard-Zähler (Firmenkarte) = " + dash(start) + ", erwartet 16");
  ok(offeneVorschlaegeAnzahl(start.answers) === 16, "vorher: offene Vorschläge gesamt = 16");
  const perModul = buildDashboard(start.answers, { hrefFor: () => "" }).module.filter((m) => m.vorschlaege > 0).map((m) => m.modul + ":" + m.vorschlaege).join(" ");
  ok(perModul === "m02:5 m09:3 m10:6 m16:2", "vorher je Modul: " + perModul);

  const before = r.blobs.get(intakeDraftBlobPath(KEY));
  const dry = await call(r, { mode: "prefill-module-sichtbar" });
  const rows = dry.body.module as Zeile[];
  ok(dry.status === 200 && dry.body.dryRun === true, "ohne dryRun gilt Dry-Run (Standard)");
  ok(r.writes.length === 0 && r.saved.length === 0 && r.blobs.get(intakeDraftBlobPath(KEY)) === before, "Dry-Run schreibt nichts");
  const changed = rows.filter((z) => z.aendern).map((z) => z.modul);
  console.log("Dry-Run je Modul:");
  for (const z of rows) console.log("  " + z.modul + "  " + z.from + " -> " + z.to + "  werte=" + z.werte + "  importVorschlaege=" + z.importVorschlaege + "  " + z.grund);
  ok(changed.join(",") === "m03,m04,m05,m06,m07,m11,m12,m13,m14,m18,m20,m22,m23,m24", "offen mit Werten -> tool: " + changed.join(","));
  const m08 = rows.find((z) => z.modul === "m08")!;
  ok(!m08.aendern && m08.from === "extern" && m08.to === "extern" && m08.grund === "m08_bleibt", "m08 extern bleibt");
  const m19 = rows.find((z) => z.modul === "m19")!;
  ok(!m19.aendern && m19.to === "offen" && m19.grund === "keine_werte", "m19 offen ohne Werte bleibt offen");
  ok(rows.find((z) => z.modul === "m14")!.from === "(leer)", "m14 ohne gespeicherten Status (wirksam offen) wird erkannt");
  const z = dry.body.zaehler as { vorher: { dashboard: number }; nachher: { dashboard: number; alleOffenen: number } };
  ok(z.vorher.dashboard === 16 && z.nachher.dashboard === 45 && z.nachher.alleOffenen === 45, "Dry-Run Zähler vorher " + z.vorher.dashboard + ", nachher " + z.nachher.dashboard);

  ok((await call(r, { mode: "prefill-module-sichtbar", dryRun: "false" })).status === 400, "dryRun muss boolean sein");
  ok((await call(r, { mode: "prefill-module-sichtbar", eintraege: [] })).status === 400, "eintraege in diesem Modus abgelehnt");

  const applied = await call(r, { mode: "prefill-module-sichtbar", dryRun: false });
  const after = read(r);
  ok(applied.status === 200 && applied.body.written === true && r.saved.length === 1, "Apply schreibt den Entwurf einmal");
  ok(after.revision === 382, "Revision +1");
  ok(r.writes.some((p) => p.endsWith("-prefill-module-sichtbar/audit.json")) && r.writes.some((p) => p.includes("-prefill-module-sichtbar/drafts/")), "Backup des Entwurfs und Audit-Datei geschrieben");
  const st = (after.answers.module as { status: Record<string, { status: string; ref?: string }> }).status;
  ok(st.m08.status === "extern" && Boolean(st.m08.ref), "nach Apply: m08 weiter extern mit Verweis");
  ok(st.m19.status === "offen", "nach Apply: m19 weiter offen");
  ok(JSON.stringify(after.answers.katalog) === JSON.stringify(start.answers.katalog), "Antworten (katalog) unverändert");
  ok(JSON.stringify((after.answers.module as { check: unknown }).check) === JSON.stringify((start.answers.module as { check: unknown }).check), "Betriebs-Check unverändert");
  const perNach = buildDashboard(after.answers, { hrefFor: () => "" }).module.filter((m) => m.vorschlaege > 0).map((m) => m.modul + ":" + m.vorschlaege).join(" ");
  console.log("nachher je Modul: " + perNach);
  ok(dash(after) === 45, "nachher: Dashboard-Zähler (Firmenkarte) = " + dash(after) + ", erwartet 45");
  ok(offeneVorschlaegeAnzahl(after.answers) === 45, "nachher: offene Vorschläge gesamt = 45");

  const savedCount = r.saved.length;
  const again = await call(r, { mode: "prefill-module-sichtbar", dryRun: false });
  ok(again.status === 200 && again.body.written === false && r.saved.length === savedCount && (again.body.modulesToTool as string[]).length === 0, "zweiter Apply: nichts zu ändern, nichts geschrieben (idempotent)");
  const dryAgain = await call(r, { mode: "prefill-module-sichtbar", dryRun: true });
  ok((dryAgain.body.modulesToTool as string[]).length === 0, "Dry-Run danach: keine Änderung geplant");

  // extern außerhalb m08 und nicht vorhanden bleiben
  const r2 = rig();
  const d2 = read(r2);
  const s2 = (d2.answers.module as { status: Record<string, unknown> }).status;
  s2.m05 = { status: "extern", ref: "x" };
  s2.m06 = { status: "nicht_vorhanden", reason: "x" };
  r2.blobs.set(intakeDraftBlobPath(KEY), JSON.stringify(d2));
  const dry2 = await call(r2, { mode: "prefill-module-sichtbar" });
  const c2 = (dry2.body.modulesToTool as string[]);
  ok(!c2.includes("m05") && !c2.includes("m06"), "extern (auch außerhalb m08) und nicht vorhanden bleiben");
  console.log("check-prefill-module-sichtbar: alle Prüfungen ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
