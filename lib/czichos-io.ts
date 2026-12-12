/** Echter Speicherzugriff für `czichos-admin.ts`. Nur zur Laufzeit geladen. */
import { get, put } from "@vercel/blob";
import { CASE_OWNER as CASE_OWNER_EMAIL, TEST_OWNER } from "@/lib/czichos-case";
import type { CaseIo } from "@/lib/czichos-admin";
import { recordAudit } from "@/lib/audit-store";
import { getEntitiesSheetsTab, isBlobConfigured } from "@/lib/env";
import { forgetOpenDraft, rememberOpenDraft } from "@/lib/open-drafts";
import { saveIntakeDraft } from "@/lib/intake-draft";
import { insertMembership, listMemberships, replaceMembership } from "@/lib/membership-store";
import { createSheetsClient } from "@/lib/sheets-client";
import { createEntity, listEntitiesByEmail } from "@/lib/store";

function blobToken(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  if (!isBlobConfigured() || !token) throw new Error("blob_not_configured");
  return token;
}

function spreadsheetId(): string {
  const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  if (!id) throw new Error("sheets_not_configured");
  return id;
}

/** Der Speicherzugriff schreibt nur für den Fall und die Testfirma, auch wenn ein Aufrufer mehr verlangt. */
function inScope(email: string): void {
  if (email !== CASE_OWNER_EMAIL && email !== TEST_OWNER) throw new Error("out_of_scope");
}

/** Nur Kunden-Uploads, nie andere Blobs. */
function uploadPathOk(path: string): boolean {
  return path.startsWith("gobd/uploads/") && !path.includes("..") && !path.includes("\\") && !path.includes("\0");
}

export function realCaseIo(): CaseIo {
  return {
    async readBlob(path) {
      try {
        const result = await get(path, { access: "private", useCache: false, token: blobToken() });
        if (!result) return null;
        if (result.statusCode !== 200 || !result.stream) throw new Error("blob_read");
        return await new Response(result.stream).text();
      } catch (error) {
        if (error instanceof Error && error.name === "BlobNotFoundError") return null;
        throw error;
      }
    },
    async writeBlob(path, body) {
      await put(path, body, {
        access: "private",
        contentType: "application/json; charset=utf-8",
        addRandomSuffix: false,
        allowOverwrite: false,
        token: blobToken(),
      });
    },
    listEntities: (email) => listEntitiesByEmail(email),
    listMemberships: () => listMemberships({ fresh: true }),
    async createEntity(entityId, name, ownerEmail = CASE_OWNER_EMAIL, address) {
      inScope(ownerEmail);
      await createEntity(
        ownerEmail,
        { name, street: address?.street ?? "", zip: address?.zip ?? "", city: address?.city ?? "" },
        { checkoutPrefill: "done", entityId },
      );
    },
    async saveDraft(draft) {
      await saveIntakeDraft(draft);
    },
    rememberDraft: (draft) => rememberOpenDraft(draft),
    forgetDraft: (email, key) => forgetOpenDraft(email, key),
    async insertMembership(row) {
      inScope(row.ownerEmail);
      await insertMembership(row);
    },
    async replaceMembership(row) {
      inScope(row.ownerEmail);
      const saved = await replaceMembership(row);
      if (!saved) throw new Error("membership_replace");
    },
    async audit(row) {
      await recordAudit({
        actorEmail: row.ownerEmail,
        actorRole: "owner",
        ownerEmail: row.ownerEmail,
        entityId: row.entityId,
        action: "membership.modules_changed",
        moduleIds: "",
        summary: `Inhaber · Zugriff durch den Support freigeschaltet · ${row.memberEmail} · alle aktiven Module`,
      });
    },
    async readEntityRow(entityId) {
      const sheets = createSheetsClient();
      const tab = getEntitiesSheetsTab();
      const id = spreadsheetId();
      const head = await sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${tab}!A1:AZ1` });
      const header = (head.data.values?.[0] ?? []).map((cell) => String(cell));
      const idCol = header.findIndex((c) => c.trim().toLowerCase() === "entity_id");
      if (idCol < 0) return null;
      const all = await sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${tab}!A2:AZ` });
      const rows = all.data.values ?? [];
      const matches = rows
        .map((row, i) => ({ row: row.map((cell) => String(cell ?? "")), rowNumber: i + 2 }))
        .filter((item) => item.row[idCol] === entityId);
      if (matches.length !== 1) return null;
      return { header, ...matches[0]! };
    },
    async blobInfo(path) {
      if (!uploadPathOk(path)) throw new Error("out_of_scope");
      try {
        const result = await get(path, { access: "private", useCache: false, token: blobToken() });
        if (!result) return null;
        if (result.statusCode !== 200 || !result.stream) throw new Error("blob_read");
        const info = { size: result.blob.size, contentType: result.blob.contentType || "" };
        await result.stream.cancel();
        return info;
      } catch (error) {
        if (error instanceof Error && error.name === "BlobNotFoundError") return null;
        throw error;
      }
    },
    async copyBlob(from, to) {
      if (!uploadPathOk(from) || !uploadPathOk(to)) throw new Error("out_of_scope");
      const token = blobToken();
      const result = await get(from, { access: "private", useCache: false, token });
      if (!result || result.statusCode !== 200 || !result.stream) throw new Error("blob_read");
      const buffer = Buffer.from(await new Response(result.stream).arrayBuffer());
      await put(to, buffer, {
        access: "private",
        contentType: result.blob.contentType || "application/octet-stream",
        addRandomSuffix: false,
        allowOverwrite: false,
        token,
      });
    },
    async writeCell(cell, value) {
      const sheets = createSheetsClient();
      await sheets.spreadsheets.values.update({
        spreadsheetId: spreadsheetId(),
        range: `${getEntitiesSheetsTab()}!${cell}`,
        valueInputOption: "RAW",
        requestBody: { values: [[value]] },
      });
    },
  };
}
