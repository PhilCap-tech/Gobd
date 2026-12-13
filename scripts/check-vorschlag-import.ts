/**
 * Admin-Modus prefill-import (POST /api/admin/czichos): nur leere Felder, nie vorhandene
 * Antworten überschreiben, dryRun gibt die Diff ohne Schreiben, belegt = bestätigt,
 * vorschlag = offener Vorschlag, unbekannte Felder gemeldet, feste Firma, Audit, keine Mail.
 * Synthetische Daten, kein Netz, kein Sheet, kein Blob.
 *
 *   npx tsx scripts/check-vorschlag-import.ts
 */
import assert from "node:assert/strict";
import { handleCzichosAdmin, type CaseIo } from "../lib/czichos-admin";
import { CASE_BACKUP_PREFIX, CASE_OWNER, PREFILL_ENTITY_ID, entityDraftKey } from "../lib/czichos-case";
import { intakeDraftBlobPath } from "../lib/draft-path";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { ensureGesamt } from "../lib/module/status";
import { emptyAnswers } from "../lib/types";
import { feldStatus, offeneVorschlaegeAnzahl, vorschlagSperre } from "../lib/vorschlag-status";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const TOKEN = "t".repeat(40);
const NOW = new Date("2026-12-14T08:00:00.000Z");
const KEY = entityDraftKey(PREFILL_ENTITY_ID);

function baseDraft(): IntakeDraft {
  return {
    draftKey: KEY,
    email: CASE_OWNER,
    stripeSessionId: "",
    documentId: "",
    entityId: PREFILL_ENTITY_ID,
    step: 3,
    revision: 7,
    updatedAt: "2026-12-13T10:00:00.000Z",
    answers: {
      ...ensureGesamt(emptyAnswers()),
      katalog: {
        VK00: { values: { verantwortlich: "Kundenantwort Synthetisch", vertretung: "" } },
        BA00: { values: { verantwortlich: "", vertretung: "" }, cleared: ["vertretung"] },
      },
    },
  };
}

