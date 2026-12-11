/**
 * Einmalige Datenkorrektur (Endpunkt /api/admin/czichos) mit synthetischen Daten.
 * Prüft: Geheimnis, feste Adress-Begrenzung, Probelauf ohne Schreiben außer Backup,
 * planHash, Apply nur mit passendem Hash, Füllen nur leerer Felder ohne Uploads,
 * Kopie auf neuen Schlüssel (alter Blob bleibt), Mitgliedschaften ohne Token,
 * Index-Umstellung, Audit, zweiter Apply abgelehnt, Angebots-Merkmal.
 * Kein Netz, kein Sheet, kein Blob.
 *
 *   npx tsx scripts/check-czichos-admin.ts
 */
import assert from "node:assert/strict";
import { handleCzichosAdmin, type CaseIo, type EntityRowRaw } from "../lib/czichos-admin";
import {
  CASE_BACKUP_PREFIX,
  CASE_MEMBERS,
  CASE_OWNER,
  columnLetter,
  defaultDraftKey,
  entityDraftKey,
  stableId,
} from "../lib/czichos-case";
import { intakeDraftBlobPath, intakeDraftHash } from "../lib/draft-path";
import { preserveUnknownColumns } from "../lib/entities";
import type { Entity } from "../lib/entities";
import type { Membership } from "../lib/memberships";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const TOKEN = "t".repeat(40);
const GOLD = CASE_MEMBERS[1];
const MANFRED = CASE_MEMBERS[0];
const NOW = new Date("2026-12-11T12:00:00.000Z");

function draft(email: string, answers: unknown, revision: number, change: unknown = {}) {
  return {
    draftKey: defaultDraftKey(email),
    email,
    stripeSessionId: "",
    documentId: "",
    entityId: "",
    step: 3,
    answers,
    revision,
    updatedAt: "2026-12-01T10:00:00.000Z",
    updatedBy: email,
    change,
    pricingModel: "v3",
  };
}

type Rig = {
  io: CaseIo;
  blobs: Map<string, string>;
  writes: string[];
  entities: Entity[];
  memberships: Membership[];
  audits: number;
  grid: { header: string[]; rows: string[][] };
  cells: string[];
  forgotten: string[];
};

