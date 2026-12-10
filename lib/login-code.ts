import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { MAGIC_TTL_MS } from "@/lib/auth";
import { getMagicLinkSecret } from "@/lib/env";
import {
  claimMailLinkUseByHash,
  isMailLinkUsedByHash,
  mailLinkTokenHash,
  mailLinkTokenStore,
  mailLinkUsedMarkerHash,
} from "@/lib/mail-link-token-store";

/**
 * Sechsstelliger Anmeldecode aus der Anmeldemail, als Alternative zum Link.
 * Er gilt wie der Link 24 Stunden und ist genau einmal verwendbar. Code und
 * Link derselben Mail teilen sich den Einmal-Marker: wer einen benutzt,
 * verbraucht den anderen.
 *
 * Gespeichert wird nie der Code und nie die Adresse, nur ein HMAC über
 * Code-ID, Adresse und Code (Schlüssel: MAGIC_LINK_SECRET). Der Datensatz
 * liegt unter dem SHA-256 der Adresse; pro Adresse gilt der Code der
 * letzten versendeten Mail.
 *
 * Versuche werden atomar mit Create-only-Markern gezählt, bevor der Code
 * geprüft wird. Je Code höchstens `LOGIN_CODE_MAX_ATTEMPTS`, je Adresse und
 * Stunde höchstens `LOGIN_CODE_EMAIL_HOURLY_CAP` Prüfungen. Ohne Datensatz
 * zu einer Adresse wird nichts gespeichert.
 */
export const LOGIN_CODE_LENGTH = 6;
export const LOGIN_CODE_MAX_ATTEMPTS = 5;
export const LOGIN_CODE_EMAIL_HOURLY_CAP = 10;
const HOUR_MS = 60 * 60 * 1000;

export type LoginCodeResult =
  | { state: "ok"; email: string }
  | { state: "invalid" }
  | { state: "limited" };

export function newLoginCode(): string {
  return String(randomInt(0, 10 ** LOGIN_CODE_LENGTH)).padStart(LOGIN_CODE_LENGTH, "0");
}

/** Leerzeichen, Bindestriche und Punkte sind erlaubt (Kopieren aus der Mail). Sonst genau sechs Ziffern. */
export function normalizeLoginCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const compact = input.replace(/[\s\-.]/g, "");
  return /^\d{6}$/.test(compact) ? compact : null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function recordKey(email: string): string {
  return mailLinkTokenHash(`logincode:${normalizeEmail(email)}`);
}

function codeMac(codeId: string, email: string, code: string): string {
  return createHmac("sha256", getMagicLinkSecret())
    .update(`logincode:${codeId}:${normalizeEmail(email)}:${code}`)
    .digest("hex");
}

function macEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

type CodeRecord = {
  purpose: "logincode";
  codeId: string;
  mac: string;
  exp: number;
  /** Schlüssel des Einmal-Markers des Links aus derselben Mail. */
  usedKey: string;
};

function parseRecord(raw: string | null): CodeRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CodeRecord>;
    if (
      value.purpose !== "logincode" ||
      typeof value.codeId !== "string" ||
      typeof value.mac !== "string" ||
      typeof value.usedKey !== "string" ||
      typeof value.exp !== "number" ||
      !Number.isFinite(value.exp)
    ) {
      return null;
    }
    return value as CodeRecord;
  } catch {
    return null;
  }
}

/**
 * Hinterlegt den Code der soeben versendeten Anmeldemail. Der Link gehört
 * zum selben Einmal-Marker. Ein früherer Code dieser Adresse wird ersetzt.
 */
export async function saveLoginCode(input: {
  email: string;
  code: string;
  linkToken: string;
  now?: number;
}): Promise<boolean> {
  const email = normalizeEmail(input.email);
  const code = normalizeLoginCode(input.code);
  const usedKey = mailLinkUsedMarkerHash(input.linkToken);
  if (!email || !code || !usedKey) return false;
  const now = input.now ?? Date.now();
  const codeId = randomBytes(16).toString("hex");
  const body = JSON.stringify({
    purpose: "logincode",
    codeId,
    mac: codeMac(codeId, email, code),
    exp: now + MAGIC_TTL_MS,
    usedKey,
  } satisfies CodeRecord);
  const store = mailLinkTokenStore();
  const key = recordKey(email);
  const written = await store.write(key, body);
  if (written === "created") return true;
  return store.replace(key, body);
}

/** Zählt einen Versuch atomar. false, sobald alle Plätze vergeben sind. */
async function claimAttempt(scope: string, cap: number): Promise<boolean> {
  const store = mailLinkTokenStore();
  for (let slot = 0; slot < cap; slot += 1) {
    const written = await store.write(
      mailLinkTokenHash(`logincode-try:${scope}:${slot}`),
      JSON.stringify({ purpose: "logincode-try", slot }),
    );
    if (written === "created") return true;
  }
  return false;
}

/**
 * Prüft Adresse und Code und verbraucht beim Treffer den gemeinsamen
 * Einmal-Marker. Jeder Fehlschlag sieht für den Aufrufer gleich aus.
 */
export async function consumeLoginCode(input: {
  email: string;
  code: unknown;
  now?: number;
}): Promise<LoginCodeResult> {
  const email = normalizeEmail(input.email);
  const code = normalizeLoginCode(input.code);
  if (!email || !email.includes("@") || !code) return { state: "invalid" };
  const now = input.now ?? Date.now();

  const store = mailLinkTokenStore();
  const record = parseRecord(await store.read(recordKey(email)));
  if (!record || record.exp < now) return { state: "invalid" };

  const hourly = await claimAttempt(
    `email:${mailLinkTokenHash(email)}:${Math.floor(now / HOUR_MS)}`,
    LOGIN_CODE_EMAIL_HOURLY_CAP,
  );
  if (!hourly) return { state: "limited" };
  if (!(await claimAttempt(`code:${record.codeId}`, LOGIN_CODE_MAX_ATTEMPTS))) {
    return { state: "invalid" };
  }

  if (!macEquals(codeMac(record.codeId, email, code), record.mac)) return { state: "invalid" };
  if (await isMailLinkUsedByHash(record.usedKey)) return { state: "invalid" };
  if (!(await claimMailLinkUseByHash(record.usedKey, now))) return { state: "invalid" };
  return { state: "ok", email };
}
