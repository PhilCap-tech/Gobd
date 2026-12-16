import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import { blobAlreadyExists, blobMissing } from "@/lib/ampel-blob-slot";
import { assertLiveWriteAllowed, automatedRunForbidsLiveWrites } from "@/lib/live-write-guard";
import { getFileFallbackDir } from "@/lib/store";

/** 32 bytes, 256 bit. base64url is 43 characters and never contains `.` or `@`. */
const OPAQUE_BYTES = 32;
const DIR_NAME = "mail-link";
const BLOB_PREFIX = "gobd/mail-link";
/**
 * Eigener Bereich für Anmeldecodes und Zähler (Codeversuche, Stundengrenzen).
 * Alles hier ist nach 24 Stunden wertlos; der Löschlauf entfernt ältere Einträge.
 */
export const LOGIN_CODE_DIR_NAME = "login-code";
export const LOGIN_CODE_BLOB_PREFIX = "gobd/login-code";
/** Blob rejects a max-age below 60 seconds. Reads pass `useCache: false`. */
const CACHE_MAX_AGE = 60;

export type MailLinkTokenStore = {
  write(hash: string, body: string): Promise<"created" | "exists">;
  read(hash: string): Promise<string | null>;
  /** Überschreibt nur einen vorhandenen Datensatz. Legt keinen neuen an. */
  replace(hash: string, body: string): Promise<boolean>;
};

function hashKey(hash: string): boolean {
  return /^[a-f0-9]{64}$/.test(hash);
}

export function newOpaqueMailLinkToken(): string {
  return randomBytes(OPAQUE_BYTES).toString("base64url");
}

export function isOpaqueMailLinkToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

/** SHA-256 of the token string. The store key is this hash, never the token. */
export function mailLinkTokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function invokedAsRepoScript(): boolean {
  return process.argv.some((arg) => /(?:^|[/\\])scripts[/\\]/.test(arg));
}

/**
 * Production requests use the private Blob. Prebuild, postbuild, preview
 * smokes, and anything launched from `scripts/` stay on the local file store
 * so a check cannot write the production Blob.
 */
export function mailLinkTokenStoreKind(): "file" | "blob" {
  if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) return "file";
  if (automatedRunForbidsLiveWrites()) return "file";
  if (invokedAsRepoScript()) return "file";
  const event = process.env.npm_lifecycle_event ?? "";
  if (event === "postbuild" || event.startsWith("preview")) return "file";
  return "blob";
}

export function mailLinkTokenFilePath(token: string): string | null {
  if (!isOpaqueMailLinkToken(token) || mailLinkTokenStoreKind() !== "file") return null;
  return path.join(getFileFallbackDir(), DIR_NAME, mailLinkTokenHash(token));
}