function rig(): Rig {
  const blobs = new Map<string, string>();
  const put = (key: string, body: unknown) => blobs.set(intakeDraftBlobPath(key), JSON.stringify(body));
  put(
    defaultDraftKey(CASE_OWNER),
    draft(
      CASE_OWNER,
      {
        katalog: { A01: { values: { company: "Synthetic Alpha GmbH", standort: "", rechtsform: "GmbH" } }, F01: { buchhaltung: "" } },
        module: { status: { m08: { uploadUrl: "", note: "" } } },
      },
      10,
    ),
  );
  put(
    defaultDraftKey(GOLD),
    draft(
      GOLD,
      {
        katalog: { A01: { values: { company: "Synthetic Beta", standort: "Teststadt", rechtsform: "AG" } }, F01: { buchhaltung: "Programm X" } },
        module: { status: { m08: { uploadUrl: "https://example.invalid/gobd/uploads/g/m08/a.pdf", note: "Notiz" } } },
      },
      361,
      { validFrom: "2026-12-01", changedBy: GOLD },
    ),
  );
  put(defaultDraftKey(MANFRED), draft(MANFRED, { katalog: { A01: { values: { company: "Synthetic Gamma" } } } }, 4));
  blobs.set(
    `gobd/draft-index/${intakeDraftHash(CASE_OWNER)}.json`,
    JSON.stringify({ entries: [{ draftKey: defaultDraftKey(CASE_OWNER), updatedAt: "2026-12-01T10:00:00.000Z" }] }),
  );
  const r: Rig = {
    blobs,
    writes: [],
    entities: [],
    memberships: [],
    audits: 0,
    grid: { header: ["entity_id", "user_email", "name", "street", "zip", "city", "stnr", "ust_id", "created_at", "updated_at", "checkout_prefill", "other_col"], rows: [] },
    cells: [],
    forgotten: [],
    io: null as unknown as CaseIo,
  };
  r.io = {
    async readBlob(path) {
      return blobs.get(path) ?? null;
    },
    async writeBlob(path, body) {
      assert.ok(!blobs.has(path), "backup path is new");
      blobs.set(path, body);
      r.writes.push(path);
    },
    async listEntities(email) {
      return r.entities.filter((e) => e.userEmail === email);
    },
    async listMemberships() {
      return r.memberships;
    },
    async createEntity(entityId, name) {
      r.entities.push({ entityId, userEmail: CASE_OWNER, name, street: "", zip: "", city: "", stnr: "", ustId: "", createdAt: "x", updatedAt: "x", checkoutPrefill: "done" });
      r.grid.rows.push([entityId, CASE_OWNER, name, "", "", "", "", "", "x", "x", "done", "keep-me"]);
    },
    async saveDraft(d) {
      blobs.set(intakeDraftBlobPath(d.draftKey), JSON.stringify(d));
    },
    async rememberDraft(d) {
      const path = `gobd/draft-index/${intakeDraftHash(d.email)}.json`;
      const cur = JSON.parse(blobs.get(path) ?? '{"entries":[]}') as { entries: { draftKey: string; updatedAt: string }[] };
      blobs.set(path, JSON.stringify({ entries: [{ draftKey: d.draftKey, updatedAt: d.updatedAt }, ...cur.entries.filter((e) => e.draftKey !== d.draftKey)] }));
      return true;
    },
    async forgetDraft(email, key) {
      r.forgotten.push(key);
      const path = `gobd/draft-index/${intakeDraftHash(email)}.json`;
      const cur = JSON.parse(blobs.get(path) ?? '{"entries":[]}') as { entries: { draftKey: string }[] };
      blobs.set(path, JSON.stringify({ entries: cur.entries.filter((e) => e.draftKey !== key) }));
    },
    async insertMembership(row) {
      r.memberships.push(row);
    },
    async audit() {
      r.audits += 1;
    },
    async readEntityRow(entityId): Promise<EntityRowRaw | null> {
      const idx = r.grid.rows.findIndex((row) => row[0] === entityId);
      return idx < 0 ? null : { header: [...r.grid.header], row: [...r.grid.rows[idx]!], rowNumber: idx + 2 };
    },
    async writeCell(cell, value) {
      r.cells.push(`${cell}=${value}`);
      const col = [...cell.matchAll(/[A-Z]+/g)][0]![0]!;
      const rowNum = Number(cell.slice(col.length));
      let index = 0;
      for (const ch of col) index = index * 26 + (ch.charCodeAt(0) - 64);
      index -= 1;
      if (rowNum === 1) r.grid.header[index] = value;
      else r.grid.rows[rowNum - 2]![index] = value;
    },
  };
  return r;
}