function rig(options: { withEntity?: boolean; withDraft?: boolean } = {}) {
  const blobs = new Map<string, string>();
  const writes: string[] = [];
  const saved: IntakeDraft[] = [];
  if (options.withDraft !== false) blobs.set(intakeDraftBlobPath(KEY), JSON.stringify(baseDraft()));
  const fail = () => {
    throw new Error("nicht erlaubt im prefill-import");
  };
  const io: CaseIo = {
    readBlob: async (path) => blobs.get(path) ?? null,
    writeBlob: async (path, body) => {
      assert.ok(!blobs.has(path), "Backup-Pfad ist neu");
      blobs.set(path, body);
      writes.push(path);
    },
    listEntities: async (email) =>
      options.withEntity === false || email !== CASE_OWNER
        ? []
        : [{ entityId: PREFILL_ENTITY_ID, userEmail: CASE_OWNER, name: "Synthetic", street: "", zip: "", city: "", stnr: "", ustId: "", createdAt: "x", updatedAt: "x", checkoutPrefill: "done" }],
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

type Reply = { status: number; body: Record<string, unknown> & { diff: { gesetzt: unknown[] } } };
async function call(r: ReturnType<typeof rig>, body: unknown, headers: Record<string, string> = { authorization: `Bearer ${TOKEN}` }): Promise<Reply> {
  const request = new Request("https://example.invalid/api/admin/czichos", { method: "POST", headers, body: JSON.stringify(body) });
  return handleCzichosAdmin(request, { io: r.io, token: TOKEN, now: NOW }) as Promise<Reply>;
}

const EINTRAEGE = [
  { feldId: "VK00.verantwortlich", wert: "Vorschlag Neu", status: "vorschlag" },
  { feldId: "VK00.vertretung", wert: "Vertretung Vorschlag", status: "vorschlag" },
  { feldId: "BA00.verantwortlich", wert: "Beleg Neu", status: "belegt" },
  { feldId: "BA00.vertretung", wert: "Bewusst leer gelassen", status: "vorschlag" },
  { feldId: "ZZ99.nichts", wert: "x", status: "vorschlag" },
  { feldId: "VK00.gibtesnicht", wert: "x", status: "belegt" },
  { feldId: "VK00.vertretung", wert: "Doppelt", status: "belegt" },
  { feldId: "F01.sachlich", wert: "x", status: "ja" },
  { feldId: "F01.freigabe", wert: 12, status: "belegt" },
];

async function main() {
  // Zugang und Form
  const r0 = rig();
  ok((await call(r0, { mode: "prefill-import", dryRun: true, eintraege: EINTRAEGE }, {})).status === 401, "ohne Geheimnis 401");
  ok((await call(r0, { mode: "prefill-import", eintraege: EINTRAEGE })).status === 400, "dryRun ist Pflicht");
  ok((await call(r0, { mode: "prefill-import", dryRun: true, eintraege: [] })).status === 400, "leere Liste abgelehnt");
  ok((await call(r0, { mode: "prefill-import", dryRun: true, eintraege: EINTRAEGE, entityId: "x" })).status === 400, "entityId im Body abgelehnt, die Firma ist fest");
  ok((await call(r0, { mode: "prefill-import", dryRun: true, eintraege: EINTRAEGE, email: "a@example.invalid" })).status === 400, "Adresse im Body abgelehnt");
  ok((await call(r0, { mode: "dryrun", dryRun: true })).status === 400, "dryRun gilt nur im Modus prefill-import");
  ok((await call(r0, { mode: "owner-preview-link", eintraege: [] })).status === 400, "eintraege gilt nur im Modus prefill-import");
  ok(r0.writes.length === 0 && r0.saved.length === 0, "abgelehnte Aufrufe schreiben nichts");
  ok((await call(rig({ withEntity: false }), { mode: "prefill-import", dryRun: true, eintraege: EINTRAEGE })).status === 409, "ohne die feste Firma 409");
  ok((await call(rig({ withDraft: false }), { mode: "prefill-import", dryRun: true, eintraege: EINTRAEGE })).status === 409, "ohne Entwurf 409");
  const big = Array.from({ length: 401 }, () => ({ feldId: "VK00.vertretung", wert: "x", status: "vorschlag" }));
  ok((await call(r0, { mode: "prefill-import", dryRun: true, eintraege: big })).status === 400, "mehr als 400 Einträge abgelehnt");

  // Dry-Run
  const r1 = rig();
  const before = r1.blobs.get(intakeDraftBlobPath(KEY));
  const dry = await call(r1, { mode: "prefill-import", dryRun: true, eintraege: EINTRAEGE });
  const diff = dry.body.diff as { gesetzt: { feldId: string; status: string }[]; uebersprungen: { feldId: string; grund: string }[]; unbekannt: { feldId: string; grund: string }[] };
  ok(dry.status === 200 && dry.body.dryRun === true && dry.body.mailSent === false, "Dry-Run 200, keine Mail");
  ok(
    diff.gesetzt.map((g) => `${g.feldId}:${g.status}`).join("|") === "VK00.vertretung:vorschlag|BA00.verantwortlich:belegt",
    "Diff gesetzt: nur die leeren Felder mit ihrem Status",
  );
  ok(
    diff.uebersprungen.map((g) => `${g.feldId}:${g.grund}`).join("|") === "VK00.verantwortlich:schon_belegt|BA00.vertretung:bewusst_geleert|VK00.vertretung:doppelt",
    "Diff übersprungen: schon belegt, bewusst geleert, doppelt",
  );
  ok(
    diff.unbekannt.map((g) => `${g.feldId}:${g.grund}`).join("|") === "ZZ99.nichts:feld_unbekannt|VK00.gibtesnicht:feld_unbekannt|F01.sachlich:status_ungueltig|F01.freigabe:wert_ungueltig",
    "Diff unbekannt: Feld, Status und Wert gemeldet",
  );
  ok(r1.writes.length === 0 && r1.saved.length === 0 && r1.blobs.get(intakeDraftBlobPath(KEY)) === before, "Dry-Run schreibt nichts, auch kein Backup");

  // Apply
  const applied = await call(r1, { mode: "prefill-import", dryRun: false, eintraege: EINTRAEGE });
  ok(applied.status === 200 && applied.body.written === true && applied.body.mailSent === false, "Apply 200, keine Mail");
  const after = JSON.parse(r1.blobs.get(intakeDraftBlobPath(KEY))!) as IntakeDraft;
  const k = after.answers.katalog!;
  ok(k.VK00?.values?.verantwortlich === "Kundenantwort Synthetisch", "vorhandene Kundenantwort nie überschrieben");
  ok(k.VK00?.values?.vertretung === "Vertretung Vorschlag" && feldStatus(k.VK00, "vertretung") === "vorschlag", "vorschlag: Wert gesetzt, Status Vorschlag");
  ok(k.VK00?.vorschlagQuelle?.vertretung === "import" && k.BA00?.vorschlagQuelle === undefined, "vorschlag: Quelle import gespeichert, belegt ohne Quelle");
  ok(k.BA00?.values?.verantwortlich === "Beleg Neu" && feldStatus(k.BA00, "verantwortlich") === "bestaetigt" && k.BA00?.vorschlag === undefined, "belegt: Wert gesetzt, als bestätigt gespeichert");
  ok(k.BA00?.values?.vertretung === "" && k.BA00?.vorschlag === undefined, "bewusst geleertes Feld bleibt leer");
  ok(after.revision === 8 && after.entityId === PREFILL_ENTITY_ID && after.draftKey === KEY, "Revision +1, Schlüssel und Firma unverändert");
  const dir = r1.writes.filter((p) => p.startsWith(`${CASE_BACKUP_PREFIX}/`) && p.includes("-prefill-import/"));
  ok(dir.some((p) => p.endsWith("/audit.json")) && dir.some((p) => p.includes("/drafts/")) && dir.some((p) => p.endsWith("/manifest.json")), "Audit, Backup des Entwurfs vorher und Manifest geschrieben");
  const audit = JSON.parse(r1.blobs.get(dir.find((p) => p.endsWith("/audit.json"))!)!) as Record<string, unknown>;
  ok(audit.mailSent === false && audit.mode === "prefill-import" && !JSON.stringify(audit).includes("Kundenantwort"), "Audit ohne Mail und ohne Antworttexte");
  const backupDraft = r1.blobs.get(dir.find((p) => p.includes("/drafts/"))!)!;
  ok(backupDraft === before, "Backup ist der Entwurf vor dem Import, unverändert");

  // Wiederholung ändert nichts mehr
  const again = await call(r1, { mode: "prefill-import", dryRun: false, eintraege: EINTRAEGE });
  ok(again.status === 200 && again.body.written === false && again.body.diff.gesetzt.length === 0, "zweiter Lauf setzt nichts, schreibt nicht");
  ok(r1.saved.length === 1, "genau ein Speichern insgesamt");

  // Offener Vorschlag sperrt, danach Übernehmen
  const sperre = vorschlagSperre(after.answers);
  ok(offeneVorschlaegeAnzahl(after.answers, "m02") === 1, "importierter Vorschlag zählt als offen in Modul 2");
  ok(sperre?.text.includes("Modul 2") === true, "importierter Vorschlag sperrt Erzeugen bis zur Bestätigung");
}

void main();