function fileStore(dirName = DIR_NAME): MailLinkTokenStore {
  const dir = path.join(getFileFallbackDir(), dirName);
  return {
    async write(hash, body) {
      if (!hashKey(hash)) return "exists";
      await mkdir(dir, { recursive: true });
      const file = path.join(dir, hash);
      let handle;
      try {
        handle = await open(file, "wx");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") return "exists";
        throw error;
      }
      try {
        await handle.writeFile(body, "utf8");
      } finally {
        await handle.close();
      }
      return "created";
    },
    async read(hash) {
      if (!hashKey(hash)) return null;
      try {
        return await readFile(path.join(dir, hash), "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async replace(hash, body) {
      if (!hashKey(hash)) return false;
      const file = path.join(dir, hash);
      try {
        await readFile(file, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
        throw error;
      }
      await writeFile(file, body, "utf8");
      return true;
    },
  };
}

function blobStore(prefix = BLOB_PREFIX): MailLinkTokenStore {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  const pathname = (hash: string) => `${prefix}/${hash}`;
  return {
    async write(hash, body) {
      if (!hashKey(hash)) return "exists";
      assertLiveWriteAllowed("blob");
      try {
        await put(pathname(hash), body, {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: false,
          cacheControlMaxAge: CACHE_MAX_AGE,
          contentType: "application/json; charset=utf-8",
          token,
        });
      } catch (error) {
        if (blobAlreadyExists(error)) return "exists";
        throw error;
      }
      return "created";
    },
    async read(hash) {
      if (!hashKey(hash)) return null;
      try {
        const result = await get(pathname(hash), { access: "private", useCache: false, token });
        if (result == null || result.statusCode !== 200 || !result.stream) return null;
        return await new Response(result.stream).text();
      } catch (error) {
        if (blobMissing(error)) return null;
        throw error;
      }
    },
    async replace(hash, body) {
      if (!hashKey(hash)) return false;
      const current = await this.read(hash);
      if (current == null) return false;
      assertLiveWriteAllowed("blob");
      await put(pathname(hash), body, {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: CACHE_MAX_AGE,
        contentType: "application/json; charset=utf-8",
        token,
      });
      return true;
    },
  };
}

let shared: MailLinkTokenStore | null = null;

export function mailLinkTokenStore(): MailLinkTokenStore {
  if (!shared) shared = mailLinkTokenStoreKind() === "blob" ? blobStore() : fileStore();
  return shared;
}

let sharedLoginCode: MailLinkTokenStore | null = null;

/** Anmeldecodes und Zähler. Gleiche Regeln wie mailLinkTokenStore, eigener Bereich. */
export function loginCodeStore(): MailLinkTokenStore {
  if (!sharedLoginCode) {
    sharedLoginCode =
      mailLinkTokenStoreKind() === "blob" ? blobStore(LOGIN_CODE_BLOB_PREFIX) : fileStore(LOGIN_CODE_DIR_NAME);
  }
  return sharedLoginCode;
}

/**
 * Stores the payload under the SHA-256 of `token`. The raw token is refused
 * if it would land in the body. Unsubscribe records omit `exp`.
 */
function finiteExp(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value);
}

/** New magic and invite rows must carry `exp`. Other purposes are unchanged. */
export function mailLinkWriteKeepsExpiry(payload: object): boolean {
  const record = payload as { purpose?: unknown; exp?: unknown };
  if (record.purpose !== "magic" && record.purpose !== "invite") return true;
  return finiteExp(record.exp);
}

export async function saveMailLinkToken(token: string, payload: object): Promise<boolean> {
  if (!isOpaqueMailLinkToken(token)) return false;
  if (!mailLinkWriteKeepsExpiry(payload)) return false;
  const hash = mailLinkTokenHash(token);
  const body = JSON.stringify({ ...payload, hash });
  if (body.includes(token)) return false;
  const written = await mailLinkTokenStore().write(hash, body);
  return written === "created";
}

export async function readMailLinkTokenBody(token: string): Promise<string | null> {
  if (!isOpaqueMailLinkToken(token)) return null;
  return mailLinkTokenStore().read(mailLinkTokenHash(token));
}

const RESEND_ID = /^[A-Za-z0-9._-]{6,200}$/;

/**
 * Versandkennung der Anmeldemail (Resend `data.id`), am bestehenden Datensatz.
 * Legt keinen neuen Speicher an. Die Kennung der späteren Hinweismail kommt hier nicht hin.
 */
export async function rememberMailLinkResendId(token: string, resendId: string): Promise<boolean> {
  const id = resendId.trim();
  if (!isOpaqueMailLinkToken(token) || !RESEND_ID.test(id) || id === token) return false;
  const existing = await loadMailLinkToken(token);
  if (!existing || existing.purpose !== "magic") return false;
  if (typeof existing.resendId === "string" && existing.resendId.trim()) return true;
  const next = { ...existing, resendId: id };
  if (!mailLinkWriteKeepsExpiry(next)) return false;
  const body = JSON.stringify(next);
  if (body.includes(token)) return false;
  return mailLinkTokenStore().replace(existing.hash, body);
}

/** Versandkennung der Anmeldemail, oder null. Steht nicht im Protokoll. */
export async function readMailLinkResendId(token: string): Promise<string | null> {
  if (!isOpaqueMailLinkToken(token)) return null;
  const record = await loadMailLinkToken(token);
  const id = typeof record?.resendId === "string" ? record.resendId.trim() : "";
  if (!id || !RESEND_ID.test(id) || id === token) return null;
  return id;
}

export async function loadMailLinkToken(
  token: string,
): Promise<(Record<string, unknown> & { hash: string }) | null> {
  const raw = await readMailLinkTokenBody(token);
  if (!raw || raw.includes(token)) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.hash !== mailLinkTokenHash(token)) return null;
    return parsed as Record<string, unknown> & { hash: string };
  } catch {
    return null;
  }
}

/** Store key of the single-use marker. Derived from the token, never the token itself. */
function usedMarkerHash(token: string): string {
  return mailLinkTokenHash(`used:${token}`);
}

/** Schlüssel des Einmal-Markers eines Anmeldelinks. Der Code aus derselben Mail verweist darauf. */
export function mailLinkUsedMarkerHash(token: string): string | null {
  if (!token || !usableTokenShape(token)) return null;
  return usedMarkerHash(token);
}

function usableTokenShape(token: string): boolean {
  return isOpaqueMailLinkToken(token) || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
}

/** Ob der Marker unter diesem Schlüssel schon gesetzt ist. */
export async function isMailLinkUsedByHash(hash: string): Promise<boolean> {
  if (!hashKey(hash)) return false;
  return (await mailLinkTokenStore().read(hash)) !== null;
}

/** Setzt den Marker genau einmal (create-only). Nur der erste Aufruf liefert true. */
export async function claimMailLinkUseByHash(hash: string, now = Date.now()): Promise<boolean> {
  if (!hashKey(hash)) return false;
  const body = JSON.stringify({ purpose: "used", hash, usedAt: now });
  return (await mailLinkTokenStore().write(hash, body)) === "created";
}

/** Ob der Anmeldelink bereits für einen Login verbraucht wurde. */
export async function isMailLinkTokenUsed(token: string): Promise<boolean> {
  const hash = mailLinkUsedMarkerHash(token);
  return hash ? isMailLinkUsedByHash(hash) : false;
}

/**
 * Verbraucht den Link genau einmal. Create-only (Datei `wx`, Blob ohne Überschreiben):
 * nur der erste Aufruf liefert true. Der Marker enthält weder Token noch Adresse.
 */
export async function claimMailLinkTokenUse(token: string, now = Date.now()): Promise<boolean> {
  const hash = mailLinkUsedMarkerHash(token);
  if (!hash) return false;
  return claimMailLinkUseByHash(hash, now);
}
