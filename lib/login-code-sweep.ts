/**
 * Löschlauf-Schritt (GB-76): Anmeldecodes und Zähler sind nach 24 Stunden wertlos.
 * Ein Code gilt 24 Stunden ab dem Schreiben (MAGIC_TTL_MS), ein Zähler gilt eine Stunde.
 * Gelöscht wird jeder Eintrag im Bereich login-code, der älter als 24 Stunden ist.
 * Nur Zähler im Bericht, keine Schlüssel.
 */
import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { del, list } from "@vercel/blob";
import {
  LOGIN_CODE_BLOB_PREFIX,
  LOGIN_CODE_DIR_NAME,
  mailLinkTokenStoreKind,
} from "@/lib/mail-link-token-store";
import { getFileFallbackDir } from "@/lib/store";

export const LOGIN_CODE_RETENTION_MS = 24 * 60 * 60 * 1000;

export type LoginCodeEntry = { key: string; at: number };
export type LoginCodeSweepIo = {
  list: () => Promise<LoginCodeEntry[]>;
  remove: (keys: string[]) => Promise<void>;
};
export type LoginCodeSweepReport = { seen: number; due: number; deleted: number };

export async function sweepLoginCodes(
  io: LoginCodeSweepIo,
  options: { execute: boolean; now?: number },
): Promise<LoginCodeSweepReport> {
  const now = options.now ?? Date.now();
  const entries = await io.list();
  const due = entries.filter((entry) => now - entry.at >= LOGIN_CODE_RETENTION_MS).map((entry) => entry.key);
  if (options.execute && due.length > 0) await io.remove(due);
  return { seen: entries.length, due: due.length, deleted: options.execute ? due.length : 0 };
}

function blobIo(token: string): LoginCodeSweepIo {
  return {
    async list() {
      const out: LoginCodeEntry[] = [];
      let cursor: string | undefined;
      do {
        const page = await list({ prefix: LOGIN_CODE_BLOB_PREFIX + "/", cursor, limit: 1000, token });
        for (const blob of page.blobs) out.push({ key: blob.url, at: new Date(blob.uploadedAt).getTime() });
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return out;
    },
    async remove(keys) {
      for (let i = 0; i < keys.length; i += 500) await del(keys.slice(i, i + 500), { token });
    },
  };
}

function fileIo(): LoginCodeSweepIo {
  const dir = path.join(getFileFallbackDir(), LOGIN_CODE_DIR_NAME);
  return {
    async list() {
      let names: string[] = [];
      try {
        names = await readdir(dir);
      } catch {
        return [];
      }
      const out: LoginCodeEntry[] = [];
      for (const name of names) {
        const file = path.join(dir, name);
        out.push({ key: file, at: (await stat(file)).mtimeMs });
      }
      return out;
    },
    async remove(keys) {
      for (const key of keys) await unlink(key).catch(() => undefined);
    },
  };
}

export function defaultLoginCodeSweepIo(): LoginCodeSweepIo {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  return mailLinkTokenStoreKind() === "blob" && token ? blobIo(token) : fileIo();
}
