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
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { handleCzichosAdmin, type CaseIo, type EntityRowRaw } from "../lib/czichos-admin";
import {
  CASE_BACKUP_PREFIX,
  CASE_MEMBERS,
  CASE_OWNER,
  TEST_COMPANY_NAME,
  TEST_MEMBERS,
  TEST_OWNER,
  columnLetter,
  testEntityId,
  defaultDraftKey,
  entityDraftKey,
  stableId,
} from "../lib/czichos-case";
import { ALL_MARKER, M08_MARKER, PREVIOUS_APPLY_BACKUP, VISIBILITY_MARKER } from "../lib/czichos-visibility";
import { CASE_BACKUP_PREFIX as CBP } from "../lib/czichos-case";
import { customerUploadHref } from "../lib/blob-ref";
import { intakeDraftBlobPath, intakeDraftHash } from "../lib/draft-path";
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
  blobCopies: string[];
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
    blobCopies: [],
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
    async createEntity(entityId, name, ownerEmail = CASE_OWNER, address) {
      r.entities.push({ entityId, userEmail: ownerEmail, name, street: address?.street ?? "", zip: address?.zip ?? "", city: address?.city ?? "", stnr: "", ustId: "", createdAt: "x", updatedAt: "x", checkoutPrefill: "done" });
      r.grid.rows.push([entityId, ownerEmail, name, "", "", "", "", "", "x", "x", "done", "keep-me"]);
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
    async replaceMembership(row) {
      const i = r.memberships.findIndex((m) => m.membershipId === row.membershipId);
      assert.ok(i >= 0, "replace trifft vorhandene Zeile");
      r.memberships[i] = row;
    },
    async audit() {
      r.audits += 1;
    },
    async readEntityRow(entityId): Promise<EntityRowRaw | null> {
      const idx = r.grid.rows.findIndex((row) => row[0] === entityId);
      return idx < 0 ? null : { header: [...r.grid.header], row: [...r.grid.rows[idx]!], rowNumber: idx + 2 };
    },
    async blobInfo(p) {
      assert.ok(p.startsWith("gobd/uploads/"), "blobInfo nur für Uploads");
      const body = blobs.get(p);
      return body == null ? null : { size: body.length, contentType: "application/pdf" };
    },
    async copyBlob(from, to) {
      assert.ok(from.startsWith("gobd/uploads/") && to.startsWith("gobd/uploads/"), "copyBlob nur für Uploads");
      assert.ok(!blobs.has(to), "Ziel wird nie überschrieben");
      blobs.set(to, blobs.get(from)!);
      r.blobCopies.push(to);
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
  process.chdir(mkdtempSync(path.join(tmpdir(), "czichos-admin-")));
  process.env.MAGIC_LINK_SECRET = "check-czichos-admin-secret";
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

  // --- Besitzer-Vorschau-Link
  ok((await call(r0, { mode: "owner-preview-link" }, {})).status === 401, "owner-preview-link ohne Geheimnis 401");
  ok((await call(r0, { mode: "owner-preview-link" }, { authorization: "Bearer falsch" })).status === 401, "owner-preview-link mit falschem Geheimnis 401");
  ok((await call(r0, { mode: "preview-link" })).status === 400, "alter Modusname nicht mehr vorhanden");
  const pl = await call(r0, { mode: "owner-preview-link", sessionMinutes: 500 });
  const plb = pl.body as { url: string; sessionMinutes: number; singleUse: boolean };
  ok(pl.status === 200 && plb.url.includes("/api/preview/start?t=") && plb.singleUse === true && plb.sessionMinutes === 120, "owner-preview-link: Einmal-Link, Sitzung auf 120 min gedeckelt");
  ok(!JSON.stringify(pl.body).includes(CASE_OWNER) && r0.writes.length === 0 && r0.entities.length === 0, "Antwort ohne Adresse, kein Daten- oder Backup-Schreiben");
  ok((await call(r0, { mode: "owner-preview-link", email: CASE_OWNER })).status === 400, "owner-preview-link nimmt keine Adresse aus dem Body");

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

  // --- Testfirma für die Abnahme
  const t = rig();
  const customerBlobs = new Map(t.blobs);
  ok((await call(t, { mode: "test-company-teardown" })).status === 409, "teardown vor setup abgelehnt");
  ok((await call(t, { mode: "set-offer-flag", target: "testfirma", value: "1" })).status === 409, "Testfirma-Merkmal vor setup abgelehnt");
  ok((await call(t, { mode: "set-offer-flag", target: "anders", value: "1" })).status === 400, "unbekanntes target abgelehnt");
  ok(TEST_OWNER === "gobd-test+d417o@mail.grokbot.com" && TEST_MEMBERS.join() === "gobd-test+d417m1@mail.grokbot.com,gobd-test+d417m2@mail.grokbot.com", "Testadressen sind die Tester-Postfächer");
  const setup = await call(t, { mode: "test-company-setup" });
  ok(setup.status === 200, "setup");
  ok(t.entities.length === 1 && t.entities[0]!.userEmail === TEST_OWNER && t.entities[0]!.entityId === testEntityId() && t.entities[0]!.name === TEST_COMPANY_NAME, "Testfirma für den Test-Inhaber");
  ok(t.memberships.length === 2 && t.memberships.every((m) => m.status === "active" && m.tokenHash === "" && m.moduleIds === "" && m.ownerEmail === TEST_OWNER && m.entityId === testEntityId()), "zwei aktive Test-Mitgliedschaften ohne Token, alle Module");
  ok(t.memberships.map((m) => m.memberEmail).sort().join() === [...TEST_MEMBERS].sort().join(), "Mitglieder sind genau die zwei Test-Adressen");
  ok(t.audits === 0 && t.writes.length === 0, "setup: kein Audit, kein Backup-Schreiben, nichts von den Kundendaten");
  const again = await call(t, { mode: "test-company-setup" });
  ok(again.status === 200 && t.entities.length === 1 && t.memberships.length === 2, "setup ist idempotent");
  const tflag = await call(t, { mode: "set-offer-flag", target: "testfirma", value: "1" });
  ok(tflag.status === 200 && t.grid.rows[0]![12] === "1" && t.grid.header[12] === "offer_dauerhaft_card" && t.grid.rows[0]![11] === "keep-me", "Testfirma-Merkmal gesetzt, andere Spalten unberührt");
  ok(t.writes.every((p) => p.includes("-testfirma-")), "Testfirma-Backups getrennt, keine Kunden-Entwürfe darin");
  ok(t.entities.every((e) => e.userEmail === TEST_OWNER) && t.memberships.every((m) => m.ownerEmail === TEST_OWNER), "keine Kundenzeile angefasst");
  for (const [path, body] of customerBlobs) ok(t.blobs.get(path) === body, `Kunden-Blob unverändert: ${path.slice(0, 22)}…`);
  const down = await call(t, { mode: "test-company-teardown" });
  ok(down.status === 200 && t.grid.rows[0]![12] === "", "teardown: Merkmal entfernt");
  ok(t.memberships.length === 2 && t.memberships.every((m) => m.status === "revoked" && m.revokedAt !== ""), "teardown: beide Mitgliedschaften revoked, Zeilen bleiben");
  ok(t.entities.length === 1 && t.grid.rows.length === 1, "teardown: Firmenzeile bleibt");
  const downAgain = await call(t, { mode: "test-company-teardown" });
  ok(downAgain.status === 200 && (downAgain.body as { done: string[] }).done.length === 0, "teardown ist idempotent");
  ok((await call(t, { mode: "set-offer-flag", target: "testfirma", value: "1" })).status === 409, "nach teardown kein Merkmal ohne neues setup");
  ok((await call(t, { mode: "test-company-setup" })).status === 200 && t.memberships.length === 2 && t.memberships.every((m) => m.status === "active"), "erneutes setup aktiviert dieselben Zeilen wieder");
  ok((await call(t, { mode: "test-company-setup", email: TEST_OWNER })).status === 400, "setup nimmt keine Adresse aus dem Body");
  const foreign = rig();
  foreign.entities.push({ entityId: "fremd", userEmail: TEST_OWNER, name: "x", street: "", zip: "", city: "", stnr: "", ustId: "", createdAt: "", updatedAt: "", checkoutPrefill: "" });
  ok((await call(foreign, { mode: "test-company-setup" })).status === 409, "setup bricht ab, wenn der Test-Inhaber eine andere Firma hat");
  const czichosFlagBlocked = await call(foreign, { mode: "set-offer-flag", target: "czichos", value: "1" });
  ok(czichosFlagBlocked.status === 409, "czichos-Merkmal braucht weiter apply");

  // --- Anschrift der Firmenzeile
  const setStandort = (r: Rig, email: string, standort: string) => {
    const p = intakeDraftBlobPath(defaultDraftKey(email));
    const d = JSON.parse(r.blobs.get(p)!);
    d.answers.katalog.A01.values.standort = standort;
    r.blobs.set(p, JSON.stringify(d));
  };
  const applyWith = async (r: Rig) => {
    const h = ((await call(r, { mode: "dryrun" })).body as { planHash: string }).planHash;
    return call(r, { mode: "apply", planHash: h });
  };
    ok(r.entities[0]!.street === "" && r.entities[0]!.zip === "" && r.entities[0]!.city === "Teststadt", "Inhaber ohne Anschrift: Ortsname von goldmail steht in city");
  const a0 = rig();
  for (const email of [GOLD]) {
    const pth = intakeDraftBlobPath(defaultDraftKey(email));
    const d = JSON.parse(a0.blobs.get(pth)!);
    d.answers.katalog.A01.values.standort = "";
    a0.blobs.set(pth, JSON.stringify(d));
  }
  ok((await applyWith(a0)).status === 200 && a0.entities[0]!.street === "" && a0.entities[0]!.zip === "" && a0.entities[0]!.city === "", "ohne Anschrift in den drei Entwürfen bleibt die Adresse leer");
  const a1 = rig();
  setStandort(a1, CASE_OWNER, "Testweg 5, 12345 Teststadt");
  setStandort(a1, GOLD, "Anderer Weg 9, 54321 Andersort");
  const d1 = (await call(a1, { mode: "dryrun" })).body as { planHash: string; diff: { entity: { address: { source: string; street: string } } } };
  ok(d1.diff.entity.address.source === "fibu", "Anschrift: Inhaber zuerst, Quelle im Diff");
  ok(!JSON.stringify(d1.diff.entity.address).includes("Testweg") && d1.diff.entity.address.street.startsWith("Tes"), "Anschrift im Diff maskiert");
  ok((await call(a1, { mode: "apply", planHash: d1.planHash })).status === 200 && a1.entities[0]!.street === "Testweg 5" && a1.entities[0]!.zip === "12345" && a1.entities[0]!.city === "Teststadt", "Anschrift des Inhabers vollständig übernommen");
  const a2 = rig();
  setStandort(a2, GOLD, "Goldweg 3, 20095 Hamburg");
  setStandort(a2, MANFRED, "Manfredweg 1, 30159 Hannover");
  const d2 = (await call(a2, { mode: "dryrun" })).body as { diff: { entity: { address: { source: string } } } };
  ok(d2.diff.entity.address.source === "goldmail", "ohne Inhaber-Anschrift: goldmail vor manfred");
  ok((await applyWith(a2)).status === 200 && a2.entities[0]!.street === "Goldweg 3" && a2.entities[0]!.city === "Hamburg", "Anschrift aus goldmail, nicht gemischt");
  const a3 = rig();
  setStandort(a3, GOLD, "");
  setStandort(a3, MANFRED, "30159 Hannover");
  const d3 = (await call(a3, { mode: "dryrun" })).body as { diff: { entity: { address: { source: string } } } };
  ok(d3.diff.entity.address.source === "manfred", "nur manfred hat eine Anschrift");
  ok((await applyWith(a3)).status === 200 && a3.entities[0]!.street === "" && a3.entities[0]!.zip === "30159" && a3.entities[0]!.city === "Hannover", "PLZ und Ort ohne Straße");
  const a4 = rig();
  setStandort(a4, CASE_OWNER, "nur ein Ortsname");
  ok((await applyWith(a4)).status === 200 && a4.entities[0]!.street === "" && a4.entities[0]!.zip === "" && a4.entities[0]!.city === "nur ein Ortsname", "nur ein Ortsname in street landet in city");
  const a5 = rig();
  setStandort(a5, GOLD, "Goldweg 3, 20095 Hamburg");
  const h5 = ((await call(a5, { mode: "dryrun" })).body as { planHash: string }).planHash;
  setStandort(a5, GOLD, "Goldweg 4, 20095 Hamburg");
  ok((await call(a5, { mode: "apply", planHash: h5 })).status === 409, "geänderte Anschrift ändert den planHash: apply abgelehnt");

  // --- Prod-Probelauf 1: Nachbesserungen
  type Dry = {
    ok: boolean;
    planHash: string;
    problems: string[];
    ownerDraft: string;
    ownedEntities: number;
    diff: {
      entity: { entityId: string; mode: string; address: { source: string; street?: string; city?: string } };
      filled: { path: string }[];
      skippedUpload: string[];
      skippedStatus: string[];
      skippedRef: string[];
    };
  };
  const dryOf = async (r: Rig) => (await call(r, { mode: "dryrun" })).body as Dry;
  const editDraft = (r: Rig, key: string, fn: (d: { answers: Record<string, any>; draftKey: string; entityId: string }) => void) => {
    const p = intakeDraftBlobPath(key);
    const d = JSON.parse(r.blobs.get(p)!);
    fn(d);
    r.blobs.set(p, JSON.stringify(d));
  };
  const addIndex = (r: Rig, key: string) => {
    const p = `gobd/draft-index/${intakeDraftHash(CASE_OWNER)}.json`;
    const cur = JSON.parse(r.blobs.get(p)!) as { entries: { draftKey: string }[] };
    cur.entries.push({ draftKey: key });
    r.blobs.set(p, JSON.stringify(cur));
  };
  const ownEntity = (r: Rig, id: string) =>
    r.entities.push({ entityId: id, userEmail: CASE_OWNER, name: "Synthetic Vorhanden", street: "Alt", zip: "1", city: "Alt", stnr: "", ustId: "", createdAt: "", updatedAt: "", checkoutPrefill: "" });

  // 1a: Inhaber hat genau eine vorhandene Firma -> diese wird Ziel
  const e1 = rig();
  ownEntity(e1, "vorhanden-1");
  const de1 = await dryOf(e1);
  ok(de1.ok && de1.problems.length === 0 && de1.ownedEntities === 1 && de1.diff.entity.mode === "existing" && de1.diff.entity.entityId === "vorhanden-1", "vorhandene Firma des Inhabers wird Ziel, Probelauf ohne Problem");
  ok(de1.ownerDraft === "default", "Quelle des Inhabers ist der default-Entwurf");
  const ae1 = await call(e1, { mode: "apply", planHash: de1.planHash });
  ok(ae1.status === 200 && e1.entities.length === 1 && e1.entities[0]!.entityId === "vorhanden-1", "apply legt keine zweite Firma an, vorhandene Zeile bleibt");
  ok(e1.entities[0]!.street === "Alt", "vorhandene Firmenzeile wird nicht überschrieben");
  const movedE1 = JSON.parse(e1.blobs.get(intakeDraftBlobPath(entityDraftKey("vorhanden-1")))!);
  ok(movedE1.entityId === "vorhanden-1" && movedE1.draftKey === entityDraftKey("vorhanden-1"), "Entwurf liegt unter der vorhandenen Firma");
  ok(e1.memberships.length === 2 && e1.memberships.every((m) => m.entityId === "vorhanden-1"), "Mitgliedschaften an der vorhandenen Firma");
  ok((await call(e1, { mode: "apply", planHash: de1.planHash })).status === 409, "zweites apply auf vorhandener Firma abgelehnt");

  // 1b: Inhaber hat zwei Firmen -> Problem in Probelauf und Apply
  const e2 = rig();
  ownEntity(e2, "vorhanden-1");
  ownEntity(e2, "vorhanden-2");
  const de2 = await dryOf(e2);
  ok(!de2.ok && de2.problems.includes("owner_has_multiple_entities"), "zwei Firmen des Inhabers: Probelauf meldet Problem");
  const we2 = e2.writes.filter((p) => !p.startsWith(`${CASE_BACKUP_PREFIX}/`)).length;
  ok((await call(e2, { mode: "apply", planHash: de2.planHash })).status === 409 && e2.entities.length === 2 && e2.memberships.length === 0 && we2 === 0, "apply lehnt denselben Fall ab, nichts geschrieben");

  // 1c: Ziel-Entwurf unter der vorhandenen Firma existiert schon, Quelle ist der default-Entwurf
  const e3 = rig();
  ownEntity(e3, "vorhanden-1");
  e3.blobs.set(intakeDraftBlobPath(entityDraftKey("vorhanden-1")), JSON.stringify({ ...draft(CASE_OWNER, {}, 2), draftKey: entityDraftKey("vorhanden-1") }));
  const de3 = await dryOf(e3);
  ok(!de3.ok && de3.problems.includes("target_draft_exists"), "fremder Ziel-Entwurf: Probelauf meldet Problem");
  ok((await call(e3, { mode: "apply", planHash: de3.planHash })).status === 409, "fremder Ziel-Entwurf: apply abgelehnt");

  // 1d: kein default-Entwurf, Inhaber-Entwurf hängt an der vorhandenen Firma
  const e4 = rig();
  ownEntity(e4, "vorhanden-1");
  const bound = { ...draft(CASE_OWNER, { katalog: { A01: { values: { company: "Synthetic Alpha GmbH", standort: "" } }, F01: { buchhaltung: "" } } }, 20), draftKey: entityDraftKey("vorhanden-1"), entityId: "vorhanden-1" };
  e4.blobs.delete(intakeDraftBlobPath(defaultDraftKey(CASE_OWNER)));
  e4.blobs.set(intakeDraftBlobPath(entityDraftKey("vorhanden-1")), JSON.stringify(bound));
  e4.blobs.set(`gobd/draft-index/${intakeDraftHash(CASE_OWNER)}.json`, JSON.stringify({ entries: [{ draftKey: entityDraftKey("vorhanden-1") }] }));
  const de4 = await dryOf(e4);
  ok(de4.ok && de4.ownerDraft === "entity-bound" && !de4.problems.includes("target_draft_exists"), "Inhaber-Entwurf an der Firma wird Quelle, kein Ziel-Konflikt");
  const boundBefore = e4.blobs.get(intakeDraftBlobPath(entityDraftKey("vorhanden-1")));
  ok(e4.writes.some((p) => p.endsWith(`/drafts/${intakeDraftHash(entityDraftKey("vorhanden-1"))}.json`)), "Entwurf an der Firma im Backup");
  ok((await call(e4, { mode: "apply", planHash: de4.planHash })).status === 200 && e4.entities.length === 1, "apply auf Entwurf an der Firma");
  const afterE4 = JSON.parse(e4.blobs.get(intakeDraftBlobPath(entityDraftKey("vorhanden-1")))!);
  ok(boundBefore !== JSON.stringify(afterE4) && afterE4.answers.katalog.F01.buchhaltung === "Programm X" && afterE4.revision === 21, "Entwurf an der Firma mit Merge fortgeschrieben");
  ok(e4.forgotten.length === 0, "kein Index-Eintrag entfernt, wenn Quelle und Ziel gleich sind");
  ok((await call(e4, { mode: "apply", planHash: de4.planHash })).status === 409, "zweites apply danach abgelehnt");

  // 1e: default-Entwurf und Entwurf an der Firma beide vorhanden -> Problem
  const e5 = rig();
  ownEntity(e5, "vorhanden-1");
  e5.blobs.set(intakeDraftBlobPath(entityDraftKey("vorhanden-1")), JSON.stringify(bound));
  addIndex(e5, entityDraftKey("vorhanden-1"));
  const de5 = await dryOf(e5);
  ok(!de5.ok && de5.problems.includes("owner_has_two_drafts"), "zwei Inhaber-Entwürfe: Probelauf meldet Problem");
  ok((await call(e5, { mode: "apply", planHash: de5.planHash })).status === 409, "zwei Inhaber-Entwürfe: apply abgelehnt");

  // 2: Status nur mit übernommenen Werten
  const s1 = rig();
  editDraft(s1, defaultDraftKey(CASE_OWNER), (d) => {
    d.answers.katalog.KA01 = { status: "", values: { art: "eigene Art" } };
    d.answers.katalog.UO02 = { status: "", values: { frage: "Antwort des Inhabers" } };
  });
  editDraft(s1, defaultDraftKey(GOLD), (d) => {
    d.answers.katalog.KA01 = { status: "bestaetigt", values: { art: "", system: "System G" } };
    d.answers.katalog.UO02 = { status: "bestaetigt", values: { frage: "andere Antwort" } };
  });
  const ds1 = await dryOf(s1);
  const filledS1 = ds1.diff.filled.map((f) => f.path);
  ok(filledS1.includes("answers.katalog.KA01.status") && filledS1.includes("answers.katalog.KA01.values.system"), "Status übernommen, wenn Werte derselben Frage aus der Quelle kommen");
  ok(!filledS1.includes("answers.katalog.UO02.status") && ds1.diff.skippedStatus.includes("answers.katalog.UO02.status"), "Status ohne übernommene Werte weggelassen");
  await call(s1, { mode: "apply", planHash: ds1.planHash });
  const ms1 = JSON.parse(s1.blobs.get(intakeDraftBlobPath(entityDraftKey(stableId("entity"))))!);
  ok(ms1.answers.katalog.UO02.status === undefined && ms1.answers.katalog.UO02.values.frage === "Antwort des Inhabers", "eigene unbestätigte Antwort bleibt unbestätigt");
  ok(ms1.answers.katalog.KA01.status === "bestaetigt", "bestätigter Status mit Quelle gesetzt");

  // 3: ref zu einem Upload
  const f1 = rig();
  editDraft(f1, defaultDraftKey(CASE_OWNER), (d) => {
    d.answers.module.status.m08 = { uploadUrl: "", uploadName: "", ref: "", note: "" };
    d.answers.module.status.m09 = { ref: "" };
    d.answers.module.status.m10 = { ref: "" };
  });
  editDraft(f1, defaultDraftKey(GOLD), (d) => {
    d.answers.module.status.m08 = { uploadUrl: "https://example.invalid/gobd/uploads/g/m08/a.pdf", uploadName: "a.pdf", ref: "Kassenbericht extern", note: "Notiz" };
    d.answers.module.status.m09 = { ref: "Ablage/Handbuch.pdf" };
    d.answers.module.status.m10 = { ref: "Handbuch Kasse, Ordner 3" };
  });
  const df1 = await dryOf(f1);
  const filledF1 = df1.diff.filled.map((f) => f.path);
  ok(!filledF1.includes("answers.module.status.m08.ref") && df1.diff.skippedRef.includes("answers.module.status.m08.ref"), "ref neben Upload weggelassen");
  ok(!filledF1.includes("answers.module.status.m09.ref") && df1.diff.skippedRef.includes("answers.module.status.m09.ref"), "ref auf Dateinamen weggelassen");
  ok(filledF1.includes("answers.module.status.m10.ref"), "reiner Textverweis ohne Upload bleibt übernommen");

  // 4: Anschrift
  const a6 = rig();
  setStandort(a6, CASE_OWNER, "Musterstraße");
  setStandort(a6, GOLD, "");
  const da6 = await dryOf(a6);
  ok(da6.diff.entity.address.source === "keine", "Straßenwort ohne Hausnummer, PLZ, Ort: keine Anschrift");
  ok((await call(a6, { mode: "apply", planHash: da6.planHash })).status === 200 && a6.entities[0]!.street === "" && a6.entities[0]!.city === "", "unklare Anschrift bleibt leer");
  const a7 = rig();
  setStandort(a7, CASE_OWNER, "Testort 12");
  setStandort(a7, GOLD, "");
  ok((await applyWith(a7)).status === 200 && a7.entities[0]!.street === "" && a7.entities[0]!.city === "", "einzelner Teil mit Ziffer wird nicht übernommen");
  const a7b = rig();
  setStandort(a7b, CASE_OWNER, "Testort 12");
  const da7b = await dryOf(a7b);
  ok(da7b.diff.entity.address.source === "goldmail", "unklare Anschrift des Inhabers: nächste Quelle, ganze Anschrift aus einer Quelle");

  const a8 = rig();
  setStandort(a8, CASE_OWNER, "Bad Test-Ort");
  ok((await applyWith(a8)).status === 200 && a8.entities[0]!.street === "" && a8.entities[0]!.city === "Bad Test-Ort", "Ortsname mit Bindestrich landet in city");

  // --- Modulsichtbarkeit
  type Vis = {
    ok: boolean;
    planHash: string;
    problems: string[];
    diff: {
      rule: string;
      fields: Record<string, { present: boolean; length: number }>;
      moduleStatus: { modul: string; before: string; after: string; beforeMerge: string }[];
      modulesToTool: string[];
      copyKassenart: boolean;
    };
  };
  const visRig = async (opts: { withBackup?: boolean; kassenart?: string; m10?: string | null } = {}) => {
    const r = rig();
    r.entities.push({ entityId: "firma-1", userEmail: CASE_OWNER, name: "Synthetic", street: "", zip: "", city: "", stnr: "", ustId: "", createdAt: "", updatedAt: "", checkoutPrefill: "" });
    const before: Record<string, unknown> = { m01: { status: "tool" }, m08: { status: "offen" }, m09: { status: "offen" } };
    if (opts.m10 !== null) before.m10 = { status: opts.m10 ?? "offen" };
    const target = {
      ...draft(CASE_OWNER, {
        katalog: {
          KA01: { status: "", values: { art: "Art aus Quelle", system: "Kasse S", ...(opts.kassenart ? { kassenart: opts.kassenart } : {}) } },
          WW01: { status: "", values: { system: "WaWi W" } },
          AF01: { values: { ablauf: "Ablauf der Fristen" } },
          BU01: { values: {} },
        },
        module: { version: 1, check: {}, status: { ...before, m16: { status: "offen" }, m17: { status: "extern" } } },
      }, 367),
      draftKey: entityDraftKey("firma-1"),
      entityId: "firma-1",
    };
    r.blobs.set(intakeDraftBlobPath(entityDraftKey("firma-1")), JSON.stringify(target));
    r.blobs.delete(intakeDraftBlobPath(defaultDraftKey(CASE_OWNER)));
    if (opts.withBackup !== false) {
      // fibu vor dem Merge: KA01/WW01/AF01 leer; goldmail mit Werten.
      const ownerBefore = draft(CASE_OWNER, { katalog: { KA01: { values: {} } }, module: { version: 1, check: {}, status: { m10: { status: "offen" }, m16: { status: "offen" } } } }, 366);
      const gold = draft(GOLD, { katalog: { KA01: { values: { art: "Art aus Quelle", system: "Kasse S" } }, WW01: { values: { system: "WaWi W" } }, AF01: { values: { ablauf: "Ablauf der Fristen" } } } }, 361);
      r.blobs.set(`${PREVIOUS_APPLY_BACKUP}/drafts/${intakeDraftHash(defaultDraftKey(CASE_OWNER))}.json`, JSON.stringify(ownerBefore));
      r.blobs.set(`${PREVIOUS_APPLY_BACKUP}/drafts/${intakeDraftHash(defaultDraftKey(GOLD))}.json`, JSON.stringify(gold));
    }
    return r;
  };
  const visDraft = (r: Rig) => JSON.parse(r.blobs.get(intakeDraftBlobPath(entityDraftKey("firma-1")))!);
  const v1 = await visRig();
  const writesBefore = v1.writes.length;
  const dv = (await call(v1, { mode: "module-visibility-dryrun" })).body as Vis;
  const st = Object.fromEntries(dv.diff.moduleStatus.map((m) => [m.modul, m]));
  ok(dv.ok && dv.diff.rule === "merge-filled", "Sichtbarkeit: Regel aus dem Apply-Backup (übernommene Werte)");
  ok(dv.diff.modulesToTool.includes("m10") && dv.diff.modulesToTool.includes("m16"), "offen mit übernommenen Werten wird tool (m10, m16)");
  ok(st.m09!.after === "offen", "offen ohne Werte bleibt unverändert");
  ok(st.m08!.before === "offen" && st.m08!.after === "offen" && !dv.diff.modulesToTool.includes("m08"), "m08 bleibt unberührt");
  ok(st.m17!.after === "extern" && st.m01!.after === "tool", "extern und tool bleiben");
  ok(st.m10!.beforeMerge === "offen" && st.m02!.beforeMerge === "(leer)", "Modulstatus aus dem Apply-Backup vor dem Merge");
  ok(dv.diff.fields["AF01.values.ablauf"]!.present && dv.diff.fields["AF01.values.ablauf"]!.length === "Ablauf der Fristen".length && dv.diff.fields["KA01.values.kassenart"]!.present === false, "Felder: vorhanden und Länge");
  ok(dv.diff.copyKassenart === true, "kassenart leer: art wird übernommen");
  ok(!JSON.stringify(dv).includes("Ablauf der") && !JSON.stringify(dv).includes("WaWi W"), "Probelauf ohne Klartext");
  ok(v1.writes.slice(writesBefore).every((p) => p.startsWith(`${CBP}/`) && p.includes("-module-visibility-dryrun/")), "Probelauf schreibt nur sein Backup");
  ok((await call(v1, { mode: "module-visibility-apply", planHash: "0".repeat(64) })).status === 409, "falscher planHash: 409");
  ok((await call(v1, { mode: "module-visibility-apply" })).status === 409, "ohne planHash: 409");
  ok(visDraft(v1).revision === 367, "abgelehntes apply ändert nichts");
  const av = await call(v1, { mode: "module-visibility-apply", planHash: dv.planHash });
  const vd = visDraft(v1);
  ok(av.status === 200 && vd.answers.module.status.m10.status === "tool" && vd.answers.module.status.m16.status === "tool" && vd.revision === 368, "apply setzt m10 und m16 auf tool, Revision +1");
  ok(vd.answers.module.status.m08.status === "offen" && vd.answers.module.status.m09.status === "offen", "apply lässt m08 und m09 unverändert");
  ok(vd.answers.katalog.KA01.values.kassenart === "Art aus Quelle", "kassenart aus art übernommen");
  const kat = vd.answers.katalog;
  ok(kat.KA01.status === "" && kat.WW01.status === "" && kat.AF01.status === undefined, "kein Katalog-Status gesetzt");
  ok(v1.writes.some((p) => p.includes("-module-visibility-apply/") && p.includes("/drafts/")), "apply sichert den Entwurf vorher");
  ok(v1.blobs.has(`${CBP}/${VISIBILITY_MARKER}`), "Merkmal für einmaliges apply");
  const second = await call(v1, { mode: "module-visibility-apply", planHash: dv.planHash });
  ok(second.status === 409 && (second.body as { error: string }).error === "already_applied" && visDraft(v1).revision === 368, "zweites apply abgelehnt");
  ok(((await call(v1, { mode: "module-visibility-dryrun" })).body as Vis).problems.includes("already_applied"), "Probelauf meldet bereits angewendet");

  const v2 = await visRig({ kassenart: "Eigene Art" });
  const dv2 = (await call(v2, { mode: "module-visibility-dryrun" })).body as Vis;
  ok(dv2.diff.copyKassenart === false, "kassenart gefüllt: nicht überschreiben");
  ok((await call(v2, { mode: "module-visibility-apply", planHash: dv2.planHash })).status === 200 && visDraft(v2).answers.katalog.KA01.values.kassenart === "Eigene Art", "apply lässt gefülltes kassenart stehen");

  const v3 = await visRig({ withBackup: false });
  const dv3 = (await call(v3, { mode: "module-visibility-dryrun" })).body as Vis;
  ok(dv3.diff.rule === "any-non-empty" && dv3.diff.moduleStatus.every((m) => m.beforeMerge === "not found"), "ohne Apply-Backup: Regel vorhandene Werte, vorher not found");
  ok(dv3.diff.modulesToTool.includes("m10") && dv3.diff.modulesToTool.includes("m16"), "Ersatzregel findet m10 und m16");

  const v4 = await visRig();
  const dv4 = (await call(v4, { mode: "module-visibility-dryrun" })).body as Vis;
  const changed = visDraft(v4);
  changed.revision = 370;
  v4.blobs.set(intakeDraftBlobPath(entityDraftKey("firma-1")), JSON.stringify(changed));
  ok((await call(v4, { mode: "module-visibility-apply", planHash: dv4.planHash })).status === 409, "Entwurf seit Probelauf geändert: 409");
  ok((await call(v4, { mode: "module-visibility-dryrun", entityId: "x" })).status === 400, "entityId im Body abgelehnt");

  // --- m08 sichtbar machen
  type M08 = { ok: boolean; planHash: string; problems: string[]; diff: { m08: { before: string; after: string }; fields: Record<string, { present: boolean; length: number }> } };
  const m08Rig = async (status: string | null, ka01: Record<string, string>) => {
    const r = await visRig();
    const d = visDraft(r);
    d.revision = 368;
    if (status === null) delete d.answers.module.status.m08;
    else d.answers.module.status.m08 = { status, ref: "bleibt" };
    d.answers.module.status.m10 = { status: "tool" };
    d.answers.katalog.KA01 = { status: "", values: ka01 };
    r.blobs.set(intakeDraftBlobPath(entityDraftKey("firma-1")), JSON.stringify(d));
    return r;
  };
  const m1 = await m08Rig("offen", { kassenart: "Elektronisch", system: "Kasse S" });
  const m1Before = visDraft(m1);
  const dm1 = (await call(m1, { mode: "module-visibility-m08-dryrun" })).body as M08;
  ok(dm1.ok && dm1.diff.m08.before === "offen" && dm1.diff.m08.after === "tool", "m08 offen mit KA01-Wert: Plan tool");
  ok(dm1.diff.fields["KA01.values.kassenart"]!.present && dm1.diff.fields["KA01.values.system"]!.length === 7, "Diff: kassenart und system vorhanden mit Länge");
  ok(!JSON.stringify(dm1.diff).includes("Kasse S") && !JSON.stringify(dm1.diff).includes("Elektronisch"), "Diff ohne Klartext");
  ok((await call(m1, { mode: "module-visibility-m08-apply", planHash: "0".repeat(64) })).status === 409, "m08: falscher planHash 409");
  const am1 = await call(m1, { mode: "module-visibility-m08-apply", planHash: dm1.planHash });
  const m1After = visDraft(m1);
  ok(am1.status === 200 && m1After.answers.module.status.m08.status === "tool" && m1After.answers.module.status.m08.ref === "bleibt" && m1After.revision === 369, "m08 apply: tool, Revision +1");
  const strip = (d: { revision: number; answers: { module: { status: Record<string, { status: string }> } } }) => {
    const c = JSON.parse(JSON.stringify(d));
    c.revision = 0;
    c.answers.module.status.m08.status = "";
    return JSON.stringify(c);
  };
  ok(strip(m1Before) === strip(m1After), "kein anderes Feld geändert");
  ok(m1.writes.some((p) => p.includes("-module-visibility-m08-apply/") && p.includes("/drafts/")), "m08 apply sichert vorher");
  ok(m1.blobs.has(`${CBP}/${M08_MARKER}`) && (M08_MARKER as string) !== (VISIBILITY_MARKER as string), "eigenes Merkmal für m08");
  const am1b = await call(m1, { mode: "module-visibility-m08-apply", planHash: dm1.planHash });
  ok(am1b.status === 409 && (am1b.body as { error: string }).error === "already_applied" && visDraft(m1).revision === 369, "m08: zweites apply abgelehnt");

  const m2 = await m08Rig("offen", { kassenart: "", system: "  " });
  const dm2 = (await call(m2, { mode: "module-visibility-m08-dryrun" })).body as M08;
  ok(!dm2.ok && dm2.problems.includes("ka01_empty") && dm2.diff.m08.after === "offen", "m08 offen, KA01 leer: Problem");
  ok((await call(m2, { mode: "module-visibility-m08-apply", planHash: dm2.planHash })).status === 409 && visDraft(m2).answers.module.status.m08.status === "offen" && visDraft(m2).revision === 368, "KA01 leer: apply abgelehnt, nichts geändert");

  for (const st of ["extern", "tool"]) {
    const m3 = await m08Rig(st, { system: "Kasse S" });
    const dm3 = (await call(m3, { mode: "module-visibility-m08-dryrun" })).body as M08;
    ok(!dm3.ok && dm3.problems.includes("m08_status_not_offen") && dm3.diff.m08.after === st, `m08 ${st}: Problem, Plan ändert nichts`);
    ok((await call(m3, { mode: "module-visibility-m08-apply", planHash: dm3.planHash })).status === 409 && visDraft(m3).answers.module.status.m08.status === st, `m08 ${st}: apply abgelehnt, nichts geändert`);
  }
  const m4 = await m08Rig(null, { system: "Kasse S" });
  const dm4 = (await call(m4, { mode: "module-visibility-m08-dryrun" })).body as M08;
  ok(!dm4.ok && dm4.problems.includes("m08_status_not_offen"), "m08 ohne gespeicherten Status: Problem (nur genau offen)");

  // --- Alles Ausgefüllte sichtbar machen
  type AllDry = {
    ok: boolean;
    planHash: string;
    problems: string[];
    diff: {
      locationsChecked: { location: string; found: boolean; bytes: number }[];
      modules: { modul: string; storedBefore: string; effectiveAfterMerge: string; storedAfter: string; effectiveAfter: string; values: number; origin: { fibu: number; goldmail: number; manfred: number } }[];
      modulesToTool: string[];
      untouchedByRule: { modul: string; status: string; values: number }[];
      filledCount: { goldmail: number; manfred: number };
      conflicts: { path: string; source: string; targetLength: number; sourceLength: number }[];
      uploads: { modul: string; decision: string; ownerKind: string; exists: boolean; size: number }[];
    };
  };
  const GOLD_OWNER = "jakobdistlergoldmailde";
  const GOLD_UPLOAD = `gobd/uploads/${GOLD_OWNER}/m08/abc-datei.pdf`;
  const allRig = (opts: { manfred?: boolean | "indexed"; uploadOwner?: string; uploadMissing?: boolean; targetM08?: string; noGoldUpload?: boolean } = {}) => {
    const r = rig();
    r.entities.push({ entityId: "firma-1", userEmail: CASE_OWNER, name: "Synthetic", street: "", zip: "", city: "", stnr: "", ustId: "", createdAt: "", updatedAt: "", checkoutPrefill: "" });
    const target = {
      ...draft(
        CASE_OWNER,
        {
          katalog: {
            KA01: { status: "", values: { system: "Fibu Kasse", kassenart: "" } },
            WW01: { status: "", values: { system: "WaWi F" } },
            A01: { status: "bestaetigt", values: { gf: "Fibu GF" } },
          },
          module: {
            version: 1,
            check: {},
            status: { m01: { status: "tool" }, m08: { status: opts.targetM08 ?? "offen" }, m09: { status: "offen" }, m10: { status: "tool" }, m11: { status: "extern", ref: "eigene Ref" }, m12: { status: "nicht_vorhanden", reason: "keine" }, m16: { status: "offen" } },
            stammdaten: { kasse: "", gf: "Fibu GF" },
          },
        },
        368,
        {},
      ),
      draftKey: entityDraftKey("firma-1"),
      entityId: "firma-1",
    };
    r.blobs.set(intakeDraftBlobPath(entityDraftKey("firma-1")), JSON.stringify(target));
    r.blobs.delete(intakeDraftBlobPath(defaultDraftKey(CASE_OWNER)));
    const uploadOwner = opts.uploadOwner ?? GOLD_OWNER;
    const uploadPath = `gobd/uploads/${uploadOwner}/m08/abc-datei.pdf`;
    const gold = draft(
      GOLD,
      {
        katalog: {
          KA01: { status: "bestaetigt", values: { system: "Gold Kasse", kassenart: "Elektronisch", anzahl: "2" } },
          AF01: { status: "bestaetigt", values: { ablauf: "Ablauf der Fristen" } },
          BU01: { status: "bestaetigt", values: { kontenrahmen: "SKR04" } },
          AN01: { status: "bestaetigt", values: { system: "Anlagen G" } },
          LO01: { status: "bestaetigt", values: { system: "Lohn G" } },
          A01: { status: "bestaetigt", values: { gf: "Gold GF" } },
        },
        module: {
          version: 1,
          check: {},
          status: {
            m08: opts.noGoldUpload ? { status: "extern", ref: "datei.pdf" } : { status: "extern", ref: "datei.pdf", uploadUrl: customerUploadHref(uploadPath), uploadName: "datei.pdf", uploadAt: "2026-11-20T10:00:00.000Z", uploadSize: 10, uploadType: "application/pdf" },
            m11: { status: "extern", ref: "gold ref" },
          },
          stammdaten: { kasse: "Gold Kasse", gf: "Gold GF" },
        },
      },
      361,
      { validFrom: "2026-12-01", changedBy: GOLD },
    );
    r.blobs.set(`${PREVIOUS_APPLY_BACKUP}/drafts/${intakeDraftHash(defaultDraftKey(GOLD))}.json`, JSON.stringify(gold));
    if (!opts.uploadMissing) r.blobs.set(uploadPath, "0123456789");
    r.blobs.delete(intakeDraftBlobPath(defaultDraftKey(MANFRED)));
    if (opts.manfred) {
      const md = draft(MANFRED, { katalog: { WW01: { values: { system: "M WaWi", vorgaenge: "M Vorgaenge" } } }, module: { version: 1, check: {}, status: {} } }, 4, { changedBy: MANFRED });
      const key = opts.manfred === "indexed" ? `email:${MANFRED}:firma-1:gesamt` : defaultDraftKey(MANFRED);
      r.blobs.set(intakeDraftBlobPath(key), JSON.stringify({ ...md, draftKey: key }));
      if (opts.manfred === "indexed") r.blobs.set(`gobd/draft-index/${intakeDraftHash(MANFRED)}.json`, JSON.stringify({ entries: [{ draftKey: key, updatedAt: "x" }] }));
    }
    return r;
  };
  const tgt = (r: Rig) => JSON.parse(r.blobs.get(intakeDraftBlobPath(entityDraftKey("firma-1")))!);
  const allDry = async (r: Rig) => (await call(r, { mode: "visibility-all-dryrun" })).body as AllDry;
  const mod = (d: AllDry, id: string) => d.diff.modules.find((m) => m.modul === id)!;

  const va1 = allRig();
  const a1Before = tgt(va1);
  const wBefore = va1.writes.length;
  const vda1 = await allDry(va1);
  ok(vda1.ok && vda1.problems.length === 0, "visibility-all: Probelauf ohne Problem");
  ok(!JSON.stringify(vda1).includes("Gold Kasse") && !JSON.stringify(vda1).includes("Ablauf der") && !JSON.stringify(vda1).includes("Fibu Kasse"), "Probelauf ohne Klartext");
  ok(va1.writes.slice(wBefore).every((p) => p.includes("-visibility-all-dryrun/")), "Probelauf schreibt nur sein Backup");
  ok(vda1.diff.conflicts.some((c) => c.path === "answers.katalog.KA01.values.system" && c.targetLength === 10 && c.sourceLength === 10 && c.source === "goldmail"), "Konflikt: Pfad und Längen, kein Klartext");
  ok(mod(vda1, "m08").storedBefore === "offen" && mod(vda1, "m08").storedAfter === "extern" && mod(vda1, "m09").storedAfter === "tool" && mod(vda1, "m16").storedAfter === "tool", "offen mit Werten wird tool, auch m08");
  ok(!vda1.diff.modulesToTool.includes("m08") && vda1.diff.modulesToTool.includes("m09") && vda1.diff.modulesToTool.includes("m16"), "modulesToTool nennt m08, m09, m16");
  ok(mod(vda1, "m11").storedAfter === "extern" && !vda1.diff.modulesToTool.includes("m11"), "extern bleibt");
  ok(vda1.diff.untouchedByRule.some((m) => m.modul === "m12" && m.status === "nicht_vorhanden" && m.values === 1), "nicht vorhanden bleibt und wird gelistet");
  ok(mod(vda1, "m08").origin.fibu === 1 && mod(vda1, "m08").origin.goldmail >= 2 && mod(vda1, "m16").origin.goldmail === 1 && mod(vda1, "m16").origin.fibu === 0, "Herkunft je Modul: fibu/goldmail");
  ok(vda1.diff.locationsChecked.some((l) => l.location.startsWith("goldmail: Apply-Backup") && l.found) && vda1.diff.locationsChecked.filter((l) => l.location.startsWith("manfred")).every((l) => !l.found), "Fundorte: goldmail im Backup, manfred nirgends");
  ok((await call(va1, { mode: "visibility-all-apply", planHash: "0".repeat(64) })).status === 409, "visibility-all: falscher planHash 409");
  ok(JSON.stringify(tgt(va1)) === JSON.stringify(a1Before), "abgelehntes apply ändert nichts");
  const vaa1 = await call(va1, { mode: "visibility-all-apply", planHash: vda1.planHash });
  const vt1 = tgt(va1);
  ok(vaa1.status === 200 && vt1.revision === 369, "visibility-all apply: Revision +1");
  ok(vt1.answers.katalog.KA01.values.kassenart === "Elektronisch" && vt1.answers.katalog.KA01.values.anzahl === "2" && vt1.answers.katalog.AF01.values.ablauf === "Ablauf der Fristen", "leer wird kopiert");
  ok(vt1.answers.katalog.KA01.values.system === "Fibu Kasse" && vt1.answers.katalog.A01.values.gf === "Fibu GF" && vt1.answers.module.stammdaten.gf === "Fibu GF", "Konflikt: fibu behält seinen Wert");
  ok(vt1.answers.module.stammdaten.kasse === "Gold Kasse", "Stammdaten leer wird kopiert");
  ok(vt1.answers.katalog.AF01.status === undefined && vt1.answers.katalog.KA01.status === "" && vt1.answers.katalog.A01.status === "bestaetigt" && vt1.answers.katalog.BU01.status === undefined, "kein Katalog-Status gesetzt, fibus eigener bleibt");
  ok(vt1.change.validFrom === "2026-12-01" && vt1.change.changedBy === undefined, "changedBy wird nicht kopiert");
  const vs1 = vt1.answers.module.status;
  ok(vs1.m08.status === "extern" && vs1.m09.status === "tool" && vs1.m16.status === "tool" && vs1.m11.status === "extern" && vs1.m11.ref === "eigene Ref" && vs1.m12.status === "nicht_vorhanden" && vs1.m10.status === "tool", "Modulstatus im Entwurf wie geplant");
  ok(vt1.answers.katalog.LO01.values.system === "Lohn G", "Werte hinter nicht vorhanden werden trotzdem kopiert, Status bleibt");

  // Upload: Datei gehört goldmail -> Kopie unter fibus Firma, Original bleibt
  const vup = vda1.diff.uploads[0]!;
  ok(vda1.diff.uploads.length === 1 && vup.decision === "copy" && vup.ownerKind === "other" && vup.exists && vup.size === 10, "Upload: Besitzer goldmail, Datei da -> Kopie");
  ok(va1.blobs.get(GOLD_UPLOAD) === "0123456789" && va1.blobCopies.length === 1 && va1.blobCopies[0] === "gobd/uploads/firma-1/m08/abc-datei.pdf", "Upload kopiert unter den Pfad der Firma, Original bleibt");
  ok(vs1.m08.uploadUrl === customerUploadHref("gobd/uploads/firma-1/m08/abc-datei.pdf") && vs1.m08.uploadName === "datei.pdf" && vs1.m08.uploadSize === 10 && vs1.m08.ref === "datei.pdf", "Upload-Felder und ref zeigen auf die Kopie");
  ok(va1.writes.some((p) => p.includes("-visibility-all-apply/") && p.includes("/sources/1-goldmail.json")), "apply sichert Ziel und Quellen vorher");
  ok(va1.blobs.has(`${CBP}/${ALL_MARKER}`), "eigenes Merkmal visibility-all-applied.json");
  const vaa1b = await call(va1, { mode: "visibility-all-apply", planHash: vda1.planHash });
  ok(vaa1b.status === 409 && (vaa1b.body as { error: string }).error === "already_applied" && tgt(va1).revision === 369, "visibility-all: zweites apply abgelehnt");
  ok(((await allDry(va1)).problems).includes("already_applied"), "Probelauf meldet bereits angewendet");

  // Upload: gehört schon fibu -> nur der Verweis
  const va2 = allRig({ uploadOwner: "fibujakob-distlerde" });
  const vda2 = await allDry(va2);
  ok(vda2.diff.uploads[0]!.decision === "ref-only" && vda2.diff.uploads[0]!.ownerKind === "fibu-email", "Upload: gehört fibu -> nur Verweis");
  ok(vda2.ok && mod(vda2, "m08").storedAfter === "extern", "ref-only: m08 wird extern");
  ok((await call(va2, { mode: "visibility-all-apply", planHash: vda2.planHash })).status === 200 && va2.blobCopies.length === 0 && tgt(va2).answers.module.status.m08.uploadUrl === customerUploadHref("gobd/uploads/fibujakob-distlerde/m08/abc-datei.pdf"), "ref-only: keine Kopie, Verweis unverändert");

  // Upload: Datei fehlt -> nicht übernehmen
  const va3 = allRig({ uploadMissing: true });
  const vda3 = await allDry(va3);
  ok(!vda3.ok && vda3.problems.includes("m08_upload_missing") && vda3.diff.uploads[0]!.decision === "missing-skip" && !vda3.diff.uploads[0]!.exists, "Upload: Datei fehlt -> übersprungen, Problem m08_upload_missing");
  ok(mod(vda3, "m08").storedAfter === "tool", "fehlender Upload: m08 folgt der normalen Regel -> tool");
  const va3Before = JSON.stringify(tgt(va3));
  const vaa3 = await call(va3, { mode: "visibility-all-apply", planHash: vda3.planHash });
  ok(vaa3.status === 409 && (vaa3.body as { error: string }).error === "plan_not_ok" && JSON.stringify(tgt(va3)) === va3Before && va3.blobCopies.length === 0, "fehlender Upload: apply abgelehnt, nichts geändert");

  // m08 ist schon extern -> bleibt extern
  const va7 = allRig({ targetM08: "extern" });
  const vda7 = await allDry(va7);
  ok(vda7.ok && mod(vda7, "m08").storedBefore === "extern" && mod(vda7, "m08").storedAfter === "extern", "vorhandenes extern bleibt (Upload vorhanden)");
  const va8 = allRig({ targetM08: "extern", uploadMissing: true });
  const vda8 = await allDry(va8);
  ok(mod(vda8, "m08").storedAfter === "extern" && vda8.problems.includes("m08_upload_missing"), "vorhandenes extern bleibt auch bei fehlendem Upload");

  // goldmail ohne Upload -> normale Regel, kein Upload-Problem
  const va9 = allRig({ noGoldUpload: true });
  const vda9 = await allDry(va9);
  ok(vda9.ok && vda9.diff.uploads.length === 0 && mod(vda9, "m08").storedAfter === "tool", "goldmail ohne Upload: m08 offen mit Werten -> tool, kein Problem");

  // manfred vorhanden: im default-Schlüssel und über den Index
  for (const where of [true, "indexed"] as const) {
    const m = allRig({ manfred: where });
    const dm = await allDry(m);
    ok(dm.diff.locationsChecked.some((l) => l.location.startsWith("manfred") && l.found), `manfred gefunden (${where === true ? "default-Schlüssel" : "Index"})`);
    ok(dm.diff.filledCount.manfred === 1 && mod(dm, "m10").origin.manfred === 1 && mod(dm, "m10").origin.fibu === 1, "manfred füllt nur leere Felder (vorgaenge), system bleibt fibu");
    ok(dm.diff.conflicts.some((c) => c.source === "manfred" && c.path === "answers.katalog.WW01.values.system"), "manfred-Konflikt gelistet");
    await call(m, { mode: "visibility-all-apply", planHash: dm.planHash });
    const tm = tgt(m);
    ok(tm.answers.katalog.WW01.values.vorgaenge === "M Vorgaenge" && tm.answers.katalog.WW01.values.system === "WaWi F" && tm.change.changedBy === undefined, "manfred: Wert übernommen, fibu bleibt, changedBy nicht");
  }
  ok(vda1.diff.filledCount.manfred === 0, "manfred fehlt: nichts zu füllen");

  // nichts zu tun, kein Ziel, kein goldmail
  const va4 = allRig();
  va4.blobs.delete(`${PREVIOUS_APPLY_BACKUP}/drafts/${intakeDraftHash(defaultDraftKey(GOLD))}.json`);
  va4.blobs.delete(intakeDraftBlobPath(defaultDraftKey(GOLD)));
  ok((await allDry(va4)).problems.includes("goldmail_draft_missing"), "ohne goldmail-Entwurf: Problem");
  const va5 = allRig();
  va5.entities.length = 0;
  ok((await allDry(va5)).problems.includes("owner_entity_missing"), "ohne Firma: Problem");
  ok((await call(va5, { mode: "visibility-all-apply", planHash: "0".repeat(64) })).status === 409, "ohne Firma: apply abgelehnt");
  const va6 = allRig();
  const dd = await allDry(va6);
  await call(va6, { mode: "visibility-all-apply", planHash: dd.planHash });
  va6.blobs.delete(`${CBP}/${ALL_MARKER}`);
  ok((await allDry(va6)).problems.includes("nothing_to_change"), "nach dem Apply ohne Marker: nichts zu ändern");
  ok((await call(va1, { mode: "visibility-all-dryrun", entityId: "x" })).status === 400, "visibility-all: entityId im Body abgelehnt");


  // --- Angebots-Merkmal, wenn der Inhaber schon eine eigene Firma hatte (Prod-Fall), auch nach visibility-all
  {
    const g = e1;
    g.grid.rows.push(["vorhanden-1", CASE_OWNER, "x", "", "", "", "", "", "x", "x", "done", "keep-me"]);
    const f = await call(g, { mode: "set-offer-flag", target: "czichos", value: "1" });
    ok(f.status === 200 && (f.body as { ok: boolean }).ok === true, "vorhandene Firma: set-offer-flag nach apply setzt das Merkmal");
    ok(g.grid.rows[0]![0] === "vorhanden-1" && g.grid.header[12] === "offer_dauerhaft_card" && g.grid.rows[0]![12] === "1", "Merkmal in der Zeile der vorhandenen Firma");
    const cellsBefore = g.cells.length;
    const fAgain = await call(g, { mode: "set-offer-flag", target: "czichos", value: "1" });
    ok(fAgain.status === 200 && g.grid.rows[0]![12] === "1" && g.cells.length === cellsBefore + 1, "erneutes Setzen ist idempotent (gleicher Wert, keine neue Spalte)");
    ok(g.memberships.length === 2 && g.entities.length === 1, "set-offer-flag ändert weder Firma noch Mitgliedschaften");

    const v = va1;
    v.memberships.push(...e1.memberships.map((m) => ({ ...m, entityId: "firma-1" })));
    v.grid.rows.push(["firma-1", CASE_OWNER, "x", "", "", "", "", "", "x", "x", "done", "keep-me"]);
    ok(v.blobs.has(CBP + "/" + ALL_MARKER), "visibility-all ist angewendet (Marker vorhanden)");
    const draftsBefore = new Map(v.blobs);
    const membBefore = JSON.stringify(v.memberships);
    const fv = await call(v, { mode: "set-offer-flag", target: "czichos", value: "1" });
    ok(fv.status === 200 && (fv.body as { ok: boolean }).ok === true && v.grid.rows[0]![12] === "1", "nach visibility-all: set-offer-flag setzt das Merkmal");
    ok([...draftsBefore].every(([p, b]) => v.blobs.get(p) === b) && [...v.blobs.keys()].filter((p) => !draftsBefore.has(p)).every((p) => p.includes("-offer-flag/")), "nach visibility-all: nur Backup unter offer-flag geschrieben, Entwürfe unverändert");
    ok(JSON.stringify(v.memberships) === membBefore && v.audits === 0, "nach visibility-all: Mitgliedschaften unverändert, kein Audit");
    const fvAgain = await call(v, { mode: "set-offer-flag", target: "czichos", value: "1" });
    ok(fvAgain.status === 200 && v.grid.rows[0]![12] === "1", "nach visibility-all: erneutes Setzen idempotent");
    const fvClear = await call(v, { mode: "set-offer-flag", target: "czichos", value: "" });
    ok(fvClear.status === 200 && v.grid.rows[0]![12] === "", "nach visibility-all: Merkmal wieder entfernbar");
    const noMembers = allRig();
    noMembers.grid.rows.push(["firma-1", CASE_OWNER, "x", "", "", "", "", "", "x", "x", "done", "keep-me"]);
    ok((await call(noMembers, { mode: "set-offer-flag", target: "czichos", value: "1" })).status === 409, "ohne Mitgliedschaften bleibt set-offer-flag abgelehnt");
  }


  // --- Hilfsfunktionen
  ok(columnLetter(0) === "A" && columnLetter(25) === "Z" && columnLetter(26) === "AA" && columnLetter(12) === "M", "Spaltenbuchstaben");
  ok(stableId("entity") === stableId("entity") && stableId("entity") !== stableId("x"), "stabile IDs");

  console.log("\ncheck-czichos-admin: alle Prüfungen bestanden");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