function req(body: unknown, headers: Record<string, string> = { authorization: `Bearer ${TOKEN}` }, method = "POST") {
  return new Request("https://example.invalid/api/admin/czichos", {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

let tick = 0;
async function call(r: Rig, body: unknown, headers?: Record<string, string>) {
  tick += 1;
  return handleCzichosAdmin(req(body, headers), { io: r.io, token: TOKEN, now: new Date(NOW.getTime() + tick * 1000) });
}

async function main() {
  // --- Geheimnis und Begrenzung
  const r0 = rig();
  ok((await handleCzichosAdmin(req({ mode: "dryrun" }), { io: r0.io, token: "" })).status === 404, "ohne ADMIN_TOKEN 404");
  ok((await call(r0, { mode: "dryrun" }, {})).status === 401, "ohne Authorization 401");
  ok((await call(r0, { mode: "dryrun" }, { authorization: "Bearer falsch" })).status === 401, "falsches Geheimnis 401");
  ok((await call(r0, { mode: "dryrun" }, { authorization: `Bearer ${TOKEN}x` })).status === 401, "Geheimnis mit anderer Länge 401");
  ok((await handleCzichosAdmin(req({}, {}, "GET"), { io: r0.io, token: TOKEN })).status === 405, "GET 405");
  ok((await call(r0, { mode: "dryrun", email: "other@example.invalid" })).status === 400, "fremde Adresse im Body abgelehnt");
  ok((await call(r0, { mode: "dryrun", entityId: "x" })).status === 400, "entityId im Body abgelehnt");
  ok((await call(r0, { mode: "wipe" })).status === 400, "unbekannter Modus abgelehnt");
  ok(r0.writes.length === 0 && r0.entities.length === 0, "abgelehnte Aufrufe schreiben nichts");

  // --- Probelauf
  const r = rig();
  const before = new Map(r.blobs);
  const dry = await call(r, { mode: "dryrun" });
  const dryBody = dry.body as { ok: boolean; planHash: string; applied: boolean; diff: ReturnType<typeof JSON.parse> };
  ok(dry.status === 200 && dryBody.ok && /^[0-9a-f]{64}$/.test(dryBody.planHash), "Probelauf liefert planHash");
  ok(dryBody.applied === false, "Probelauf: noch nicht angewendet");
  ok(r.writes.length > 0 && r.writes.every((p) => p.startsWith(`${CASE_BACKUP_PREFIX}/`)), "Probelauf schreibt nur unter gobd/backups/czichos-2026-12/");
  ok(r.writes.some((p) => p.endsWith("/manifest.json")), "Backup mit Manifest (sha256)");
  ok(r.writes.filter((p) => p.includes("/drafts/")).length === 3, "alle drei Entwürfe im Backup");
  for (const [path, body] of before) ok(r.blobs.get(path) === body, `Quelle unverändert: ${path.slice(0, 22)}…`);
  ok(r.entities.length === 0 && r.memberships.length === 0 && r.audits === 0, "Probelauf legt nichts an");
  const text = JSON.stringify(dry.body);
  ok(!text.includes("Synthetic") && !text.includes("Teststadt") && !text.includes("Programm X"), "Antwort ohne Klartext-Inhalte");
  const filled = (dryBody.diff.filled as { path: string }[]).map((f) => f.path).sort();
  ok(
    JSON.stringify(filled) === JSON.stringify(["answers.katalog.A01.values.standort", "answers.katalog.F01.buchhaltung", "answers.module.status.m08.note", "change.validFrom"].sort()),
    "gefüllt werden nur leere Felder",
  );
  ok((dryBody.diff.skippedUpload as string[]).includes("answers.module.status.m08.uploadUrl"), "Upload-Feld übersprungen");
  ok((dryBody.diff.conflicts as string[]).includes("answers.katalog.A01.values.rechtsform"), "Konflikt gemeldet, Ziel bleibt");
  ok(dryBody.diff.skippedIdentity.includes("change.changedBy"), "Identität der Quelle nicht übernommen");
  ok(dryBody.diff.manfred.present === true && dryBody.diff.manfred.revision === 4, "Manfred-Entwurf nur berichtet");

  // --- Apply: Hash
  const w0 = r.writes.length;
  ok((await call(r, { mode: "apply" })).status === 409, "apply ohne planHash abgelehnt");
  ok((await call(r, { mode: "apply", planHash: "0".repeat(64) })).status === 409, "apply mit falschem planHash abgelehnt");
  ok(r.writes.length === w0 && r.entities.length === 0, "abgelehntes apply schreibt nichts");
  const tampered = rig();
  const hash2 = ((await call(tampered, { mode: "dryrun" })).body as { planHash: string }).planHash;
  ok(hash2 === dryBody.planHash, "planHash ist reproduzierbar");
  tampered.blobs.set(intakeDraftBlobPath(defaultDraftKey(CASE_OWNER)), tampered.blobs.get(intakeDraftBlobPath(defaultDraftKey(CASE_OWNER)))!.replace('"revision":10', '"revision":11'));
  ok((await call(tampered, { mode: "apply", planHash: dryBody.planHash })).status === 409, "geänderter Entwurf: apply abgelehnt");

  // --- Apply
  const oldOwner = r.blobs.get(intakeDraftBlobPath(defaultDraftKey(CASE_OWNER)))!;
  const done = await call(r, { mode: "apply", planHash: dryBody.planHash });
  ok(done.status === 200, "apply mit passendem Hash");
  const entityId = stableId("entity");
  ok(r.entities.length === 1 && r.entities[0]!.entityId === entityId && r.entities[0]!.userEmail === CASE_OWNER, "Firmenzeile für den Inhaber");
  ok(r.entities[0]!.name === "Synthetic Alpha GmbH", "Firmenname aus dem Entwurf des Inhabers");
  ok(r.blobs.get(intakeDraftBlobPath(defaultDraftKey(CASE_OWNER))) === oldOwner, "alter Entwurfs-Blob bleibt unverändert");
  const moved = JSON.parse(r.blobs.get(intakeDraftBlobPath(entityDraftKey(entityId)))!);
  ok(moved.draftKey === entityDraftKey(entityId) && moved.entityId === entityId && moved.revision === 11, "Kopie unter neuem Schlüssel, entityId, Revision +1");
  ok(moved.answers.katalog.A01.values.rechtsform === "GmbH" && moved.answers.katalog.A01.values.standort === "Teststadt", "gefüllte Felder, Konflikt behält Inhaber-Wert");
  ok(moved.answers.module.status.m08.uploadUrl === "" && moved.answers.module.status.m08.note === "Notiz", "Upload nicht übernommen");
  ok(!moved.change.changedBy && moved.change.validFrom === "2026-12-01", "changedBy bleibt leer");
  const idx = JSON.parse(r.blobs.get(`gobd/draft-index/${intakeDraftHash(CASE_OWNER)}.json`)!) as { entries: { draftKey: string }[] };
  ok(idx.entries.length === 1 && idx.entries[0]!.draftKey === entityDraftKey(entityId), "Index zeigt auf neuen Schlüssel, alter Eintrag entfernt");
  ok(r.memberships.length === 2 && r.memberships.every((m) => m.status === "active" && m.tokenHash === "" && m.moduleIds === "" && m.entityId === entityId && m.ownerEmail === CASE_OWNER), "zwei aktive Mitgliedschaften ohne Token, alle Module");
  ok(r.memberships.map((m) => m.memberEmail).sort().join() === [...CASE_MEMBERS].sort().join(), "Mitglieder sind genau die zwei festen Adressen");
  ok(r.audits === 2, "zwei Audit-Einträge");
  ok(r.writes.some((p, i) => i >= w0 && p.endsWith("/manifest.json")), "apply schreibt zuerst ein frisches Backup");
  ok((await call(r, { mode: "apply", planHash: dryBody.planHash })).status === 409, "zweites apply abgelehnt");

  // --- Angebots-Merkmal
  const fresh = rig();
  ok((await call(fresh, { mode: "set-offer-flag", value: "1" })).status === 409, "set-offer-flag vor apply abgelehnt");
  ok((await call(r, { mode: "set-offer-flag", value: "yes" })).status === 400, "set-offer-flag: nur 1 oder leer");
  const w1 = r.writes.length;
  const flag = await call(r, { mode: "set-offer-flag", value: "1" });
  ok(flag.status === 200 && (flag.body as { headerAdded: boolean }).headerAdded === true, "Spalte offer_dauerhaft_card angelegt");
  ok(r.grid.header.length === 13 && r.grid.header[12] === "offer_dauerhaft_card" && r.grid.rows[0]![12] === "1", "Merkmal gesetzt");
  ok(r.grid.rows[0]![11] === "keep-me" && r.grid.header[11] === "other_col", "andere Spalten unberührt");
  ok(r.cells.length === 2 && r.cells[0] === "M1=offer_dauerhaft_card" && r.cells[1] === "M2=1", "genau zwei Zellen geschrieben");
  ok(r.writes.slice(w1).some((p) => p.endsWith("/entity-row-before-offer-flag.json")), "Zeile vorher gesichert");
  const clear = await call(r, { mode: "set-offer-flag", value: "" });
  ok(clear.status === 200 && (clear.body as { headerAdded: boolean }).headerAdded === false && r.grid.rows[0]![12] === "", "Merkmal wieder entfernt, Spalte bleibt");

  // --- Hilfsfunktionen
  ok(columnLetter(0) === "A" && columnLetter(25) === "Z" && columnLetter(26) === "AA" && columnLetter(12) === "M", "Spaltenbuchstaben");
  const header = ["entity_id", "name", "offer_dauerhaft_card"];
  ok(JSON.stringify(preserveUnknownColumns(header, ["a", "b", ""], ["a", "old", "1"])) === JSON.stringify(["a", "b", "1"]), "Firmenzeilen-Update erhält unbekannte Spalten");
  ok(stableId("entity") === stableId("entity") && stableId("entity") !== stableId("x"), "stabile IDs");

  console.log("\ncheck-czichos-admin: alle Prüfungen bestanden");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
